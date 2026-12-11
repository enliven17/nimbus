<p align="center">
  <img src="brand/banner-readme.png" alt="Nimbus, an Android home screen with an AI agent built in" width="100%">
</p>

<p align="center">
  <b>An Android home screen with an AI agent built in.</b><br>
  Widgets, apps and an agent that can use the phone, running on the phone itself with the AI account you already pay for.
</p>

<p align="center">
  <img src="brand/demo.webp" alt="Nimbus home screen, app drawer and agent chat" width="100%">
</p>

## Download

Get the APK from the [latest release](https://github.com/enliven17/nimbus/releases/latest). Android 10 or newer.

## What it does

| | |
|---|---|
| **An agent on the home screen** | A prompt bar under a marbled WebGL orb. Requests go to Claude Code, Codex or Hermes Agent running on the phone, or to Qwen2.5 1.5B on the device through llama.cpp. |
| **Tools for the whole phone** | A local MCP server opens apps, sets alarms, reads the calendar and contacts, sends WhatsApp, SMS and Telegram messages, places calls, controls music and reads notifications. |
| **Screen control** | Through accessibility the agent can read the screen, tap, type and scroll in any app, for the jobs no tool covers. |
| **Confirmation first** | Messages, calls and risky taps wait on a card that shows exactly what will happen. The card can float over other apps. |
| **Background agents** | Agents with a job and a schedule run on your provider, remember their earlier reports and skip a run when the battery is low. |
| **Living backgrounds** | ASCII creatures, gradients and solid colours that react to touch and to the music that is playing. Twenty themes. |
| **Hey Nimbus** | An offline wake word with Vosk, and Nimbus can take the phone's assistant role. |
| **A terminal inside** | The Linux guest is one tap away, with Claude Code ready in the shell. |

## Screens

<table>
  <tr>
    <td><img src="docs/screens/home.png" alt="Home screen"></td>
    <td><img src="docs/screens/apps.png" alt="App drawer"></td>
    <td><img src="docs/screens/chat.png" alt="Agent chat"></td>
    <td><img src="docs/screens/confirm.png" alt="Confirmation card"></td>
  </tr>
  <tr>
    <td align="center">Home</td><td align="center">Drawer</td><td align="center">Agent at work</td><td align="center">Confirm before sending</td>
  </tr>
  <tr>
    <td><img src="docs/screens/agents.png" alt="Background agents"></td>
    <td><img src="docs/screens/agent-editor.png" alt="Agent editor"></td>
    <td><img src="docs/screens/home-dark.png" alt="Midnight theme"></td>
    <td><img src="docs/screens/terminal.png" alt="Terminal"></td>
  </tr>
  <tr>
    <td align="center">Background agents</td><td align="center">Agent editor</td><td align="center">Themes</td><td align="center">Linux terminal</td>
  </tr>
</table>

## How it works

```
 ┌──────────────── Nimbus (Android app, Kotlin) ────────────────┐
 │                                                               │
 │  WebView UI (React, Vite, Tailwind, motion, three.js)         │
 │        │  JS bridge                                           │
 │        ▼                                                      │
 │  Providers ──► Alpine Linux guest (proot)                     │
 │        │         └─ Claude Code / Codex / Hermes, stream-json │
 │        │                     │                                │
 │        │                     ▼  MCP over 127.0.0.1            │
 │        └──────────────► Phone tools: apps, messages, calls,   │
 │                         alarms, media, notifications, screen  │
 └───────────────────────────────────────────────────────────────┘
```

- **Linux on the phone.** An Alpine guest runs under proot inside the app, so the same agent CLIs that run on a desktop run on the phone, signed in with your own account.
- **Phone tools over MCP.** Every phone action is a tool with a clear description and a safe default.
- **Battery.** No always-on service. Scheduled agents wake through inexact alarms and the interface pauses when hidden. Measured under 1% of a day.

## Build

Requirements: Android Studio (JDK 17), Node 20, an Android 10+ phone.

```bash
cd web && npm ci && npm run build   # builds the UI into app/src/main/assets/web
cd .. && ./gradlew installDebug     # installs app.nimbus.launcher
```

Set Nimbus as the default home app, open the setup and sign in with your Claude account. The first start unpacks the Linux guest.

## Brand

Logos, colours and banners live in [`brand/`](brand/).
