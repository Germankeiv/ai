// Captures only the currently active Rosetta Stone tab after the user starts the extension.
// The image is passed to the on-device model in the browser; it is not uploaded by this worker.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "GK_CAPTURE_ROSETTA_SCREEN") return;
  if (!sender.tab || !Number.isInteger(sender.tab.windowId)) {
    sendResponse({ error: "The active lesson tab could not be identified." });
    return;
  }
  chrome.tabs.captureVisibleTab(sender.tab.windowId, {
    format: "jpeg",
    quality: 62
  }, dataUrl => {
    const error = chrome.runtime.lastError;
    if (error || !dataUrl) {
      sendResponse({ error: error?.message || "Screenshot capture was unavailable. Keep the Rosetta Stone tab active and start the assistant from its popup." });
      return;
    }
    sendResponse({ dataUrl });
  });
  return true;
});
