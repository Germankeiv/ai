# GermanKeiv AI

A Windows-first personal desktop assistant built in Python, with local Ollama chat, a keyboard popup, editable local memory, and a restricted workspace.

## Current status

This is an actively developed foundation, not yet the complete autonomous assistant described in the project specification.

### Implemented

- PySide6 desktop chat interface with a dark navy, gold, and blue theme.
- Optional global hotkey: Ctrl+Alt+Space.
- Local Ollama chat; no paid cloud API key is required for this mode.
- Stop-response control.
- Local memory window: add, view, refresh, and forget saved notes.
- Saved memory context is included in new model requests.
- Restricted workspace window: list files, read supported text/source files, create folders, and create new text/source files.
- Workspace tools prevent path traversal and do not overwrite existing files.
- Basic tests for memory persistence, sensitive-text rejection, workspace reads/writes, no-overwrite behavior, and path traversal.
- GitHub Actions runs the safety-module tests on pushes and pull requests.

### Not implemented yet

- AI-directed tool calling or autonomous task planning.
- Mouse and keyboard control.
- Browser automation.
- Speech recognition, wake word, and text-to-speech.
- Rosetta Stone mode.
- Dedicated coding/research agents.
- Packaged Windows installer.

The assistant must not claim these unfinished features work.

## Requirements

- Windows 10 or 11.
- Python 3.11 or newer.
- Ollama for Windows: https://ollama.com/download
- A local model supported by your computer.

## Install

1. Install Python 3.11+ and enable **Add Python to PATH**.
2. Install and start Ollama.
3. Open a terminal in this folder and download a model, for example:

   ```powershell
   ollama pull qwen2.5:7b
   ```

   If that model is too large for your computer, use a smaller model and update the model value in config.json.
4. Double-click run.bat. The first launch creates a virtual environment and installs dependencies.
5. Use Ctrl+Alt+Space to bring the window forward.

The default Ollama endpoint is http://127.0.0.1:11434. Chat requests go to that local service.

## Screen vision and privacy

- Screen vision is **off by default**.
- Enable **Screen vision — capture one screenshot with each message** to use it.
- While enabled, one screenshot of the current virtual desktop is captured only when you send a message.
- The screenshot is resized, encoded in memory, and sent to the configured local Ollama vision model. It is not saved to disk or retained in chat history.
- Disable the checkbox to stop screen capture. Close private windows and hide sensitive information before enabling it.
- The app does not continuously record the screen. Screen vision lets the model inspect and describe the display; it does not yet click, type, or control other apps.

Download the default vision model once:

    ollama pull llava:7b

The default text model is qwen2.5:7b. If either model is too large for your computer, select a smaller compatible model and update config.json.

## Memory and workspace

- Use **Memory** in the app to add, view, and remove notes.
- Memory is stored locally in memory.json. Do not save passwords, tokens, payment details, or other sensitive information.
- Use **Workspace files** to list, read, create folders, and create new supported text/source files.
- Workspace paths are relative to the configured workspace folder.
- The workspace writer refuses to overwrite existing files and does not provide delete functionality.
- The app's current UI does not yet let the model invoke these tools automatically; the user operates them directly.

## Configuration

On first launch, config.json is created from config.example.json.

- ollama_url: local Ollama address.
- model: installed Ollama model name.
- hotkey: displayed hotkey. This build registers Ctrl+Alt+Space.
- workspace: folder used by workspace tools.
- memory_file: local JSON memory filename.
- request_timeout_seconds: local model request timeout.

## Safety model

- Purchases, payments, and money transfers are not implemented and must remain unavailable.
- Sending messages, publishing, installing software, changing system settings, and destructive file changes require explicit approval in the permission policy.
- The current workspace writer only creates new files; it cannot overwrite or delete.
- The app should run as a normal Windows user, not as administrator.
- Future screen, microphone, browser, and computer-control features must have visible controls and an emergency stop.

## Tests

Run the local tests with:

```powershell
python -m unittest discover -s tests -v
```

GitHub Actions runs the same test suite. These tests cover local memory, workspace safety, and screenshot image encoding. They do not validate a real Windows display capture or an Ollama vision response.

## Website

The download page is deployed with GitHub Pages:

https://germankeiv.github.io/ai/

The Download button provides the current Python source ZIP, not a compiled Windows installer.

## Troubleshooting

- **Cannot reach Ollama:** Start Ollama and check that its local service is running.
- **Model not found:** Run `ollama pull MODEL_NAME`, then use that exact name in config.json.
- **Hotkey unavailable:** Use the app window directly; some Windows environments restrict global keyboard hooks.
- **Slow responses:** Local model speed depends on CPU, memory, and GPU. Try a smaller model.
- **Memory won't save:** Check that the app folder is writable and that the note does not contain credentials or payment-card-like number strings.

## Development roadmap

1. Complete the local chat, memory, and workspace foundation.
2. Add visible task planning and permission prompts.
3. Add user-triggered screen capture and optional local vision analysis.
4. Add carefully scoped browser and computer-control tools with approval and emergency stop.
5. Add voice input/output with independent privacy controls.
6. Build the Rosetta Stone learning mode.
7. Add coding/research workflows, broader tests, and Windows packaging.
