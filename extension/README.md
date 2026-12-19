# GermanKeiv AI — Edge / Chrome extension

## Version 1.7.2

Expanded lesson reading for speaking exercises: the extension now collects rendered lesson text, accessibility labels, lesson prompt/phrase metadata exposed in the DOM, and open shadow-root text. The model searches this evidence for the exact expected phrase before deciding whether it can speak. Audio-only prompts with no phrase exposed by the page still cannot be solved by guessing.

Fixes extension downloads by publishing a dedicated extension-only ZIP at the Pages download page. The archive contains the required `extension/manifest.json` at its root-level extension folder, rather than making users search through the full Python project archive. Improves the Rosetta speech bridge by installing the microphone wrapper with an explicit property definition and refusing to claim speech was delivered when Rosetta has not opened a usable microphone stream. Spanish speech is generated locally and sent into the active Rosetta microphone stream; the extension no longer treats speaker playback as successful microphone input.

## Version 1.6.9

Speaking prompts are now classified as listen-and-repeat, written translation, picture naming, or question-and-answer. The assistant refuses to invent a phrase for listen-and-repeat tasks when no lesson caption/transcript or explicitly displayed phrase is available; it waits for usable evidence instead. This addresses a key source of incorrect answers: generating a plausible Spanish phrase without access to the exact audio prompt.

## Version 1.6.8

Adds a main-world microphone mixer for Rosetta pages. When Rosetta requests microphone access through the standard browser getUserMedia API, the extension preserves the real microphone input and mixes the locally generated Spanish speech into the audio stream Rosetta receives. It does not grant microphone permission or bypass the browser permission prompt. If the page uses an unsupported capture path, has no active microphone stream, or audio mixing cannot start, the assistant falls back to computer-speaker playback. Visible Rosetta feedback is still required to confirm acceptance; this path has not yet been validated against the user's live course.

## Version 1.6.7

Improves Spanish speaking activities with a browser-local Spanish text-to-speech model (Xenova MMS-TTS Spanish), automatically activates a clearly identified microphone/start-recording control, and waits for Rosetta's visible feedback before claiming anything was accepted. Browser-native Spanish speech remains a fallback if local voice generation or playback fails. The voice model is downloaded on first use and cached by the browser. Its published model license is CC-BY-NC-4.0; this is intended for personal, non-commercial use.

Speech is generated locally and injected into the audio stream Rosetta receives when Rosetta uses the standard browser microphone API and microphone permission is granted. If Rosetta uses a different capture path, the assistant reports that it could not send audio rather than claiming success. A live Rosetta speaking-lesson test is still required to validate recognition on the user's account/device.

## Version 1.6.6

Adds runtime recovery: if visual inference fails while a lesson is running, the assistant attempts to load and use the text-only backup instead of immediately pausing. The popup also handles an unavailable active-tab result without destructuring an undefined value.

## Version 1.6.5

Hardens score verification: the model can only report a percentage that is independently present in visible lesson text, reducing invented or misread scores from triggering a lesson restart or completion.

## Version 1.6.4

Hardens screenshot privacy: the background worker verifies the active tab is the same Rosetta Stone lesson before and after capture, discards screenshots if the user switches tabs, and prevents concurrent requests from separate Rosetta tabs from sharing one screenshot. The Rosetta URL matcher is shared and regression-tested.

## Version 1.6.3

Fixes same-surface canvas drag-and-drop: a drag can now begin and end at two distinct points on one canvas, while same-element DOM drags remain rejected. Adds regression tests for this distinction.

## Version 1.6.2

Improves listening exercise support by extracting active native audio/video text-track captions and visible live caption/subtitle regions from the lesson page. The model is instructed to use these lesson-provided transcripts and to wait rather than invent speech when no transcript or caption is available. This does not transcribe raw audio by itself.

## Version 1.6.1

Adds screenshot-coordinate clicks and drags for canvas/custom visual exercises when the model can clearly identify the target points in the visible 448×448 lesson screenshot. Coordinates are bounded and review mode asks before these actions.

## Version 1.6.0

Adds a broader exercise-action layer: picture and text choice, ordinary writing fields, native dropdowns, sequential word-tile/sentence-building selections, matching by successive selections, keyboard-driven controls, and a generic drag-and-drop action using the current visible source and destination controls. The model receives each visible control's state and screen bounds, and drag actions require two distinct current-snapshot control indexes. Adds a shared action-guard module and automated Node tests for safe keyboard keys, exact dropdown matching, and drag-index validation.

This is broader exercise coverage, not a guarantee that every Rosetta Stone activity works. Custom canvas interactions, inaccessible/cross-origin lesson frames, audio-only listening without captions/transcripts, and microphone recognition remain limitations. Synthetic browser drag events can be rejected by some lesson implementations; when the page does not visibly update, the assistant must not claim the move succeeded.

## Version 1.5.2

Fixes Chromium screenshot-capture quota errors by serializing screenshot requests in the service worker, enforcing a minimum interval between captures, retrying quota responses once after a cooldown, and adding a content-script cooldown. When visual capture is temporarily unavailable, the assistant can continue analyzing visible lesson text instead of repeatedly requesting screenshots.

## Version 1.5.1

Adds visible download/loading progress for the Qwen3.5 processor and visual model, including percentage and downloaded-byte totals when the hosting library provides them. The status now identifies which loading stage is active instead of leaving the lesson panel on a generic loading message.

## Version 1.5.0

Adds local visual understanding using Qwen3.5-0.8B-ONNX and Transformers.js 4.3.0. When started from the Edge/Chrome extension popup on the active Rosetta Stone tab, the extension captures the visible tab screenshot and passes it directly to the model running in the browser, alongside extracted page text, visible controls, and image accessibility descriptions. The screenshot is processed locally and is not sent to a model API. The model uses proper system/user chat messages and a multimodal processor. If the visual model cannot initialize, GermanKeiv AI falls back to the existing Qwen2.5 1.5B text model. The first visual-model download is separate from the previous model cache.

Also prevents duplicate assistants from being created in embedded frames, extends the initial model-response timeout to allow for first-time downloads, and fixes the below-90% lesson-restart action so it can select a visible restart control.

## Version 1.4.4

On the first popup open after upgrading, migrates existing installations to continuous practice mode once. Any activity limit the user selects afterward is preserved.

## Version 1.4.3

Fixes the live settings listener so the default unlimited/continuous session remains unlimited after the popup starts the assistant.

## Version 1.4.2

Fixes the model runtime URL to the actual `web/model.html` location published by GitHub Pages. The Pages workflow now redeploys when files under `web/` change, so model-runtime updates are not left unpublished.

## Version 1.4.1

Improves model/runtime status reporting and JSON response parsing, fixes retry/restart control matching, and adds continuous practice mode (the default) so the assistant keeps working until the user pauses or stops it. Wrong answers are retried only when Rosetta visibly marks them incorrect. A visible final activity score below 90% triggers a visible lesson restart; 90% or higher qualifies for completion. If the page or a control is unclear, the assistant keeps checking instead of guessing. Pause and Stop remain available to the user.

## Version 1.4.0

Adds feedback-aware retries: explicit incorrect-answer feedback triggers a visible Retry/Try Again control, and a visible final activity score below 90% triggers a lesson restart when a safe restart control is available. Activities are counted complete only when an explicit visible score of at least 90% is detected. When feedback or controls are unclear, the assistant keeps checking rather than guessing. The user-controlled Stop/Pause controls remain available.

## Version 1.3.2

This release makes storage updates best-effort and catches failures caused by an extension context being invalidated during an Edge reload or update. If the extension is reloaded, refresh the Rosetta Stone tab so it receives the new content script.

This is a Manifest V3 extension for Microsoft Edge and Google Chrome. It is limited to Rosetta Stone pages and does not need Python, Ollama, or an API key.

## Install (unpacked)

1. Download the extension-only ZIP from the project download page and extract it. The extracted folder contains an `extension` folder with `manifest.json` inside.
2. Open `edge://extensions` in Edge or `chrome://extensions` in Chrome.
3. Turn on **Developer mode**.
4. Choose **Load unpacked** and select the repository's `extension` folder.
5. Open a Rosetta Stone lesson, choose **Keep going until I stop it** (the default) or set a 1–18 activity limit, then click **Start automatic practice**. The counter is for course activities such as Core Lesson 1 and Grammar 1, not individual questions. After a clearly detected activity-completion screen, the extension attempts to choose the visible Next/Continue control. In continuous mode it keeps going until you pause or stop it. A small panel also appears on the lesson page.

## First model download

The first start loads Transformers.js 4.3.0 and the Qwen3.5-0.8B-ONNX visual model from public model hosting. The browser caches model assets for later use and an internet connection is required for the first download. The visual model uses WebGPU. If it cannot initialize, the extension falls back to the previously used Qwen2.5 1.5B text model, trying WebGPU and then WASM. The fallback is text-only.

## Current limitations

- The lesson scanner checks semantic controls, text fields, native dropdowns, common tile/list/grid roles, draggable elements, open shadow roots, and same-origin embedded lesson frames. It captures the active tab's visible screenshot for the local vision model, plus accessible descriptions for visible images. The model can click choices/tiles, fill ordinary writing fields, select native dropdown options, issue a small allowlisted set of keyboard keys, and attempt a drag from one identified visible control to another. Word-bank and matching tasks are handled as sequential actions with a fresh inspection after each selection. Start the assistant from the extension popup while the Rosetta lesson tab is active to grant screenshot permission.
- Multi-activity sessions count a course activity only when the model identifies a clear completion screen. If a safe Next/Continue control cannot be identified, the assistant pauses rather than guessing. This flow has passed syntax checks but still needs testing against the user's live Rosetta course.
- The model may misunderstand a question. The visual model can inspect the captured screen but cannot hear the lesson's audio. For listening questions it needs visible text/transcripts or other page-provided evidence; otherwise it should wait rather than guess. This release does not perform microphone recognition or transcribe audio-only prompts. It pauses below its confidence threshold and never claims a lesson is complete unless it identifies a completion state.
- Drag-and-drop uses synthetic DOM pointer/mouse/drag events. Some sites reject synthetic events or require a custom canvas/gesture engine; those exercises may remain unsupported. Matching grids and tile tasks are attempted through successive visible selections rather than a guaranteed universal solver.
- Browser speech synthesis speaks Spanish through the computer's audio output at the browser API maximum volume setting (1.0). This does not change Windows master volume or guarantee microphone loopback. Rosetta Stone's microphone may not hear that output on every device; operating-system audio routing/headset setup may be needed. This extension does not bypass microphone permissions.
- Model/runtime downloads come from third-party public hosting. Review their terms and model license before redistribution. The extension source itself does not bundle the model.
- The extension does not interact with account settings, payment pages, or unrelated websites.

## Version 1.3.1

This release adds live, specific descriptions of what the assistant sees and intends to do. The popup version is read directly from the extension manifest, so the displayed version always matches the installed extension version.

## Version 1.3.0

The popup displays a progress bar for completed course activities (one task per completed activity, such as Core Lesson 1 or Grammar 1) and a live status line that describes what the assistant sees and the specific action it is attempting (for example, the visible question and answer choices, the answer it is selecting, or the Spanish phrase it is speaking). The lesson-page panel also shows a short observation and plan. Speech utterances use browser playback volume 1.0. The upgraded 1.5B model is more capable but needs more memory and a larger first download.

## Files

- `manifest.json`: extension permissions and Rosetta-only content script scope.
- `popup.*`: Start/Stop and practice preferences.
- `content.js`: visible lesson inspection, screenshot request, conservative action validation, and Spanish speech.
- `background.js`: captures the active tab after the user starts the extension.
- `../web/model.html`: browser-side multimodal AI runtime and model loader.
