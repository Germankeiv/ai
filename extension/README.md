# GermanKeiv AI — Rosetta Stone Speaking Assistant

## Version 1.8.0

This release narrows the extension to speaking exercises only. The popup lets the user enable or disable four supported types: listen-and-repeat, read-and-speak, picture speaking, and question-and-answer. Non-speaking exercises are ignored; the extension no longer selects multiple-choice answers, fills writing fields, performs grammar tasks, or runs general lesson interactions.

Spanish speech is generated locally using the Spanish MMS-TTS model and mixed into the active Rosetta microphone stream through the main-world Web Audio bridge. The bridge deliberately does not connect the physical microphone to the outgoing stream. It stops the physical microphone track and sends only generated Spanish audio through the synthetic track Rosetta receives. Edge still requires microphone permission so the extension can replace the requested audio stream. It does not create a new Windows microphone device; a separately installed virtual microphone driver is required for a named device to appear in Rosetta's input selector. If Rosetta does not expose an active supported microphone stream, the extension reports that instead of claiming delivery.

Accuracy safeguards: listen-and-repeat requires an exact lesson-provided transcript, caption, or phrase; read-and-speak uses the displayed Spanish; picture speaking requires visual evidence; question-and-answer requires the actual question. If the necessary evidence is unavailable, the assistant waits rather than inventing an answer. Rosetta's visible feedback is checked separately from audio delivery.

The local TTS model is Xenova MMS-TTS Spanish and is downloaded by the browser on first use. TTS model loading is separated from the lesson-reasoning model so a vision-model initialization failure does not block speech synthesis. Text-based speaking analysis has an explicit CPU/WASM fallback. A live test on the user's Rosetta course and Edge microphone configuration is still required; repository tests cannot prove Rosetta accepts the generated voice.

## Install / update

1. Download and extract the extension ZIP.
2. Open `edge://extensions`.
3. Remove the previous GermanKeiv AI version if it is still installed.
4. Turn on Developer mode.
5. Choose **Load unpacked** and select the extracted `extension` folder.
6. Open a Rosetta Stone speaking lesson, choose the speaking types in the extension popup, and start the assistant.

The extension is Manifest V3, uses no Python/Ollama/API key, and is limited to Rosetta Stone pages. The first model download requires internet access.

## Known limitations

- Listen-and-repeat cannot reliably reproduce an audio-only phrase unless Rosetta exposes its transcript/captions or exact phrase in the lesson page.
- Picture speaking requires the visual model to initialize and the current image to be visible.
- Synthetic-only audio routing depends on Rosetta using the standard browser `getUserMedia` audio path and on microphone permission being granted. The real microphone is not forwarded. A separate virtual audio driver is needed if you want a named 'GermanKeiv Coms' device in the Windows/Rosetta microphone dropdown.
- Audio delivered to the microphone is not proof of recognition. The assistant waits for Rosetta's visible feedback.
- The local TTS model has its own license and hosting terms; review these before redistribution.


### Screenshot permission
Version 1.8.2 requests the broad `<all_urls>` permission because Chromium's `captureVisibleTab` permission check was rejecting the temporary `activeTab` grant in some Rosetta lesson flows. The extension only sends screenshot requests for the active Rosetta Stone tab, and the background worker verifies the active tab URL before capture.
