from __future__ import annotations
import json
import sys
import threading
from pathlib import Path
from PySide6.QtCore import QObject, QThread, Signal, Qt
from PySide6.QtGui import QFont
from PySide6.QtWidgets import QApplication, QHBoxLayout, QLabel, QLineEdit, QMainWindow, QPushButton, QScrollArea, QSizePolicy, QVBoxLayout, QWidget
from ai_engine import AIEngineCancelled, AIEngineError, OllamaClient
from permissions import PermissionPolicy

ROOT = Path(__file__).resolve().parent
CONFIG_PATH = ROOT / "config.json"
DEFAULT_CONFIG = {"ollama_url":"http://127.0.0.1:11434","model":"qwen2.5:7b","hotkey":"Ctrl+Alt+Space","workspace":"workspace","request_timeout_seconds":120}


def load_config() -> dict:
    config = DEFAULT_CONFIG.copy()
    if CONFIG_PATH.exists():
        try:
            config.update(json.loads(CONFIG_PATH.read_text(encoding="utf-8")))
        except (OSError, json.JSONDecodeError) as exc:
            raise RuntimeError(f"Could not read config.json: {exc}") from exc
    else:
        CONFIG_PATH.write_text(json.dumps(config, indent=2), encoding="utf-8")
    return config


class ChatWorker(QThread):
    finished_text = Signal(str)
    failed = Signal(str)
    cancelled = Signal()
    def __init__(self, client: OllamaClient, messages: list[dict[str,str]]):
        super().__init__()
        self.client, self.messages = client, messages
        self.cancel_event = threading.Event()
    def cancel(self):
        self.cancel_event.set()
    def run(self):
        try:
            self.finished_text.emit(self.client.chat(self.messages, self.cancel_event))
        except AIEngineCancelled:
            self.cancelled.emit()
        except AIEngineError as exc:
            self.failed.emit(str(exc))
        except Exception as exc:
            self.failed.emit(f"Unexpected error: {exc}")


class HotkeyBridge(QObject):
    activated = Signal()


class MainWindow(QMainWindow):
    def __init__(self, config: dict):
        super().__init__()
        self.config = config
        self.client = OllamaClient(config["ollama_url"], config["model"], int(config.get("request_timeout_seconds",120)))
        self.policy = PermissionPolicy(ROOT / config.get("workspace","workspace"))
        self.messages = [{"role":"system","content":"You are a helpful personal desktop assistant. Be clear and honest. You are currently chat-only: do not claim to have clicked, opened, changed, sent, installed, or deleted anything. Explain what you can and cannot do. Never request passwords or payment details."}]
        self.worker = None
        self.setWindowTitle("GermanKeiv AI")
        self.resize(760,620)
        self.setMinimumSize(520,420)
        self.setWindowFlags(self.windowFlags() | Qt.WindowStaysOnTopHint)
        self.build_ui()
        self.append_message("assistant","I'm ready. Connect me to your local Ollama model and tell me what you need.")

    def build_ui(self):
        self.setStyleSheet("""
        QMainWindow,QWidget{background:#0a1020;color:#edf2fb}
        QLabel#eyebrow{color:#e3b65c;font-size:10px;font-weight:700;letter-spacing:2px}
        QLabel#title{color:#f7f8fc;font-size:25px;font-weight:700}
        QLabel#subtle{color:#91a0ba;font-size:11px}
        QScrollArea{border:1px solid #25334d;border-radius:13px;background:#101a2d}
        QLabel#message{background:#17243a;border:1px solid #2a3b58;border-radius:12px;padding:12px;color:#eaf0fb}
        QLineEdit{background:#111c30;border:1px solid #31415e;border-radius:10px;padding:13px;color:#fff}
        QPushButton{background:#1b2a43;border:1px solid #354765;border-radius:10px;padding:11px 15px;color:#dce6f7;font-weight:600}
        QPushButton#send{background:#d9ad57;border:0;color:#17130a}
        QPushButton#stop{background:#492b36;border-color:#75404d;color:#ffdfe4}
        QPushButton:disabled{color:#68758b;background:#172033}
        """)
        root=QWidget(); layout=QVBoxLayout(root); layout.setContentsMargins(22,18,22,18); layout.setSpacing(12)
        eyebrow=QLabel("GERMANKEIV · PERSONAL AI"); eyebrow.setObjectName("eyebrow")
        title=QLabel("What can I help you with?"); title.setObjectName("title")
        subtitle=QLabel(f"Local model: {self.config['model']}  ·  Hotkey: {self.config.get('hotkey','Ctrl+Alt+Space')}"); subtitle.setObjectName("subtle")
        layout.addWidget(eyebrow); layout.addWidget(title); layout.addWidget(subtitle)
        self.scroll=QScrollArea(); self.scroll.setWidgetResizable(True)
        self.chat_body=QWidget(); self.chat_layout=QVBoxLayout(self.chat_body); self.chat_layout.setAlignment(Qt.AlignTop); self.chat_layout.setSpacing(10)
        self.scroll.setWidget(self.chat_body); layout.addWidget(self.scroll,1)
        status_row=QHBoxLayout()
        self.status=QLabel("● Local chat ready · Computer controls are not enabled in this build"); self.status.setObjectName("subtle")
        self.stop_button=QPushButton("Stop response"); self.stop_button.setObjectName("stop"); self.stop_button.clicked.connect(self.stop_response)
        status_row.addWidget(self.status,1); status_row.addWidget(self.stop_button); layout.addLayout(status_row)
        input_row=QHBoxLayout()
        self.entry=QLineEdit(); self.entry.setPlaceholderText("Ask your assistant…"); self.entry.returnPressed.connect(self.send_message)
        self.send_button=QPushButton("Send"); self.send_button.setObjectName("send"); self.send_button.clicked.connect(self.send_message)
        input_row.addWidget(self.entry,1); input_row.addWidget(self.send_button); layout.addLayout(input_row)
        self.setCentralWidget(root)

    def append_message(self, role: str, text: str):
        label=QLabel(("YOU" if role=="user" else "GERMANKEIV AI")+"\n"+text)
        label.setObjectName("message"); label.setWordWrap(True); label.setTextInteractionFlags(Qt.TextSelectableByMouse)
        label.setSizePolicy(QSizePolicy.Expanding,QSizePolicy.Minimum)
        self.chat_layout.addWidget(label)
        self.scroll.verticalScrollBar().setValue(self.scroll.verticalScrollBar().maximum())

    def send_message(self):
        text=self.entry.text().strip()
        if not text or (self.worker and self.worker.isRunning()): return
        self.entry.clear(); self.append_message("user",text); self.messages.append({"role":"user","content":text})
        self.send_button.setDisabled(True); self.stop_button.setDisabled(False); self.status.setText("● Thinking with your local model…")
        self.worker=ChatWorker(self.client,self.messages.copy())
        self.worker.finished_text.connect(self.on_response); self.worker.failed.connect(self.on_error)
        self.worker.cancelled.connect(self.on_cancelled); self.worker.finished.connect(self.on_worker_finished)
        self.worker.start()

    def on_response(self,text:str):
        self.messages.append({"role":"assistant","content":text}); self.append_message("assistant",text)
        self.status.setText("● Ready · Local model"); self.entry.setFocus()

    def on_error(self,message:str):
        self.append_message("assistant",message); self.status.setText("● Model connection needs attention")

    def on_cancelled(self):
        self.append_message("assistant","Response stopped."); self.status.setText("● Response stopped")

    def on_worker_finished(self):
        self.send_button.setDisabled(False)
        self.stop_button.setDisabled(True)

    def stop_response(self):
        if self.worker and self.worker.isRunning():
            self.stop_button.setDisabled(True)
            self.status.setText("● Stopping response…")
            self.worker.cancel()
        else:
            self.status.setText("● Ready · no active response")

    def show_popup(self):
        self.show(); self.raise_(); self.activateWindow(); self.entry.setFocus()


def main():
    try: config=load_config()
    except RuntimeError as exc:
        print(exc); return 1
    app=QApplication(sys.argv); app.setApplicationName("GermanKeiv AI"); app.setFont(QFont("Segoe UI",10))
    window=MainWindow(config); window.show_popup()
    try:
        from pynput import keyboard
        bridge=HotkeyBridge(); bridge.activated.connect(window.show_popup)
        listener=keyboard.GlobalHotKeys({"<ctrl>+<alt>+<space>":bridge.activated.emit})
        listener.start(); app.aboutToQuit.connect(listener.stop)
        window._hotkey_bridge=bridge; window._hotkey_listener=listener
    except Exception as exc:
        window.status.setText(f"● App ready · Global hotkey unavailable: {exc}")
    return app.exec()


if __name__=="__main__":
    raise SystemExit(main())
