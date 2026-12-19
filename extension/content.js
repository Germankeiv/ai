(() => {
  // Only the top-level page owns the assistant; its scanner walks same-origin frames.
  if (window.top !== window) return;
  if (window.__gkRosettaInstalled) return;
  window.__gkRosettaInstalled = true;
  const MODEL_URL = "https://germankeiv.github.io/ai/web/model.html";
  const MODEL_ORIGIN = "https://germankeiv.github.io";
  let enabled = false, busy = false, frame = null, frameReady = false;
  let speech = true, review = false, speakingTypes = new Set(["listen_repeat","read_speak","picture_speak","question_answer"]), lastActionKey = "", lastActionAt = 0;
  let sessionLimit = 0, sessionCompleted = 0, sessionActive = false, lastCompletedSnapshot = "";
  const MINIMUM_SCORE = 90;

  // A reload/update can invalidate an already-open page's extension context.
  // Treat storage calls as best-effort so stale content scripts never leak
  // rejected promises into the page console.
  function extensionContextAlive() {
    try { return !!(chrome && chrome.runtime && chrome.runtime.id); }
    catch (_) { return false; }
  }
  async function safeStorageSet(value) {
    try {
      if (!extensionContextAlive()) return false;
      await chrome.storage.local.set(value);
      return true;
    } catch (_) { return false; }
  }
  async function safeStorageGet(keys) {
    try {
      if (!extensionContextAlive()) return {};
      return await chrome.storage.local.get(keys);
    } catch (_) { return {}; }
  }

  const style = document.createElement("style");
  style.textContent = "#gk-panel{position:fixed;z-index:2147483647;right:16px;bottom:16px;width:300px;background:#0d1728;color:#edf3ff;border:1px solid #a77e3e;border-radius:13px;padding:12px;font:13px/1.4 Segoe UI,Arial;box-shadow:0 8px 35px #0008}#gk-panel button{background:#243957;color:white;border:1px solid #49658a;border-radius:7px;padding:7px 10px;margin:5px 4px 0 0;cursor:pointer}#gk-panel .gk-gold{background:#d7aa59;color:#17120a;border:0;font-weight:700}#gk-panel small{display:block;color:#aabbd4;margin-top:5px}#gk-panel strong{color:#e9c16d}";
  document.documentElement.append(style);
  const panel = document.createElement("div");
  panel.id = "gk-panel";
  if (window.top !== window) panel.style.display = "none";
  panel.innerHTML = '<strong>GERMANKEIV AI</strong><div id="gk-status">Assistant paused</div><button class="gk-gold" id="gk-toggle">Start</button><button id="gk-stop">Stop</button><small id="gk-details">Ready to inspect this lesson.</small>';
  document.documentElement.append(panel);
  const status = panel.querySelector("#gk-status");
  const toggle = panel.querySelector("#gk-toggle");
  const details = panel.querySelector("#gk-details");
  const setStatus = message => {
    status.textContent = message;
    void safeStorageSet({ gkTaskStatus: String(message).slice(0, 420) });
  };

  window.addEventListener("message", event => {
    if (event.origin !== MODEL_ORIGIN || !frame || event.source !== frame.contentWindow) return;
    if (event.data?.type !== "GK_MODEL_STATUS") return;
    const message = String(event.data.message || "AI runtime status updated.").slice(0, 220);
    void safeStorageSet({ gkModelState: message });
    if (enabled) setStatus(message);
  });

  function ensureFrame() {
    if (frame) return;
    frame = document.createElement("iframe");
    frame.src = MODEL_URL;
    frame.title = "GermanKeiv local AI model";
    frame.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:-10px;top:-10px;border:0";
    document.documentElement.append(frame);
    frame.addEventListener("load", () => { frameReady = true; setStatus("AI runtime loaded. Preparing model…"); if (enabled) step(); });
  }

  function documents() {
    const result = [], seen = new Set();
    function visit(doc) {
      if (!doc || seen.has(doc)) return;
      seen.add(doc);
      result.push(doc);
      for (const frameEl of doc.querySelectorAll("iframe,frame")) {
        try { if (frameEl.contentDocument) visit(frameEl.contentDocument); } catch (_) {}
      }
    }
    visit(document);
    return result;
  }

  const selector = "button,[role='button'],[role='radio'],[role='option'],[role='checkbox'],[role='tab'],[role='menuitem'],[role='menuitemcheckbox'],[role='menuitemradio'],[role='textbox'],[role='gridcell'],[role='listitem'],[role='switch'],[role='combobox'],input:not([type='password']),textarea,[contenteditable='true'],[tabindex]:not([tabindex='-1']),[draggable='true'],label,select,summary";


  const micBridgeReadyWindows = new Set();
  const micBridgePending = new Map();
  const micBridgeListeners = new WeakSet();

  function watchMicBridge() {
    for (const doc of documents()) {
      const view = doc.defaultView;
      if (!view || micBridgeListeners.has(view)) continue;
      micBridgeListeners.add(view);
      view.addEventListener("message", event => {
        if (event.source !== view || event.data?.source !== "GK_MAIN_WORLD") return;
        const data = event.data;
        if (data.type === "GK_MIC_READY") micBridgeReadyWindows.add(view);
        if (data.type === "GK_MIC_NOT_READY") micBridgeReadyWindows.delete(view);
        if (data.type === "GK_MIC_AUDIO_PLAYED" || data.type === "GK_MIC_AUDIO_ERROR") {
          const resolve = micBridgePending.get(data.id);
          if (resolve) {
            micBridgePending.delete(data.id);
            resolve(data.type === "GK_MIC_AUDIO_PLAYED" ? { played: true } : { played: false, error: String(data.message || "Microphone audio injection failed.") });
          }
        }
      });
      try { view.postMessage({ source: "GK_EXTENSION", type: "GK_QUERY_MIC_BRIDGE" }, "*"); } catch (_) {}
    }
  }

  async function playSpeechIntoMicrophone(generated, preferredWindow) {
    watchMicBridge();
    let targetWindow = preferredWindow && micBridgeReadyWindows.has(preferredWindow) ? preferredWindow : null;
    if (!targetWindow) {
      await new Promise(resolve => setTimeout(resolve, 450));
      targetWindow = preferredWindow && micBridgeReadyWindows.has(preferredWindow) ? preferredWindow :
        Array.from(micBridgeReadyWindows).find(view => {
          try { return !!view.document && view.document.defaultView === view; } catch (_) { return false; }
        });
    }
    if (!targetWindow) return { played: false, error: "No active Rosetta microphone stream is available for direct audio input." };
    const id = crypto.randomUUID();
    return await new Promise(resolve => {
      const timeout = setTimeout(() => {
        micBridgePending.delete(id);
        resolve({ played: false, error: "Rosetta did not finish receiving the generated speech audio." });
      }, 35000);
      micBridgePending.set(id, result => { clearTimeout(timeout); resolve(result); });
      try {
        const audio = new Float32Array(generated.audio).buffer;
        targetWindow.postMessage({
          source: "GK_EXTENSION",
          type: "GK_PLAY_SYNTHETIC_SPEECH",
          id,
          audio,
          samplingRate: generated.samplingRate
        }, "*", [audio]);
      } catch (error) {
        clearTimeout(timeout);
        micBridgePending.delete(id);
        resolve({ played: false, error: String(error.message || error).slice(0, 160) });
      }
    });
  }

  function elementsIn(doc) {
    const found = [], seen = new Set();
    function scan(root) {
      if (!root || !root.querySelectorAll) return;
      for (const el of root.querySelectorAll(selector)) {
        if (!seen.has(el)) { seen.add(el); found.push(el); }
      }
      for (const el of root.querySelectorAll("*")) if (el.shadowRoot) scan(el.shadowRoot);
    }
    scan(doc);
    return found;
  }

  function visible(el) {
    if (!el || !el.isConnected) return false;
    const view = el.ownerDocument.defaultView;
    const rect = el.getBoundingClientRect();
    const css = view.getComputedStyle(el);
    return rect.width > 0 && rect.height > 0 && css.display !== "none" &&
      css.visibility !== "hidden" && css.opacity !== "0" &&
      el.getAttribute("aria-hidden") !== "true";
  }

  function disabled(el) {
    return !!(el.disabled || el.getAttribute("aria-disabled") === "true" || el.closest("[aria-disabled='true']"));
  }

  function textField(el) {
    if (el.isContentEditable || el.getAttribute("role") === "textbox" || el.tagName === "TEXTAREA" || el.tagName === "SELECT") return true;
    return el.tagName === "INPUT" && ["text","search","email","url","tel","number"].includes((el.type || "text").toLowerCase());
  }

  function label(el) {
    const values = [el.innerText, el.getAttribute("aria-label"), el.getAttribute("title"), el.getAttribute("placeholder"), el.getAttribute("alt"), el.getAttribute("data-testid")];
    if (el.labels) for (const item of el.labels) values.push(item.innerText);
    const labelled = el.getAttribute("aria-labelledby");
    if (labelled) for (const id of labelled.split(/\s+/)) {
      const item = el.ownerDocument.getElementById(id);
      if (item) values.push(item.innerText);
    }
    if (el.tagName === "INPUT" && el.type !== "password") values.push(el.value);
    if (el.tagName === "SELECT") values.push(Array.from(el.options).map(option => option.textContent.trim()).filter(Boolean).join(" | "));
    return values.filter(Boolean).join(" ").replace(/\s+/g, " ").trim().slice(0, 220);
  }

  function collectLessonEvidence(doc) {
    const evidence = [];
    const seen = new Set();
    const add = (kind, value) => {
      const text = String(value || "").replace(/\\s+/g, " ").trim();
      if (!text || text.length < 2 || text.length > 700) return;
      const key = kind + ":" + text;
      if (seen.has(key)) return;
      seen.add(key);
      evidence.push({ kind, text });
    };

    // Read text the lesson actually renders, plus accessibility labels that
    // screen readers and assistive technology use for the same exercise.
    const bodyText = String(doc.body?.innerText || "").trim();
    add("rendered-page-text", bodyText.slice(0, 12000));
    const selectors = [
      "h1,h2,h3,h4,p,li,dt,dd,figcaption,legend,label",
      "[aria-label],[aria-labelledby],[title],[alt]",
      "[data-testid],[data-qa],[data-prompt],[data-phrase],[data-translation],[data-sentence],[data-text]",
      "audio[aria-label],video[aria-label],input:not([type='password']),textarea,[contenteditable='true']",
      "[role='heading'],[role='img'],[role='status'],[role='alert'],[aria-live]"
    ].join(",");
    for (const el of doc.querySelectorAll(selectors)) {
      const isVisible = visible(el);
      const accessible = [
        el.getAttribute("aria-label"),
        el.getAttribute("title"),
        el.getAttribute("alt"),
        el.getAttribute("data-prompt"),
        el.getAttribute("data-phrase"),
        el.getAttribute("data-translation"),
        el.getAttribute("data-sentence"),
        el.getAttribute("data-text")
      ].filter(Boolean);
      if (el.getAttribute("aria-labelledby")) {
        for (const id of el.getAttribute("aria-labelledby").split(/\\s+/)) {
          const labelled = doc.getElementById(id);
          if (labelled) accessible.push(labelled.innerText || labelled.textContent);
        }
      }
      for (const value of accessible) add(isVisible ? "visible-accessible-label" : "accessible-label", value);
      if (isVisible && !["INPUT","TEXTAREA"].includes(el.tagName)) {
        const text = el.innerText || el.textContent;
        if (text && text.length <= 700) add("visible-lesson-text", text);
      }
      if (["INPUT","TEXTAREA"].includes(el.tagName) && el.type !== "password") {
        add("lesson-input-value", el.value);
        add("lesson-input-placeholder", el.getAttribute("placeholder"));
      }
    }

    // Include text inside open shadow roots used by some interactive lesson widgets.
    const scanShadow = root => {
      for (const host of root.querySelectorAll?.("*") || []) {
        if (!host.shadowRoot) continue;
        for (const el of host.shadowRoot.querySelectorAll("h1,h2,h3,p,li,label,[aria-label],[title],[alt],[data-prompt],[data-phrase],[data-translation],[data-sentence],[data-text]")) {
          const isVisible = visible(el);
          add(isVisible ? "shadow-lesson-text" : "shadow-accessible-label",
            [el.innerText, el.getAttribute("aria-label"), el.getAttribute("title"),
             el.getAttribute("alt"), el.getAttribute("data-prompt"),
             el.getAttribute("data-phrase"), el.getAttribute("data-translation"),
             el.getAttribute("data-sentence"), el.getAttribute("data-text")].filter(Boolean).join(" "));
        }
        scanShadow(host.shadowRoot);
      }
    };
    scanShadow(doc);
    return evidence.slice(0, 180);
  }

  function snapshot() {
    const targets = [], controls = [], texts = [], media = [], lessonEvidence = [];
    documents().forEach((doc, frameIndex) => {
      texts.push((doc.body && doc.body.innerText || "").slice(0, 12000));
      lessonEvidence.push(...collectLessonEvidence(doc).map(item => ({ ...item, frame: frameIndex })));

      // Read captions/transcripts exposed by the lesson itself.
      for (const mediaEl of doc.querySelectorAll("audio,video")) {
        let tracks = [];
        try { tracks = globalThis.GKInteraction.extractActiveCaptions(Array.from(mediaEl.textTracks || [])); }
        catch (_) { tracks = []; }
        media.push({
          frame: frameIndex,
          type: mediaEl.tagName.toLowerCase(),
          label: [mediaEl.getAttribute("aria-label"), mediaEl.getAttribute("title")].filter(Boolean).join(" "),
          paused: !!mediaEl.paused,
          currentTime: Number.isFinite(mediaEl.currentTime) ? Math.round(mediaEl.currentTime * 10) / 10 : null,
          duration: Number.isFinite(mediaEl.duration) ? Math.round(mediaEl.duration * 10) / 10 : null,
          captions: tracks
        });
      }
      for (const live of doc.querySelectorAll("[aria-live], [role='status'], [role='alert'], [class*='caption' i], [class*='subtitle' i], [data-testid*='caption' i], [data-testid*='subtitle' i]")) {
        if (!visible(live)) continue;
        const caption = String(live.innerText || live.textContent || "").replace(/\\s+/g, " ").trim();
        if (caption && caption.length <= 700) media.push({ frame: frameIndex, type: "visible-caption", description: caption });
      }

      for (const visual of doc.querySelectorAll("img,svg,[role='img']")) {
        if (!visible(visual)) continue;
        const description = [
          visual.getAttribute("alt"),
          visual.getAttribute("aria-label"),
          visual.getAttribute("title"),
          visual.getAttribute("data-testid")
        ].filter(Boolean).join(" ").replace(/\\s+/g, " ").trim();
        const rect = visual.getBoundingClientRect();
        media.push({
          frame: frameIndex,
          type: visual.tagName.toLowerCase(),
          description: description.slice(0, 180),
          width: Math.round(rect.width),
          height: Math.round(rect.height)
        });
      }
      for (const el of elementsIn(doc)) {
        if (!visible(el)) continue;
        const field = textField(el), name = label(el);
        if (!name && !field) continue;
        const index = targets.length;
        targets.push(el);
        const rect = el.getBoundingClientRect();
        controls.push({ index, frame: frameIndex, tag: el.tagName.toLowerCase(),
          role: el.getAttribute("role") || "", kind: field ? "text-field" : "clickable",
          text: name, placeholder: el.getAttribute("placeholder") || "",
          type: el.getAttribute("type") || "", disabled: disabled(el),
          draggable: el.draggable === true || el.getAttribute("draggable") === "true",
          checked: !!el.checked || el.getAttribute("aria-checked") === "true",
          selected: el.getAttribute("aria-selected") === "true" || el.getAttribute("aria-pressed") === "true",
          bounds: { x: Math.round(rect.left), y: Math.round(rect.top), width: Math.round(rect.width), height: Math.round(rect.height) } });
      }
    });
    const pageText = texts.join("\\n--- embedded lesson frame ---\\n").slice(0, 18000);
    const visibleScores = globalThis.GKInteraction.extractVisibleScores(pageText);
    return { targets, payload: { title: document.title, text: pageText, lessonEvidence: lessonEvidence.slice(0, 240), controls, media, visibleScores, speakingTypes: Array.from(speakingTypes) } };
  }

  let lastScreenshotRequestAt = 0;
  const SCREENSHOT_REQUEST_COOLDOWN_MS = 2500;
  async function captureScreenshot() {
    try {
      if (!extensionContextAlive()) return null;
      const remaining = SCREENSHOT_REQUEST_COOLDOWN_MS - (Date.now() - lastScreenshotRequestAt);
      if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
      lastScreenshotRequestAt = Date.now();
      const response = await chrome.runtime.sendMessage({ type: "GK_CAPTURE_ROSETTA_SCREEN" });
      if (response?.dataUrl) return response.dataUrl;
      if (response?.error) {
        const message = String(response.error);
        if (/MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND|quota|rate.?limit/i.test(message)) {
          setStatus("Screenshot limit reached. I am waiting before trying visual capture again; I can still read visible lesson text.");
        } else {
          setStatus("Visual capture unavailable: " + message.slice(0, 150));
        }
      }
    } catch (error) {
      setStatus("Visual capture unavailable: " + String(error.message || error).slice(0, 150));
    }
    return null;
  }

  function askModel(data) {
    return new Promise((resolve, reject) => {
      if (!frameReady) return reject(Error("AI runtime is still starting"));
      const id = crypto.randomUUID();
      const cleanup = () => { window.removeEventListener("message", receive); clearTimeout(timeout); };
      const timeout = setTimeout(() => { cleanup(); reject(Error("AI model timed out after 5 minutes")); }, 300000);
      function receive(event) {
        if (event.origin !== MODEL_ORIGIN || event.source !== frame.contentWindow || event.data?.id !== id) return;
        cleanup();
        event.data.error ? reject(Error(event.data.error)) : resolve(event.data.result);
      }
      window.addEventListener("message", receive);
      frame.contentWindow.postMessage({ type: "GK_ROSETTA_ANALYZE", id, snapshot: data }, MODEL_ORIGIN);
    });
  }

  function findTarget(result, snap) {
    const rawIndex = result.targetIndex;
    const index = rawIndex === null || rawIndex === undefined || rawIndex === "" ? -1 : Number(rawIndex);
    if (Number.isInteger(index) && index >= 0 && index < snap.targets.length) {
      const el = snap.targets[index];
      if (el && el.isConnected && visible(el)) return el;
    }
    const wanted = String(result.target || "").toLowerCase().replace(/\s+/g, " ").trim();
    if (!wanted) return null;
    return snap.targets.find(el => {
      const actual = label(el).toLowerCase().replace(/\s+/g, " ").trim();
      return actual && (actual === wanted || actual.includes(wanted) || (wanted.includes(actual) && actual.length > 2));
    }) || null;
  }

  function dragTarget(source, destination) {
    if (!source || !destination || source === destination || !source.isConnected || !destination.isConnected || !visible(source) || !visible(destination)) {
      throw Error("The drag source or destination is not available.");
    }
    const view = source.ownerDocument.defaultView;
    const sourceRect = source.getBoundingClientRect();
    const destinationRect = destination.getBoundingClientRect();
    const sx = sourceRect.left + sourceRect.width / 2, sy = sourceRect.top + sourceRect.height / 2;
    const dx = destinationRect.left + destinationRect.width / 2, dy = destinationRect.top + destinationRect.height / 2;
    const transfer = typeof view.DataTransfer === "function" ? new view.DataTransfer() : null;
    if (transfer) {
      try { transfer.setData("text/plain", label(source)); transfer.effectAllowed = "move"; transfer.dropEffect = "move"; } catch (_) {}
    }
    const mouse = (type, x, y, buttons = 1) => {
      const event = new view.MouseEvent(type, { bubbles: true, cancelable: true, view, clientX: x, clientY: y, button: 0, buttons });
      if (transfer) { try { Object.defineProperty(event, "dataTransfer", { value: transfer }); } catch (_) {} }
      return event;
    };
    const pointer = (type, x, y, buttons = 1) => {
      if (typeof view.PointerEvent !== "function") return null;
      return new view.PointerEvent(type, { bubbles: true, cancelable: true, view, clientX: x, clientY: y, button: 0, buttons, pointerId: 1, pointerType: "mouse", isPrimary: true });
    };
    try { source.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }); destination.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }); } catch (_) {}
    try { source.dispatchEvent(new view.DragEvent("dragstart", { bubbles: true, cancelable: true, dataTransfer: transfer })); } catch (_) { source.dispatchEvent(mouse("dragstart", sx, sy)); }
    const down = pointer("pointerdown", sx, sy, 1); if (down) source.dispatchEvent(down);
    source.dispatchEvent(mouse("mousedown", sx, sy, 1));
    const move = pointer("pointermove", dx, dy, 1); if (move) destination.dispatchEvent(move);
    destination.dispatchEvent(mouse("mousemove", dx, dy, 1));
    try { destination.dispatchEvent(new view.DragEvent("dragenter", { bubbles: true, cancelable: true, dataTransfer: transfer })); destination.dispatchEvent(new view.DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: transfer })); } catch (_) {}
    try { destination.dispatchEvent(new view.DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer })); } catch (_) { destination.dispatchEvent(mouse("drop", dx, dy, 0)); }
    destination.dispatchEvent(mouse("mouseup", dx, dy, 0));
    const up = pointer("pointerup", dx, dy, 0); if (up) destination.dispatchEvent(up);
    try { source.dispatchEvent(new view.DragEvent("dragend", { bubbles: true, cancelable: false, dataTransfer: transfer })); } catch (_) {}
  }

  function pressKey(el, key) {
    if (!globalThis.GKInteraction.isAllowedKey(key)) throw Error("That keyboard action is not allowed.");
    const target = el && el.isConnected ? el : el?.ownerDocument?.activeElement;
    if (!target) throw Error("There is no active lesson control for that key.");
    try { target.focus({ preventScroll: true }); } catch (_) {}
    const normalized = key === "Space" ? " " : key;
    const init = { key: normalized, bubbles: true, cancelable: true, composed: true };
    target.dispatchEvent(new target.ownerDocument.defaultView.KeyboardEvent("keydown", init));
    target.dispatchEvent(new target.ownerDocument.defaultView.KeyboardEvent("keyup", init));
  }

  function resolveScreenPoint(x, y) {
    if (!globalThis.GKInteraction.validScreenPoint(x, y)) return null;
    let doc = document;
    let localX = x / 448 * window.innerWidth;
    let localY = y / 448 * window.innerHeight;
    for (let depth = 0; depth < 8; depth++) {
      const el = doc.elementFromPoint(localX, localY);
      if (!el) return null;
      if ((el.tagName === "IFRAME" || el.tagName === "FRAME") && el.contentDocument) {
        const rect = el.getBoundingClientRect();
        localX -= rect.left;
        localY -= rect.top;
        doc = el.contentDocument;
        continue;
      }
      if (el.closest && el.closest("#gk-panel")) return null;
      const view = doc.defaultView;
      const cursor = view.getComputedStyle(el).cursor;
      const role = el.getAttribute("role") || "";
      const testId = el.getAttribute("data-testid") || "";
      const potentiallyInteractive = el.tagName === "CANVAS" || el.draggable ||
        ["button","a","input","textarea","select","label","summary"].includes(el.tagName.toLowerCase()) ||
        ["button","radio","option","checkbox","gridcell","listitem","switch","tab"].includes(role) ||
        cursor === "pointer" || /drop|target|zone|tile|card/i.test(testId);
      if (!potentiallyInteractive) return null;
      const rect = el.getBoundingClientRect();
      return { el, doc, view, x: localX, y: localY, rect };
    }
    return null;
  }

  function dispatchPointerMouse(point, type, buttons) {
    const { el, view, x, y } = point;
    if (typeof view.PointerEvent === "function") {
      el.dispatchEvent(new view.PointerEvent("pointer" + type, {
        bubbles: true, cancelable: true, view, clientX: x, clientY: y,
        button: 0, buttons, pointerId: 1, pointerType: "mouse", isPrimary: true
      }));
    }
    el.dispatchEvent(new view.MouseEvent(type, {
      bubbles: true, cancelable: true, view, clientX: x, clientY: y,
      button: 0, buttons
    }));
  }

  function clickAt(x, y) {
    const point = resolveScreenPoint(x, y);
    if (!point) throw Error("The selected screenshot point is not on a supported lesson control.");
    try { point.el.focus({ preventScroll: true }); } catch (_) {}
    dispatchPointerMouse(point, "down", 1);
    dispatchPointerMouse(point, "up", 0);
    point.el.dispatchEvent(new point.view.MouseEvent("click", {
      bubbles: true, cancelable: true, view: point.view,
      clientX: point.x, clientY: point.y, button: 0, buttons: 0
    }));
    return point.el;
  }

  function dragAt(x1, y1, x2, y2) {
    if (!globalThis.GKInteraction.validScreenDrag(x1, y1, x2, y2)) {
      throw Error("The screenshot drag coordinates are invalid.");
    }
    const source = resolveScreenPoint(x1, y1);
    const destination = resolveScreenPoint(x2, y2);
    if (!source || !destination || !globalThis.GKInteraction.canDragBetweenElements(source.el, destination.el)) {
      throw Error("The drag source or destination is not a supported lesson control.");
    }
    const transfer = typeof source.view.DataTransfer === "function" ? new source.view.DataTransfer() : null;
    if (transfer) {
      try { transfer.setData("text/plain", label(source.el)); transfer.effectAllowed = "move"; transfer.dropEffect = "move"; } catch (_) {}
    }
    const dragEvent = (point, name) => {
      try {
        const event = new point.view.DragEvent(name, { bubbles: true, cancelable: true, dataTransfer: transfer });
        point.el.dispatchEvent(event);
      } catch (_) {
        point.el.dispatchEvent(new point.view.MouseEvent(name, { bubbles: true, cancelable: true, view: point.view, clientX: point.x, clientY: point.y, button: 0, buttons: 1 }));
      }
    };
    dragEvent(source, "dragstart");
    dispatchPointerMouse(source, "down", 1);
    dispatchPointerMouse(destination, "move", 1);
    dragEvent(destination, "dragenter");
    dragEvent(destination, "dragover");
    dragEvent(destination, "drop");
    dispatchPointerMouse(destination, "up", 0);
    dragEvent(source, "dragend");
  }

  function requestSpanishSpeech(text) {
    return new Promise((resolve, reject) => {
      if (!frameReady || !frame) return reject(Error("The local Spanish voice is not ready."));
      const id = crypto.randomUUID();
      const cleanup = () => { window.removeEventListener("message", receive); clearTimeout(timeout); };
      const timeout = setTimeout(() => { cleanup(); reject(Error("Spanish voice generation timed out.")); }, 120000);
      function receive(event) {
        if (event.origin !== MODEL_ORIGIN || event.source !== frame.contentWindow || event.data?.id !== id) return;
        cleanup();
        if (event.data.error) return reject(Error(event.data.error));
        const speechData = event.data.speech;
        if (!speechData || !(speechData.audio instanceof ArrayBuffer) || !Number.isFinite(Number(speechData.samplingRate))) {
          return reject(Error("The local Spanish voice returned an invalid audio response."));
        }
        resolve({ audio: new Float32Array(speechData.audio), samplingRate: Number(speechData.samplingRate) });
      }
      window.addEventListener("message", receive);
      frame.contentWindow.postMessage({ type: "GK_ROSETTA_SPEECH", id, text: String(text) }, MODEL_ORIGIN);
    });
  }

  async function speak(value, preferredWindow) {
    if (!speech || !value) return { played: false, engine: "disabled", error: "Spanish speaking is turned off in the extension settings." };
    let generated;
    try {
      generated = await requestSpanishSpeech(value);
    } catch (error) {
      return { played: false, engine: "unavailable", error: "Spanish voice generation failed: " + String(error?.message || error).slice(0, 150) };
    }
    const microphoneResult = await playSpeechIntoMicrophone(generated, preferredWindow);
    if (!microphoneResult.played) {
      return {
        played: false,
        engine: "microphone-unavailable",
        error: String(microphoneResult.error || "Rosetta has not opened a microphone stream.").slice(0, 180)
      };
    }
    return { played: true, engine: "direct-microphone-input" };
  }

  function clickTarget(el) {
    el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
    try { el.focus({ preventScroll: true }); } catch (_) {}
    const view = el.ownerDocument.defaultView;
    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    const common = { bubbles: true, cancelable: true, view, clientX: x, clientY: y, button: 0, buttons: 1 };
    try {
      if (typeof view.PointerEvent === "function") {
        el.dispatchEvent(new view.PointerEvent("pointerdown", { ...common, pointerId: 1, pointerType: "mouse", isPrimary: true }));
        el.dispatchEvent(new view.PointerEvent("pointerup", { ...common, pointerId: 1, pointerType: "mouse", isPrimary: true, buttons: 0 }));
      }
      el.dispatchEvent(new view.MouseEvent("mousedown", common));
      el.dispatchEvent(new view.MouseEvent("mouseup", { ...common, buttons: 0 }));
    } catch (_) {}
    el.click();
  }

  function setNativeValue(el, value) {
    let proto = Object.getPrototypeOf(el), setter = null;
    while (proto && !setter) {
      const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
      if (descriptor && descriptor.set) setter = descriptor.set;
      proto = Object.getPrototypeOf(proto);
    }
    if (setter) setter.call(el, value); else el.value = value;
  }

  function typeAnswer(el, value) {
    const answer = String(value || "");
    if (!answer.trim()) throw Error("The AI returned an empty writing answer.");
    el.focus();
    if (el.tagName === "SELECT") {
      const options = Array.from(el.options).map(item => ({ label: item.textContent.trim(), value: String(item.value), disabled: item.disabled }));
      const match = globalThis.GKInteraction.resolveOption(options, answer);
      const option = match ? Array.from(el.options).find(item => String(item.value) === match.value) : null;
      if (!option) throw Error("The requested dropdown option was not found.");
      setNativeValue(el, option.value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }
    if (el.isContentEditable || el.getAttribute("role") === "textbox") {
      const doc = el.ownerDocument, selection = doc.getSelection(), range = doc.createRange();
      range.selectNodeContents(el);
      selection.removeAllRanges();
      selection.addRange(range);
      let inserted = false;
      try { inserted = doc.execCommand("insertText", false, answer); } catch (_) {}
      if (!inserted) el.textContent = answer;
      el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: answer }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      setNativeValue(el, answer);
      el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: answer }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }

  async function completeActivity(snapshotKey, snap) {
    if (snapshotKey !== lastCompletedSnapshot) {
      sessionCompleted += 1;
      lastCompletedSnapshot = snapshotKey;
      await safeStorageSet({
        gkSessionCompleted: sessionCompleted,
        gkLastCompletedSnapshot: lastCompletedSnapshot
      });
    }
    details.textContent = sessionLimit > 0
      ? "Completed " + sessionCompleted + " of " + sessionLimit + " course activities."
      : "Completed " + sessionCompleted + " course activities. Continuous mode is on.";
    if (sessionLimit > 0 && sessionCompleted >= sessionLimit) {
      sessionActive = false;
      await safeStorageSet({ gkSessionActive: false });
      await pause("Finished the selected " + sessionLimit + " course activities.");
      return;
    }
    const nextPattern = /\b(next|continue|go on|start next|proceed)\b/i;
    const nextTarget = snap.targets.find(el => {
      const name = label(el).replace(/\s+/g, " ").trim();
      return visible(el) && !disabled(el) && nextPattern.test(name);
    });
    if (!nextTarget) {
      setStatus("Activity " + sessionCompleted + " is complete. I cannot safely identify Next/Continue yet, so I will keep watching while you advance the page.");
      return;
    }
    clickTarget(nextTarget);
    lastActionKey = snapshotKey;
    lastActionAt = Date.now();
    setStatus("Activity " + sessionCompleted + " complete. Opening the next activity…");
  }

  async function pause(message) {
    enabled = false;
    await safeStorageSet({ gkEnabled: false });
    toggle.textContent = "Start";
    setStatus(message);
  }

  async function step() {
    if (!enabled || busy) return;
    busy = true;
    try {
      if (!frame) ensureFrame();
      if (!frameReady) { setStatus("Loading the local AI model…"); return; }
      setStatus("Reading the current exercise…");
      const snap = snapshot();
      const snapshotKey = JSON.stringify(snap.payload);
      if (snapshotKey === lastActionKey && Date.now() - lastActionAt < 9000) { setStatus("Waiting briefly for Rosetta Stone to register the last action…"); return; }
      if (snapshotKey === lastActionKey) { lastActionKey = ""; setStatus("The page did not update; checking the exercise again…"); }
      const fields = snap.payload.controls.filter(item => item.kind === "text-field").length;
      details.textContent = "Detected " + snap.payload.controls.length + " visible controls and " + fields + " writing fields.";
      const screenshot = await captureScreenshot();
      const result = await askModel({ ...snap.payload, screenshot });
      if (!enabled) return;
      if (!result || !Number.isFinite(Number(result.confidence)) ||
          !["speak","wait","retry","done"].includes(result.action)) {
        setStatus("I cannot read the lesson feedback clearly yet. I will keep checking instead of guessing.");
        return;
      }
      if (Number(result.confidence) < 0.84) {
        setStatus("I am not confident about this screen yet. I will wait and inspect it again.");
        return;
      }

      const feedbackStatus = ["correct","incorrect","unknown"].includes(result.feedbackStatus)
        ? result.feedbackStatus : "unknown";
      const reportedScore = result.scorePercent !== null && result.scorePercent !== undefined && result.scorePercent !== "" && Number.isFinite(Number(result.scorePercent))
        ? Number(result.scorePercent) : null;
      const scorePercent = reportedScore !== null && snap.payload.visibleScores.includes(reportedScore)
        ? reportedScore : null;

      if (result.action === "retry" && scorePercent !== null && scorePercent < MINIMUM_SCORE) {
        const restartPattern = /\b(restart lesson|restart|try again|start over|repeat lesson)\b/i;
        const restartTarget = snap.targets.find(el =>
          visible(el) && !disabled(el) && restartPattern.test(label(el))
        ) || findTarget(result, snap);
        if (!restartTarget) {
          setStatus("The visible score is " + scorePercent + "%. I need a visible lesson restart control to retry, so I will keep checking.");
          return;
        }
        clickTarget(restartTarget);
        lastActionKey = snapshotKey;
        lastActionAt = Date.now();
        setStatus("The visible score is " + scorePercent + "%. That is below 90%, so I am restarting this lesson for another attempt.");
        return;
      }

      if (feedbackStatus === "incorrect") {
        const retryPattern = /\b(try again|retry|repeat answer|repeat)\b/i;
        const retryTarget = snap.targets.find(el =>
          visible(el) && !disabled(el) && retryPattern.test(label(el))
        ) || findTarget(result, snap);
        if (!retryTarget) {
          setStatus("Rosetta appears to have marked that answer incorrect, but I cannot see a safe Retry/Restart control. I will keep checking this screen.");
          return;
        }
        clickTarget(retryTarget);
        lastActionKey = snapshotKey;
        lastActionAt = Date.now();
        setStatus("Rosetta marked that attempt incorrect. I am selecting “" + (label(retryTarget) || "Retry") + "” and will try the exercise again.");
        return;
      }
      if (result.action === "retry") {
        setStatus("The model requested a retry, but Rosetta has not provided clear incorrect-answer feedback or a readable below-90% score. I will not restart blindly.");
        return;
      }
      const observation = String(result.observation || "I can read the current exercise and its visible controls.").replace(/\s+/g, " ").trim().slice(0, 170);
      const intention = String(result.intention || "").replace(/\s+/g, " ").trim().slice(0, 170);
      details.textContent = "I see: " + observation + (intention ? " | Plan: " + intention : "");
      if (result.action === "wait") { setStatus("I see: " + observation + " — " + (intention || "I am waiting for the lesson to finish loading or become clearer.")); return; }
      if (result.action === "done") {
        if (scorePercent === null) {
          setStatus("The activity looks finished, but I cannot verify a visible percentage score. I will not count it as complete until the score is readable.");
          return;
        }
        if (scorePercent < MINIMUM_SCORE) {
          const restartPattern = /\b(restart lesson|restart|try again|start over|repeat lesson)\b/i;
          const restartTarget = snap.targets.find(el =>
            visible(el) && !disabled(el) && restartPattern.test(label(el))
          ) || findTarget(result, snap);
          if (!restartTarget) {
            setStatus("The visible score is " + scorePercent + "%. I need a lesson restart control to retry, but I cannot safely identify one yet. I will keep checking.");
            return;
          }
          clickTarget(restartTarget);
          lastActionKey = snapshotKey;
          lastActionAt = Date.now();
          setStatus("The visible score is " + scorePercent + "%. That is below 90%, so I am restarting this lesson for another attempt.");
          return;
        }
        setStatus("The visible score is " + scorePercent + "%. That meets the 90% target. Confirming activity completion.");
        await completeActivity(snapshotKey, snap);
        return;
      }
      if (result.action === "speak") {
        const exerciseType = String(result.exerciseType || "");
        if (!speakingTypes.has(exerciseType)) { setStatus("This is not one of your enabled speaking exercise types. Skipping it without answering."); return; }
        const transcriptEvidence = [snap.payload.text, ...(snap.payload.lessonEvidence || []).map(item => item?.text || "")].join("\n");
        if (exerciseType === "listen_repeat" && globalThis.GKInteraction.requiresAudioTranscript(transcriptEvidence, snap.payload.media)) {
          setStatus("This is a listen-and-repeat speaking prompt, but Rosetta has not exposed the spoken phrase as text or captions. I will not guess and submit a likely-wrong answer; waiting for usable transcript evidence.");
          return;
        }
        const phrase = String(result.value || "").trim();
        if (!phrase) { setStatus("I identified a speaking exercise, but the requested Spanish phrase is unclear. I will keep checking."); return; }
        const micPattern = /\b(start recording|record answer|record response|microphone|mic|speak|start speaking|tap to speak|record)\b/i;
        const micStopPattern = /\b(stop|mute|turn off|disable|cancel)\b/i;
        const hintedMic = result.targetIndex !== null && result.targetIndex !== undefined && Number.isInteger(Number(result.targetIndex)) && Number(result.targetIndex) >= 0
          ? snap.targets[Number(result.targetIndex)] : null;
        const micTarget = hintedMic && visible(hintedMic) && micPattern.test(label(hintedMic)) && !micStopPattern.test(label(hintedMic))
          ? hintedMic
          : snap.targets.find(el => visible(el) && !disabled(el) && micPattern.test(label(el)) && !micStopPattern.test(label(el)));
        lastActionKey = snapshotKey;
        lastActionAt = Date.now();
        watchMicBridge();
        if (micTarget && !/\b(recording|listening|stop recording)\b/i.test(label(micTarget)) && micTarget.getAttribute("aria-pressed") !== "true") {
          try { clickTarget(micTarget); await new Promise(resolve => setTimeout(resolve, 650)); }
          catch (error) { setStatus("I found the speaking control but could not activate it: " + String(error.message || error).slice(0, 120)); return; }
        }
        setStatus("Sending the " + exerciseType.replace(/_/g, " ") + " response to Rosetta: “" + phrase.slice(0, 120) + "”…");
        const spoken = await speak(phrase, micTarget?.ownerDocument?.defaultView);
        if (!spoken.played) {
          setStatus("I could not send the Spanish response into Rosetta's microphone. " + String(spoken.error || "Check microphone permission and restart the speaking prompt."));
          return;
        }
        setStatus("Spanish answer sent directly into Rosetta's microphone using the local voice. I am checking Rosetta's visible feedback; audio delivery alone does not mean it accepted the answer.");
        return;
      }

      if (result.action === "click_at") {
        const x = Number(result.x), y = Number(result.y);
        if (!globalThis.GKInteraction.validScreenPoint(x, y)) {
          setStatus("The AI's screenshot click point is outside the visible lesson image. I will inspect again.");
          return;
        }
        if (review && !confirm("GermanKeiv AI proposes to click the lesson at the selected screenshot point. Continue?")) {
          await pause("Paused for review.");
          return;
        }
        const clicked = clickAt(x, y);
        lastActionKey = snapshotKey;
        lastActionAt = Date.now();
        setStatus("I clicked the visible lesson control at the identified screen position (" + label(clicked).slice(0, 70) + "). I will check the response.");
        return;
      }
      if (result.action === "drag_at") {
        const x1 = Number(result.x1), y1 = Number(result.y1), x2 = Number(result.x2), y2 = Number(result.y2);
        if (!globalThis.GKInteraction.validScreenDrag(x1, y1, x2, y2)) {
          setStatus("The AI's screenshot drag points are invalid. I will inspect the exercise again.");
          return;
        }
        if (review && !confirm("GermanKeiv AI proposes to drag one lesson item to another. Continue?")) {
          await pause("Paused for review.");
          return;
        }
        dragAt(x1, y1, x2, y2);
        lastActionKey = snapshotKey;
        lastActionAt = Date.now();
        setStatus("I attempted the visible drag-and-drop movement. I will wait for Rosetta to confirm the result.");
        return;
      }
      if (result.action === "drag") {
        const destination = findTarget(result, snap);
        const sourceIndex = Number(result.sourceIndex);
        const source = Number.isInteger(sourceIndex) && sourceIndex >= 0 ? snap.targets[sourceIndex] : null;
        if (!globalThis.GKInteraction.validDragIndexes(sourceIndex, Number(result.targetIndex), snap.targets.length) || !source || !destination || disabled(source) || disabled(destination)) {
          setStatus("I identified a drag-and-drop exercise, but the source and destination are not both clear. I will keep checking rather than move the wrong item.");
          return;
        }
        if (review && !confirm("GermanKeiv AI proposes to move “" + label(source) + "” to “" + label(destination) + "”. Continue?")) {
          await pause("Paused for review.");
          return;
        }
        dragTarget(source, destination);
        lastActionKey = snapshotKey;
        lastActionAt = Date.now();
        setStatus("I am moving “" + label(source).slice(0, 65) + "” to “" + label(destination).slice(0, 65) + "”. I will check Rosetta's response before moving anything else.");
        return;
      }
      const target = findTarget(result, snap);
      if (!target) {
        setStatus("I cannot match the next action to a visible control yet. I will inspect the page again.");
        return;
      }
      if (disabled(target)) { setStatus("That control is disabled. Waiting for the exercise."); return; }
      if (review && !confirm("GermanKeiv AI proposes: " + result.action + " on “" + label(target) + "”. Continue?")) {
        await pause("Paused for review.");
        return;
      }
      if (result.action === "click") {
        if (textField(target)) { await pause("The AI selected a writing field as a click target. Please review."); return; }
        clickTarget(target);
        lastActionKey = snapshotKey;
        lastActionAt = Date.now();
        setStatus("I see: " + observation + " — I am selecting “" + (label(target) || "the answer") + "”. " + (intention || "Then I will check whether Rosetta advances."));
      } else if (result.action === "type") {
        if (!textField(target)) { setStatus("The AI did not identify a supported writing field. I will keep checking for the correct field."); return; }
        typeAnswer(target, result.value);
        lastActionKey = snapshotKey;
        lastActionAt = Date.now();
        setStatus("I see: " + observation + " — I am typing “" + String(result.value).slice(0, 90) + "”. " + (intention || "Then I will check whether Rosetta accepts it."));
      } else if (result.action === "select") {
        if (target.tagName !== "SELECT") { setStatus("I found a selection exercise, but the target is not a native dropdown. I will inspect its visible choices again."); return; }
        typeAnswer(target, result.value);
        lastActionKey = snapshotKey;
        lastActionAt = Date.now();
        setStatus("I selected the visible dropdown option “" + String(result.value).slice(0, 90) + "”. I will check the lesson feedback.");
      } else if (result.action === "key") {
        pressKey(target, String(result.value || ""));
        lastActionKey = snapshotKey;
        lastActionAt = Date.now();
        setStatus("I used the requested keyboard control and will check whether the lesson changed.");
      }
    } catch (error) {
      setStatus("AI paused: " + error.message);
    } finally {
      busy = false;
    }
  }

  toggle.addEventListener("click", async () => {
    enabled = !enabled;
    if (enabled) { lastActionKey = ""; lastActionAt = 0; }
    await safeStorageSet({ gkEnabled: enabled });
    toggle.textContent = enabled ? "Pause" : "Start";
    setStatus(enabled ? "Starting AI model…" : "Assistant paused");
    if (enabled) { ensureFrame(); step(); }
  });

  panel.querySelector("#gk-stop").addEventListener("click", async () => {
    enabled = false;
    await safeStorageSet({ gkEnabled: false });
    try { speechSynthesis.cancel(); } catch (_) {}
    toggle.textContent = "Start";
    setStatus("Assistant stopped.");
  });

  try { chrome.storage.onChanged.addListener(changes => {
    if (changes.gkSessionLimit) sessionLimit = Math.min(18, Math.max(0, Number(changes.gkSessionLimit.newValue) || 0));
    if (changes.gkSessionCompleted) sessionCompleted = Math.max(0, Number(changes.gkSessionCompleted.newValue) || 0);
    if (changes.gkSessionActive) sessionActive = !!changes.gkSessionActive.newValue;
    if (changes.gkLastCompletedSnapshot) lastCompletedSnapshot = changes.gkLastCompletedSnapshot.newValue || "";
    if (changes.gkEnabled) {
      enabled = !!changes.gkEnabled.newValue;
      if (enabled) lastActionKey = "";
      toggle.textContent = enabled ? "Pause" : "Start";
      if (enabled) { ensureFrame(); step(); }
      else { try { speechSynthesis.cancel(); } catch (_) {} setStatus("Assistant paused"); }
    }
    if (changes.gkSpeech) speech = changes.gkSpeech.newValue !== false;
    if (changes.gkReview) review = !!changes.gkReview.newValue;
    if (changes.gkSpeakingTypes) speakingTypes = new Set(globalThis.GKInteraction.normalizeSpeakingTypes(changes.gkSpeakingTypes.newValue));
  }); } catch (_) {}

  safeStorageGet(["gkEnabled","gkSpeech","gkReview","gkSpeakingTypes","gkSessionLimit","gkSessionCompleted","gkSessionActive","gkLastCompletedSnapshot"]).then(settings => {
    enabled = !!settings.gkEnabled;
    speech = settings.gkSpeech !== false;
    review = !!settings.gkReview;
    speakingTypes = new Set(globalThis.GKInteraction.normalizeSpeakingTypes(settings.gkSpeakingTypes));
    sessionLimit = Math.min(18, Math.max(0, Number(settings.gkSessionLimit) || 0));
    sessionCompleted = Math.max(0, Number(settings.gkSessionCompleted) || 0);
    sessionActive = !!settings.gkSessionActive;
    lastCompletedSnapshot = settings.gkLastCompletedSnapshot || "";
    toggle.textContent = enabled ? "Pause" : "Start";
    if (enabled) { ensureFrame(); step(); }
  });

  let mutationQueued = false;
  const observer = new MutationObserver(records => {
    if (!enabled || busy || mutationQueued) return;

    // The assistant's own status text changes on every step. Observing those
    // mutations caused the observer to wake itself repeatedly, creating a
    // tight analyze/status/analyze loop that could make Rosetta feel frozen.
    // Only lesson-page mutations should wake the assistant.
    const lessonChanged = records.some(record => {
      const target = record.target?.nodeType === 1
        ? record.target
        : record.target?.parentElement;
      if (target && (target === panel || panel.contains(target))) return false;
      if (target === frame) return false;
      return true;
    });
    if (!lessonChanged) return;

    mutationQueued = true;
    setTimeout(() => {
      mutationQueued = false;
      if (enabled && !busy) step();
    }, 900);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, characterData: true });
  setInterval(() => { if (enabled && !busy) step(); }, 5500);
})();