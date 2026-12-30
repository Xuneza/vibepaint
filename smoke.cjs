const { _electron } = require("playwright-core"),
  path = require("path"),
  fs = require("fs"),
  assert = require("assert");
(async () => {
  const dir = path.resolve("verification/ui-" + Date.now());
  fs.mkdirSync(dir, { recursive: true });
  const packaged = process.argv.includes("--packaged");
  const app = await _electron.launch({
    executablePath: packaged
      ? path.resolve("dist/win-unpacked/Paint but Better.exe")
      : require("electron"),
    args: [...(packaged ? [] : ["."]), "--user-data-dir=" + dir],
    timeout: 15000,
  });
  try {
    const p = await app.firstWindow(),
      errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.setDefaultTimeout(3500);
    await p.waitForSelector(".row");
    await p.waitForTimeout(500);
    await p.screenshot({ path: "verification/preview.png" });
    const box = await p.locator("#paper").boundingBox(),
      x = box.x + box.width * 0.35,
      y = box.y + box.height * 0.45;
    const drag = async (x, y, dx, dy) => {
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x + dx, y + dy, { steps: 15 });
      await p.mouse.up();
    };
    const key = (k) => p.keyboard.press(k);
    const pixel = () =>
      p.evaluate(
        ([x, y]) => {
          const c = document.querySelector("#surface"),
            r = c.getBoundingClientRect();
          return Array.from(
            c
              .getContext("2d")
              .getImageData(
                ((x - r.x) * c.width) / r.width,
                ((y - r.y) * c.height) / r.height,
                1,
                1,
              ).data,
          );
        },
        [x + 50, y],
      );
    await drag(x, y, 100, 0);
    await p.waitForTimeout(150);
    console.log("stroke", await pixel());
    assert((await pixel())[0] < 200);
    await key("Control+z");
    await p.waitForTimeout(100);
    assert.equal((await pixel())[0], 255);
    await key("Control+y");
    await p.waitForTimeout(100);
    assert((await pixel())[0] < 200);
    await key("t");
    await p.mouse.click(x, y - 70);
    await p.keyboard.type("Hello");
    await p.mouse.click(x + 250, y + 100);
    await key("u");
    await drag(x - 80, y - 100, 300, 150);
    await p.waitForTimeout(200);
    await p.screenshot({ path: "verification/drawing.png" });
    console.log(await p.locator("#panel").innerText());
    await app.evaluate(({ dialog, clipboard }, dir) => {
      let image;
      clipboard.writeImage = (i) => (image = i);
      clipboard.readImage = () => image;
      dialog.showSaveDialog = async (_, opts) => ({
        filePath: dir + "/test." + opts.filters[0].extensions[0],
      });
      dialog.showOpenDialog = async () => ({ filePaths: [dir + "/test.pbb"] });
    }, dir);
    await key("Control+s");
    await p.waitForTimeout(400);
    const file = JSON.parse(fs.readFileSync(dir + "/test.pbb", "utf8"));
    console.log(file.layers.map((l) => [l.type, l.attrs.text]));
    assert(file.layers.some((l) => l.attrs.text === "Hello"));
    await key("Control+o");
    await p.waitForTimeout(450);
    assert.equal(await p.locator(".tab").count(), 2);
    await key("Control+Shift+e");
    await p.locator("dialog .primary").click();
    await p.waitForTimeout(500);
    assert(fs.statSync(dir + "/test.png").size > 500);
    await key("Control+r");
    await p.locator('dialog [name="Width"]').fill("600");
    await p.locator("dialog .primary").click();
    await p.waitForTimeout(250);
    console.log(await p.locator("#info").innerText());
    assert((await p.locator("#info").innerText()).includes("600"));
    await key("Control+c");
    await p.waitForTimeout(400);
    await key("Control+v");
    await p.waitForTimeout(500);
    assert((await p.locator("#panel").innerText()).includes("Pasted image"));
    await key("m");
    await drag(x, y, 75, 50);
    await p.getByRole("button", { name: "Lift selection" }).click();
    assert((await p.locator("#panel").innerText()).includes("Selection"));
    await key("Control+z");
    await key("Control+Shift+z");
    await key("b");
    await drag(x, y, 50, 40);
    await p.waitForTimeout(2600);
    const session = JSON.parse(fs.readFileSync(dir + "/session.json", "utf8"));
    assert(
      session.some((d) => d.layers.some((l) => l.attrs.label === "Selection")),
    );
    console.log("selection, redo and recovery passed");
    assert.deepEqual(errors, []);
    console.log("UI smoke passed");
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
