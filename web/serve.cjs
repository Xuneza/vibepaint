const http = require("node:http"),
  path = require("node:path"),
  fs = require("node:fs");
const root = path.resolve(__dirname, "../web-dist");
function serve(port = 4173) {
  const server = http.createServer((req, res) => {
    const name = req.url.split("?")[0].slice(1) || "index.html";
    if (
      !/^[a-z-]+\.(html|js|css|ico|png|json)$/.test(name) ||
      !fs.existsSync(path.join(root, name))
    ) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, {
      "Cache-Control": "no-cache",
      "Content-Type": {
        html: "text/html; charset=utf-8",
        js: "text/javascript",
        css: "text/css",
        ico: "image/x-icon",
        png: "image/png",
        json: "application/manifest+json",
      }[name.split(".")[1]],
    });
    fs.createReadStream(path.join(root, name)).pipe(res);
  });
  return server.listen(port, "127.0.0.1");
}
if (require.main === module)
  serve().on("listening", () =>
    console.log("Preview at http://127.0.0.1:4173/"),
  );
module.exports = serve;
