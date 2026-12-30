# Paint but Better 0.1.0 QA checklist

Windows x64 · 2026-12-29 local time · baseline 15897ba and local QA fixes

QA-01, QA-02 and QA-03 passed retesting. Of the 17 other pending rows, 15 passed within the stated scope. Two remain partially verified. Original completed rows retain their baseline results. See the execution notes for simulation and hardware limits.

## Startup, projects and recovery

- [x] Build with TypeScript and esbuild. Launch the development app and existing unpacked executable.
- [x] Draw, add text and a rectangle, save a PBB, check the saved text value and reopen in a second tab.
- [x] Create all available shape types and check the layer count after project serialization and reload.
- [x] Cancel closing a modified tab and verify the drawing stays visible. Discard it and verify the next recovery file contains an empty array.
- [x] Wait for autosave, exit the process and relaunch with the same profile. Verify the Redact layer, imported image and black center pixel return.
- [x] QA-02 — Open a malformed PBB and check the message and ability to continue.
- [x] Switch between edited tabs. Verify independent undo stacks, Save As destinations, recent files and drag-and-drop.
- [ ] Test installer, PBB file association, offline startup and uninstall in a clean Windows profile. Partial — the unpacked build launched with a project argument and worked offline after startup.

## Drawing and selections

- [x] Draw with Brush. Verify the stroke pixel, white after undo and the original color after redo.
- [x] Fill a blank layer and check its color. Flood a 1500 × 1000 image and verify the worker reaches the opposite corner.
- [x] Erase part of an imported image and verify transparent pixels in PNG.
- [x] Draw a linear gradient, undo and redo it. Sample the midpoint and compare the picker value with the rendered RGB.
- [x] Copy and paste with an isolated clipboard. Lift a rectangular selection, undo and redo, then verify the Selection layer in recovery.
- [x] Check Pencil and Pixel mode at high zoom for single-pixel accuracy. Test simulated pen pressure, stabilization, brush presets and bracket shortcuts.
- [x] Test secondary color, swap, opacity, palette persistence, radial gradients and custom stops.
- [x] Test contiguous versus global fill, tolerance, gap closing, sampling across layers and eraser modes.
- [x] Test freehand and polygonal lasso, wand, add/subtract/intersect, invert and deselect. Verify edits stay within the mask.
- [ ] Cut from the active layer, paste from the Windows clipboard into a fresh canvas and verify bounds and transparency. Partial — the isolated clipboard passed, native interop is untested.

## Layers, text and shapes

- [x] Hide a filled layer and see white underneath. Lock it and verify the eraser leaves its color unchanged.
- [x] Duplicate a raster layer and merge down. Verify layer count returns to two and the sampled composite stays unchanged.
- [x] Draw Redact over red artwork. Check the center of the flattened PNG is opaque black and an exterior pixel remains red.
- [x] Check the edges of redactions at multiple zoom levels and scales on synthetic text.
- [x] Re-edit text after reopening a project. Check font, spacing, outline, shadow, Unicode and undo.
- [x] Test constrained shapes, arrows, labels, handles and style changes after reopening.
- [x] Reorder, rename, group, collapse and ungroup layers. Check opacity, blend modes, merge visible, flatten and undo with hidden layers.
- [x] Rasterize text or a shape, edit pixels, then undo back to an editable object.

## Image, history and workspace

- [x] Rotate a 240 × 160 image right and verify 160 × 240. Resize the smoke drawing to 600 × 400.
- [x] Scale a single colored pixel by 2× using Pixel sampling and count four output pixels.
- [x] Create an 8192 × 8192 canvas, record 30 small edits and undo to the starting state. Creation took 44 ms and the edits with rendering took 123 ms in one run.
- [x] Crop the center half of a 1200 × 800 document to 600 × 400. Undo restores the dimensions.
- [x] QA-03 — Check framing after crop undo.
- [x] Zoom in from 80.9% to 101.1%. Toggle panel focus mode on and off with Tab.
- [x] Test pan, cursor-centered wheel zoom, rulers, guides, snapping and grid alignment.
- [x] Verify canvas resize anchors, crop to content, both flips, rotation direction, numeric transforms, distortion and Escape cancellation.
- [x] Restart after changing theme, panel layout, toolbar, shortcut mapping and history budget. Check persistence and reset.

## Effects and files

- [x] Confirm nonempty output for brightness, contrast, saturation, hue, grayscale, invert, Gaussian blur, sharpen, pixelate, sepia and color balance.
- [x] Preview Invert on RGB (238, 34, 34). Verify (17, 221, 221), cancel to original, apply again and undo to original.
- [x] Check the other ten previews, rapid slider changes, selection boundaries, cancel and undo against reference pixels.
- [x] Export a 240 × 160 fixture at 2× as PNG, JPG, WebP, BMP, TIFF and GIF. Reopen each and verify 480 × 320.
- [x] Check a fully erased pixel is transparent in PNG, WebP and GIF and white in JPG and BMP.
- [x] QA-01 — Compare TIFF transparency with the preview.
- [x] Test 1×, 4×, 8× and 16× output on a small sprite, partial alpha, JPEG and WebP quality extremes, canceled saves, declining an overwrite and missing destination folders using test dialogs.

## Findings and retest steps

### QA-01 · High · TIFF transparency and preview — fixed

1. Open a red 240 × 160 PNG and erase a horizontal stripe in Transparent mode.
2. Export TIFF at 2×, reopen it and inspect (96, 64).
3. Before the fix this was opaque black, while PNG returned transparent black. The preview used the source canvas and missed the conversion.

Sharp's default JPEG-compressed TIFF discarded alpha. TIFF now uses lossless Deflate and the app decodes the encoded TIFF to PNG for the preview. The regression suite compares the entire preview image to decoded file pixels, plus the decoded file to a known RGBA sprite including alpha 0, 128 and 255. The sprite is checked at 1×, 2×, 4×, 8× and 16×. An erased edge fixture is checked separately. JPEG and BMP retain their white matte. GIF retains binary transparency.

### QA-02 · Low · Broken projects exposed parser exceptions — fixed

Open a .pbb containing a single opening brace with an edited document active. The old build exposed a JSON SyntaxError and emitted a page error. Open, Recent, drop and startup now handle errors locally. The validator checks PBB1 metadata, guides, layer types, geometry, attributes and embedded rasters before switching documents. Valid entries in mixed recovery sessions survive. An unreadable or partially damaged session is backed up before the next automatic write.

The tests use 17 invalid inputs, verify that tab titles, dirty state and artwork stay unchanged, undo and redo a preexisting stroke, and open a good project afterward. They also exercise uppercase .PBB drops, recent files, mixed and truncated sessions and command-line project paths. No renderer errors or crashes are allowed.

### QA-03 · Low · Crop undo kept the wrong viewport — fixed

Fit 1200 × 800 artwork, crop its central half and undo. The old build restored 1200 × 800 but kept 161.8% zoom instead of 80.9%. The paper measured 1941 × 1294 display pixels instead of 970.5 × 647. History only held the latest viewport per document.

Geometry edits now store both views. Crossing an edit restores its zoom and pan in either direction. Ordinary paint undo leaves the user's current view alone. Tests compare displayed bounds, zoom, dimensions and exported pixels for centered and panned off-center crops. They also cover image resize, canvas resize, rotation and both flips.

## Additional findings

| ID | Severity | Reproduction and observed result | Resolution |
| --- | --- | --- | --- |
| QA-04 | Medium | Flip a nonsquare image vertically and undo once. The image remains rotated with swapped dimensions because the flip recorded three steps. | A direct vertical mirror is one undoable operation. |
| QA-05 | Low | Save a brush preset with the Brushes panel open. Its name is absent until the panel is rebuilt. | Refresh the panel when saving or choosing a preset. |
| QA-06 | Medium | Reopen a text layer, replace its text, click away and undo. The edited text stays for one extra undo. | Use one Fabric modification event per text change. |
| QA-07 | Medium | Group a half-opacity Multiply layer with the layer below. The order reverses and changes the rendered image. Undo and redo Ungroup can also leave a stale folder. | Group from bottom to top. Clear optional folder and lock properties when they are absent in a restored snapshot. |
| QA-08 | Low | Add a vertical guide at 360, then drag a rectangle to 362.4. It misses the guide despite being within six display pixels. | Refresh Fabric's cached corners before measuring distance. |
| QA-09 | Low | Resize the left-handed sidebar to 335 px and restart. The width returns to 264 px. | Save the width at pointer release, restore it with the layout and clear it on workspace reset. |
| QA-10 | Low | Select an area and inspect the mask modes. Intersect is absent. | Added intersection alongside Replace, Add and Subtract. Verified pixel boundaries with combined selections. |
| QA-11 | Low | Export to a missing destination folder. A rejected save could reach the generic exception handler. | Catch failed saves and explain how to choose another destination. The test also cancels a save and declines an overwrite of a sentinel file. |

A cut that completes after the user switches layer, document, history state or selection now copies without deleting from the new target. Clipboard tests use an isolated in-memory substitute. They wait for copy completion before testing the source image.

## Verification scope

**All eight commands below passed on the final revision.** The extended suite ran in development. Both smoke and priority regression suites also ran on the packaged app. The 22 original checks passed and all 14 extended groups passed. No final automated failures remain. The packaged app separately reopened an original 0.1.0 smoke fixture and preserved its text, raster and layer count. Two reopened TIFF exports retained the complete alpha plane and dimensions.

The original checkmarks above record the baseline run. The following commands exercise this revision. All input artwork was synthetic. Every interactive test created its own user-data directory under verification. No personal artwork, system clipboard contents or personal recovery sessions were used.

| Command | Scope |
| --- | --- |
| `npm.cmd run build` | TypeScript checks and both renderer bundles |
| `npm.cmd test` | 22 existing checks including a worker flood fill, history, all shapes, encoders, effects and an 8192 × 8192 edit test |
| `npm.cmd run smoke` | Development UI, save and reopen, resize, selection and recovery |
| `npm.cmd run dist` | Windows x64 executable and unsigned NSIS installer |
| `node smoke.cjs --packaged` | Same smoke workflow using the rebuilt executable |
| `node qa.cjs` and `node qa.cjs --packaged` | QA-01 through QA-03, format checks, save cancellation, overwrite refusal and a missing destination |
| `node qa.cjs --extended` | Fourteen additional workflow groups with independent profiles |

### Test boundaries

- Dialogs and clipboard are substituted in the automated runs. The clipboard case tests a 32 × 32 active-layer cut and paste with alpha 128 and 0. Native Windows clipboard interop and display scaling remain open.
- Pen pressure is simulated with Chromium pen events at 0.25 and 1.0. Physical tablet behavior is unverified.
- Redaction tests inspect pixels just inside and outside the opaque rectangle on synthetic text at two zooms and 1×, 2× and 4× exports. Share only a flattened export.
- Effect previews use a two-color fixture, rapid changes to the amount, an active selection, reference samples, cancel and undo. Slider results are checked against expected pixels with rounding tolerance.
- No clean Windows account or disposable Windows VM was available for an installer lifecycle test. Direct launch with a PBB path is distinct from shell file association. Offline editing uses a browser context switched offline after launch. Installation, uninstall, shell association and fully disconnected cold startup remain open.
