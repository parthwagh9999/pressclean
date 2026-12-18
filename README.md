# PressClean — Publication-Grade PDF & Markdown Web Exporter

> Converts any cluttered webpage into a spotless typeset PDF or Obsidian-ready Markdown file—with interactive Click-to-Snip editing.

**Manifest V3 (`v1.0.0`)** · Local-First · Zero Login · Zero Tracking

![PressClean Preview](docs/preview.png)

## What It Can Do (Screenshots)

| 1. Article Export Popup | 2. Interactive Print Studio |
| :---: | :---: |
| ![1. Article Export Popup](docs/01-overview.png)<br>_Toggle YAML front-matter, Copy Markdown, or open Print/PDF Studio._ | ![2. Interactive Print Studio](docs/02-action.png)<br>_Clean paper canvas with clickable paragraph snipping and Undo/Restore._ |

| 3. Block Snip + Markdown Drawer | 4. Restore All & Print PDF |
| :---: | :---: |
| ![3. Block Snip + Markdown Drawer](docs/03-controls.png)<br>_Inspect live Markdown output side-by-side while editing blocks._ | ![4. Restore All & Print PDF](docs/04-result.png)<br>_Restore snipped sections cleanly before printing to PDF._ |

## Overview
Export any webpage as a spotless typeset PDF or clean Markdown with Click-to-Snip pre-export editing. Built using `Toolbar Action Popup` with `chrome.storage.local` persistence and zero external dependencies.

## Features
- Clean semantic article extraction preserving links, headings (`H1–H6`), inline formatting, nested lists, tables, code blocks, and optional images while stripping navbars, sidebars, and forms
- Dedicated Print/PDF Studio with interactive Click-to-Snip block removal, Undo Snip, and Restore All
- 3 publication typeset styles (Editorial Serif, Modern Sans, Compact Tech) + font size & margin controls + Reset View Preferences
- Live Markdown preview drawer inside Studio + 1-click Obsidian/GitHub Markdown copy & `.md` download with persisted YAML & image toggles
- 100% local zero-upload engine

## Reset & Data Controls
Dedicated recovery and reset actions are built into the UI so you can clear state cleanly at any point:

- `Reset`
- `Undo Snip`
- `Restore All`
- `Reset View`

## Permissions & Privacy
**Permissions declared in `manifest.json`:** `activeTab, scripting, storage, clipboardWrite`

- **`activeTab`**: Grants temporary access to the currently active tab solely upon explicit toolbar or shortcut invocation.
- **`scripting`**: Injects local styles or reader/helper scripts into pages when requested.
- **`storage`**: Persists user preferences, rules, and local data inside `chrome.storage` without external servers.
- **`clipboardWrite`**: Copies formatted text, citations, markdown, or images cleanly to the system clipboard.

All data stays inside your browser profile. See [PRIVACY.md](PRIVACY.md).

## Install Locally (Developer Mode)
1. Clone or download this repository:
   ```bash
   git clone https://github.com/parthwagh9999/pressclean.git
   ```
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the cloned `pressclean` folder.

## Project Structure
```text
pressclean/
.gitignore
LICENSE.md
PRIVACY.md
README.md
manifest.json
docs/
  preview.png
  01-overview.png
  02-action.png
  03-controls.png
  04-result.png
icons/
  icon128.png
  icon16.png
  icon48.png
popup/
  popup.css
  popup.html
  popup.js
studio/
  studio.html
  studio.js
utils/
  pressclean_core.js
```

## License
Source-Available for **Personal, Non-Commercial Use Only**. See [LICENSE.md](LICENSE.md).
