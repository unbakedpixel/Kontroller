# 🎛️ Kontroller

> A premium, glassmorphic cross-platform application launcher designed specifically for secondary/auxiliary displays. Automatically detects small screen connections, moves the window to them, and provides programmable widgets to launch folders, direct binaries, and shell processes with active log monitoring.

[![GitHub Release](https://img.shields.io/github/v/release/unbakedpixel/Kontroller?color=7c4dff&style=for-the-badge)](https://github.com/unbakedpixel/Kontroller/releases)
[![Build & Release Status](https://img.shields.io/github/actions/workflow/status/unbakedpixel/Kontroller/release.yml?branch=main&style=for-the-badge&logo=github-actions)](https://github.com/unbakedpixel/Kontroller/actions)
[![Platform Support](https://img.shields.io/badge/platform-windows%20%7C%20macos%20%7C%20linux-blueviolet?style=for-the-badge)](https://github.com/unbakedpixel/Kontroller)
[![License](https://img.shields.io/github/license/unbakedpixel/Kontroller?color=blue&style=for-the-badge)](LICENSE)

---

## ✨ Features

- **📺 Display Topology Aware**: Native background listener automatically detects auxiliary/small display attachments, instantly spawning the controller dashboard on the appropriate target screen.
- **🎨 Stunning Premium UI**: Fully styled with custom Vanilla CSS featuring glassmorphic backdrops, smooth gradient card themes, and interactive hover micro-animations.
- **🚀 Advanced App Launching**:
  - **Folders**: Easily explore local directories using default platform file browsers (`explorer`, `Finder`, `xdg-open`).
  - **Executables**: Execute pre-compiled binaries (`.exe`, `.app`, and Unix ELF binaries) directly.
  - **Commands / Servers**: Spawn background CLI scripts (like databases or `mediamtx` streaming servers) with output piping.
- **📝 Real-time Log Streamer**: Dedicated terminal interface overlay allowing you to view stdout/stderr, trace background processes, and clear output in real-time.
- **🔍 Native Autocomplete & Icons**: Auto-scans installed system applications (Windows Start Menu, macOS `/Applications`, Linux `.desktop` entries) for quick setup, and uses native OS APIs to instantly extract app logos.
- **⚡ Non-Intrusive**: Minimizes to the native system tray bar so it stays completely out of your way when not needed.

---

## 🛠️ Architecture

```mermaid
graph TD
    A[Electron Main Process] -->|Spawns / Manages| B[Settings Window]
    A -->|Spawns / Manages| C[Dashboard Window]
    A -->|Triggers| D[Express REST API Server]
    D -->|Executes / Spawns| E[Client Target Processes]
    E -->|Streams Logs| F[Local logs/*.log Files]
    C -->|Requests / Polls| D
    B -->|Saves Configuration| G[User data config.json]
```

---

## 🚀 Getting Started

### 📦 Installation (Pre-built Release)

The easiest way to get started is by using our pre-built installers:

1. Go to the [Releases](https://github.com/unbakedpixel/Kontroller/releases) page.
2. Download the appropriate package for your Operating System:
   - **Windows**: `.exe` (NSIS Installer) or portable unpacked zip.
   - **macOS**: `.dmg` (Apple Silicon or Intel).
   - **Linux**: `.AppImage` (Universal Linux package).
3. Run the installer or binary. The app will launch silently in your native system tray menu.

---

### 🛠️ Building from Source (Developers)

If you'd like to customize Kontroller or build it yourself, follow these steps:

#### Prerequisites
Ensure you have [Node.js](https://nodejs.org) (v18 or higher) installed on your system.

#### Setup & Build
1. **Clone the repository**:
   ```bash
   git clone https://github.com/unbakedpixel/Kontroller.git
   cd kontroller
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Compile the React frontend**:
   ```bash
   npm run build
   ```

4. **Package the binaries**:
   ```bash
   # Windows
   npm run package:win

   # macOS
   npm run package:mac

   # Linux
   npm run package:linux
   ```

#### Running in Development Mode
To run with live reload during development:

```bash
# Terminal 1: Start React Dev Server (Vite)
npm run dev

# Terminal 2: Start Electron with hot reload target
npm run dev:electron
```

---

## ⚙️ Configuration

Kontroller saves configuration files persistently in the OS user data directory:
- **Windows**: `%APPDATA%/Kontroller/config.json`
- **macOS**: `~/Library/Application Support/Kontroller/config.json`
- **Linux**: `~/.config/Kontroller/config.json`

### Settings Panel Parameters:
1. **Target Screen**: Manually choose which display the launcher interface should show on, or let it auto-detect.
2. **Auto-Detect Criteria**: Specify screen width/height thresholds for the auxiliary display.
3. **Buttons Creator**:
   - Custom labels, paths, arguments, working directories, and icons.
   - Choose color themes (e.g. `gradient-blue`, `gradient-purple`, `gradient-emerald`).
   - Extract icons from applications automatically using native filesystems.

---

## 🚀 CI/CD Build & Releases

The project includes a GitHub Actions CI/CD pipeline defined in [.github/workflows/release.yml](file:///.github/workflows/release.yml) that triggers on tags starting with `v` (e.g., `v1.0.0`). It automatically:
- Installs dependencies using `npm ci`.
- Compiles the TypeScript + React bundle.
- Packages installers for **Windows (NSIS)**, **macOS (DMG)**, and **Linux (AppImage)** in parallel.
- Publishes drafts to the repository's Releases page.

To release a new version:
```bash
git tag v1.0.0
git push origin v1.0.0
```

---

## 📄 License

This project is licensed under the AGPL License - see the [LICENSE](LICENSE) file for details.
