importScripts("interaction.js");

// Captures only the currently active Rosetta Stone tab after the user starts the extension.
// Screenshots are passed to the in-browser model and are not uploaded by this worker.
// Serialize capture requests and stay comfortably below Chromium's capture quota.
let captureInFlight = null;
let captureTabId = null;
let lastCaptureStartedAt = 0;
const MIN_CAPTURE_INTERVAL_MS = 1400;
const QUOTA_RETRY_DELAY_MS = 1800;

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function activeRosettaTabMatches(windowId, tabId) {
  const tabs = await chrome.tabs.query({ active: true, windowId });
  const active = tabs[0];
  return !!(active && active.id === tabId && globalThis.GKInteraction.isRosettaUrl(active.url || ""));
}

async function captureForWindow(windowId, tabId, retryOnQuota = true) {
  const waitForSlot = Math.max(0, MIN_CAPTURE_INTERVAL_MS - (Date.now() - lastCaptureStartedAt));
  if (waitForSlot) await wait(waitForSlot);

  // captureVisibleTab always captures the active tab in the window. Refuse
  // capture if the user has switched away from the Rosetta tab.
  if (!await activeRosettaTabMatches(windowId, tabId)) {
    return { error: "Screenshot paused because the active tab is no longer the Rosetta Stone lesson." };
  }
  lastCaptureStartedAt = Date.now();

  const result = await new Promise(resolve => {
    chrome.tabs.captureVisibleTab(windowId, { format: "jpeg", quality: 62 }, dataUrl => {
      const error = chrome.runtime.lastError;
      resolve(error || !dataUrl
        ? { error: error?.message || "Screenshot capture returned no image." }
        : { dataUrl });
    });
  });

  // Discard the image if the active tab changed while capture was in flight.
  if (result.dataUrl && !await activeRosettaTabMatches(windowId, tabId)) {
    return { error: "Screenshot discarded because the active tab changed during capture." };
  }

  if (result.error && retryOnQuota && /MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND|quota|rate.?limit/i.test(result.error)) {
    await wait(QUOTA_RETRY_DELAY_MS);
    return captureForWindow(windowId, tabId, false);
  }
  return result;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "GK_CAPTURE_ROSETTA_SCREEN") return;
  if (!sender.tab || !Number.isInteger(sender.tab.windowId) || !Number.isInteger(sender.tab.id) || !globalThis.GKInteraction.isRosettaUrl(sender.tab.url || "")) {
    sendResponse({ error: "The active lesson tab could not be identified." });
    return;
  }

  const requestedTabId = sender.tab.id;
  if (captureInFlight && captureTabId !== requestedTabId) {
    sendResponse({ error: "Another Rosetta tab is currently using the screenshot capture slot. Try again shortly." });
    return;
  }
  if (!captureInFlight) {
    const windowId = sender.tab.windowId;
    captureTabId = requestedTabId;
    captureInFlight = captureForWindow(windowId, requestedTabId).finally(() => {
      captureInFlight = null;
      captureTabId = null;
    });
  }
  captureInFlight.then(sendResponse, error => sendResponse({ error: String(error?.message || error) }));
  return true;
});
