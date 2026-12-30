const esbuild = require("esbuild"),
  fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const out = path.resolve("web-dist");
fs.mkdirSync(out, { recursive: true });
esbuild.buildSync({
  entryPoints: {
    editor: "app.ts",
    "mask-worker": "mask-worker.ts",
    platform: "web/platform.ts",
  },
  bundle: true,
  minify: true,
  outdir: out,
  target: "es2022",
  legalComments: "eof",
});
const html = fs
  .readFileSync("index.html", "utf8")
  .replace(
    "<head>",
    '<head>\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
  )
  .replace(
    "</head>",
    '<link rel="icon" href="paint.ico"><link rel="stylesheet" href="mobile.css"></head>',
  )
  .replace(
    '<script src="editor.js">',
    '<script src="platform.js"></script><script src="editor.js">',
  );
fs.writeFileSync(path.join(out, "index.html"), html);
for (const asset of ["style.css", "paint.ico", "web/mobile.css"])
  fs.copyFileSync(asset, path.join(out, path.basename(asset)));
const assets = [
  "index.html",
  "platform.js",
  "editor.js",
  "mask-worker.js",
  "style.css",
  "mobile.css",
  "paint.ico",
];
const sw = fs.readFileSync("web/sw.js", "utf8");
const hash = crypto.createHash("sha256").update(sw);
for (const f of assets) hash.update(fs.readFileSync(path.join(out, f)));
const version = hash.digest("hex").slice(0, 16);
fs.writeFileSync(
  path.join(out, "sw.js"),
  "const assets=" +
    JSON.stringify(assets) +
    ',version="' +
    version +
    '";\n' +
    sw,
);
console.log("Web build", version, "in", out);
