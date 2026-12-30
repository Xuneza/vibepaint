<div align="center">

<img src="docs/media/vibepaint.svg" width="360" alt="VibePaint" />

### A drawing and image editor that works offline

Paint in layers, mirror every stroke, draw pixel art, or mark up a screenshot.<br />
Your artwork stays on your device. No account needed.

[![Latest release](https://img.shields.io/github/v/release/Xuneza/vibepaint?label=release&color=6652ee)](https://github.com/Xuneza/vibepaint/releases/latest)
![Windows x64](https://img.shields.io/badge/Windows-x64-2563eb)
![Works offline](https://img.shields.io/badge/works-offline-168a5b)
![TypeScript](https://img.shields.io/badge/built_with-TypeScript-3178c6)

**[Download for Windows](https://github.com/Xuneza/vibepaint/releases/latest)**  ·  [What's new](#whats-new-in-05)  ·  [Draw with a friend](#draw-with-a-friend)  ·  [Web version](#phones-tablets-and-browsers)  ·  [Guide](docs/GUIDE.md)

</div>

![Paint but Better with a six-layer sunset landscape open, showing the tools, color picker and layer list](docs/media/studio.png)

<div align="center"><sub>The app is called <b>Paint but Better</b>. VibePaint is the project behind it.</sub></div>

## What's new in 0.5

### Draw once, see it everywhere

<img src="docs/media/symmetry.gif" align="right" width="50%" alt="A flower growing in twelve mirrored parts as each stroke is drawn with kaleidoscope symmetry" />

Pick a symmetry mode in the brush bar and every stroke is mirrored as you draw.

- **Left and right** or **top and bottom**
- **Four way**
- **Radial**, six turns around the center
- **Kaleidoscope**, twelve mirrored copies

Dashed guides show the axes, and one undo removes every copy.

<br clear="both" />

### Brushes that behave

<img src="docs/media/brushes.webp" align="right" width="50%" alt="Eight sample strokes: Round, Soft, Marker, Airbrush, Calligraphy, Oil, Crayon and Colored pencil" />

The brush engine has been rebuilt.

- **Even opacity** across the whole stroke
- **Smooth curves**, even when you draw fast
- **Real texture** in Oil, Crayon and Colored pencil
- **Straight lines** with <kbd>Shift</kbd> + click
- **Stabilization** that still ends where you lift
- **Live previews** of every brush in the side panel

<br clear="both" />

### Find anything with Ctrl + K

<img src="docs/media/search.png" align="right" width="50%" alt="The command search listing matching tools, menu commands, effects and brushes with their shortcuts" />

Type a few letters to reach any tool, menu command, effect or brush. Shortcuts appear next to each result.

**Also in this release**

- Selections follow their real outline and hold paint inside
- Fills reach under smooth line edges without a pale fringe
- Ten more blend modes, for 17 in total
- A clearer crop view with a thirds grid

<br clear="both" />

## Draw with a friend

Two people on the same local network can paint on one canvas. Each person has their own layer, a named cursor and their own undo. The two PCs connect directly, with no server or internet connection involved.

![Two app windows in one live session. Ada paints an aurora in the sky while Bo adds glowing lanterns to the lake](docs/media/coop.webp)

Open **Co-op** in the Windows app, swap an invite and a reply, and start painting. [How to connect](https://github.com/Xuneza/vibepaint/blob/main/docs/GUIDE.md#draw-with-a-friend-on-windows)

## Everything else you need

| Feature | What you get |
| :--- | :--- |
| **Layers** | Groups, blend modes, opacity, locks and drag to reorder |
| **Pixel art** | Pixel mode, grid, global fill, and sharp export up to 16× |
| **Selections** | Rectangle, ellipse, lasso and wand, with add, subtract and intersect |
| **Text and shapes** | Stay editable, with arrows, numbered labels and highlights |
| **Screenshots** | Paste, crop, annotate and cover private details with solid redaction |
| **Effects** | Preview adjustments and filters before you apply them |
| **Files** | Layered `.pbb` projects, plus PNG, JPG, WebP, BMP, TIFF and GIF export |
| **Recovery** | Unsaved work is kept locally and offered again next time |

## Phones, tablets and browsers

The [`web` branch](https://github.com/Xuneza/vibepaint/tree/web) runs the same editor with touch controls, pinch to zoom, and the system clipboard. Once hosted over HTTPS, it can be added to a home screen and reopened offline.

![Three phone screens: the sunset artwork, a six-way radial drawing, and the color picker with brush previews](docs/media/phones.webp)

The web version is available as source code and has no public link yet. Co-op, TIFF, BMP and GIF export, and some effects are only in the Windows app. [Hosting and browser support](https://github.com/Xuneza/vibepaint/blob/web/MOBILE.md)

## Try the samples

Open a sample with **File → Open** and take it apart.

| Afterglow | Marmalade |
| :--- | :--- |
| ![Six layers reveal a sunset, mountains, a lake, pine trees and a sailboat](docs/media/layers.gif) | ![A pixel cat changes from orange to lilac to pink with matching backgrounds](docs/media/palette.gif) |
| **Build a landscape.** Toggle the eyes in Layers to see how the six pieces fit together. | **Try a new palette.** Turn on Pixel mode, choose Fill, switch to Global and recolor the fur in one click. |
| [Download Afterglow.pbb](https://github.com/Xuneza/vibepaint/raw/refs/heads/main/examples/afterglow.pbb) | [Download Marmalade.pbb](https://github.com/Xuneza/vibepaint/raw/refs/heads/main/examples/marmalade.pbb) |

## Install

1. Download **Paint-but-Better-Setup** from the [latest release](https://github.com/Xuneza/vibepaint/releases/latest).
2. Run it on 64-bit Windows and choose a folder.

> [!NOTE]
> The installer is not code-signed, so Windows SmartScreen may show a warning. Each release lists a SHA-256 checksum. Compare it with `Get-FileHash` in PowerShell before you run the file.

<details>
<summary><b>Build from source</b></summary>

<br />

You need Node.js and npm.

**Windows app**

```powershell
git clone --branch main https://github.com/Xuneza/vibepaint.git
cd vibepaint
npm.cmd ci
node node_modules/electron/install.js
npm.cmd start
```

Run `npm.cmd run dist` to create the installer in `dist`.

**Web version**

```sh
git clone --branch web --single-branch https://github.com/Xuneza/vibepaint.git vibepaint-web
cd vibepaint-web
npm ci
npm run preview:web
```

Then open [the local editor](http://127.0.0.1:4173/). To use it on a phone, serve the contents of `web-dist` over HTTPS.

</details>

<details>
<summary><b>Keyboard shortcuts</b></summary>

<br />

| Action | Shortcut |
| --- | --- |
| Find any command | <kbd>Ctrl</kbd> + <kbd>K</kbd> |
| Brush, pencil, eraser, fill | <kbd>B</kbd> · <kbd>P</kbd> · <kbd>E</kbd> · <kbd>G</kbd> |
| Move, select, add text, draw a shape | <kbd>V</kbd> · <kbd>M</kbd> · <kbd>T</kbd> · <kbd>U</kbd> |
| Straight line from the last stroke | <kbd>Shift</kbd> + click |
| Adjust brush size | <kbd>[</kbd> · <kbd>]</kbd> |
| Sample a color while drawing | Hold <kbd>Alt</kbd> |
| Swap primary and secondary colors | <kbd>X</kbd> |
| Save a layered project | <kbd>Ctrl</kbd> + <kbd>S</kbd> |
| Export an image | <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>E</kbd> |

</details>

## Learn more

[Windows guide](docs/GUIDE.md)  ·  [Release notes](https://github.com/Xuneza/vibepaint/releases)  ·  [Roadmap](ROADMAP.md)  ·  [User research](RESEARCH.md)  ·  [QA results](QA-CHECKLIST.md)  ·  [Report a problem](https://github.com/Xuneza/vibepaint/issues)
