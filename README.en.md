# Overleaf GitHub Import Enhancer

[简体中文](./README.md) | **English**

A Tampermonkey / Violentmonkey userscript that makes Overleaf's `Import from GitHub` modal fast and usable when your account has thousands of repositories (tested with **7,275** repos).

## Key Findings

- Endpoint: `GET https://www.overleaf.com/user/github-sync/repos`
  - **No pagination, no truncation**: returns all accessible repositories in a single response (tested with 7,275 repos, ~`816 KB` uncompressed JSON), taking roughly **70s+**.
  - **Personal repos are included**, but drowned out by large organizations (represented in the demo below as `large-dataset-org`, 5,927 repos / 81.5%).
- Modal DOM: Bootstrap `.import-project-from-github-modal` renders every `<tr>` row directly inside a single `<table><tbody>`, inflating `.modal-body` to **420k+ px** tall.

## Key Features

1. **IndexedDB local cache (24h TTL)**: intercepts both `fetch` and `XMLHttpRequest` so reopening the modal is near-instant instead of waiting ~73s. Includes manual **Refresh Cache** and **Clear Cache** buttons.
2. **React-safe paginated proxy table**: keeps React-owned `<tr>` nodes untouched (only hides the original `<table>`) and renders 100 matching rows per page. Clicking `Import to Overleaf` forwards straight to the hidden native button, preserving native CSRF, loading state, error handling, and redirect behavior.
3. **Real-time multi-term search & highlighting**: space-separated AND matching on `owner/repo`, auto-focus on modal open, `/` to focus, `↑`/`↓` to select, `Enter` to import, `Esc` to clear.
4. **Owner/Org filter & persistent blacklist**: dropdown sorted by repo count; hide noisy organizations permanently via `localStorage`.
5. **Repo pinning (★) & sorting**: pin active paper repos and sort by *Pinned + Name*, *Owner + Name*, *Name A→Z / Z→A*, or *Overleaf default order*.
6. **Automatic Dark / Light theme adaptation**: reuses Overleaf's Bootstrap classes and reads the modal's computed background color.
7. **URL search preset**: opening `https://www.overleaf.com/project?ol_gh_q=alice` pre-fills the search box when the modal opens.
8. **中 / EN UI language toggle**: click `EN` / `中` on the toolbar to switch all UI labels on the fly (persisted in `localStorage`).

## Preview

> Screenshots below were captured in headless Chromium running the actual [overleaf-gh-import-enhancer.user.js](./overleaf-gh-import-enhancer.user.js) inside a **1:1 replica of Overleaf's modal with 7,275 anonymized demo repositories**.

### 1. Before (native modal: no search, no filter, 420k+ px tall)
![Native modal before enhancement](./docs/screenshots/01-before-native.png)

### 2. After — Overview (Dark mode, sticky toolbar, capped at 100 rendered rows)
![Enhanced modal overview](./docs/screenshots/02-enhanced-overview.png)

### 3. Blacklist large org + Pin favorite repos (5,927 repos muted)
![Blacklist and pinned repositories](./docs/screenshots/03-blacklist-pinned.png)

### 4. Multi-term search highlight + Keyboard import forwarding (mirrored `Importing…` state)
![Search highlight and import forwarding](./docs/screenshots/04-search-import.png)

### 5. Light mode + English UI (`EN` / `中` toggle)
![Light mode adaptation](./docs/screenshots/05-light-mode.png)

## End-to-End Test Results (Headless Chromium + 1:1 API/DOM Replica)

| Check | Result |
| --- | --- |
| Modal height (7,275 repos) | `422,011 px` → **`6,252 px`** (100 rows rendered, ~67.5× shorter) |
| First open (with 400ms simulated API delay) | `487 ms` (stored in real IndexedDB, `repos_hits = 1`) |
| Reopen after full page reload (cache hit) | **`71 ms`** (`repos_hits` stayed `1`, zero network requests) |
| Hide `large-dataset-org` | `1348 / 7275 matched · 5927 hidden` |
| Search `alice ieee` + `↓` + `Enter` | 1 match, `<mark>` highlights, forwarded click & mirrored `Importing…` |
| Refresh / Clear cache | Refresh hits server (`repos_hits = 2`); Clear deletes IndexedDB entry |
| Console / page errors | **`0`** |

## Installation

### Option 1: Browser Extension (Chrome / Edge MV3, no Tampermonkey needed)
1. Download and unzip `overleaf-gh-import-enhancer-extension-v1.2.1.zip` from [Releases](https://github.com/WeLET-chao/overleaf-gh-import-enhancer/releases) (or clone this repo and use the `extension/` folder).
2. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
3. Click **Load unpacked** and select the `extension/` folder.
   - Uses MV3 native `world: "MAIN"` + `run_at: "document_start"` with **zero extra permissions**. Click the toolbar icon to quickly jump straight to Overleaf search.
   - ![Extension popup preview](./docs/screenshots/06-extension-popup.png)

### Option 2: Userscript (Tampermonkey / Violentmonkey)
1. Install [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/).
2. Click the [direct Raw install URL](https://raw.githubusercontent.com/WeLET-chao/overleaf-gh-import-enhancer/main/overleaf-gh-import-enhancer.user.js) (includes built-in auto-update metadata).
3. Reload `https://www.overleaf.com/project` and open `New project` → `GitHub repo`.
4. **The very first open still takes ~70s** to populate the local cache; subsequent opens within 24h load near-instantly.

> Maintainer note: `extension/content.js` is a standalone copy of `overleaf-gh-import-enhancer.user.js` (Chrome forbids unpacked extensions from referencing files outside the extension directory). After editing the userscript, sync with `cp overleaf-gh-import-enhancer.user.js extension/content.js`.

## Optional Future Extensions

- A tiny companion userscript on GitHub repo pages to jump directly to `https://www.overleaf.com/project?ol_gh_q=<owner/repo>`.
- Packaging as a Chrome MV3 extension or hosting a raw GitHub URL for one-click install across a lab/team.
