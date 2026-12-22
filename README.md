<p align="center">
  <img src="docs/banner.jpg" alt="Floor Plan 3D — by Hazhir" width="100%" />
</p>

<h1 align="center">Floor Plan 3D</h1>

<p align="center">
  <strong>Design a home in 2D — then walk through it in real-time 3D.</strong><br>
  A fast, fully offline interior design tool. Pure HTML/CSS/JS — no frameworks, no build step.
</p>

<p align="center">
  <a href="#-live-demo">🌐 Live Demo</a> ·
  <a href="#-features">✨ Features</a> ·
  <a href="#-build-the-windows-desktop-app">🖥️ Windows App</a> ·
  <a href="#-project-structure">📁 Structure</a> ·
  <a href="#-troubleshooting">🛠️ Troubleshooting</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/platform-Windows%2010%2F11%20%7C%20macOS%20%7C%20Linux-2f5d62?style=flat-square" alt="Platform">
  <img src="https://img.shields.io/badge/desktop-Electron%2033-b5653a?style=flat-square" alt="Electron">
  <img src="https://img.shields.io/badge/3D-Three.js%20r160-b5653a?style=flat-square" alt="Three.js">
  <img src="https://img.shields.io/badge/build%20step-none%20—%20pure%20static-2f5d62?style=flat-square" alt="No build step">
  <img src="https://img.shields.io/badge/license-MIT--Hazhir-2f5d62?style=flat-square" alt="License">
</p>

---

## Ask Astra on your Mac

This optional desktop mode uses Sign in with ChatGPT for personal, noncommercial use. GitHub Pages remains a local-in-browser editor without account access. Sign-in uses OpenAI's [local DevKit](https://github.com/openai/sign-in-with-chatgpt-devkit) under its [separate license](https://github.com/openai/sign-in-with-chatgpt-devkit/blob/main/LICENSE). It requires an eligible account with ChatGPT plan usage enabled and GPT-6.3 Astra listed. No API key is required. There is no automatic fallback to billed API calls or another model.

1. In the web editor, choose **File → Export plan JSON**. Keep this file private. It includes the original imported assets.
2. Install Git and Node.js 24 with npm. For a fresh checkout, run the following in Terminal.

```sh
git clone https://github.com/leebillington/floorplan-3d.git
cd floorplan-3d/desktop
npm run astra
```

For an existing checkout, pull the latest main branch and run `npm run astra` inside `desktop`. The first launch downloads a pinned DevKit revision and installs its locked dependencies including Electron. Subsequent launches use the local copy. The regular offline build stays independent.

3. In the desktop app, choose **Import**, select your exported JSON and open the project. Desktop and browser projects save separately.
4. Choose **Ask Astra → Sign in with ChatGPT**. Review plan access in the browser. Credentials are encrypted with the operating system's secure storage. Use **Refresh** to recheck availability and **Manage usage** to check limits.
5. Open the room in 3D or Walk and choose **Ask Astra → Add photos or walkthroughs**. Select up to six videos together or up to six photos (40 MB each). Each video is sampled locally at up to 36 moments and contributes up to 12 views. Check the ready count and select any clip to preview its sheet. All sheets go together in one request. A decoding failure blocks the batch. Use H.264 MP4 if a clip fails. Review the sheet before sending. Only the displayed reference, question and checked context go to OpenAI. Audio and the original video and model files stay local. Turn on **Send model view to Astra** to include a comparison image. Image support depends on your account and service.
6. Keep the scene summary enabled and select **Match room in new model** or **Match 6 videos in one model**. Astra prioritizes furnishings, rugs, curtains, artwork, wall colors and flooring and skips incidental clutter. The app applies supported edits together to a separate copy. Finishes affect entire parts. Art can use a local crop. Object shapes, positions and material patterns are approximations. Check **Models** for inconsistencies, possible overlaps and skipped edits, or to switch back. Versions are saved locally and share source assets. Export important models before clearing app data.
7. Without attachments, describe a style or layout and choose **Create new model**. Each successful pass branches from the active version and includes recent requests for context. Explicit requests to move walls can offset supported imported partitions for concept studies only. Check connections, openings and dimensions independently. For advice or manual review choose **Ask only**. The scene summary is capped at 350 imported parts, 80 other items and 19,000 characters.
8. In an imported 3D scene you can sample a reference color and click a part in the local preview to apply a finish without sending images. Check the measured median wall height before using the optional vertical adjustment. All embedded contents scale vertically together.

Run `npm run test:astra` to test the connection logic with a simulated client. Sign-in and a real response require your own account.

## 📸 Screenshots

| 2D Plan Editor | 3D Scene |
| :---: | :---: |
| ![2D editor](docs/screenshots/2d-editor.png) | ![3D scene](docs/screenshots/3d-scene.png) |
| SVG plan with dimensions, furniture library & area stats | Orbit / iso / top-down cameras, real-time sync |

| First-Person Walk Mode |
| :---: |
| ![Walk mode](docs/screenshots/walk-mode.png) |
| WASD + mouse look, open doors with **E** — works on touch too |

## ✨ Features

### 🏠 2D Floor Plan Editor
- **Precise plan at 1:60 / 1:100 scale** with full dimension lines (mm)
- **60+ furniture & appliance models** in 6 categories (bedroom, living room, dining & kitchen, bathroom, appliances, study & leisure)
- Drag from the library, then **move, rotate** (Shift = free angle) **and resize** with automatic wall snapping
- **Measure tool** that snaps to nearby walls (Shift locks horizontal / vertical)
- **Demolish non-bearing walls** — load-bearing walls are highlighted and protected
- Layer toggles: dimensions, room labels, furniture, grid, bearing walls, wall snap
- Undo / redo, and **auto-save to browser localStorage**

### 🛋️ Interactive 3D Scene
- **Instant 2D ↔ 3D switch** (button or `T`) — every edit syncs in real time
- Orbit, isometric and top-down cameras; **click a room in the list to fly to it**
- **First-person walk mode**: WASD + mouse look on desktop, virtual joystick on touch devices
- **Open and close doors** by clicking (or `E` in walk mode)
- Full-height / cut-away walls, **time-of-day sun slider**, night lighting
- Detailed furniture models: cabinet doors with handles, upholstered headboards, reflective metal & ceramic materials
- **Select and drag furniture in 3D** as well — kept in sync with the 2D plan

### 📐 Stats & Materials
- Automatic **room areas** and net floor area totals
- **Change flooring per room** (wood, tile, marble, terrazzo, carpet…) with a cost estimate including 5 % waste

### 💾 Import / Export
- **Export PNG** renders of the 3D scene
- **Export / import the whole plan as JSON** — share or version your designs
- Plans auto-save in the browser and reload automatically

### 🖥️ Desktop Edition (Electron)
- **100 % offline** — Three.js is bundled locally, no CDN, no internet required
- Native **Open / Save dialogs** for plan files, native **PNG export**
- Real application **menus + keyboard shortcuts** (`Ctrl+N / O / S / E`)
- GPU-accelerated rendering, window-state memory, single-instance lock
- Sandboxed renderer with hardened CSP

## 🎮 Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `T` | Switch 2D plan ↔ 3D scene |
| `Shift + F` | Fullscreen |
| `Ctrl + Z` / `Ctrl + Shift + Z` | Undo / redo |
| `W A S D` + mouse | Walk mode movement |
| `E` | Open the door ahead (walk mode) |
| `Esc` | Pause walk mode |
| `Ctrl + N / O / S` | New / open / save plan (desktop) |

## 📁 Project Structure

```
floorplan-3d/
├─ public/                     ← the entire web app (pure static, zero build)
│  ├─ floorplan.html           ← the application: SVG 2D editor + Three.js 3D engine
│  ├─ vendor/                  ← locally bundled Three.js r160 + addons (offline)
│  └─ robots.txt
├─ desktop/                    ← Electron desktop edition (Windows / macOS / Linux)
│  ├─ src/
│  │  ├─ main.js               ← app:// protocol, native menus, save/open IPC, GPU flags
│  │  └─ preload.js            ← secure bridge exposed to the app (contextBridge)
│  ├─ scripts/
│  │  ├─ sync-app.mjs          ← copies public/ → desktop/app/ (single source of truth)
│  │  ├─ smoke.mjs             ← headless end-to-end smoke test of the packaged app
│  │  └─ fix-wincodesign-cache.mjs ← works around Windows symlink-permission errors
│  ├─ build/                   ← application icons
│  └─ package.json             ← electron-builder config (NSIS installer + portable exe)
├─ docs/
│  ├─ brand/                   ← banner & social-preview images
│  └─ screenshots/
├─ .github/workflows/
│  ├─ deploy-pages.yml         ← deploys the web app to GitHub Pages
│  └─ build-windows.yml        ← builds Windows .exe artifacts on tag / manual run
├─ build-windows.bat           ← one-click Windows build (installer + portable exe)
├─ publish-to-github.bat       ← push this project to your own GitHub repository
└─ README.md
```

The web app is a **single self-contained HTML file** — SVG for the 2D plan, Three.js (vendored)
for 3D. The Electron wrapper loads exactly the same file through a custom `app://` protocol,
which is why web and desktop always stay in sync.

## 🚀 Run the Web App Locally

The app uses ES modules, so it needs to be served over HTTP (any static server works —
there is **nothing to install or build**):

```bash
# Option A — Python (preinstalled on most systems)
cd public
python -m http.server 8000
# → open http://localhost:8000/floorplan.html

# Option B — Node
npx serve public
```

Or simply use the **Live Server** extension in VS Code and open `public/floorplan.html`.

## 🖥️ Build the Windows Desktop App

### One-click build (recommended)

1. Install **Node.js 18+** → [nodejs.org](https://nodejs.org) (one time)
2. **Double-click `build-windows.bat`**
3. Wait — on the first run it installs dependencies, then builds everything

You'll find both artifacts in `desktop/dist/`:

| File | What it is |
| --- | --- |
| `FloorPlan3D-Setup-1.0.0.exe` | Full **installer** (choose install folder, desktop & start-menu shortcuts) |
| `FloorPlan3D-Portable-1.0.0.exe` | **Portable** single file — run from anywhere, no install |

> 💡 **Windows SmartScreen note:** the binaries are unsigned (code-signing certificates cost
> money). Click *More info → Run anyway* — the app is fully open source, you can build it
> yourself right here.

> 💡 The build script automatically pre-seeds electron-builder's `winCodeSign` cache to avoid
> the well-known *"Cannot create symbolic link : A required privilege is not held by the
> client"* error, and falls back to a build without icon embedding if anything else fails.

### No Windows machine? Use GitHub Actions

Push the repo to GitHub, open the **Actions** tab → *Build Windows Desktop App* → **Run
workflow**. The job builds both `.exe` files on Microsoft's runners and uploads them as
downloadable artifacts. It also runs automatically on every `v*` version tag.

### Desktop development

```bash
cd desktop
npm install          # once
npm run start        # launch the app in dev mode
npm run dist         # build installer + portable exe
npm run smoke        # headless smoke test (renders the app, probes the API bridge)
```

Editing `public/floorplan.html` is all you ever need — `sync-app.mjs` (run automatically by
every script) copies it into the Electron shell.

## 🛠️ Troubleshooting

| Problem | Solution |
| --- | --- |
| Blank page when opening `floorplan.html` by double-click | ES modules can't load from `file://` — serve over HTTP (see above) or use the desktop app |
| SmartScreen blocked the `.exe` | *More info → Run anyway* (unsigned build) |
| Black 3D scene / poor performance | GPU driver issue — launch the desktop exe with `--disable-gpu` once to test, update GPU drivers |
| `Cannot create symbolic link` during build | Already handled automatically by `build-windows.bat`; as a manual fix enable Windows **Developer Mode** or run the terminal as Administrator |
| Plan data disappeared | The plan lives in browser localStorage — clearing site data resets it. Use *Export plan JSON* regularly as a backup |

## 🗺️ Roadmap Ideas

- [ ] Custom wall drawing (beyond the demo apartment)
- [ ] Multi-floor plans
- [ ] GLTF/GLB furniture import
- [ ] Auto-update channel (`electron-updater`)
- [ ] Code-signed Windows builds

## 👤 Credits

**Designed & developed by Hazhir** — engineered with AI assistance.

Built with [Three.js](https://threejs.org/) (r160, vendored) and
[Electron](https://www.electronjs.org/) 33.

## 📄 License

Released under the [MIT License](LICENSE) — © 2026 Hazhir. Free to use, modify and share.

### Local room studies

A desktop build may include an optional calibrated living room study. Set the environment variable `FLOORPLAN_STUDY_DIR` to a private directory with `home.json` and a `surfaces` folder when running the desktop sync script. Use a clean output directory for distribution. Reference images become part of that local build. Keep the pack and its generated app out of public releases.

A study records the model filename prefix, dimensions, placement bounds, hidden mesh identifiers, furniture tuples and three camera poses in millimetres. The local build exposes **Open living room study**. The first use creates a separate model, retaining other rooms from the parent. Subsequent uses reopen the saved version. **Reference** toggles a walkthrough still. These studies require authored geometry and local texture assets. Standard video matching does not generate them automatically. Older clients and exports opened without the pack show library stand-ins.

### Comparing studies and rendering a GLB

Study packs can include an independent version id, window fill lights, and an optional pair of archived images. Set `id` to `living-v2` for the second study. `daylight` is an array of [plan x in mm, plan y in mm, height in mm, intensity, range in m]. To show **Compare renders**, set `comparison` to true and supply `surfaces/01.png` and `surfaces/02.png`. The comparison displays stills from the original camera setup for each version. It never sends the images to Astra. Live edits remain in the 3D view.

The optional `desktop/scripts/study-cycles.py` script is for an exported room GLB with the matching three camera poses, coordinate system and “Fireplace” camera. It sets up window and pendant lights for this study, packs the imported images and writes a .blend and PNG beside the GLB. The background preview was tested with Blender 5.3.1. Use `--all-views` to render Window and Console as well as Fireplace. Use `--preview` to make a lower-resolution test in a separate set of files. Existing outputs are protected against overwrites. The script renders the source GLB. Later hand-authored Blender edits are stored in the separate .blend and should be rendered directly from that file.

```sh
blender --background --factory-startup --python-exit-code 1 --python desktop/scripts/study-cycles.py -- /path/to/Living-Room-02.glb --all-views --preview
```
