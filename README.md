# GermanKeiv AI

A Windows-first personal desktop assistant built in Python with local Ollama chat, editable memory, a restricted workspace, and optional screen vision.

## Browser extension (Edge and Chrome)

A no-Python, no-Ollama Rosetta Stone extension is available in `extension/`.

1. Download and extract the repository ZIP.
2. In Edge, open `edge://extensions`; in Chrome, open `chrome://extensions`.
3. Turn on **Developer mode**, choose **Load unpacked**, and select the extracted `extension` folder.
4. Open a Rosetta Stone lesson. Click the GermanKeiv AI extension icon and select **Start automatic practice**.

The extension popup lets you choose 1–18 course activities (for example, Core Lesson 1 followed by Grammar 1), or continuous practice. It counts activity completion screens and attempts to advance with a visible Next/Continue control. The first run downloads Transformers.js and the Qwen3.5-0.8B ONNX visual model from public hosting. The model is cached by the browser and requires an internet connection for its first download. The extension is restricted to Rosetta Stone pages and attempts browser-local inference using WebGPU, with a text-only fallback. It does not require Python, Ollama, or an API key.

Version 1.6.9 improves speaking-task classification and blocks unsupported listen-and-repeat guesses when Rosetta exposes no transcript; Version 1.6.8 adds a browser-local Spanish text-to-speech model for speaking activities, automatically activates a clearly identified microphone/start-recording control, and mixes generated speech into Rosetta's microphone stream when the page uses the standard browser microphone API. It preserves the real microphone and does not bypass browser permission prompts. If direct routing is unavailable, it falls back to speaker playback. The Spanish voice model is downloaded once and cached. Version 1.6.6 adds recovery from visual-model runtime failures; 1.6.5 adds independent visible-text verification for lesson scores. The extension also supports picture/text choice, writing fields, native dropdowns, sequential word-tile and matching selections, keyboard-driven controls, DOM drag-and-drop, and screenshot-coordinate clicks/drags (including drags within a single canvas). For listening exercises, it can read native audio/video caption tracks and visible transcript/caption regions exposed by the lesson page. Screenshot capture is restricted to the active Rosetta Stone tab and is discarded if the user switches tabs. It cannot transcribe raw audio or directly hear computer playback, and it does not perform microphone recognition. Speaking answers use local Spanish TTS and attempt direct microphone-stream mixing, with browser speech and speaker playback fallbacks. Custom canvas/gesture exercises may still reject simulated input, and inaccessible frames cannot be inspected. It includes continuous practice, visible feedback checks, a 90% completion target, a progress bar, and a live status line. Automated extension tests pass, but they do not replace a live Rosetta account test. Review `extension/README.md` for exact behavior and limitations.

## Implemented

- PySide6 desktop chat and optional Ctrl+Alt+Space hotkey.
- Local Ollama text chat with a stop-response control.
- Local memory manager: add, view, and forget notes.
- Restricted workspace manager: list and read supported files; create folders and new text/source files.
- **AI-directed workspace tools:** the local model can list folders and read supported text files when needed.
- **Approval-gated file creation:** the model can propose a brand-new text/source file. The app shows the exact destination and full contents in a confirmation dialog; nothing is written until you approve.
- Existing files cannot be overwritten, destinations must already exist, and proposed files are limited to 100 KB. No shell or arbitrary program execution is exposed.
- Workspace path traversal protection and no-overwrite file creation.
- **Optional screen vision:** when the checkbox is enabled, one screenshot is captured when you send each message and attached to that request for a local Ollama vision model.
- **Screen-based click suggestions:** enter a goal and choose “Suggest a click from screen”; the local vision model inspects one screenshot and can display one coordinate-bounded click proposal with a screenshot preview.
- **Controlled Edge browser workflows:** launch a separate visible Edge profile, ask the local model to plan one next action at a time, and approve the exact target and text before it clicks a visible link/non-submit button, types into a normal text/search field or textarea, or presses Enter in a verified search field. After each action, the page is re-inspected and you must separately choose whether to continue. Workflows stop after eight approved actions.
- Browser actions re-inspect the page before execution and reject stale targets, form-submit controls, credential-related fields/text, purchase/payment controls, destructive/account-security actions, and restricted or age-sensitive content. No webpage JavaScript is run from model output.
- Screenshot image resizing and in-memory encoding; screenshots are not written to disk.
- Automated tests for memory, workspace safety, and screenshot encoding.

## Not implemented yet

- General Windows-wide mouse/keyboard automation outside the controlled browser.
- Unattended browser automation. Workflows are deliberately interactive: every action requires a fresh approval and an explicit decision to continue.
- AI-directed editing, overwriting, or deleting existing files.
- Speech recognition, wake word, or text-to-speech.
- Packaged Windows installer.

Screen vision lets the model inspect and describe what is visible. The “Suggest a click from screen” control captures one screenshot and displays a proposal only. Separately, controlled Edge browser actions can click or type after an explicit approval dialog. The Edge integration uses a dedicated profile in edge_profile/ and an automatically selected localhost-only debugging port; it does not attach to your everyday Edge profile. Use “Open controlled Edge”, navigate to the desired page in that window, type a task into the assistant's message box, and select “Browser task”. Review the target and exact text, then approve or cancel. After each approved action, choose whether the assistant should inspect the page again and propose the next step. Every step needs a separate approval; the workflow stops after eight actions. Do not use this profile for private browsing or credentials.

## Requirements and setup

- Windows 10 or 11.
- Python 3.11 or newer.
- Ollama for Windows: https://ollama.com/download

1. Install Python and enable **Add Python to PATH**.
2. Install and start Ollama.
3. Download a text model and a vision model:

   ```powershell
   ollama pull qwen2.5:7b
   ollama pull llava:7b
   ```

   If either is too large for your computer, choose smaller compatible models and update config.json.
4. Double-click run.bat. It creates the virtual environment if needed and installs/updates the required packages, including Playwright's Python library. Microsoft Edge must be installed; no separate browser download is needed.
5. On Windows, the app creates a GermanKeiv AI shortcut in the Start Menu and uses the custom GK icon. To add it to the taskbar, open Start, search for “GermanKeiv AI”, right-click the app, and choose “Pin to taskbar” (the app does not silently change taskbar pins).
6. Use Ctrl+Alt+Space to bring up the assistant. Select “Open controlled Edge” to launch its separate browser profile.

## Screen vision and privacy

- Screen vision is **off by default**.
- Enable **Screen vision — capture one screenshot with each message** when you want the assistant to inspect your current display.
- It captures once when you press Send; it does not continuously record the screen.
- The screenshot is resized, kept in memory, and sent to your configured local Ollama vision model. It is not saved to disk or retained in the chat history.
- The separate click-suggestion control also takes one screenshot only when you press its button. It requires a goal in the message box and shows a review dialog; it never performs the proposed click.
- Turn the checkbox off to stop screen capture.
- Close private windows and hide sensitive information before enabling screen vision.
- The default vision model is `llava:7b`. If it is missing, Ollama will report the model-not-found error; download it using the command above.
- Browser actions inspect visible interactive labels only; form values and link query strings are not sent to the local model.
- Browser actions are one at a time and require a fresh approval dialog. The app does not submit ordinary forms, enter credential-related data, or handle purchases/payments or restricted age-sensitive content; the only submission-like action is an approved Enter key on a verified search field.

## Memory and workspace

- Memory is stored locally in memory.json. Avoid saving passwords, tokens, payment details, or other sensitive information.
- Workspace tools operate only inside the configured workspace folder.
- The workspace writer creates new files only; it does not overwrite or delete.
- When you ask about workspace files, the model can list folders and read supported text files. It can also propose creating a new file. Before any file is created, a dialog shows the exact path and full contents; approve or deny it. It cannot overwrite or delete files, and it cannot create missing parent folders.

## Configuration

On first launch, config.json is created from config.example.json.

- `ollama_url`: local Ollama address.
- `model`: installed text model.
- `vision_model`: installed vision model.
- `hotkey`: currently Ctrl+Alt+Space.
- `workspace`: workspace folder.
- `memory_file`: local memory filename.
- `request_timeout_seconds`: Ollama request timeout.
- `screenshot_max_dimension`: maximum screenshot width or height.
- `browser_debugging_port`: set to `0` to let Edge select an available localhost-only debugging port (recommended).

## Safety

Purchases, payments, and money transfers are blocked. Browser control is limited to a separate visible Edge profile, one approved click or text-entry action at a time, and ordinary visible page controls. It does not submit forms, enter credentials, or control your normal Edge profile. General desktop mouse/keyboard control is not implemented. Keep the controlled browser free of private information, close it when finished, and run the app as a normal Windows user, not administrator.

## Tests

Run:

```powershell
python -m unittest discover -s tests -v
```

GitHub Actions runs the test suite. Tests validate local memory, workspace path safety, approval-gated new-file creation, tool-call orchestration, screenshot encoding, desktop click-proposal validation, and browser action policy checks. They do not test a live Edge session, live Ollama response, screen-coordinate accuracy, or native Windows approval dialogs.

## Website

https://germankeiv.github.io/ai/

The website offers the Python source ZIP and a separate official Ollama for Windows download link. Ollama is not bundled. The desktop app creates a Start Menu shortcut; users can pin it to the taskbar through Windows Start.


## Browser version (new)

You can use GermanKeiv AI in Microsoft Edge instead of the PySide6 desktop window. This is a **local browser app**, not a public cloud chatbot: the page is served only from your own computer at `http://127.0.0.1:8765`, and the Python service connects to your local Ollama installation.

1. Install Python 3.11+ and Ollama if you have not already.
2. Download the repository ZIP and extract it.
3. Double-click `start_web.bat`. It creates a virtual environment, installs requirements, opens Edge, and starts the local service.
4. Keep the command window open while using the browser tab. Close it to stop the local service.
5. If the model is missing, select **Install / download model** in the browser. The download starts only after you click it.

The browser interface currently includes local Ollama chat, mode selection, browser speech input/output (where supported by Edge), optional one-time screen capture, local memory management, and restricted workspace file reading/creation. The service binds to localhost only. Screen capture is off by default. New workspace files require confirmation and existing files cannot be overwritten.

**Important capability boundary:** a website cannot silently control Windows, inspect other applications, or access arbitrary files. The browser UI therefore uses a local Python service for explicitly enabled capabilities. The current browser build is not yet feature-complete against the entire project specification: continuous wake-word listening, full Windows mouse/keyboard control, integrated multi-step browser-agent approvals, full Rosetta Stone exercise integration, unrestricted file operations, and the complete coding/research automation pipeline remain future work. Do not treat the mode buttons as proof those unfinished capabilities exist.
