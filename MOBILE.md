# Paint but Better in a mobile browser

This preview runs the shared TypeScript editor on the device. A visitor opens an HTTPS link, with no app installation, account or server-side image processing. The first visit needs a connection. No public deployment has been made.

## Build and preview

Use the existing npm dependencies. From the repository root run `npm.cmd run build:web` to produce `web-dist`. For desktop development run `npm.cmd run preview:web` and visit [the local preview](http://127.0.0.1:4173/). The development server binds only to the local computer. The Windows package is built separately with `npm.cmd run dist`.

For phones, serve the contents of `web-dist` together on a static HTTPS origin. The zip contains those files at its root. Keep all assets, including sw.js and mask-worker.js, in the same directory. Serve JavaScript with its JavaScript MIME type and allow revalidation of sw.js and index.html. Relative URLs support a subdirectory such as /vibepaint/. Use a dedicated origin for private work since browser storage is shared by scripts on the same origin.

## Use

- New profiles start with dark controls and white paper. Choose Light, Dark or System under File → Preferences. View → Reset workspace restores Dark. Previously saved themes are respected.
- In phone portrait mode the starting canvas is 900 × 1200. File → New allows other sizes. Turning the phone refits the view without changing image dimensions.
- Draw with a finger or stylus. Swipe the bottom tool strip or the settings strip for more controls. Select Hand before dragging or pinching to navigate. Fit canvas recenters the view.
- Tap the color circle for the picker, layers, history and presets. Copy and paste use the system clipboard when the browser allows it, and an internal copy otherwise.
- Save requests a download of an editable .pbb copy. Open reads a local project or image. Export supports PNG and JPEG plus WebP on browsers that can encode it. Check your Downloads or Files location for a saved copy before closing the tab.
- To install the editor, use **Add to Home Screen** or **Install app** in the browser menu. It then opens in its own window.
- Symmetry is in the brush settings strip. **Main menu → Help → Search commands** finds any tool or command.
- The service worker caches the editor assets after a successful online visit. Draft recovery uses IndexedDB and can be lost if storage is cleared or evicted. Download important work explicitly. If Paint is open in two tabs, only the first keeps a recovery copy. The second says so and never overwrites it.

## Validation and remaining work

`npm.cmd run test:web` starts a temporary loopback server and an isolated Chrome profile. Set CHROME_CHANNEL to msedge to target Edge. The Chrome run covered the dark default, saved Light preference and reset, drawing via touch events, undo and redo controls, layer creation, a project download and reopen, PNG pixels, Hand pinch zoom, 320 × 568 and 390 × 844 phone layouts, 844 × 390 landscape, 768 × 1024 tablet, offline refresh, draft restoration, command search, system clipboard, the install manifest and a second open tab.

Before a public launch, test the HTTPS build on physical iOS Safari and Android Chrome. Verify file downloads, virtual keyboards, stylus cancellation, large images, storage eviction, and offline relaunch after closing the browser. Desktop Sharp effects, explicit bicubic resampling, TIFF, GIF and BMP export and native recent files are outside this preview. The browser controls omit unavailable desktop actions. No changes to desktop file formats are required.
