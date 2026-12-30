const { _electron } = require("playwright-core"),
  fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  sharp = require("sharp");
const packaged = process.argv.includes("--packaged"),
  root = path.resolve("verification/coop-" + Date.now());
const apps = [],
  errors = [];
async function launch(name) {
  const dir = path.join(root, name);
  fs.mkdirSync(dir, { recursive: true });
  const app = await _electron.launch({
    executablePath: packaged
      ? path.resolve("dist/win-unpacked/Paint but Better.exe")
      : require("electron"),
    args: [...(packaged ? [] : ["."]), "--user-data-dir=" + dir],
  });
  apps.push(app);
  assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), dir);
  await app.evaluate(({ dialog }, dir) => {
    dialog.showSaveDialog = async (_, opts) => ({
      filePath: dir + "/painting." + opts.filters[0].extensions[0],
    });
  }, dir);
  const p = await app.firstWindow();
  p.setDefaultTimeout(6500);
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  p.on("crash", () => errors.push("crash"));
  await p.locator("#paper").waitFor();
  await p.waitForTimeout(250);
  return p;
}
const button = (p, name) => p.getByRole("button", { name, exact: true });
async function color(p, hex) {
  await p.locator("#hex").fill(hex);
  await p.locator("#hex").blur();
}
async function draw(p, x, y, x2 = x + 0.12, release = true) {
  const r = await p.locator("#paper").boundingBox();
  await p.mouse.move(r.x + r.width * x, r.y + r.height * y);
  await p.mouse.down();
  await p.mouse.move(r.x + r.width * x2, r.y + r.height * y, { steps: 8 });
  if (release) await p.mouse.up();
}
async function check(p, x, y, hex) {
  await p.waitForFunction(
    ([x, y, hex]) => {
      const c = document.querySelector("#surface"),
        r = c.getBoundingClientRect(),
        paper = document.querySelector("#paper").getBoundingClientRect();
      const px = [
        ...c
          .getContext("2d")
          .getImageData(
            ((paper.left - r.left + x * paper.width) * c.width) / r.width,
            ((paper.top - r.top + y * paper.height) * c.height) / r.height,
            1,
            1,
          ).data,
      ];
      return px
        .slice(0, 3)
        .every(
          (v, i) =>
            Math.abs(v - parseInt(hex.slice(i * 2, i * 2 + 2), 16)) <= 4,
        );
    },
    [x, y, hex],
  );
}
async function connect(a, b) {
  for (const p of [a, b]) await button(p, "Co-op").click();
  await a.screenshot({ path: root + "/invite.png" });
  await b.locator("#coGuest").click();
  await a.fill("#coName", "Ada");
  await b.fill("#coName", "Bo");
  await b.fill("#coInvite", "invalid");
  await b.click("#coStart");
  await b
    .locator("#coStatus")
    .filter({ hasText: "Check the invite" })
    .waitFor();
  await a.click("#coStart");
  await a.locator("#coCode").waitFor({ timeout: 14000 });
  const invite = await a.inputValue("#coCode");
  assert.match(invite, /^VP1-offer-/);
  await b.fill("#coInvite", invite);
  await b.click("#coStart");
  await b.locator("#coCode").waitFor({ timeout: 14000 });
  const reply = await b.inputValue("#coCode");
  assert.match(reply, /^VP1-answer-/);
  await a.fill(
    "#coReply",
    reply.replace(
      /^VP1-answer-[^.]+/,
      "VP1-answer-00000000-0000-0000-0000-000000000000",
    ),
  );
  await a.click("#coConnect");
  await a.locator("#coStatus").filter({ hasText: "Invalid reply" }).waitFor();
  await a.fill("#coReply", reply);
  await a.click("#coConnect");
  for (const p of [a, b])
    await p.locator(".coLive").waitFor({ timeout: 22000 });
  console.log("Connected two isolated desktop instances over WebRTC");
}
async function save(p, name) {
  await p.keyboard.press("Control+s");
  await p.locator("#toast").filter({ hasText: "Project saved" }).waitFor();
  return JSON.parse(
    fs.readFileSync(path.join(root, name, "painting.pbb"), "utf8"),
  );
}
async function run() {
  console.log(root);
  const a = await launch("host"),
    b = await launch("guest");
  try {
    await color(a, "#ff0000");
    await draw(a, 0.12, 0.2);
    await color(b, "#ffff00");
    await draw(b, 0.1, 0.9);
    await connect(a, b);
    await check(b, 0.16, 0.2, "ff0000");
    await check(a, 0.15, 0.9, "ffffff");
    await color(a, "#0044ff");
    await color(b, "#00bb55");
    await draw(a, 0.3, 0.4, 0.54, false);
    await check(b, 0.4, 0.4, "0044ff");
    await b.locator("#peerPointer").filter({ hasText: "Ada" }).waitFor();
    await draw(b, 0.4, 0.4, 0.7);
    await a.mouse.up();
    await check(a, 0.5, 0.4, "00bb55");
    await check(b, 0.5, 0.4, "00bb55");
    await Promise.all([draw(a, 0.15, 0.6), draw(b, 0.7, 0.8)]);
    await check(a, 0.76, 0.8, "00bb55");
    await check(b, 0.22, 0.6, "0044ff");
    await a.click("#undo");
    await check(b, 0.22, 0.6, "ffffff");
    await check(a, 0.76, 0.8, "00bb55");
    await a.click("#redo");
    await check(b, 0.22, 0.6, "0044ff");
    await b.keyboard.press("e");
    await draw(b, 0.44, 0.4, 0.52);
    await check(a, 0.48, 0.4, "0044ff");
    await b.click("#undo");
    await check(a, 0.48, 0.4, "00bb55");
    await a.getByLabel("Symmetry").selectOption("Left / right");
    await draw(a, 0.05, 0.95, 0.1);
    for (const p of [a, b]) {
      await check(p, 0.08, 0.95, "0044ff");
      await check(p, 0.92, 0.95, "0044ff");
    }
    await a.click("#undo");
    await check(b, 0.92, 0.95, "ffffff");
    await a.getByLabel("Symmetry").selectOption("Off");
    await b.keyboard.press("Control+k");
    assert.equal(await b.locator("dialog[open]").count(), 0);
    await b.keyboard.press("Control+n");
    assert.equal(await b.locator("dialog[open]").count(), 0);
    await b.keyboard.press("Delete");
    assert.equal(await b.locator(".row").count(), 3);
    console.log(
      "Base isolation, live strokes, overlapping layers, simultaneous drawing, erasing, symmetry, names, independent undo and redo passed",
    );
    await a.screenshot({ path: root + "/live.png" });
    const left = await save(a, "host"),
      right = await save(b, "guest");
    assert.deepEqual(
      left.layers.map((o) => o.label || o.attrs.label),
      ["Shared canvas", "Ada", "Bo"],
    );
    for (let i = 0; i < 3; i++) {
      const pixels = async (o) =>
        sharp(Buffer.from(o.src.split(",")[1], "base64"))
          .raw()
          .toBuffer();
      assert(
        (await pixels(left.layers[i])).equals(await pixels(right.layers[i])),
        "Layer mismatch " + i,
      );
    }
    await draw(a, 0.2, 0.7);
    await button(a, "Leave co-op").click();
    for (const p of [a, b]) {
      await p.locator(".coLive").waitFor({ state: "detached" });
      await check(p, 0.26, 0.7, "0044ff");
      if (p === a) {
        await p.click("#undo");
        await check(p, 0.26, 0.7, "ffffff");
        await check(p, 0.5, 0.4, "00bb55");
        await p.click("#redo");
        await check(p, 0.26, 0.7, "0044ff");
      }
      assert.equal(await p.locator(".tab").count(), 2);
      await p.locator(".tab").first().click();
    }
    await check(a, 0.16, 0.2, "ff0000");
    await check(a, 0.22, 0.6, "ffffff");
    await check(b, 0.15, 0.9, "ffff00");
    console.log(
      "Identical saved layers, disconnect, pending updates and untouched originals passed",
    );
    await button(a, "Toggle visibility").first().click();
    await check(a, 0.16, 0.2, "ffffff");
    await connect(a, b);
    await check(b, 0.16, 0.2, "ffffff");
    console.log("Hidden host artwork excluded from the shared canvas");
    await draw(b, 0.36, 0.55);
    await check(a, 0.4, 0.55, "00bb55");
    await apps[1].evaluate(({ app }) => app.exit(0));
    await a.locator(".coLive").waitFor({ state: "detached", timeout: 35000 });
    await check(a, 0.4, 0.55, "00bb55");
    assert.deepEqual(errors, []);
    console.log("Partner exit preserved local artwork");
  } catch (err) {
    for (const p of [a, b])
      if (!p.isClosed())
        console.log(
          await p
            .locator("body")
            .innerText()
            .then((t) => t.slice(-420)),
        );
    throw err;
  }
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps)
      await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  });
