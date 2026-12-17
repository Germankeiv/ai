# GermanKeiv AI

A Windows-first personal desktop assistant built in Python with local Ollama chat, editable memory, a restricted workspace, and optional screen vision.

## Implemented

- PySide6 desktop chat and optional Ctrl+Alt+Space hotkey.
- Local Ollama text chat with a stop-response control.
- Local memory manager: add, view, and forget notes.
- Restricted workspace manager: list and read supported files; create folders and new text/source files.
- **AI-directed read-only tools:** the local model can list folders and read supported text files inside the dedicated workspace when needed to answer a request.
- Tool calls are allowlisted, bounded, and limited to workspace listing and text reading; no shell or arbitrary program execution is exposed.
- Workspace path traversal protection and no-overwrite file creation.
- **Optional screen vision:** when the checkbox is enabled, one screenshot is captured when you send each message and attached to that request for a local Ollama vision model.
- Screenshot image resizing and in-memory encoding; screenshots are not written to disk.
- Automated tests for memory, workspace safety, and screenshot encoding.

## Not implemented yet

- Autonomous computer control, mouse/keyboard actions, and browser automation.
- AI-directed file creation or editing (the current AI tool interface is read-only).
- Mouse/keyboard control or browser automation.
- Speech recognition, wake word, or text-to-speech.
- Rosetta Stone mode.
- Packaged Windows installer.

Screen vision lets the model inspect and describe what is visible. It does not yet click, type, or control other applications.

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
- Turn the checkbox off to stop screen capture.
- Close private windows and hide sensitive information before enabling screen vision.
- The default vision model is `llava:7b`. If it is missing, Ollama will report the model-not-found error; download it using the command above.

## Memory and workspace

- Memory is stored locally in memory.json. Avoid saving passwords, tokens, payment details, or other sensitive information.
- Workspace tools operate only inside the configured workspace folder.
- The workspace writer creates new files only; it does not overwrite or delete.
- When you ask about a workspace file, the model may call its read-only tools to list folders or read supported text files. The visible Workspace files window remains available too. The AI cannot write or delete files through tool calls; use the Workspace window to create new folders or files yourself.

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

GitHub Actions runs the test suite. Tests validate local memory, workspace safety, read-only agent tools, and image encoding; they do not test a real Windows desktop capture, live Ollama response, or model-specific tool-call behavior.

## Website

https://germankeiv.github.io/ai/

The website download is the Python source ZIP, not a compiled Windows installer.
