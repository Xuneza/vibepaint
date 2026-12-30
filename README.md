<div align="center">

<img src="docs/media/vibepaint.svg" width="345" alt="VibePaint" />

**Paint but Better · A drawing and image editor for Windows and the web**

Draw in layers, paint one pixel at a time, or mark up a screenshot. Work offline or [draw with a friend on Windows](docs/GUIDE.md#draw-with-a-friend-on-windows).

[Get started](#get-started)  ·  [Try the samples](#try-the-samples)  ·  [Mobile preview](#mobile-preview)  ·  [Windows guide](docs/GUIDE.md)

</div>

![Paint but Better in a desktop browser with a layered sunset landscape, color picker and layer thumbnails](docs/media/studio.png)

![A six-way kaleidoscope drawing with dashed symmetry guides and live brush previews in the side panel](docs/media/symmetry.png)

**New in 0.5:** smooth curves, even opacity, textured brushes, symmetry drawing, Shift-click straight lines, real selection outlines, more blend modes and a command search on <kbd>Ctrl</kbd> + <kbd>K</kbd>.

## Try the samples

Open a sample with **File → Open**. Save an editable `.pbb` copy to keep the layers, or export a PNG to share.

| Afterglow | Marmalade |
| :--- | :--- |
| ![Six layers reveal a sunset, mountains, a lake, pine trees and a sailboat](docs/media/layers.gif) | ![A pixel cat changes from orange to lilac to pink with matching backgrounds](docs/media/palette.gif) |
| **Build a landscape.** Toggle the eyes in Layers to see how the six pieces fit together. Hide *Sail & swifts* to clear the lake and sky. | **Try a new palette.** Turn on Pixel mode, choose Fill and switch to Global. Tap the orange fur to recolor every matching pixel. |
| [Download Afterglow.pbb](https://github.com/Xuneza/vibepaint/raw/refs/heads/main/examples/afterglow.pbb) | [Download Marmalade.pbb](https://github.com/Xuneza/vibepaint/raw/refs/heads/main/examples/marmalade.pbb) |

## Mobile preview

<p align="center">
  <img src="docs/media/touch.png" width="31%" alt="Afterglow zoomed in on a narrow phone display in dark mode" />
  &nbsp;
  <img src="docs/media/colors.png" width="31%" alt="The slide-out color picker and six editable layers" />
  &nbsp;
  <img src="docs/media/phone.png" width="31%" alt="Marmalade open in the light theme with the pencil and pixel grid" />
</p>

Swipe the tool strip, tap the color circle to open Layers, and choose **Hand** to pan or pinch. The [web branch](https://github.com/Xuneza/vibepaint/tree/web) runs the same editor on phones, tablets and desktop browsers. Once hosted over HTTPS, it can reopen offline after the first successful visit.

The screenshots show the web preview in Chrome at desktop and simulated phone sizes. The GIFs use canvas captures from the two projects above.

## Get started

**On Windows, [download the installer](https://github.com/Xuneza/vibepaint/releases/latest).** It is unsigned, so SmartScreen may warn you. The release notes list its SHA-256 checksum.

To build from source with Node.js and npm, choose the branch that fits your device. The web preview is available as source code and has no public demo URL yet.

### Desktop or mobile browser

```sh
git clone --branch web --single-branch https://github.com/Xuneza/vibepaint.git vibepaint-web
cd vibepaint-web
npm ci
npm run preview:web
```

Open [the local editor](http://127.0.0.1:4173/) on the development computer. To share a link with phones, serve the contents of `web-dist` over HTTPS. [Hosting and browser support](https://github.com/Xuneza/vibepaint/blob/web/MOBILE.md)

### Windows desktop

For two-person LAN co-op, use the same Windows build on two PCs on the same local network. Open **Co-op** to exchange an invite and reply privately. Each person paints on their own layer and can save the result.

```powershell
git clone --branch main https://github.com/Xuneza/vibepaint.git
cd vibepaint
npm.cmd ci
node node_modules/electron/install.js
npm.cmd start
```

Run `npm.cmd run dist` to create the Windows x64 installer in `dist`. The desktop editor defaults to dark mode. See the [Windows guide](docs/GUIDE.md) for controls and troubleshooting.

<details>
<summary><strong>Quick keyboard reference</strong></summary>

| Action | Shortcut |
| --- | --- |
| Brush, pencil, eraser, fill | <kbd>B</kbd> · <kbd>P</kbd> · <kbd>E</kbd> · <kbd>G</kbd> |
| Sample a color while drawing | Hold <kbd>Alt</kbd> |
| Adjust brush size | <kbd>[</kbd> · <kbd>]</kbd> |
| Straight line from the last stroke | <kbd>Shift</kbd> + click |
| Find any command | <kbd>Ctrl</kbd> + <kbd>K</kbd> |
| Swap primary and secondary colors | <kbd>X</kbd> |
| Move, select, add text, draw a shape | <kbd>V</kbd> · <kbd>M</kbd> · <kbd>T</kbd> · <kbd>U</kbd> |
| Save a layered project | <kbd>Ctrl</kbd> + <kbd>S</kbd> |
| Export an image | <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>E</kbd> |

</details>

[Windows guide](docs/GUIDE.md) · [User research](RESEARCH.md) · [Roadmap](ROADMAP.md) · [QA results](https://github.com/Xuneza/vibepaint/blob/web/QA-CHECKLIST.md)
