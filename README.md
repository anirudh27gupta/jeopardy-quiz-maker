# Quizzard'z Wall

A visual quiz builder with a Node.js development server, npm build and test commands, a browser quiz library, and standalone offline HTML presentations.

## Start the website

Supported Node.js versions are 20.19+, 22.13+, or 24 and newer. In this folder:

```sh
npm install
npm start
```

Open **http://127.0.0.1:5173**. Set the PORT environment variable to change the port. Quizzes and media stay in the browser; there is no account or cloud synchronization service.

The prebuilt root `index.html` can also be opened directly. Keep `studio.js` and `studio.css` next to it. Browser storage is tied to the URL and browser profile: a file opened directly and the website on localhost have separate libraries. Use a project file to move between them.

## Design the presentation

1. Choose categories, questions per category and shared scores. Eighteen complete themes are included: After Hours, Electric Violet, The Editorial, Deep Dive, Pop Quiz, Monochrome, Golden Hour, Arcade Club, Velvet Cinema, Botanical Press, Sunburst Club, Signal Terminal, Lecture Hall, Midnight Stage, Paper Mint, High Voltage, Swiss Grid and Jukebox Retro.
2. Customize the opening pages. Add, duplicate, reorder or remove them. New quizzes include a welcome page and instructions before the wall.
3. Select **Category wall**. Click its heading, subtitle or category names directly on the canvas to edit them; changes autosave and support undo/redo. Double-click a category tile to open its first question (or focus the tile and press Enter). Use the right panel for colors, font, columns, corner radius and tile style.
4. Select a question. Question and answer pages appear together in the bottom strip. Add multiple pages to either sequence. **Swap question** exchanges the complete question and answer with another score slot in the same category.
5. Select **Safety slide** to customize the shared pause page. It is automatically inserted between the final question page and first answer page for every question. Next, Space and the right arrow do not reveal the answer from this page. The quizmaster explicitly clicks **Reveal answer**.

## Editor controls

- The editor uses the full window height, with Library, Undo/Redo, Project file, Preview and Export in the left panel. Question labels use compact 13px text and the bottom page strip defaults to 104px high; drag its divider to adjust it down to 72px. **Reset workspace** applies these defaults if you previously saved custom panel sizes.
- Drag elements to position them; drag the lower-right handle to resize. Double-click text to edit it.
- Shift-click to select several elements. Set fonts, sizes, bold/italic/underline, alignment, line height, letter spacing, fill, borders, corners, opacity, rotation and shadows in the right panel.
- Add local images, audio and video; they are embedded in the project and HTML export. Contain/Cover controls image and video fit. Playback depends on the codecs supported by the projection browser.
- Use **Layers** to select covered elements. Bring elements to the front/back, duplicate them, or lock them. Alignment controls position elements against the page. Grid mode snaps dragging to a 2% grid. Zoom ranges from 25% to 300%: use the buttons, **Fit to area**, Ctrl+wheel / trackpad pinch, or a two-finger touch pinch on the canvas. Drag the dividers beside the left panel, right panel and bottom strip (or focus one and use the arrow keys, Home and End; double-click resets it). Panel sizes and zoom are remembered in this browser separately from quizzes; **Reset workspace** restores the defaults.
- Twelve page layouts: Spotlight, Split, Editorial, Cards, Image + text, Blank, Poster, Gallery frame, Duotone, Statement, Ribbon and Broadcast. Layouts replace a page’s elements and can be undone. Whole-project themes update colors and fonts while preserving content and positions.
- Ctrl/Cmd+Z: undo. Ctrl/Cmd+Shift+Z: redo. Ctrl/Cmd+D: duplicate. Ctrl/Cmd+C/V: copy/paste elements. Delete removes unlocked selections. Arrows nudge; Shift+arrows nudge farther. Undo keeps 25 changes during the current editing session.
- Ten bundled open-license (SIL OFL 1.1) WOFF2 font families are included in `src/fonts/` with their licenses: Fraunces, Playfair Display, Lora, DM Sans, Plus Jakarta Sans, Space Grotesk, Bricolage Grotesque, Bebas Neue, Righteous and JetBrains Mono, alongside classic system fonts and fallbacks. Exported HTML embeds only the bundled font families and weights actually used in the quiz (including the wall). Custom font uploads, rich text within a single text box, animation timelines and real-time collaboration are not included.

## Saving and playing

Drafts save automatically to IndexedDB. The home screen lists multiple quizzes. **Project file** downloads an editable backup; **Open project** imports current and older JSON projects as a new copy. Older drafts are migrated when accessible under the same browser origin. Keep project backups for important quizzes, since clearing browser data removes local drafts.

**Export HTML** creates one play-only file with styles, content and media embedded. It requires no Node.js, server or internet connection during play. Preview uses separate in-memory progress.

Opening pages lead into the wall. Different scores show score tiles; equal scores open questions in entered order. Every answer sequence has a safety slide before it. After the answers, play returns to the wall. Used questions and exhausted categories remain visible and can be reopened. Progress persists where browser storage is supported. Undo last, Redo, Reset progress and Opening pages are available on the wall; Ctrl/Cmd+Z undoes and Ctrl/Cmd+Y or Ctrl/Cmd+Shift+Z redoes progress changes (including Reset) on the wall and score screens, never on slides. Category tiles list the scores still unplayed. Arrow keys navigate, Escape returns to the wall, and Fullscreen uses the browser’s fullscreen feature.

The ready-to-play `examples/evening-of-curiosity.html` has nine questions and a matching editable `.project.json` file.

## Development and deployment

```sh
npm test
npm run build
npm run check
node scripts/examples.cjs
```

Source files are in `src/`. Build refreshes root files and `dist/`; rebuild after source edits. Upload `dist/` to a static website host. The local Node server binds only to 127.0.0.1.

The editor and player share the same slide renderer. Tests cover project migration, themes, safe answer reveals, offline export, editor interactions and draft persistence. DOM tests use jsdom and fake-indexeddb, which are development-only dependencies. No runtime CDN or package requests are needed by the presentation.

Browser visual and real media-playback verification is still outstanding: local HTTP requests timed out in the authoring environment. Automated DOM tests do not replace a visual browser check.
