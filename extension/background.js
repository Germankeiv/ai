// Captures only the currently active Rosetta Stone tab after the user starts the extension.
// Screenshots are passed to the in-browser model and are not uploaded by this worker.
// Serialize capture requests and stay comfortably below Chromium's capture quota.
let captureInFlight = null;
let lastCaptureStartedAt = 0;
const MIN_CAPTURE_INTERVAL_MS = 1400;
const QUOTA_RETRY_DELAY_MS = 1800;

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function captureForWindow(windowId, retryOnQuota = true) {
  const waitForSlot = Math.max(0, MIN_CAPTURE_INTERVAL_MS - (Date.now() - lastCaptureStartedAt));
  if (waitForSlot) await wait(waitForSlot);
  lastCaptureStartedAt = Date.now();

  const result = await new Promise(resolve => {
    chrome.tabs.captureVisibleTab(windowId, { format: "jpeg", quality: 62 }, dataUrl => {
      const error = chrome.runtime.lastError;
      resolve(error || !dataUrl
        ? { error: error?.message || "Screenshot capture returned no image." }
        : { dataUrl });
    });
  });

  if (result.error && retryOnQuota && /MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND|quota|rate.?limit/i.test(result.error)) {
    await wait(QUOTA_RETRY_DELAY_MS);
    return captureForWindow(windowId, false);
  }
  return result;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "GK_CAPTURE_ROSETTA_SCREEN") return;
  if (!sender.tab || !Number.isInteger(sender.tab.windowId)) {
    sendResponse({ error: "The active lesson tab could not be identified." });
    return;
  }

  if (!captureInFlight) {
    const windowId = sender.tab.windowId;
    captureInFlight = captureForWindow(windowId).finally(() => { captureInFlight = null; });
  }
  captureInFlight.then(sendResponse, error => sendResponse({ error: String(error?.message || error) }));
  return true;
});
