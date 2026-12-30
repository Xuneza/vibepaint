// End-to-end regressions. Every profile, input and output lives under verification.
const { _electron } = require("playwright-core"),
  fs = require("node:fs"),
  path = require("node:path"),
  sharp = require("sharp"),
  assert = require("node:assert/strict");
const root = path.resolve("verification/qa-" + Date.now()),
  packaged = process.argv.includes("--packaged");
fs.mkdirSync(root, { recursive: true });
let app,
  p,
  seq = 0;
const errors = [],
  file = (name) => path.join(root, name),
  loc = (s) => p.locator(s),
  wait = (t = 90) => p.waitForTimeout(t),
  key = async (k) => {
    await p.keyboard.press(k);
    await wait(50);
  },
  field = (n) => loc('dialog [name="' + n + '"]'),
  ok = async () => {
    await loc("dialog .primary").click();
    await wait();
  },
  cancel = async () => {
    await loc("dialog button[type=button]").click();
    await wait();
  };
async function launch(profile, session, documentPath) {
  const dir = file(profile);
  fs.mkdirSync(dir, { recursive: true });
  if (session !== undefined)
    fs.writeFileSync(path.join(dir, "session.json"), session);
  app = await _electron.launch({
    executablePath: packaged
      ? path.resolve("dist/win-unpacked/Paint but Better.exe")
      : require("electron"),
    args: [
      ...(packaged ? [] : ["."]),
      "--user-data-dir=" + dir,
      ...(documentPath ? [documentPath] : []),
    ],
  });
  assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), dir);
  p = await app.firstWindow();
  p.setDefaultTimeout(4500);
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  p.on("crash", () => errors.push("renderer crashed"));
  await app.evaluate(({ dialog, clipboard }) => {
    let image;
    clipboard.writeImage = (i) => (image = i);
    clipboard.readImage = () => image;
    dialog.showOpenDialog = async () => ({ filePaths: [global.inputPath] });
    dialog.showSaveDialog = async () => ({ filePath: global.outputPath });
    dialog.showMessageBox = async () => ({ response: 0 });
  });
  await loc(".row").first().waitFor();
  await wait(250);
}
async function close() {
  if (!app) return;
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  await app.close().catch(() => {});
  app = null;
}
async function menu(group, item) {
  await loc("#menus").getByText(group, { exact: true }).click();
  await loc("#menu").getByRole("button", { name: item, exact: true }).click();
  await wait();
}
const frame = async () => ({
  bounds: await loc("#paper").boundingBox(),
  zoom: await loc("#percent").innerText(),
  dims: (await loc("#info").innerText()).match(/\d+ × \d+ px/)[0],
});
async function point(x, y) {
  const r = await loc("#paper").boundingBox();
  return [r.x + r.width * x, r.y + r.height * y];
}
async function drag(x, y, X, Y, button = "left") {
  await p.mouse.move(...(await point(x, y)));
  await p.mouse.down({ button });
  await p.mouse.move(...(await point(X, Y)), { steps: 12 });
  await p.mouse.up({ button });
  await wait();
}
async function click(x, y, button = "left") {
  await p.mouse.click(...(await point(x, y)), { button });
  await wait();
}
async function open(name, bad = false) {
  const count = await loc(".tab").count();
  await app.evaluate((_, f) => (global.inputPath = f), file(name));
  await key("Control+o");
  if (!bad) await loc(".tab").nth(count).waitFor();
  await wait();
}
async function dest(name) {
  const target = name ? file(name) : null;
  await app.evaluate((_, f) => (global.outputPath = f), target);
  return target;
}
async function saved(target) {
  for (let i = 0; i < 70 && !fs.existsSync(target); i++) await wait(50);
  assert(fs.existsSync(target), target);
  return fs.readFileSync(target);
}
async function save() {
  const target = await dest("project" + seq++ + ".pbb");
  await key("Control+Shift+s");
  return JSON.parse(await saved(target));
}
async function output(
  format = "PNG",
  scale = 1,
  quality = 92,
  preview = false,
) {
  const target = await dest("export" + seq++ + "." + format.toLowerCase());
  await key("Control+Shift+e");
  await field("Format").selectOption({ label: format });
  await field("Scale").selectOption({ label: scale + "×" });
  await field("Quality").fill(String(quality));
  let decoded;
  if (preview) {
    await wait(200);
    decoded = await loc("#preview").evaluate(async (img) => {
      await img.decode();
      if (img.src.startsWith("data:")) return img.src.split(",")[1];
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext("2d").drawImage(img, 0, 0);
      return c.toDataURL().split(",")[1];
    });
  }
  await ok();
  const bytes = await saved(target);
  if (format === "BMP") return bytes;
  const img = await rgba(bytes);
  if (decoded) {
    const sample = await rgba(Buffer.from(decoded, "base64"));
    assert(sample.data.equals(img.data), "Preview does not match file");
  }
  return img;
}
async function rgba(bytes) {
  const {
    data,
    info: { width: w, height: h },
  } = await sharp(bytes)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    w,
    h,
    data,
    at: (x, y) => [...data.subarray(4 * (x + w * y), 4 * (x + w * y + 1))],
  };
}
async function drop(name, text) {
  await p.evaluate(
    ({ name, text }) => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([text], name));
      window.dispatchEvent(
        new DragEvent("drop", { dataTransfer, cancelable: true }),
      );
    },
    { name, text },
  );
  await wait(200);
}
async function exportsQA() {
  const w = 48,
    h = 32,
    src = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++)
    src.set(
      i % w < 16
        ? [0, 0, 0, 0]
        : i % w < 32
          ? [255, 0, 0, 128]
          : [24, 98, 210, 255],
      4 * i,
    );
  await sharp(src, { raw: { width: w, height: h, channels: 4 } })
    .png()
    .toFile(file("alpha.png"));
  await open("alpha.png");
  for (const s of [1, 2, 4, 8, 16]) {
    const im = await output("TIFF", s, s === 1 ? 1 : 100, true);
    assert.deepEqual([im.w, im.h], [w * s, h * s]);
    const expected = await sharp(src, {
      raw: { width: w, height: h, channels: 4 },
    })
      .resize(w * s, h * s, { kernel: "nearest" })
      .raw()
      .toBuffer();
    assert(im.data.equals(expected), "TIFF pixels " + s);
  }
  for (const fmt of ["PNG", "WebP", "GIF", "JPG", "BMP"]) {
    const im = await output(fmt, 2);
    if (fmt === "BMP") {
      assert.equal(im.readInt32LE(18), 96);
      assert.equal(im.readInt32LE(22), 64);
      assert.deepEqual([...im.slice(54, 57)], [255, 255, 255]);
      continue;
    }
    assert.deepEqual([im.w, im.h], [96, 64]);
    if (fmt === "JPG") assert(im.at(2, 5).every((n) => n >= 249));
    else {
      assert.equal(im.at(4, 5)[3], 0);
      if (fmt !== "GIF") assert.equal(im.at(48, 5)[3], 128);
    }
    assert.equal(im.at(90, 5)[3], 255);
  }
  await key("e");
  await loc("#options input[type=number]").first().fill("4");
  await loc("#options input[type=number]").first().blur();
  await drag(0.75, 0.4, 0.95, 0.4);
  assert.equal((await output("TIFF", 2, 92, true)).at(80, 25)[3], 0);
  console.log(
    "QA-01 passed: TIFF preview, RGBA, 5 scales, erased pixels and five other encoders",
  );
  for (const fmt of ["JPG", "WebP"])
    for (const quality of [1, 100]) {
      const im = await output(fmt, 1, quality);
      assert.deepEqual([im.w, im.h], [w, h]);
    }
  const original = await frame();
  await dest(null);
  await key("Control+Shift+e");
  await ok();
  fs.writeFileSync(file("existing.png"), "keep");
  await dest("existing");
  await key("Control+Shift+e");
  await ok();
  assert.equal(fs.readFileSync(file("existing.png"), "utf8"), "keep");
  await dest("missing/export.png");
  await key("Control+Shift+e");
  await ok();
  await wait(200);
  assert.match(await loc("#toast").textContent(), /writable folder/);
  assert.deepEqual(await frame(), original);
  console.log("Canceled, overwrite-declined and unwritable paths passed");
}
async function projectsQA() {
  const valid = await save();
  await key("b");
  await drag(0.1, 0.7, 0.4, 0.7);
  const before = await output(),
    tabs = await loc(".tab").allTextContents();
  assert(tabs.at(-1).includes("•"));
  const raster = valid.layers[0];
  const broken = [
    "{",
    "",
    "null",
    "[]",
    "{}",
    JSON.stringify({ ...valid, format: "PBB9" }),
    ...[
      { w: 0 },
      { h: null },
      { name: [] },
      { guides: {} },
      { layers: null },
      { layers: [] },
      { layers: [null] },
      { layers: [{ type: "future", attrs: {} }] },
      { layers: [{ ...raster, attrs: {} }] },
      { layers: [{ ...raster, src: "data:image/png;base64,AAAA" }] },
      { active: 42 },
    ].map((x) => JSON.stringify({ ...valid, ...x })),
  ];
  for (const bad of broken) {
    fs.writeFileSync(file("bad.pbb"), bad);
    await open("bad.pbb", true);
    assert.match(await loc("#toast").textContent(), /damaged|unsupported/);
    assert.deepEqual(await loc(".tab").allTextContents(), tabs);
  }
  await menu("File", "Open recent");
  await ok();
  assert.match(await loc("#toast").textContent(), /damaged/);
  await drop("bad.PBB", "{");
  assert.deepEqual(await loc(".tab").allTextContents(), tabs);
  assert((await output()).data.equals(before.data));
  await key("Control+z");
  assert(!(await output()).data.equals(before.data));
  await key("Control+y");
  assert((await output()).data.equals(before.data));
  await drop("valid.pbb", JSON.stringify(valid));
  assert.equal(await loc(".tab").count(), tabs.length + 1);
  const savedProject = await save();
  assert.deepEqual(savedProject.layers, valid.layers);
  await close();
  await launch(
    "mixed",
    JSON.stringify([null, valid, { ...valid, layers: [] }, valid]),
  );
  await ok();
  await wait(350);
  assert.equal(await loc(".tab").count(), 2);
  assert.match(await loc("#toast").textContent(), /damaged/);
  assert(
    fs.readdirSync(file("mixed")).some((s) => s.startsWith("session-damaged-")),
  );
  await close();
  await launch("truncated", "{");
  assert.match(await loc("#toast").textContent(), /damaged/);
  await open("alpha.png");
  assert.equal(await loc(".tab").count(), 2);
  await close();
  await launch("startup-invalid", undefined, file("bad.pbb"));
  assert.match(await loc("#toast").textContent(), /damaged/);
  fs.writeFileSync(file("existing.pbb"), JSON.stringify(valid));
  await close();
  await launch("startup-valid", undefined, file("existing.pbb"));
  await p.context().setOffline(true);
  await loc(".tab").nth(1).waitFor();
  assert.deepEqual((await save()).layers, valid.layers);
  await key("b");
  await click(0.3, 0.3);
  assert(await loc("#undo").isEnabled());
  assert.deepEqual(errors, []);
  console.log(
    "QA-02 passed: corrupt files, recent, drop, mixed and malformed sessions, artwork and undo",
  );
}
async function historyQA() {
  await loc("#tabs button").last().click();
  await key("d");
  await drag(0.2, 0.2, 0.8, 0.8);
  await key("u");
  await drag(0.3, 0.4, 0.7, 0.6);
  const original = await output();
  for (const [x, y, X, Y] of [
    [0.25, 0.25, 0.75, 0.75],
    [0.15, 0.18, 0.6, 0.68],
  ]) {
    if (x !== 0.25) {
      await loc("#zoom button").nth(1).click();
      await key("h");
      await drag(0.5, 0.5, 0.54, 0.55);
    }
    const before = await frame();
    await key("c");
    await drag(x, y, X, Y);
    await key("Enter");
    const after = await frame(),
      cropped = await output();
    assert.notEqual(after.dims, before.dims);
    await key("Control+z");
    assert.deepEqual(await frame(), before);
    assert((await output()).data.equals(original.data));
    await key("Control+y");
    assert.deepEqual(await frame(), after);
    assert((await output()).data.equals(cropped.data));
    await key("Control+z");
  }
  for (const action of [
    "Resize image",
    "Resize canvas",
    "Rotate right",
    "Flip image horizontally",
    "Flip image vertically",
  ]) {
    const before = await frame();
    await menu("Image", action);
    if (action.startsWith("Resize")) {
      await field("Width").fill("760");
      await ok();
    }
    const after = await frame();
    await key("Control+z");
    assert.deepEqual(await frame(), before, action + " undo");
    assert((await output()).data.equals(original.data), action + " pixels");
    await key("Control+y");
    assert.deepEqual(await frame(), after);
    await key("Control+z");
  }
  console.log(
    "QA-03 passed: centered and panned off-center crop, image and canvas resize, rotation and flips",
  );
}
async function run() {
  console.log(root);
  if (process.argv.includes("--extended")) return extended();
  await launch("isolated");
  await exportsQA();
  await projectsQA();
  await historyQA();
  assert.deepEqual(errors, []);
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(close);
const option = (name) => loc('#options [name="' + name + '"]');
const set = async (el, value) => {
  await el.fill(String(value));
  await el.blur();
};
const control = (name) => p.getByRole("button", { name, exact: true });
const pick = async (color) => set(loc("#hex"), color);
const purple = [103, 71, 237, 255],
  white = [255, 255, 255, 255],
  black = [0, 0, 0, 255];
async function fixture(name, w, h, pixel) {
  const pixels = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) pixels.set(pixel(x, y), 4 * (x + y * w));
  await sharp(pixels, { raw: { width: w, height: h, channels: 4 } })
    .png()
    .toFile(file(name + ".png"));
  await open(name + ".png");
}
const blank = async (name = "blank", size = 64) =>
  fixture(name, size, size, () => white);
async function tabs() {
  await blank("one");
  await key("g");
  await click(0.5, 0.5);
  let a = await save(),
    first = "project" + (seq - 1) + ".pbb";
  await blank("two");
  await pick("#ff0000");
  await key("g");
  await click(0.5, 0.5);
  const b = await save(),
    second = "project" + (seq - 1) + ".pbb";
  assert.notEqual(a.layers[0].src, b.layers[0].src);
  await loc(".tab").nth(1).click();
  await key("Control+z");
  assert.deepEqual((await output()).at(1, 1), white);
  await key("Control+s");
  await wait(200);
  assert.notEqual(
    JSON.parse(fs.readFileSync(file(first))).layers[0].src,
    a.layers[0].src,
  );
  assert.equal(
    JSON.parse(fs.readFileSync(file(second))).layers[0].src,
    b.layers[0].src,
  );
  await loc(".tab").nth(2).click();
  assert.deepEqual((await output()).at(1, 1), [255, 0, 0, 255]);
  await key("Control+z");
  await loc(".tab").nth(1).click();
  await key("Control+y");
  assert.deepEqual((await output()).at(1, 1), purple);
  await menu("File", "Open recent");
  await field("File").selectOption({ label: file(second) });
  await ok();
  assert.deepEqual((await output()).at(1, 1), [255, 0, 0, 255]);
  await drop("one.PBB", JSON.stringify(a));
  assert.deepEqual((await output()).at(1, 1), purple);
}
async function pixels() {
  await blank("pixel", 32);
  await key("p");
  await click(0.25, 0.25);
  let im = await output();
  assert.equal(im.data.filter((v, i) => i % 4 === 0 && v !== 255).length, 1);
  await key("]");
  assert.equal(await option("Size").inputValue(), "2");
  await key("[");
  await control("Pixel art mode").click();
  await click(0.75, 0.75);
  im = await output();
  assert.equal(im.data.filter((v, i) => i % 4 === 0 && v !== 255).length, 2);
  await control("Pixel art mode").click();
  await key("b");
  await set(option("Size"), 6);
  await control("Stroke settings").click();
  await field("Stabilization").fill("75");
  await ok();
  await control("Brushes").click();
  await control("Save current brush").click();
  await field("Name").fill("QA pen");
  await ok();
  await control("Soft").click();
  await control("QA pen").click();
  assert.equal(await option("Size").inputValue(), "6");
  await control("Stroke settings").click();
  assert.equal(await field("Stabilization").inputValue(), "75");
  assert(await field("Pen pressure").isChecked());
  await cancel();
  const cdp = await p.context().newCDPSession(p);
  for (const [u, force] of [
    [0.25, 0.25],
    [0.75, 1],
  ]) {
    const [x, y] = await point(u, 0.75);
    for (const type of ["mousePressed", "mouseReleased"])
      await cdp.send("Input.dispatchMouseEvent", {
        type,
        x,
        y,
        pointerType: "pen",
        force,
        button: "left",
        buttons: type === "mousePressed" ? 1 : 0,
        clickCount: 1,
      });
  }
  await cdp.detach();
  await wait();
  const pressureImage = await output();
  const inkCount = (x) =>
    Array.from({ length: 8 }, (_, i) => pressureImage.at(x, 20 + i)[0]).filter(
      (r) => r < 250,
    ).length;
  assert(
    inkCount(24) > inkCount(8) && inkCount(8) > 0,
    "higher pen pressure increases width",
  );
  await drag(0.1, 0.5, 0.9, 0.5);
  im = await output();
  assert(im.at(15, 16).every((v, i) => Math.abs(v - purple[i]) <= 2));
  // A stabilized stroke still finishes where the pointer lifts.
  assert(im.at(30, 16).every((v, i) => Math.abs(v - purple[i]) <= 2));
  assert.deepEqual(im.at(30, 11), white);
}
async function colors() {
  await blank("colors");
  await loc("#swatches button").nth(10).click({ button: "right" });
  await key("p");
  await click(0.5, 0.5, "right");
  const im = await output();
  assert(im.data.some((v, i) => i % 4 === 0 && v === 239));
  await key("x");
  assert.equal(await loc("#hex").inputValue(), "#EF4444");
  await control("Add favorite").click();
  await set(loc("#alpha"), 50);
  await click(0.25, 0.25);
  const a = await output();
  assert(a.data.some((v, i) => i % 4 === 1 && v >= 159 && v <= 164));
  await set(loc("#alpha"), 100);
  await key("d");
  await loc("#options select").first().selectOption("Radial");
  await control("Gradient stops").click();
  await field("Start").fill("#000000");
  await field("End").fill("#ffffff");
  await field("Middle (optional)").fill("#ff0000");
  await ok();
  await drag(0.5, 0.5, 0.9, 0.5);
  const g = await output();
  assert(g.at(44, 32)[0] > 220 && g.at(44, 32)[1] < 35);
  assert.deepEqual(g.at(3, 3), white);
  await close();
  await launch("colors");
  if (await loc("dialog").isVisible()) await cancel();
  await control("Palettes").click();
  await loc("#menu").getByText("Favorites", { exact: true }).click();
  assert.equal(
    await loc("#swatches button")
      .first()
      .getAttribute("title")
      .then((x) => x.slice(0, 7)),
    "#ef4444",
  );
}
async function fills() {
  await fixture("wall", 64, 64, (x, y) =>
    x === 32 ? black : x < 12 ? [248, 248, 248, 255] : white,
  );
  await key("g");
  await set(option("Tolerance"), 0);
  await click(0.3, 0.5);
  let im = await output();
  assert.deepEqual(im.at(10, 5), [248, 248, 248, 255]);
  assert.deepEqual(im.at(50, 5), white);
  assert.deepEqual(im.at(25, 5), purple);
  await key("Control+z");
  await set(option("Tolerance"), 10);
  await loc("#options select").first().selectOption("Global");
  await click(0.3, 0.5);
  im = await output();
  assert.deepEqual(im.at(10, 5), purple);
  assert.deepEqual(im.at(50, 5), purple);
  assert.deepEqual(im.at(32, 6), black);
  await key("Control+z");
  await menu("Layer", "New layer");
  await loc("#options select").first().selectOption("Contiguous");
  await option("All layers").check();
  await click(0.3, 0.5);
  im = await output();
  assert.deepEqual(im.at(50, 5), white);
  assert.deepEqual(im.at(10, 5), purple);
  await fixture("gap", 64, 64, (x, y) =>
    x === 32 && y !== 10 ? black : white,
  );
  await key("g");
  await set(option("Close gaps"), 1);
  await click(0.25, 0.5);
  im = await output();
  assert.deepEqual(im.at(55, 30), white);
  assert.deepEqual(im.at(15, 30), purple);
  await key("e");
  await set(option("Size"), 6);
  const mode = loc("#options select").first();
  for (const [i, name] of [
    "Secondary",
    "Replace color",
    "Transparent",
  ].entries()) {
    await mode.selectOption(name);
    await click(0.25, 0.25 + i * 0.2);
    const px = (await output()).at(16, Math.floor(64 * (0.25 + i * 0.2)));
    assert.deepEqual(px, i === 2 ? [0, 0, 0, 0] : white);
  }
}
async function masks() {
  await blank("mask");
  await key("m");
  await drag(0.1, 0.2, 0.5, 0.8);
  await option("Mode").selectOption("Add");
  await drag(0.5, 0.2, 0.9, 0.8);
  await option("Mode").selectOption("Subtract");
  await drag(0.35, 0.2, 0.65, 0.8);
  await option("Mode").selectOption("Intersect");
  await drag(0.15, 0.15, 0.75, 0.65);
  await key("g");
  await click(0.2, 0.4);
  let im = await output();
  for (const [x, color] of [
    [4, white],
    [15, purple],
    [32, white],
    [45, purple],
    [53, white],
  ])
    assert.deepEqual(im.at(x, 27), color);
  await menu("Edit", "Invert selection");
  await pick("#ff0000");
  await click(0.05, 0.05);
  im = await output();
  assert.deepEqual(im.at(15, 27), purple);
  assert.deepEqual(im.at(4, 27), [255, 0, 0, 255]);
  await key("Control+d");
  assert(!(await loc("#info").innerText()).includes("Selection"));
  await key("w");
  await option("Mode").selectOption("Replace");
  await click(0.25, 0.4);
  await key("Delete");
  im = await output();
  assert.equal(im.at(15, 27)[3], 0);
  assert.deepEqual(im.at(45, 27), purple);
  for (const type of ["Freehand", "Polygonal"]) {
    await blank(type);
    await key("l");
    await loc("#options select").first().selectOption(type);
    const points = [
      [0.2, 0.2],
      [0.8, 0.2],
      [0.5, 0.8],
    ];
    if (type === "Freehand") {
      await p.mouse.move(...(await point(...points[0])));
      await p.mouse.down();
      for (const pt of points.slice(1))
        await p.mouse.move(...(await point(...pt)), { steps: 5 });
      await p.mouse.up();
    } else {
      for (const pt of points) await click(...pt);
      await key("Enter");
    }
    await key("Delete");
    im = await output();
    assert.equal(im.at(32, 25)[3], 0);
    assert.deepEqual(im.at(54, 54), white);
  }
}
async function cut() {
  await fixture("cut", 64, 64, (x, y) =>
    x < 32 ? [255, 0, 0, 128] : [0, 0, 0, 0],
  );
  await key("m");
  await drag(0.25, 0.25, 0.75, 0.75);
  await key("Control+x");
  await loc("#toast").filter({ hasText: "Copied to clipboard" }).waitFor();
  let im = await output();
  assert.equal(im.at(20, 20)[3], 0);
  assert.equal(im.at(5, 5)[3], 128);
  await loc("#tabs button").last().click();
  await key("Control+v");
  await wait(200);
  im = await output();
  assert.deepEqual([im.w, im.h], [32, 32]);
  assert.deepEqual(im.at(8, 8), [255, 0, 0, 128]);
  assert.equal(im.at(24, 8)[3], 0);
}
async function extended() {
  await Promise.resolve();
  let failures = 0;
  for (const f of [
    tabs,
    pixels,
    colors,
    fills,
    masks,
    cut,
    redactions,
    typography,
    shapes,
    groups,
    workspace,
    transforms,
    preferences,
    effects,
  ]) {
    if (process.argv.includes("--only") && !process.argv.includes(f.name))
      continue;
    try {
      await launch(f.name);
      await f();
      assert.deepEqual(errors, []);
      console.log(f.name, "PASS");
    } catch (e) {
      console.log(
        f.name,
        "FAIL",
        e.message.slice(0, 310),
        e.stack
          .split("\n")
          .filter((s) => s.includes("qa.cjs"))
          .slice(0, 2),
      );
      failures++;
      await p
        ?.screenshot({ path: file(f.name + "-failure.png") })
        .catch(() => {});
    } finally {
      await close();
      errors.length = 0;
    }
  }
  assert.equal(failures, 0);
}
async function redactions() {
  await blank("text", 256);
  await key("t");
  await click(0.25, 0.35);
  await p.keyboard.type("Secret");
  await click(0.95, 0.9);
  const orig = await output();
  assert(orig.data.some((x) => x < 180));
  for (const zoom of [1, 1.25]) {
    if (zoom > 1) await control("Zoom in").click();
    await key("u");
    await loc("#options select").first().selectOption("Redact");
    await drag(0.2, 0.3, 0.8, 0.65);
    for (const s of [1, 2, 4]) {
      const im = await output("PNG", s);
      for (const x of [53, 100, 202])
        for (const y of [79, 115, 164])
          assert.deepEqual(im.at(x * s, y * s), black);
      assert.deepEqual(im.at(49 * s, 100 * s), white);
      assert.deepEqual(im.at(207 * s, 100 * s), white);
    }
    await key("Control+z");
  }
}
async function typography() {
  await key("t");
  await click(0.25, 0.35);
  await p.keyboard.insertText("Hello Ω");
  await click(0.9, 0.9);
  await menu("Edit", "Text style");
  await field("Font").fill("Arial");
  await field("Tracking").fill("40");
  await field("Outline").fill("2");
  await field("Shadow").check();
  await ok();
  const doc = await save(),
    name = "project" + (seq - 1) + ".pbb";
  await open(name);
  const attr = (await save()).layers.at(-1).attrs;
  assert.equal(attr.text, "Hello Ω");
  assert.equal(attr.fontFamily, "Arial");
  assert.equal(attr.charSpacing, 40);
  assert.equal(attr.strokeWidth, 2);
  assert(attr.shadow);
  await key("v");
  await p.mouse.dblclick(...(await point(0.28, 0.37)));
  await key("Control+a");
  await p.keyboard.insertText("Edited 文");
  await click(0.9, 0.9);
  assert.equal((await save()).layers.at(-1).attrs.text, "Edited 文");
  await key("Control+z");
  assert.equal(
    (await save()).layers.at(-1).attrs.text,
    doc.layers.at(-1).attrs.text,
  );
  await menu("Layer", "Rasterize layer");
  assert.equal((await save()).layers.at(-1).type, "image");
  await key("p");
  await click(0.5, 0.5);
  await key("Control+z");
  await key("Control+z");
  assert.equal((await save()).layers.at(-1).attrs.text, "Hello Ω");
}
async function shapes() {
  await key("u");
  await p.keyboard.down("Shift");
  await drag(0.2, 0.2, 0.35, 0.6);
  await p.keyboard.up("Shift");
  const box = (await save()).layers.at(-1).attrs;
  assert(Math.abs(box.width - box.height) < 1e-8);
  for (const label of ["Arrow", "Number"]) {
    await key("u");
    await loc("#options select").first().selectOption(label);
    await drag(0.4, 0.4, 0.7, 0.65);
  }
  const orig = await save();
  await open("project" + (seq - 1) + ".pbb");
  assert.equal(orig.layers.at(-1).attrs.text, "1");
  await loc(".row span")
    .getByText("Arrow", { exact: true })
    .or(loc(".row span").filter({ hasText: "Arrow" }))
    .first()
    .click();
  await menu("Edit", "Shape style");
  await field("Fill").fill("#ff8888");
  await ok();
  const a = (await save()).layers.at(-2);
  assert.equal(a.attrs.fill, "#ff8888");
  assert.deepEqual(a.points, orig.layers.at(-2).points);
  await loc(".row span").filter({ hasText: "Rectangle" }).click();
  await key("v");
  const r = await loc("#paper").boundingBox(),
    x = r.x + r.width * 0.2,
    y = r.y + r.height * 0.2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x - 30, y - 30, { steps: 5 });
  await p.mouse.up();
  await wait();
  assert((await save()).layers[2].attrs.scaleX > 1);
}
async function groups() {
  await key("g");
  await click(0.3, 0.3);
  await control("Add layer").click();
  await menu("Layer", "Rename");
  await field("Name").fill("Upper");
  await ok();
  await pick("#ff0000");
  await click(0.4, 0.4);
  await control("Lower").click();
  assert.deepEqual((await output()).at(10, 10), purple);
  await control("Raise").click();
  await loc("#panel select").selectOption("multiply");
  await loc("#panel input").evaluate((el) => {
    el.value = 50;
    for (const t of ["input", "change"]) el.dispatchEvent(new Event(t));
  });
  let im = await output();
  assert(Math.abs(im.at(1, 1)[1] - 35) <= 1);
  await menu("Layer", "Group layers");
  await field("Name").fill("Art");
  await loc("dialog input[type=checkbox]").nth(1).check();
  await ok();
  await control("Art").click();
  assert.equal(await loc(".row").count(), 2);
  await control("Art").click();
  await menu("Layer", "Ungroup");
  assert.equal(await control("Art").count(), 0);
  await key("Control+z");
  assert.equal(await control("Art").count(), 1);
  await key("Control+y");
  await control("Toggle visibility").last().click();
  await menu("Layer", "Merge visible");
  assert.equal(await loc(".row").count(), 2);
  await menu("Layer", "Flatten image");
  assert.equal(await loc(".row").count(), 1);
  await key("Control+z");
  await key("Control+z");
  assert.equal(await loc(".row").count(), 3);
  assert.equal((await save()).layers[0].attrs.visible, false);
  assert((await output()).data.equals(im.data));
}
async function workspace() {
  const [x, y] = await point(0.35, 0.45);
  await p.mouse.move(x, y);
  await p.mouse.wheel(0, -120);
  await wait(200);
  const [x2, y2] = await point(0.35, 0.45);
  assert(Math.abs(x2 - x) < 1 && Math.abs(y2 - y) < 1);
  await key("h");
  await drag(0.5, 0.5, 0.55, 0.55);
  assert((await point(0.35, 0.45))[0] > x2);
  await menu("View", "Fit canvas");
  await menu("View", "Rulers");
  const overlay = () =>
    loc("#overlay").evaluate(
      (el) => el.getContext("2d").getImageData(4, 4, 1, 1).data[3],
    );
  assert.equal(await overlay(), 255);
  await menu("View", "Rulers");
  assert.equal(await overlay(), 0);
  await key("Control+g");
  assert(
    await p.evaluate(() => {
      const el = document.querySelector("#overlay"),
        ctx = el.getContext("2d"),
        r = document.querySelector("#paper").getBoundingClientRect(),
        o = el.getBoundingClientRect();
      return (
        ctx.getImageData(
          Math.round(r.left - o.left),
          Math.round(r.top - o.top + 10),
          1,
          1,
        ).data[3] > 0
      );
    }),
  );
  await menu("View", "Add guide");
  await field("Position").fill("360");
  await ok();
  await key("u");
  await loc("#options select").nth(1).selectOption("Solid");
  await drag(0.1, 0.2, 0.2, 0.4);
  await drag(0.15, 0.3, 0.352, 0.3);
  const d = await save();
  assert.equal(d.guides[0].at, 360);
  assert(Math.abs(d.layers.at(-1).attrs.left - 360) < 0.1);
}
async function transforms() {
  await fixture("corners", 96, 64, (x, y) =>
    x < 12 && y < 12 ? black : white,
  );
  const orig = await output();
  for (const [action, x, y] of [
    ["Rotate right", 60, 4],
    ["Rotate left", 4, 90],
    ["Flip image horizontally", 90, 4],
    ["Flip image vertically", 4, 60],
  ]) {
    await menu("Image", action);
    assert.deepEqual((await output()).at(x, y), black);
    await key("Control+z");
  }
  await menu("Image", "Resize canvas");
  await field("Width").fill("150");
  await ok();
  const canvas = await output();
  assert.deepEqual(canvas.at(3, 3), black);
  assert.equal(canvas.at(130, 5)[3], 0);
  await menu("Image", "Crop to content");
  assert((await output()).data.equals(orig.data));
  await key("Control+t");
  await field("Angle").fill("33");
  await key("Escape");
  await wait();
  assert((await output()).data.equals(orig.data));
  await key("Control+t");
  await field("Angle").fill("30");
  await ok();
  assert.equal((await save()).layers[0].attrs.angle, 30);
  await key("Control+z");
  await menu("Edit", "Distort raster");
  await field("Top").fill("25");
  await ok();
  assert.equal((await output()).at(0, 0)[3], 0);
  await key("Control+z");
  assert((await output()).data.equals(orig.data));
}
async function preferences() {
  assert(await p.evaluate(() => document.documentElement.matches(".dark")));
  await menu("File", "Preferences");
  await field("Left-handed").check();
  await field("Theme").selectOption("Light");
  await field("History MB").fill("64");
  await ok();
  await menu("View", "Customize toolbar");
  await field("Crop").uncheck();
  await ok();
  await menu("Help", "Keyboard shortcuts");
  await field("Pencil").fill("Q");
  await ok();
  const grip = await loc("#resize").boundingBox();
  await p.mouse.move(grip.x + 2, grip.y + 40);
  await p.mouse.down();
  await p.mouse.move(335, grip.y + 40, { steps: 6 });
  await p.mouse.up();
  await wait();
  const panelWidth = (await loc("#side").boundingBox()).width;
  assert(panelWidth > 310);
  await close();
  await launch("preferences");
  assert.equal(
    (await loc("#side").boundingBox()).width,
    panelWidth,
    "sidebar width after restart",
  );
  assert(
    await p.evaluate(() => document.documentElement.matches(".left:not(.dark)")),
  );
  assert.equal(await control("Crop (C)").count(), 0);
  await key("q");
  assert((await loc("#info").innerText()).includes("Pencil"));
  await menu("File", "Preferences");
  assert.equal(await field("History MB").inputValue(), "64");
  await cancel();
  await menu("View", "Reset workspace");
  assert(
    await p.evaluate(() => document.documentElement.matches(".dark:not(.left)")),
  );
  assert.equal(await control("Crop (C)").count(), 1);
  assert.equal((await loc("#side").boundingBox()).width, 264);
}
async function effects() {
  await fixture("effects", 128, 128, (x, y) =>
    x < 64 ? [164, 90, 40, 255] : [40, 100, 180, 255],
  );
  const orig = await output();
  await key("m");
  await drag(0.15, 0.15, 0.85, 0.85);
  for (const name of [
    "Brightness",
    "Contrast",
    "Saturation",
    "Hue",
    "Grayscale",
    "Gaussian blur",
    "Sharpen",
    "Pixelate",
    "Sepia",
    "Color balance",
  ]) {
    const x = ["Gaussian blur", "Sharpen", "Pixelate"].includes(name) ? 63 : 40;
    await menu("Effects", name);
    await cancel();
    assert((await output()).data.equals(orig.data), name + " cancel");
    await menu("Effects", name);
    const n = field(name === "Color balance" ? "Red" : "Amount");
    await n.fill("25");
    await n.fill("60");
    await wait(350);
    const [X, Y] = await point((x + 0.5) / 128, 0.5);
    const preview = await loc("#surface").evaluate(
      (c, [x, y]) => {
        const r = c.getBoundingClientRect();
        return [
          ...c
            .getContext("2d")
            .getImageData(
              ((x - r.left) * c.width) / r.width,
              ((y - r.top) * c.height) / r.height,
              1,
              1,
            ).data,
        ];
      },
      [X, Y],
    );
    await ok();
    await wait(150);
    const im = await output();
    assert.deepEqual(im.at(5, 5), orig.at(5, 5), name + " selection");
    assert(!im.data.equals(orig.data), name + " changed");
    assert(
      im.at(x, 64).every((v, i) => Math.abs(v - preview[i]) <= 12),
      name + " preview " + preview + " " + im.at(x, 64),
    );
    // Reference pixels for the two-color fixture at 60% using libvips sRGB modulation.
    const reference = {
      Brightness: [247, 161, 108],
      Contrast: [185, 67, 0],
      Hue: [0, 127, 87],
      Saturation: [187, 74, 0],
      Grayscale: [135, 102, 83],
      Sepia: [150, 109, 74],
      "Gaussian blur": [103, 95, 108],
      Sharpen: [169, 94, 44],
      "Color balance": [224, 90, 40],
      Pixelate: [102, 95, 110],
    }[name];
    assert(
      reference.every((v, i) => Math.abs(im.at(x, 64)[i] - v) <= 2),
      name + " reference " + im.at(x, 64),
    );
    await key("Control+z");
    assert((await output()).data.equals(orig.data), name + " undo");
    await key("m");
    await drag(0.15, 0.15, 0.85, 0.85);
  }
}
