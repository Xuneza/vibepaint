# Paint but Better

## Product direction

Open straight to a canvas. Let someone draw, paste, or annotate immediately, then come back tomorrow and change their mind. The first prototype should test whether frequent actions feel faster while the canvas stays uncluttered.

This is qualitative research from Microsoft announcements, artist process descriptions, support discussions, and user reports. It identifies concrete workflows and failure cases. It cannot establish complaint frequency or which features your friend values. Several examples predate major updates. Treat reported bugs as regression tests, with no assumption that they still reproduce.

## What Paint already offers

[Microsoft’s feature overview](https://www.microsoft.com/en-us/windows/paint) covers brushes, pen input, shapes, fill, text, crop, layers, background removal, and image generation. Three updates matter when interpreting older feedback.

- [May 2025](https://blogs.windows.com/windows-insider/2025/05/22/paint-snipping-tool-and-notepad-updates-with-new-features-begin-rolling-out-to-windows-insiders/) introduced AI object selection for Copilot+ PCs. A color-based wand would serve a different purpose, selecting by color similarity even when there is no recognizable object.
- [September 2025](https://blogs.windows.com/windows-insider/2025/09/17/paint-snipping-tool-and-notepad-app-updates-begin-rolling-out-to-windows-insiders/) introduced editable .paint projects and brush opacity. A [hands-on review](https://www.windowslatest.com/2025/09/18/hands-on-with-windows-11-ms-paints-new-photoshop-like-project-paint-file-feature/) describes reopening layered work and exporting images.
- [January 2026](https://blogs.windows.com/windows-insider/2026/01/21/notepad-and-paint-updates-begin-rolling-out-to-windows-insiders/) introduced adjustable fill tolerance in preview. Microsoft’s Insider announcements describe staged rollouts. Check the installed version when comparing behavior.

## What regular users actually do

| Evidence | Design implication |
| --- | --- |
| A mouse artist with [over 15 years of practice](https://www.reddit.com/r/drawing/comments/wsaag8/) described sticking with the input method they know. A commenter valued instant startup and found the lack of shortcuts limiting. | Make every core action usable with a mouse. Show shortcuts in tooltips and allow remapping. Keep pressure optional. |
| An artist described [an 11-hour portrait](https://www.reddit.com/r/Art/comments/vzovq6/) using oil for large shapes and colored pencil for transitions. A [process account](https://www.reddit.com/r/lotr/comments/y9nrqq/) describes repeatedly sampling the mixed color after a translucent stroke. | Hold Alt to sample the visible result, release to resume the brush. Remember size and opacity per brush. Offer a previous-brush key. |
| A [background artist](https://www.reddit.com/r/PixelArt/comments/1lmm20c/) credits Paint’s limited interface with helping them concentrate on composition, color, and detail. | Keep one compact toolbar. Show tool settings in context and let users collapse layers and history. |
| A longtime [pixel artist working at 800%](https://www.reddit.com/r/mspaint/comments/17n8i36/) reported blurred enlargements. A [sprite artist](https://www.reddit.com/r/mspaint/comments/18kvbv0/) provided an 80 × 80 to 160 × 160 example. Others explicitly [asked for smooth scaling](https://www.reddit.com/r/mspaint/comments/16nt8wm/). | Offer clearly labeled Pixel and Smooth scaling with a preview. Remember the choice per project. Include integer export sizes without resizing the original. |
| A [systems administrator](https://www.reddit.com/r/sysadmin/comments/g98q9g/) uses Paint for error messages and how-to guides. A [clipboard thread](https://www.reddit.com/r/mspaint/comments/1kmw7q9/) reports changed dimensions and copying through another app as a workaround. | Paste at source resolution. Fit the view independently. Keep arrows, labels, boxes and pasted images movable until explicitly merged. |

## Where edits go wrong

- **Clicking away feels final.** [Community feedback](https://www.reddit.com/r/mspaint/comments/16nt8wm/) describes losing access to a placed image and requests arbitrary rotation and proportional scaling. A [Microsoft Q&A report](https://learn.microsoft.com/en-us/answers/questions/1404061/paint-not-prompting-to-save-changes-if-adding-a-te) describes closing with an active text box and missing the save prompt. Keep text and placements editable, include active edits when saving, and let Escape cancel an in-progress transform.
- **The background can be surprising.** [Users moving selections](https://www.reddit.com/r/mspaint/comments/17eapo2/) described manually refilling transparent holes. Show a white background by default with a visible transparency toggle. Preview the exported background, especially for JPEG.
- **Sharing can cost future work.** Before project files, [one workaround](https://www.reddit.com/r/mspaint/comments/181r734/) involved saving each layer separately. Give Save Project and Export Image distinct labels. Keep the editable document open after export and offer local recovery after interruption.

## Recommended build order

1. **Prove the interaction loop.** Blank canvas, open, paste, pencil, brush, eraser, fill, two mouse-button colors, temporary eyedropper, undo and redo, pan, cursor-centered zoom, rectangular selection, crop, resize, copy and PNG export. Use separate image and view coordinates from day one.
2. **Make edits survive.** Store raster strokes on layers and keep text, shapes, arrows and pasted images editable. Add move, proportional resize, rotation, layer visibility and ordering, project save and reopen, recovery and JPEG export. Keep export separate from document state.
3. **Choose one specialty after the friend test.** For drawing, add textured brushes, saved palettes and optional stabilization. For sprites, add a pixel grid, color wand, exact color replacement and integer exports. For screenshots, add numbered callouts, one-click copy of the composite and solid opaque cover boxes. Defer animation, cloud accounts and generative tools until a real task calls for them.

## A 15-minute test with your friend

First ask them to repeat the last thing they used Paint for, using their own file if possible. Watch where they pause, undo, use another app or repeat a sequence. Then run the most relevant task below in Paint and the prototype using identical inputs. Record time, tool switches, mistaken edits and whether the result is correct. Let them work without coaching.

| Task | Pass condition |
| --- | --- |
| Paste an 800 × 600 screenshot at 125% Windows display scaling, add an arrow and a label, copy it, then correct a typo. | The copied image is 800 × 600. The label can be corrected without repainting the background. |
| Enlarge an 80 × 80 sprite to 160 × 160. | Each source pixel becomes an exact 2 × 2 block with the same color and alpha. The original remains 80 × 80 after export. |
| Blend two colors, sample the result and keep painting at high zoom. | Sampling matches the visible composite and returns to the same brush, size and opacity without a toolbar trip. |
| Move a selection, export a PNG, close and reopen the project. | The background matches the preview. Layers, pasted images and text remain independently editable in the project. |

Finish by asking which step they would miss most if they went back to Paint. Use that answer and the observed friction to choose the next feature.
