# WhisperDesk — Invisible AI Interview Copilot & Meeting Assistant (Windows & macOS)

A fast, screen-share-stealth AI interview copilot and meeting assistant for **Windows** and **macOS**, built with **Electron + React + TypeScript + Tailwind CSS** and powered by **Google Gemini**.

🌐 **Website:** [https://whisperdesk.site](https://whisperdesk.site)

---

## Download (v1.1.5)

| Platform | Installer | Notes |
| :--- | :--- | :--- |
| **Windows 10 / 11 (64-bit)** | [WhisperDesk.Setup.1.1.5.exe](https://github.com/yenmulla/whisperdesk/releases/download/v1.1.5/WhisperDesk.Setup.1.1.5.exe) | Recommended installer |
| **Windows Portable (64-bit)** | [WhisperDesk.1.1.5.exe](https://github.com/yenmulla/whisperdesk/releases/download/v1.1.5/WhisperDesk.1.1.5.exe) | Run directly without installing |
| **macOS (Apple Silicon M1–M4)** | [WhisperDesk-1.1.5-arm64.dmg](https://github.com/yenmulla/whisperdesk/releases/download/v1.1.5/WhisperDesk-1.1.5-arm64.dmg) | macOS 13+ |
| **macOS (Intel)** | [WhisperDesk-1.1.5-x64.dmg](https://github.com/yenmulla/whisperdesk/releases/download/v1.1.5/WhisperDesk-1.1.5-x64.dmg) | macOS 13+ |

> **macOS First-Launch Note:** Since the `.dmg` is currently unsigned, on first launch go to **System Settings → Privacy & Security → Open Anyway** (or run `xattr -cr /Applications/WhisperDesk.app`), then grant **Microphone** and **Screen & System Audio Recording** permissions when prompted.

---

## Features

- **Stealth Floating Overlay (Windows & macOS):** Always-on-top translucent HUD using native display capture exclusion (`WDA_EXCLUDEFROMCAPTURE` on Windows, `NSWindowSharingNone` on macOS) to stay hidden from Zoom, Microsoft Teams, Google Meet, Webex, and OBS — plus hidden from the Windows taskbar / Alt+Tab and macOS Dock / Mission Control. Includes a built-in **Verify Stealth** live preview in Settings.
- **Start-to-End Question Detection:** Captures live call audio (Windows WASAPI loopback / macOS ScreenCaptureKit & CoreAudio Process Tap) and your microphone with real-time Voice Activity Detection so it waits until the interviewer finishes asking before streaming crisp, speakable answers.
- **Instant Coding & Screen Vision:** Capture and analyze coding challenges, LeetCode/HackerRank/CoderPad problems, system design diagrams, or slides in under a second (`Ctrl+Shift+S` / `Cmd+Shift+S`).
- **Built-In Stealth Screen Recorder:** Record your full screen and call/mic audio locally as `.webm` video while WhisperDesk stays invisible in the recording.
- **Modes, Context, Themes & Export:** Dedicated `Interview`, `Coding`, `Meeting`, `Sales`, and `Custom` presets, custom resume/agenda context, White & Black / Black & White monochrome themes, searchable session history, and Markdown (`.md`) export.
- **Free Daily Access:** Includes **5 free minutes every day** out of the box, with optional unlimited plans.

---

## Global Hotkeys

| Windows | macOS | Action |
| :--- | :--- | :--- |
| `Ctrl + Shift + H` | `Cmd + Shift + H` | Show / Hide overlay |
| `Ctrl + Shift + Space` | `Cmd + Shift + Space` | Instant AI answer from live transcript |
| `Ctrl + Shift + S` | `Cmd + Shift + S` | Capture & analyze current screen |
| `Ctrl + Shift + M` | `Cmd + Shift + M` | Start / Stop live audio listening |
| `Ctrl + Shift + X` | `Cmd + Shift + X` | Toggle click-through (ghost mode) |

---

## Local Development

```bash
npm install
npm run dev
```

Run typechecking and production build:

```bash
npm run typecheck
npm run build
```

## Building & Releasing

- **Windows (`.exe` Installer & Portable):**
  ```bash
  npm run dist
  ```
- **macOS (`.dmg` Apple Silicon & Intel — run on macOS or via GitHub Actions):**
  ```bash
  npm run dist:mac
  ```
- **Automated Cross-Platform Release (Windows + macOS):**
  Push a version tag (e.g. `git tag v1.1.6 && git push origin v1.1.6`) to trigger `.github/workflows/release.yml`, which builds both Windows `.exe` and macOS `.dmg` installers in parallel and attaches them to the GitHub Release.
