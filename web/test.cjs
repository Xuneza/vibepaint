const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  { once } = require("node:events");
const sharp = require("sharp");
const server = require("./serve.cjs")(0);
async function test() {
  await once(server, "listening");
  // Set WEB_URL to run the same checks against a hosted copy.
  const url =
    process.env.WEB_URL || "http://127.0.0.1:" + server.address().port + "/";
  const dir = path.resolve("verification/web");
  fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || "chrome",
    headless: true,
  });
  try {
    const ctx = await browser.newContext({
      isMobile: true,
      hasTouch: true,
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      acceptDownloads: true,
    });
    const p = await ctx.newPage(),
      errors = [];
    p.setDefaultTimeout(5000);
    p.on("pageerror", (e) => {
      console.error(e);
      errors.push(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text());
    });
    const l = (s) => p.locator(s),
      tap = (s) => l(s).first().tap();
    const shot = (name) =>
      p.screenshot({ path: path.join(dir, name + ".png"), scale: "css" });
    await p.goto(url);
    await l(".row").first().waitFor({ state: "attached" });
    await p.waitForFunction(() => !!navigator.serviceWorker.controller);
    await p.waitForTimeout(300);
    assert(
      await p.evaluate(() =>
        document.documentElement.classList.contains("dark"),
      ),
    );
    await shot("phone");
    async function action(section, item) {
      await tap('[aria-label="Main menu"]');
      await tap('#menu [aria-label="' + section + '"]');
      await tap('#menu [aria-label="' + item + '"]');
    }
    await action("File", "Preferences");
    await l('[name="Theme"]').selectOption("Light");
    await tap("dialog .primary");
    await p.reload();
    await l(".row").first().waitFor({ state: "attached" });
    assert(
      await p.evaluate(
        () => !document.documentElement.classList.contains("dark"),
      ),
    );
    await action("View", "Reset workspace");
    await p.waitForFunction(() =>
      document.documentElement.classList.contains("dark"),
    );
    console.log(
      "Dark default, Light persistence and dark workspace reset passed",
    );
    const box = await l("#paper").boundingBox();
    assert(box.width > 250 && box.x >= 0 && box.x + box.width <= 390);
    const session = await ctx.newCDPSession(p);
    const touch = (type, touchPoints) =>
      session.send("Input.dispatchTouchEvent", { type, touchPoints });
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await touch("touchStart", [{ x: x - 65, y }]);
    for (let n = -60; n <= 60; n += 5)
      await touch("touchMove", [{ x: x + n, y }]);
    await touch("touchEnd", []);
    await p.waitForFunction(() => !document.querySelector("#undo").disabled);
    await p.waitForTimeout(750);
    await tap("#undo");
    await tap("#redo");
    await tap("#colorsToggle");
    await tap('[aria-label="Add layer"]');
    assert.equal(await l(".row").count(), 3);
    await shot("panel");
    await tap("#dismissPanel");
    const download = async (fn, name) => {
      const out = path.join(dir, name),
        pending = p.waitForEvent("download");
      await fn();
      const d = await pending;
      await d.saveAs(out);
      return out;
    };
    const project = await download(
      () => tap('#save-project'),
      "test.pbb",
    );
    assert.equal(JSON.parse(fs.readFileSync(project)).layers.length, 3);
    await tap("#export");
    const png = await download(() => tap("dialog .primary"), "test.png");
    const { data, info } = await sharp(png)
      .raw()
      .toBuffer({ resolveWithObject: true });
    assert.equal(info.width, 900);
    assert.equal(info.height, 1200);
    assert(data[600 * 900 * 4 + 450 * 4] < 180, "Touch stroke missing");
    console.log(
      "Touch draw, undo/redo, layer creation, PBB and PNG download passed",
    );
    const input = p.waitForEvent("filechooser");
    await tap("#open");
    await (await input).setFiles(project);
    await l(".tab").nth(1).waitFor();
    assert.equal(await l(".row").count(), 3);
    await tap('#rail [title^="Hand"]');
    const before = await l("#paper").boundingBox();
    await touch("touchStart", [
      { x: x - 25, y, id: 1 },
      { x: x + 25, y, id: 2 },
    ]);
    await touch("touchMove", [
      { x: x - 50, y, id: 1 },
      { x: x + 50, y, id: 2 },
    ]);
    await touch("touchEnd", []);
    assert((await l("#paper").boundingBox()).width > before.width * 1.8);
    console.log("Project reopen and pinch passed");
    await tap('#rail [title^="Brush"]');
    await tap('[aria-label="Main menu"]');
    await tap('#menu [aria-label="Help"]');
    await tap('#menu [aria-label="Search commands"]');
    await l("#finderText").fill("four way");
    await shot("search");
    await tap("#finderList button");
    assert.equal(await p.getByLabel("Symmetry").inputValue(), "Four way");
    await p.getByLabel("Symmetry").selectOption("Off");
    await tap("#colorsToggle");
    await tap('#groups [aria-label="Brushes"]');
    assert((await l(".brushRow canvas").count()) >= 8);
    await shot("brushes");
    await tap('#groups [aria-label="Layers"]');
    await tap("#dismissPanel");
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: new URL(url).origin,
    });
    await p.keyboard.press("Control+c");
    await l("#toast").filter({ hasText: "Copied to clipboard" }).waitFor();
    // A different image on the system clipboard must win over the internal copy.
    await p.evaluate(async () => {
      const c = new OffscreenCanvas(40, 30);
      c.getContext("2d").fillRect(0, 0, 40, 30);
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": await c.convertToBlob() }),
      ]);
    });
    const rows = await l(".row").count();
    await p.keyboard.press("Control+v");
    await p.waitForFunction(
      (n) => document.querySelectorAll(".row").length === n + 1,
      rows,
    );
    await p.keyboard.press("Control+z");
    const manifest = await p.evaluate(async () => {
      const m = await (await fetch("manifest.json")).json();
      for (const i of m.icons) if (!(await fetch(i.src)).ok) throw Error(i.src);
      return m;
    });
    assert.equal(manifest.display, "standalone");
    const second = await ctx.newPage();
    await second.goto(url);
    await second.locator("#toast").filter({ hasText: "another tab" }).waitFor();
    assert.equal(await second.locator("dialog[open]").count(), 0);
    await second.close();
    await p.bringToFront();
    console.log(
      "Command search, brush previews, system clipboard, install manifest and second tab passed",
    );
    for (const [width, height] of [
      [320, 568],
      [844, 390],
      [768, 1024],
    ]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(200);
      await shot("screen-" + width);
      assert(
        await p.evaluate(
          () =>
            document.body.scrollWidth <= innerWidth &&
            document.querySelector("#stage").clientHeight > 100,
        ),
      );
    }
    await p.setViewportSize({ width: 390, height: 844 });
    await tap("#colorsToggle");
    await tap('[aria-label="Add layer"]');
    await tap("#dismissPanel");
    await p.waitForTimeout(2600);
    await ctx.setOffline(true);
    await p.reload();
    await tap("dialog .primary");
    await p.waitForFunction(
      () => document.querySelectorAll(".row").length === 4,
    );
    assert.deepEqual(errors, []);
    console.log(
      "Phone, landscape and tablet layouts, offline refresh and draft restoration passed",
    );
  } finally {
    await browser.close();
  }
}
test()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.close());
