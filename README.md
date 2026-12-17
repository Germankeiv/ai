# GermanKeiv AI

A Windows-first personal desktop assistant. The long-term goal is a hotkey-driven assistant that can chat, understand the screen, use approved computer tools, work with files, browse, speak, and support Spanish learning.

## Current build status

This is the beginning of the Python desktop application, not a finished autonomous agent.

Implemented in this first slice:
- PySide6 desktop chat window.
- Optional global hotkey: Ctrl+Alt+Space.
- Local Ollama chat connection; no paid API key is required for this mode.
- Central permission policy for future tools.
- Dedicated workspace path guard.
- Simple project download page (index.html).

Not implemented yet:
- Screen interpretation and screenshot controls.
- Mouse/keyboard task execution.
- Browser automation.
- Speech recognition and speech output.
- Rosetta Stone mode.
- Long-term memory UI.
- Coding and file-management agents.
- Packaged Windows installer.

## Requirements

- Windows 10 or 11.
- Python 3.11 or newer.
- Ollama for Windows: https://ollama.com/download
- A local model supported by your computer.

## Install

1. Install Python 3.11+ and enable Add Python to PATH.
2. Install and start Ollama.
3. Open a terminal in this folder and download a model, for example:

   ollama pull qwen2.5:7b

   If that model is too large for your computer, choose a smaller model in Ollama and change the model value in config.json.
4. Double-click run.bat. The first launch creates a virtual environment and installs dependencies.
5. Use Ctrl+Alt+Space to bring the window forward.

The app connects only to the local Ollama service at http://127.0.0.1:11434 by default. It does not send chat messages to a paid cloud API.

## Configuration

On first launch, config.json is created from config.example.json.

- ollama_url: local Ollama address.
- model: installed Ollama model name.
- hotkey: displayed hotkey setting. The first build currently registers Ctrl+Alt+Space.
- workspace: folder reserved for future controlled file tools.
- request_timeout_seconds: local model request timeout.

## Safety model

The intended assistant is capable, but it is not designed to run invisibly or with unrestricted administrator privileges.

- Purchases, payments, and money transfers are blocked.
- Sending messages, publishing, installing software, changing system settings, destructive file changes, and computer input require explicit approval in the permission policy.
- File tools must stay inside the dedicated workspace unless a separate approved workflow is designed.
- The application should run as a normal Windows user.
- Future computer-use tools must have visible activity, an emergency stop, and independent controls for screen, microphone, and input access.

The current build is chat-only. It does not yet control the mouse, keyboard, browser, or files. The interface does not pretend otherwise.

## Website

The root index.html is the simple project download page. Its Python ZIP button downloads the current main branch source archive. A Windows installer should replace or supplement that link after a release has been built and tested.

To publish the page with GitHub Pages, open Settings → Pages in the repository and set the Build and deployment source to **GitHub Actions**. The workflow in .github/workflows/pages.yml will then deploy the page. The first automatic setup attempt could not enable Pages from the workflow, so this one-time repository setting must be enabled manually. After that, the page will be available at:

https://germankeiv.github.io/ai/

## Tests\n\nRun the local safety-module tests with:\n\n    python -m unittest discover -s tests -v\n\nGitHub Actions runs the same tests on pushes and pull requests. These tests do not validate hardware-dependent voice, screen, or desktop automation features.\n\n## Troubleshooting

- Cannot reach Ollama: Start the Ollama app and check that its local service is running.
- Model not found: Run ollama pull MODEL_NAME, then ensure config.json uses that exact model name.
- Hotkey unavailable: Keep the app open and use its window directly. Some Windows environments restrict global keyboard hooks.
- Slow responses: Local model speed depends on your CPU, memory, and GPU. Try a smaller model.

## Development roadmap

1. Stable hotkey popup and local chat.
2. Visible task planner and approval queue.
3. Read-only screen capture and screen understanding.
4. Workspace-limited file tools.
5. Approved mouse/keyboard and browser tools.
6. Voice input/output and wake-word controls.
7. Rosetta Stone learning mode.
8. Memory controls, coding mode, tests, and Windows packaging.
