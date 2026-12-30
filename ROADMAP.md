# Paint but Better

## 0.1.0 Windows preview

- [x] Open directly to a canvas, draw, pan, zoom, choose colors, undo, redo and export
- [x] Edit text, shapes and images, select and lift pixels, crop, transform, group layers and save editable projects
- [x] Add document tabs, history, local recovery, brush presets, pixel scaling and annotation tools
- [x] Add adjustment previews, blend modes, masks, guides, themes, shortcuts and preferences
- [x] Type-check, run desktop tests, inspect screenshots, package an unsigned Windows x64 installer and write the user guide

## Verification

The unpacked production executable passed the Playwright workflow in smoke.cjs. It drew with a mouse, checked rendered pixels across undo and redo, added text and a rectangle, wrote and reopened a .pbb project, exported PNG, resized the image, copied and pasted through an in-memory clipboard, lifted a selection and inspected the recovery JSON. Native file choosers were redirected to isolated test paths.

The renderer suite checked worker flood fill, tile undo and redo, 80 × 80 to 160 × 160 pixel scaling, object round trips, five additional encoders and eleven effects. Encoder and effect checks verify output creation. They do not assess perceptual quality.

In a hidden Electron window on this Windows host, 30 small edits with forced redraws of an 8192 × 8192 canvas initially took 4,409 ms. A zoomed-out cache reduced this to 129–173 ms in two runs. The last canvas creation took 53 ms. These timings exclude sustained input, physical display latency and project encoding.

## Before a stable release

- [ ] Verify pen pressure, physical clipboard DPI handling, high contrast, keyboard-only navigation and multiple monitor scaling on real devices.
- [ ] Measure sustained frame rate, cold launch and memory across long drawing sessions. Large project serialization, selection masks and raster transforms can still block the UI.
- [ ] Exercise abrupt termination, disk-full failures and recovery across multiple simultaneous app instances. Save important work explicitly.
- [ ] Evaluate brush textures and stabilization with the intended artist. Oil, crayon and colored pencil are procedural approximations. The curve tool uses a preset bend and distortion is limited to horizontal and vertical taper.
- [ ] Add richer layer group operations and more granular history budgeting. The current folders organize layers and toggle visibility.
- [ ] Test the installer, uninstaller and .pbb association on a clean PC. Code signing requires a signing identity.

See README.md for controls, file behavior, architecture and build instructions.
