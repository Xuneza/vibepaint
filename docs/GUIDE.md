# Paint but Better

An offline Windows x64 editor. Launch **Paint but Better Setup 0.2.0.exe** in `dist` to install it, or run **Paint but Better.exe** inside `dist/win-unpacked`. Keep the entire unpacked folder together. The build is unsigned.

## Draw with a friend on Windows

Use this Windows build on both PCs and connect to the same local network. The apps connect directly over WebRTC without a server or internet access.

1. **Host** opens a drawing, chooses **Co-op → Host a canvas → Create invite** and sends the code privately. Invites expire after three minutes.
2. **Guest** chooses **Co-op → Join a friend**, pastes the invite, clicks **Create reply** and sends the reply back. Keep the window open.
3. **Host** pastes that reply and clicks **Connect**. Wait for **Live** on both PCs.

Share codes only with someone you trust. They include network addresses. The guest gets a flattened copy of everything visible on the host canvas. Check the canvas before sharing. Hidden layers, other tabs and the original project file stay local.

Each person has a separate paint layer above the shared image. Guest paint appears above host paint. Brush, pencil, eraser, fill, gradient, picker, hand and zoom are available. Undo and redo affect your own edits. Use **Ctrl+S** to save a local layered project. **Leave** ends the session for both people and keeps the three layers editable in each app. If the connection drops, the latest changes may be missing. Save both copies before starting a fresh invite.

The canvas limit is 4,096 pixels per side and 8,388,608 pixels total. If a connection fails, check that the codes belong to the same invitation and try a fresh pair on the same private network. Firewalls and Wi-Fi client isolation can prevent direct connections.

## First drawing

Start drawing on Layer 1. The locked white background is separate. Toggle its eye to expose transparency. Pick a swatch with the left mouse button or right-click to set the secondary color. Use X to swap them. The field next to the color value sets opacity from 0 to 100.

- B selects the brush, P the pencil, E the eraser and G the fill tool. Brackets resize the tip. Hold Alt to sample and Space to pan. Scroll to zoom toward the cursor.
- For sprites, switch on Pixel mode, zoom in to see the grid and choose Pixel sampling during resize. Use Export at 2×, 4×, 8× or 16× for sharp enlargement without changing the project.
- T creates text. Press V for Move and double-click text to edit it again. Change the font using the installed family name. Edit → Text style controls spacing, outline and shadow.
- U opens shapes, including arrows, numbered labels, highlights and opaque black covers. Drag to place a shape. Hold Shift to constrain proportions or line angles.
- M selects an area. Choose Lift selection to move pixels independently. Ctrl+T opens numeric transform controls. Escape cancels a pending gesture. Enter applies a crop or closes a polygon.
- Drag layer rows to reorder them. Double-click the layer name to rename it. Use Layer → Group layers to organize multiple rows. Click a folder to collapse it. Its eye controls visibility.
- Painting over a vector creates a separate raster layer. Use Layer → Rasterize layer for destructive edits to text or shapes. Effects replace the selected layer with raster pixels. Undo restores its original form.
- View contains guides, rulers and toolbar customization. Use Preferences for themes, layout, history budget and session restoration. Help contains shortcut settings. Tab toggles panels from the canvas.

## Files and privacy

Ctrl+S writes an editable .pbb project. Ctrl+Shift+E exports the visible composite. Copy uses the visible composite or selected region. Cut acts on the active layer. Paste on a fresh canvas adopts the clipboard dimensions. Other pastes expand the canvas if needed.

Use PNG for transparency and sharp pixel art. JPEG and BMP use a white matte. GIF is single-frame. Open TIFF from File → Open. Use Edit → Paste or Ctrl+V for clipboard images.

For sensitive screenshots use the opaque **Redact** rectangle above all other layers, leave it at 100% normal opacity and cover a margin beyond sensitive text. Export PNG, reopen it and inspect it. Share only that flattened PNG. Blur and pixelation are cosmetic. Project files, undo history, the clipboard and recovery data can contain the original pixels.

Local recovery writes a session after about 2.2 seconds of inactivity. Closing a modified tab and choosing Discard removes that tab from the next recovery snapshot. Closing the window keeps unsaved tabs for the next launch. Save projects regularly. Recovery is local, unencrypted and does not preserve undo history.

## Development

Use Node.js and npm on Windows x64. Dependencies and packaging utilities need network access for a fresh build. The installed application works offline.

```powershell
npm.cmd ci
node node_modules/electron/install.js
npm.cmd start
npm.cmd test
npm.cmd run test:coop
npm.cmd run smoke
npm.cmd run dist
node smoke.cjs --packaged
node coop-test.cjs --packaged
```

The build type-checks TypeScript and bundles the renderer and mask worker. The smoke test uses an isolated profile, redirects native file dialogs to the test folder, and uses an in-memory clipboard. The co-op test launches two desktop instances in isolated profiles and exchanges codes on the same computer. Tests write results and screenshots under `verification`.

## Architecture

Electron provides the desktop runtime, native dialogs and Windows packaging. The sandboxed renderer has no Node access. A context-isolated preload provides a narrow IPC bridge. Native code in Sharp handles effects, image decoding and encoding. Fabric.js provides selection handles, editable objects and viewport transforms. The tradeoff for a consistent offline renderer is a larger package.

- `app.ts` owns tools, UI, document lifecycle and interaction tests.
- `engine.ts` implements tile snapshots, image composition, file serialization, selection masks and color conversion.
- `mask-worker.ts` computes large flood selections on a worker.
- `main.cjs` and `preload.cjs` implement file, recovery and clipboard operations.
- `smoke.cjs` drives the desktop application using Playwright.

A project stores versioned JSON, editable object properties and embedded PNG sources. History shares unchanged 128 × 128 tiles. The memory preference is an approximate per-document budget for prior raster data, excluding current artwork and native allocations. Large layers use a downscaled display cache at low zoom. Export reads the original pixels.
