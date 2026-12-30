# Paint but Better

An offline Windows x64 editor. Download the installer from the [latest release](https://github.com/Xuneza/vibepaint/releases/latest). The build is unsigned.

## First drawing

Start drawing on Layer 1. The locked white background is separate. Toggle its eye to expose transparency. Pick a swatch with the left mouse button or right-click to set the secondary color. Use X to swap them. The field next to the color value sets opacity from 0 to 100.

- **Opacity** applies to a whole stroke. Overlapping within one stroke stays even, and a second stroke builds on top. Airbrush builds up as you move over the same area.
- **Shift-click** draws a straight line from the end of the last stroke. **Stabilization** in Stroke settings smooths a shaky hand and still finishes where you lift.
- **Symmetry** in the brush bar mirrors each stroke left and right, top and bottom, four ways, around six turns, or as a kaleidoscope. Dashed lines show the axes. One undo removes every copy.
- **Ctrl+K** searches every tool, menu command, brush and symmetry mode.
- The Brushes panel previews each brush with its saved size, hardness and opacity.
- B selects the brush, P the pencil, E the eraser and G the fill tool. Brackets resize the tip by about 10%. Hold Alt to sample and Space to pan. Scroll to zoom toward the cursor.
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
npm.cmd run smoke
npm.cmd run dist
node smoke.cjs --packaged
```

The build type-checks TypeScript and bundles the renderer and mask worker. The smoke test uses an isolated profile, redirects native file dialogs to the test folder, and uses an in-memory clipboard. Tests write results and screenshots under `verification`.

## Architecture

Electron provides the desktop runtime, native dialogs and Windows packaging. The sandboxed renderer has no Node access. A context-isolated preload provides a narrow IPC bridge. Native code in Sharp handles effects, image decoding and encoding. Fabric.js provides selection handles, editable objects and viewport transforms. The tradeoff for a consistent offline renderer is a larger package.

- `app.ts` owns tools, UI, document lifecycle and interaction tests.
- `brush.ts` smooths pointer input, renders each stroke and handles symmetry. `outline.ts` traces selection edges.
- `engine.ts` implements tile snapshots, image composition, file serialization, selection masks and color conversion.
- `mask-worker.ts` computes large flood selections on a worker.
- `main.cjs` and `preload.cjs` implement file, recovery and clipboard operations.
- `smoke.cjs` drives the desktop application using Playwright.

A project stores versioned JSON, editable object properties and embedded PNG sources. History shares unchanged 128 × 128 tiles. The memory preference is an approximate per-document budget for prior raster data, excluding current artwork and native allocations. Large layers use a downscaled display cache at low zoom. Export reads the original pixels.
