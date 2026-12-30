// Drawing regressions, driven through the real interface in an isolated profile.
const { _electron } = require("playwright-core"),
  path = require("path"),
  fs = require("fs"),
  assert = require("node:assert/strict");
const packaged = process.argv.includes("--packaged"),
  dir = path.resolve("verification/paint-" + Date.now());
(async () => {
  fs.mkdirSync(dir, { recursive: true });
  const app = await _electron.launch({
    executablePath: packaged
      ? path.resolve("dist/win-unpacked/Paint but Better.exe")
      : require("electron"),
    args: [...(packaged ? [] : ["."]), "--user-data-dir=" + dir],
  });
  try {
    const p = await app.firstWindow(),
      errors = [];
    p.setDefaultTimeout(5000);
    p.on("pageerror", (e) => errors.push(e.message));
    await p.locator(".row").first().waitFor();
    await p.waitForTimeout(300);
    const r = await p.locator("#paper").boundingBox();
    const at = (x, y) => [r.x + r.width * x, r.y + r.height * y];
    const key = (k) => p.keyboard.press(k);
    const down = async (...pts) => {
      await p.mouse.move(...at(...pts[0]));
      await p.mouse.down();
      for (const q of pts.slice(1))
        await p.mouse.move(...at(...q), { steps: 6 });
    };
    const draw = async (...pts) => {
      await down(...pts);
      await p.mouse.up();
    };
    const set = async (name, v) => {
      const el = p.locator(`#options input[type=number][name="${name}"]`);
      await el.fill(String(v));
      await el.blur();
    };
    const color = async (hex) => {
      await p.locator("#hex").fill(hex);
      await p.locator("#hex").blur();
    };
    const brush = (name) =>
      p.getByLabel("Brush type").selectOption({ label: name });
    // Averages a small area so antialiasing and grain do not matter.
    const pixel = async (x, y, n = 1) => {
      await p.waitForTimeout(60);
      return p.evaluate(
        ([x, y, n]) => {
          const c = document.querySelector("#surface"),
            b = c.getBoundingClientRect(),
            k = c.width / b.width;
          const d = c
            .getContext("2d")
            .getImageData(
              Math.round((x - b.x) * k - n / 2),
              Math.round((y - b.y) * k - n / 2),
              n,
              n,
            ).data;
          return [0, 1, 2].map(
            (i) =>
              d.filter((_, j) => j % 4 === i).reduce((a, v) => a + v) / n / n,
          );
        },
        [...at(x, y), n],
      );
    };
    const near = async (x, y, want, slack = 6, n) => {
      const got = await pixel(x, y, n);
      assert(
        got.every((v, i) => Math.abs(v - want[i]) <= slack),
        `At ${x}, ${y} expected ${want}, found ${got.map(Math.round)}`,
      );
    };
    const white = [255, 255, 255];
    const pass = (s) => console.log(s + " passed");

    await brush("Marker");
    await color("#0000ff");
    await set("Size", 40);
    await set("Opacity", 40);
    await draw([0.1, 0.1], [0.3, 0.1], [0.1, 0.1], [0.3, 0.1]);
    await near(0.2, 0.1, [153, 153, 255]);
    await draw([0.2, 0.02], [0.2, 0.2]);
    await near(0.2, 0.1, [92, 92, 255], 7);
    pass("Opacity per stroke and build-up between strokes");

    // A press without movement must leave a full dot.
    await color("#00aa00");
    for (const [i, name] of [
      "Round",
      "Marker",
      "Calligraphy",
      "Oil",
      "Crayon",
      "Colored pencil",
      "Soft",
      "Pixel",
    ].entries()) {
      await brush(name);
      await set("Size", 40);
      await set("Opacity", 100);
      const [x, y] = at(0.08 + i * 0.035, 0.27);
      await p.mouse.click(x, y);
      const [red] = await pixel(0.08 + i * 0.035, 0.27, 5);
      assert(red < 200, name + " left no dot: " + red);
      await key("Control+z");
    }
    await brush("Round");
    await set("Size", 20);
    pass("Single taps");

    await brush("Soft");
    await color("#ff0000");
    await set("Size", 80);
    await draw([0.5, 0.1], [0.8, 0.1]);
    for (const y of [0.1, 0.12, 0.13]) {
      const [red] = await pixel(0.65, y);
      assert(red > 248, "Soft edge darkened to " + red);
    }
    await near(0.65, 0.1, [255, 0, 0], 14);
    pass("Soft brush keeps its color");

    await brush("Round");
    await color("#00aa00");
    await set("Size", 20);
    await key("m");
    await draw([0.4, 0.3], [0.6, 0.5]);
    await key("b");
    await down([0.3, 0.4], [0.7, 0.4]);
    await near(0.5, 0.4, [0, 170, 0]);
    await near(0.35, 0.4, white);
    await p.mouse.up();
    await near(0.35, 0.4, white);
    await key("Control+d");
    pass("Selections clip while drawing");

    await down([0.1, 0.4], [0.3, 0.4]);
    await near(0.2, 0.4, [0, 170, 0]);
    await key("Escape");
    await p.mouse.up();
    await near(0.2, 0.4, white);
    pass("Escape cancels a stroke");

    await draw([0.1, 0.6], [0.1, 0.61]);
    await p.keyboard.down("Shift");
    await p.mouse.move(...at(0.4, 0.75));
    await p.mouse.down();
    await p.mouse.up();
    await p.keyboard.up("Shift");
    await near(0.25, 0.68, [0, 170, 0]);
    pass("Shift-click line");

    await p.getByLabel("Symmetry").selectOption("Four way");
    await color("#aa00aa");
    await draw([0.05, 0.9], [0.08, 0.9]);
    for (const [x, y] of [
      [0.065, 0.9],
      [0.935, 0.9],
      [0.065, 0.1],
      [0.935, 0.1],
    ])
      await near(x, y, [170, 0, 170]);
    await key("Control+z");
    await near(0.935, 0.9, white);
    await p.getByLabel("Symmetry").selectOption("Off");
    pass("Symmetry and a single undo");

    await color("#000000");
    await draw(
      [0.75, 0.6],
      [0.95, 0.6],
      [0.95, 0.85],
      [0.75, 0.85],
      [0.75, 0.6],
    );
    await key("g");
    await color("#ffcc00");
    await p.mouse.click(...at(0.85, 0.72));
    await near(0.85, 0.72, [255, 204, 0]);
    // Every pixel crossing the line must lie between yellow and black.
    const fringe = await p.evaluate(
      ([x, y]) => {
        const c = document.querySelector("#surface"),
          b = c.getBoundingClientRect(),
          k = c.width / b.width;
        const d = c
          .getContext("2d")
          .getImageData((x - b.x) * k, (y - b.y) * k, 1, 60).data;
        return Math.max(...d.filter((_, i) => i % 4 === 2));
      },
      at(0.85, 0.61),
    );
    assert(fringe < 40, "Pale fringe beside the filled line: " + fringe);
    pass("Fill reaches under smooth edges");

    // Color must not come out on the far side of a thin line.
    await key("Control+Shift+n");
    await key("b");
    await set("Size", 1);
    await color("#000000");
    const thin = [
      [0.1, 0.84],
      [0.2, 0.86],
      [0.2, 0.97],
      [0.1, 0.96],
      [0.1, 0.84],
    ];
    await p.mouse.move(...at(...thin[0]));
    await p.mouse.down();
    for (const q of thin.slice(1))
      await p.mouse.move(...at(...q), { steps: 12 });
    await p.mouse.up();
    await key("g");
    await color("#ffcc00");
    await p.mouse.click(...at(0.15, 0.9));
    await near(0.15, 0.9, [255, 204, 0]);
    await p.mouse.move(...at(0.5, 0.5));
    const edgeX = at(0.2, 0)[0];
    const leak = await p.evaluate(
      ([x, y]) => {
        const c = document.querySelector("#surface"),
          b = c.getBoundingClientRect(),
          k = c.width / b.width,
          d = c
            .getContext("2d")
            .getImageData((x - b.x) * k, (y - b.y) * k, 8, 30).data;
        let most = 0;
        for (let i = 0; i < d.length; i += 4)
          most = Math.max(most, d[i] - d[i + 2]);
        return most;
      },
      [edgeX + 2.2, at(0, 0.88)[1]],
    );
    assert(leak < 12, "Fill leaked past a thin line: " + leak);
    pass("Fill stays inside thin lines");

    await key("e");
    await set("Size", 30);
    await draw([0.8, 0.7], [0.9, 0.7]);
    await near(0.85, 0.7, white);
    await p.getByLabel("Eraser type").selectOption("Replace color");
    await color("#ffcc00");
    await draw([0.8, 0.78], [0.9, 0.78]);
    await near(0.85, 0.78, white);
    await draw([0.72, 0.72], [0.78, 0.72]);
    await near(0.75, 0.72, [0, 0, 0]);
    pass("Eraser and replace color");

    await key("p");
    await set("Size", 1);
    await key("Control+z");
    await key("Control+y");
    await near(0.85, 0.78, white);
    await key("Control+k");
    await p.getByLabel("Search commands").last().fill("kaleid");
    await p.screenshot({ path: dir + "/search.png" });
    await key("Enter");
    assert.equal(await p.getByLabel("Symmetry").inputValue(), "Kaleidoscope");
    await key("Control+k");
    await key("Escape");
    assert.equal(await p.locator("dialog[open]").count(), 0);
    await key("c");
    await p.locator("#options strong").filter({ hasText: "Crop" }).waitFor();
    await key("Control+k");
    await p.getByLabel("Search commands").last().fill("resize canvas");
    await key("Enter");
    await p.getByRole("heading", { name: "Resize canvas" }).waitFor();
    await p.locator('dialog [name="Height"]').fill("820");
    await p.locator("dialog .primary").click();
    await p.locator("#info").filter({ hasText: "1200 × 820" }).waitFor();
    await key("Control+z");
    pass("Command search");

    // Time the longest work done for one pointer event with a large brush.
    await key("b");
    await p.getByLabel("Symmetry").selectOption("Off");
    await brush("Soft");
    await set("Size", 300);
    const start = Date.now();
    await draw([0.1, 0.3], [0.9, 0.3], [0.1, 0.7], [0.9, 0.7]);
    const ms = (Date.now() - start) / 19;
    console.log("Large soft brush: " + ms.toFixed(1) + " ms per event");
    assert(ms < 60);
    assert.deepEqual(errors, []);
    console.log("Drawing regressions passed");
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
