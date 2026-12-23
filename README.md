# ChatGPT HTML Export for Obsidian

A lightweight Chromium (Manifest V3) browser extension that exports any selected portion of a ChatGPT conversation — including **text, tables, code blocks, inline SVG diagrams, canvas drawings, and images** — into a single, self-contained `.html` file ready to store or embed in **Obsidian**.

> **Compatibility note:** This extension is standard Chromium Manifest V3, however **it has only been tested in [Ardia](https://ardia.dev/)**. It should work in other Chromium-based browsers (Chrome, Brave, Arc, Edge, etc.), but has not been verified there.

---

## Features

- **Self-contained single HTML file** — saves clean, readable HTML with light/dark mode support (`prefers-color-scheme`) and a link back to the original ChatGPT conversation.
- **Offline-ready images** — automatically embeds `<img>` elements (including cross-origin / CDN images) as Base64 `data:image/...` URIs (up to 6 MB per image, 15 MB total).
- **Inline SVG preservation** — keeps `<svg>` diagrams crisp as vector graphics while preserving `xmlns`, `viewBox`, dimensions, and computed SVG styling (`fill`, `stroke`, typography).
- **Canvas support** — converts `<canvas>` elements in the selection into embedded PNG images.
- **No page reload required** — if you install or reload the extension while ChatGPT is already open, the content script is injected on demand.
- **Three ways to export** — context menu, toolbar icon, or keyboard shortcut.
- **Privacy-first** — runs strictly locally on `chatgpt.com` / `chat.openai.com` and never sends your data to any third-party service.

---

## Installation (Ardia)

1. Download or clone this repository into a permanent folder on your computer:
   ```bash
   git clone https://github.com/arptoth/chatgpt-html-export-for-obsidian.git
   ```
2. Open **Ardia** and go to **Settings → Profiles → [Your Profile] → Extensions**.
3. Click **Load Unpacked Extension…** and select the cloned folder (the one containing `manifest.json`).

> Keep the folder on disk — Ardia loads the unpacked extension directly from it.

---

## Usage

1. Open any conversation on [chatgpt.com](https://chatgpt.com) (or `chat.openai.com`).
2. Select the part of the conversation you want to keep (text, tables, code blocks, SVGs, images).
3. Trigger the export in any of three ways:
   - **Right-click** → **Kijelölés mentése HTML-ként (SVG-vel és képekkel)**
   - **Keyboard shortcut:** `Option + Shift + E` on macOS (`Alt + Shift + E` on Windows/Linux)
   - **Toolbar icon:** click the extension icon in the browser toolbar
4. Choose where to save the generated `.html` file (for example, inside an attachments folder in your Obsidian vault).

### Using in Obsidian

Once saved inside your Obsidian vault, you can link or embed the exported HTML file in any note:

- Link to it: `[[ChatGPT-My-Topic-2025-01-01.html]]`
- Or open it directly in your browser / an Obsidian HTML viewer plugin.

---

## Project Structure

| File | Purpose |
| --- | --- |
| `manifest.json` | Manifest V3 configuration, permissions, action, and keyboard shortcut |
| `background.js` | Context menu, toolbar/command triggers, on-demand script injection, CORS-safe image fetching, and file download |
| `content.js` | Selection capture, style & SVG preservation, canvas-to-PNG conversion, Base64 image embedding, and HTML document assembly |

---

## Permissions Explained

- `contextMenus` — adds the right-click export option on ChatGPT pages.
- `downloads` — opens the browser's Save As dialog to write the `.html` file.
- `scripting` & `activeTab` — injects `content.js` on demand if a ChatGPT tab was already open before installing/reloading the extension.
- `host_permissions` (`https://chatgpt.com/*`, `https://chat.openai.com/*`, `<all_urls>`) — runs on ChatGPT and allows the background service worker to fetch and Base64-embed external images referenced in your selection.

---

## License

MIT
