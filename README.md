# Disable AI Mode & AI Overview
![Extension Logo](icons/icon128.png)


This repository contains a simple Chrome extension that removes or relocates the "AI Mode" tab,
hides generative AI Overview boxes and removes other AI buttons from Google Search. It aims to
improve the search experience by removing disruptive AI features from the search UI.

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Install-blue?logo=google-chrome&style=for-the-badge)](https://chromewebstore.google.com/detail/disable-ai-mode-ai-overvi/ebefbfhaicjahbdopihcjonaokjjmchp)

> Click the badge above to open the extension page on the Chrome Web Store.


The extension is built using plain JavaScript and CSS; it runs at `document_start` and uses
`MutationObserver` hooks to cope with dynamic content.

---

## Features

- **Hide or relocate the AI Mode tab** – choose whether the "AI Mode" navigation item is removed
  completely or moved to the end of the navigation bar.
- **Disable AI Overview cards** – generative AI answer summaries and their "Ask anything" follow-up
  box are hidden without leaving a gap.
- **Hide AI buttons** – removes the "AI Mode" and "+" buttons in the search bar, the AI shortcuts on the
  Google homepage ("Create images", "Ask about files", ...) and the "Ask Gemini" tab.
- **Hide AI sidebar** – optional, off by default. Hides the left-hand AI sidebar in search results
  and on the Google homepage.
- **Hide "People also ask"** – optional, off by default.
- **Use Web results** – optional, off by default. Redirects ordinary Google
  searches to Web view (`udm=14`), independently of AI Overview hiding.
- **Hidden-item counter** – the popup shows how many AI Overviews and AI Mode tabs have been
  hidden. The counts are kept on your device only (`chrome.storage.local`).
- **Works on every Google Search domain** and in every language.
- **No network requests** – everything runs locally; the extension loads nothing from the internet.
- **Persistent settings** – preferences are stored with `chrome.storage.sync` and sync across
  your devices. A copy is kept in Google's own site storage in your browser, so the settings
  apply before the page is drawn.
- **Zero-flicker bootstrapping** – CSS classes are applied early to prevent UI flashes.
- **Robust selectors** – the script matches language-independent attributes (such as the AI Mode
  link) with text fallbacks to withstand UI changes.

---

## Installation

1. Clone the repository:

   ```bash
   git clone https://github.com/semihbceylan/disable-ai-mode-google.git
   cd disable-ai-mode-google
   ```

2. Load the extension into Chrome/Edge/Opera/Brave:
   - Open `chrome://extensions` (or `edge://extensions`, `opera://extensions`).
   - Enable *Developer mode*.
   - Click **Load unpacked** and select this project folder.

3. The extension runs automatically on all Google Search domains (`google.com`, `google.de`,
   `google.co.jp`, ...).

---

## Usage

After installation, click the extension icon in the toolbar to open the settings popup.
You can change the following options:

- **AI Mode Tab**
  - *Hide*: removes the AI Mode tab.
  - *Move to End*: moves the tab to the end of the navigation list.
  - *Show*: leaves the tab alone (useful for temporarily disabling the extension).

- **Disable AI Overview**
  - When checked, blocks generative AI answer boxes from appearing in search results.

- **Hide AI Buttons** (on by default)
  - Hides the "AI Mode" and "+" buttons in the search bar, the AI shortcuts on the homepage and the
    "Ask Gemini" tab.

- **Hide AI Sidebar** (off by default)
  - Hides the left-hand AI sidebar in search results and on the Google homepage. Google keeps its
    Settings button in that sidebar, so it is hidden too.

- **Hide "People also ask"** (off by default)
  - Hides the "People also ask" question box in search results.

If you open AI Mode yourself, it keeps working.

### Use Web results

The separate **Use Web results** toggle switches ordinary "All" searches to Google's
Web view (`udm=14`). Enabling it also switches an already-open ordinary search page.
Explicit views such as Images, Videos and AI Mode are left alone. The homepage is unchanged.
Clicking Google's **All** tab still works: that search stays in All (in that tab, including its
later pages) until you search for something else. While the setting is on, the **Web** tab is
shown to the left of All.

Web view normally has no AI Overview, but some other rich results may also be unavailable.
This is a results-view preference, **not a guarantee that Google does not use AI to process
your query**. The initial search request may reach Google before the extension redirects it.
The toggle is off by default and does not change the existing hiding settings. Turning it off
stops future redirects; it does not switch existing Web results back to "All" automatically.

At the bottom of the popup you can see how many AI Overviews and AI Mode tabs have been hidden
(or moved) so far. Each kind is counted once per search page.

---

## FAQ

**How do I use it?**
Install it and search on Google – AI Mode and AI Overview are hidden automatically. Click the
extension icon in the toolbar (pin it from the puzzle-piece menu) to change what is hidden.

**I use Opera / Opera GX and nothing happens.**
Opera blocks extensions on search result pages by default. Open `opera://extensions`, find this
extension and enable **Allow access to search page results**.

**Can it remove AI features from Chrome itself?**
No. Extensions can only change web pages, not the browser's own interface. AI prompts in Chrome's
address bar, new tab page or side panel come from Chrome. You can turn many of them off in
Chrome's settings (`chrome://settings/ai`).

**Something is still visible or a non-AI section disappeared.**
Google changes its page markup often. Please [open an issue](https://github.com/semihbceylan/disable-ai-mode-google/issues)
with your Google domain, language and a screenshot.

---

## Development

- `content.js` contains the core logic and runs on supported Google pages.
- `popup.html`, `popup.js`, and `popup.css` implement the options UI.
- The manifest declares the `storage` permission and matches all Google Search domains
  (from Google's [supported domains](https://www.google.com/supported_domains) list).

To test changes, reload the extension via the Extensions page and refresh any open Google tabs.

To build the Chrome Web Store upload, run `scripts/package.sh`. It writes
`dist/disable-ai-mode-google-<version>.zip` with only the files the extension needs.

To make a release, run `scripts/release.sh <version> "<summary>" [notes.md]` on a clean `main`.
It bumps the version in `manifest.json`, commits, creates the tag `v<version>` and builds the zip.
Pushing the tag (`git push origin main v<version>`) publishes a GitHub release with the zip and
the notes attached (`.github/workflows/release.yml`). The Chrome Web Store upload is still manual.

### Structure

```
content.js        # main content script
content.css       # early CSS hiding rules
popup.html/js/css # options UI
manifest.json     # extension manifest
icons/            # extension icons (icon512.png is the source for the smaller sizes)
images/           # popup images
store/            # Chrome Web Store listing: screenshots, promo tile, description
scripts/          # packaging and release scripts
.github/workflows/ # publishes GitHub releases for version tags
```

Feel free to modify selectors or add additional hiding rules as Google updates their markup.

---

## Contributing

Contributions are welcome! Please open an issue or pull request with improvements, bug fixes,
or to update selectors when Google changes their UI.

---

## License

This project is released under the [MIT License](LICENSE.md).

Popup icons are from Google's [Material Icons](https://github.com/google/material-design-icons),
licensed under the Apache License 2.0.

---

