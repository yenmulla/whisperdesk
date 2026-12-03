# WhisperDesk — Stealth AI Meeting & Interview Copilot for Windows

A floating, screen-share-stealth AI meeting & interview assistant for Windows, built with **Electron + React + TypeScript + Tailwind CSS** and powered by **Google Gemini**.

## Features

- **Stealth Floating Overlay:** Always-on-top translucent HUD using Windows `WDA_EXCLUDEFROMCAPTURE` (`setContentProtection`) + `setSkipTaskbar` to stay hidden from screen-sharing apps (Zoom, Teams, Google Meet, OBS), the Windows taskbar, and Alt+Tab. Includes a built-in **Verify Stealth** live preview in Settings.
- **Live System Audio + Mic Capture:** Uses Windows WASAPI loopback (`getDisplayMedia` + `audio: 'loopback'`) for call audio plus microphone capture, with silence detection so only spoken segments are transcribed.
- **Automatic Real-Time AI Answers:** **⚡ Auto** mode streams formatted Markdown answers automatically as speech is transcribed, plus one-click `Answer`, `Analyze Screen`, `Follow-up`, and `Recap` actions.
- **Built-In Full-Screen Recorder:** Record your entire screen + call & mic audio to `.webm` while keeping the overlay hidden in Stealth mode.
- **Custom Modes, Context & History:** Presets (`Interview`, `Meeting`, `Sales`, `Coding`, `Custom`), custom resume/agenda context, searchable session history, and Markdown (`.md`) export.

## Global Windows Hotkeys

| Shortcut | Action |
| :--- | :--- |
| `Ctrl + Shift + H` | Show / Hide overlay |
| `Ctrl + Shift + Space` | Instant AI answer from live transcript |
| `Ctrl + Shift + S` | Capture & analyze current screen |
| `Ctrl + Shift + M` | Start / Stop live audio listening |
| `Ctrl + Shift + X` | Toggle click-through (ghost mode) |

## Quick Start

```powershell
npm install
npm start
```

1. Paste your **Google Gemini API Key** (from Google AI Studio) in the welcome card or **Settings**.
2. Open **Notes** to pick a mode and paste your resume, job description, or meeting agenda.
3. Click **Listen Live** (or press `Ctrl + Shift + M`).

## Build Windows `.exe` Installer & Portable App

```powershell
npm run dist
```

Outputs `WhisperDesk Setup 1.0.0.exe` and `WhisperDesk 1.0.0.exe` in `release/`.
