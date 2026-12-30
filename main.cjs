const {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  clipboard,
  nativeImage,
  Menu,
} = require("electron");
const fs = require("node:fs/promises"),
  path = require("node:path"),
  sharp = require("sharp");
const verify = !app.isPackaged && process.argv.includes("--verify");
const tmp = path.join(__dirname, "verification");
if (verify) app.setPath("userData", tmp);
const dir = app.getPath("userData"),
  recovery = path.join(dir, "session.json");
const extensions = [
  "pbb",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "bmp",
  "gif",
  "tif",
  "tiff",
];
let win,
  allowed = new Set(),
  recent = [],
  queue = Promise.resolve();
async function atomic(file, bytes) {
  const temp = file + "." + require("crypto").randomUUID() + ".tmp";
  await fs.writeFile(temp, bytes, { flag: "wx" });
  await fs.rename(temp, file);
}
async function remember(file) {
  recent = [file, ...recent.filter((p) => p !== file)].slice(0, 10);
  await atomic(path.join(dir, "recent.json"), JSON.stringify(recent));
}
async function read(file) {
  if (!file) return;
  const ext = path.extname(file).slice(1).toLowerCase();
  if (!extensions.includes(ext)) throw Error("Unsupported file");
  const bytes = await fs.readFile(file);
  const data =
    ext === "pbb"
      ? bytes.toString()
      : ext === "bmp"
        ? "data:image/bmp;base64," + bytes.toString("base64")
        : "data:image/png;base64," +
          (await sharp(bytes).rotate().png().toBuffer()).toString("base64");
  if (ext === "pbb") allowed.add(file);
  await remember(file);
  return { file, name: path.basename(file), data };
}
const actions = {
  async cubic({ data, w, h }) {
    return (
      "data:image/png;base64," +
      (
        await sharp(Buffer.from(data))
          .resize(w, h, { fit: "fill", kernel: "cubic" })
          .png()
          .toBuffer()
      ).toString("base64")
    );
  },
  async effect({ data, name, a }) {
    let im = sharp(Buffer.from(data)),
      n = a.Amount / 100;
    if (name === "Brightness") im = im.modulate({ brightness: 1 + n });
    if (name === "Contrast")
      im = im.linear(
        [1 + n, 1 + n, 1 + n, 1],
        [-128 * n, -128 * n, -128 * n, 0],
      );
    if (name === "Hue") im = im.modulate({ hue: n * 180 });
    if (name === "Saturation") im = im.modulate({ saturation: 1 + n });
    if (name === "Grayscale") im = im.modulate({ saturation: 1 - n });
    if (name === "Invert")
      im = im.linear(
        [1 - 2 * n, 1 - 2 * n, 1 - 2 * n, 1],
        [255 * n, 255 * n, 255 * n, 0],
      );
    if (name === "Color balance")
      im = im.linear([1, 1, 1, 1], [a.Red, a.Green, a.Blue, 0]);
    if (name === "Gaussian blur" && n) im = im.blur(Math.max(0.3, n * 32));
    if (name === "Sharpen" && n)
      im = im.sharpen({ sigma: Math.max(0.3, n * 8) });
    if (name === "Sepia")
      im = im.recomb([
        [1 - 0.607 * n, 0.769 * n, 0.189 * n],
        [0.349 * n, 1 - 0.314 * n, 0.168 * n],
        [0.272 * n, 0.534 * n, 1 - 0.869 * n],
      ]);
    if (name === "Pixelate" && n) {
      const { width, height } = await im.metadata();
      im = sharp(
        await im
          .resize(
            Math.max(1, Math.round(width / (1 + n * 60))),
            Math.max(1, Math.round(height / (1 + n * 60))),
            { fit: "fill" },
          )
          .png()
          .toBuffer(),
      ).resize(width, height, { kernel: "nearest", fit: "fill" });
    }
    return (
      "data:image/png;base64," + (await im.png().toBuffer()).toString("base64")
    );
  },
  recent() {
    return recent;
  },
  async init() {
    recent = await fs
      .readFile(path.join(dir, "recent.json"), "utf8")
      .then(JSON.parse)
      .catch(() => []);
    if (!Array.isArray(recent) || recent.some((p) => typeof p !== "string"))
      recent = [];
    const file = process.argv
      .slice(app.isPackaged ? 1 : 2)
      .find((x) => extensions.includes(path.extname(x).slice(1).toLowerCase()));
    return {
      recent,
      session: await fs.readFile(recovery, "utf8").catch(() => null),
      open: file ? await read(file).catch(() => ({ unavailable: true })) : null,
      verify,
    };
  },
  async open(index) {
    if (Number.isInteger(index)) return read(recent[index]);
    return read(
      (
        await dialog.showOpenDialog(win, {
          filters: [{ name: "Images and projects", extensions }],
        })
      ).filePaths[0],
    );
  },
  async save({ file, name, data, ext }) {
    if (!extensions.includes(ext)) throw Error("Unknown format");
    if (ext !== "pbb" || !allowed.has(file))
      file = (
        await dialog.showSaveDialog(win, {
          defaultPath: name + "." + ext,
          filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
        })
      ).filePath;
    if (!file) return;
    if (!file.toLowerCase().endsWith("." + ext)) {
      file += "." + ext;
      if (await fs.stat(file).catch(() => false)) {
        const result = await dialog.showMessageBox(win, {
          buttons: ["Cancel", "Replace"],
          message: "Replace " + file + "?",
          cancelId: 0,
        });
        if (!result.response) return;
      }
    }
    await atomic(file, ext === "pbb" ? data : Buffer.from(data));
    if (ext === "pbb") {
      allowed.add(file);
      await remember(file);
    }
    return file;
  },
  async tiffPreview(data) {
    return (
      "data:image/png;base64," +
      (await sharp(Buffer.from(data)).png().toBuffer()).toString("base64")
    );
  },
  async encode({ data, ext, quality }) {
    let img = sharp(Buffer.from(data));
    if (ext === "tiff") {
      // The default JPEG-compressed TIFF drops alpha. Decode the final bytes
      // for Chromium, which cannot display TIFF directly.
      return img.tiff({ compression: "deflate" }).toBuffer();
    }
    if (ext === "jpg") img = img.flatten({ background: "white" });
    if (ext === "bmp") {
      const {
        data: raw,
        info: { width, height },
      } = await img
        .flatten({ background: "white" })
        .toColourspace("srgb")
        .raw()
        .toBuffer({ resolveWithObject: true });
      const stride = (width * 3 + 3) & ~3,
        b = Buffer.alloc(54 + height * stride);
      b.write("BM");
      for (const [offset, v] of [
        [2, b.length],
        [10, 54],
        [14, 40],
        [18, width],
        [22, height],
        [26, 1],
        [28, 24],
      ])
        b.writeUInt32LE(v, offset);
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++)
          for (let j = 0; j < 3; j++)
            b[54 + y * stride + x * 3 + j] =
              raw[((height - 1 - y) * width + x) * 3 + 2 - j];
      return b;
    }
    return img.toFormat(ext === "jpg" ? "jpeg" : ext, { quality }).toBuffer();
  },
  copy(bytes) {
    clipboard.writeImage(nativeImage.createFromBuffer(Buffer.from(bytes)));
  },
  paste() {
    return clipboard.readImage().toDataURL();
  },
  async backupRecovery() {
    // Preserve an unreadable session before any subsequent autosave.
    await fs.copyFile(
      recovery,
      path.join(dir, "session-damaged-" + Date.now() + ".json"),
    );
  },
  recover(data) {
    return (queue = queue.catch(() => {}).then(() => atomic(recovery, data)));
  },
  quit() {
    queue.then(
      () => win.destroy(),
      () => win.destroy(),
    );
  },
};
app.whenReady().then(async () => {
  await fs.mkdir(dir, { recursive: true });
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1440,
    height: 940,
    minWidth: 880,
    minHeight: 600,
    show: !verify,
    backgroundColor: "#22232a",
    icon: path.join(__dirname, "paint.ico"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.on("close", (e) => {
    if (!win.webContents.isCrashed()) {
      e.preventDefault();
      win.webContents.send("close");
    }
  });
  if (verify) {
    win.webContents.on("console-message", (e) => console.log(e.message));
    setTimeout(() => app.exit(2), 60000);
    actions.verify = async ({ report, error }) => {
      console.log(report, error || "");
      await fs.writeFile(
        path.join(tmp, "preview.png"),
        (await win.webContents.capturePage()).toPNG(),
      );
      await fs.writeFile(path.join(tmp, "results.txt"), report + (error || ""));
      app.exit(error ? 1 : 0);
    };
  }
  ipcMain.handle("editor", (e, action, arg) => {
    if (
      e.senderFrame === win.webContents.mainFrame &&
      Object.hasOwn(actions, action)
    )
      return actions[action](arg);
  });
  win.loadFile("index.html");
});
