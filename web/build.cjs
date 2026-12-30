const esbuild = require("esbuild"),
  fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto"),
  sharp = require("sharp");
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
    '<link rel="icon" href="paint.ico"><link rel="manifest" href="manifest.json"><link rel="apple-touch-icon" href="icon-small.png"><meta name="theme-color" content="#22232a"><link rel="stylesheet" href="mobile.css"></head>',
  )
  .replace(
    '<script src="editor.js">',
    '<script src="platform.js"></script><script src="editor.js">',
  );
fs.writeFileSync(path.join(out, "index.html"), html);
for (const asset of ["style.css", "paint.ico", "web/mobile.css"])
  fs.copyFileSync(asset, path.join(out, path.basename(asset)));
fs.writeFileSync(
  path.join(out, "manifest.json"),
  JSON.stringify({
    name: "Paint but Better",
    short_name: "VibePaint",
    description: "Offline drawing and image editor",
    start_url: "./",
    scope: "./",
    display: "standalone",
    background_color: "#22232a",
    theme_color: "#22232a",
    icons: [
      ["icon-small.png", 192],
      ["icon.png", 512],
    ].map(([src, size]) => ({
      src,
      sizes: size + "x" + size,
      type: "image/png",
      purpose: "any maskable",
    })),
  }),
);
// The desktop icon, filled to the edge so phones can crop it to any shape.
const icon = Buffer.from(
  '<svg width="512" height="512" viewBox="-24 -24 304 304" xmlns="http://www.w3.org/2000/svg"><rect x="-24" y="-24" width="304" height="304" fill="#6652ee"/><path d="M54 176 Q47 58 110 68 T172 80 Q213 69 195 110 L98 198 Q57 222 54 176" fill="white"/><circle cx="98" cy="114" r="19" fill="#6652ee"/><circle cx="150" cy="101" r="13" fill="#ff906e"/></svg>',
);
const assets = [
  "index.html",
  "platform.js",
  "editor.js",
  "mask-worker.js",
  "style.css",
  "mobile.css",
  "paint.ico",
  "manifest.json",
  "icon.png",
  "icon-small.png",
];
async function finish() {
  for (const [name, size] of [
    ["icon.png", 512],
    ["icon-small.png", 192],
  ])
    await sharp(icon).resize(size).png().toFile(path.join(out, name));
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
}
finish().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
