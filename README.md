# GermanKeiv AI

A Windows-first personal desktop assistant built in Python with local Ollama chat, editable memory, a restricted workspace, and optional screen vision.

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
- **Screen-based click suggestions:** enter a goal and choose “Suggest a click from screen”; the local vision model inspects one screenshot and can display one coordinate-bounded click proposal with a screenshot preview. This is review-only and never clicks or moves the mouse.
- Screenshot image resizing and in-memory encoding; screenshots are not written to disk.
- Automated tests for memory, workspace safety, and screenshot encoding.

## Not implemented yet

- Autonomous computer control, mouse/keyboard actions, and browser automation.
- AI-directed editing, overwriting, or deleting existing files.
- Mouse/keyboard control or browser automation.
- Speech recognition, wake word, or text-to-speech.
- Rosetta Stone mode.
- Packaged Windows installer.

Screen vision lets the model inspect and describe what is visible. The “Suggest a click from screen” control captures one screenshot for the local vision model, asks it to identify one target matching the text in the message box, validates the returned coordinates against the resized screenshot, and displays a preview. Model suggestions can be inaccurate; inspect the screenshot and target yourself. This feature is proposal-only: it cannot click, type, or control other applications. Coordinates are relative to the screenshot preview and are not guaranteed to match a live desktop position.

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
4. Double-click run.bat. It creates the virtual environment if needed and installs/updates the required packages.
5. Use Ctrl+Alt+Space to bring up the assistant.

## Screen vision and privacy

- Screen vision is **off by default**.
- Enable **Screen vision — capture one screenshot with each message** when you want the assistant to inspect your current display.
- It captures once when you press Send; it does not continuously record the screen.
- The screenshot is resized, kept in memory, and sent to your configured local Ollama vision model. It is not saved to disk or retained in the chat history.
- The separate click-suggestion control also takes one screenshot only when you press its button. It requires a goal in the message box and shows a review dialog; it never performs the proposed click.
- Turn the checkbox off to stop screen capture.
- Close private windows and hide sensitive information before enabling screen vision.
- The default vision model is `llava:7b`. If it is missing, Ollama will report the model-not-found error; download it using the command above.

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

## Safety

Purchases, payments, and money transfers are not implemented. The current screen feature only reads one screenshot per sent message when explicitly enabled. It does not yet control the mouse, keyboard, browser, or other apps. Future computer-control features must have visible activity, explicit approval, and an emergency stop. Run as a normal Windows user, not administrator.

## Tests

Run:

```powershell
python -m unittest discover -s tests -v
```

GitHub Actions runs the test suite. Tests validate local memory, workspace path safety, approval-gated new-file creation, tool-call orchestration, screenshot encoding, and desktop click-proposal validation; they do not test a real Windows desktop capture, live Ollama response, screen-coordinate accuracy, or the native Windows approval dialog.

## Website

https://germankeiv.github.io/ai/

The website download is the Python source ZIP, not a compiled Windows installer.
