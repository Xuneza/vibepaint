import { dimensions, deserialize, keys, composite } from "./engine";

export class UnsupportedProject extends Error {}
const object = (v: any) =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const number = (v: any) => Number.isFinite(v);
function check(ok: boolean) {
  if (!ok) throw new Error("Invalid project");
}
const types = [
  "image",
  "i-text",
  "itext",
  "rect",
  "ellipse",
  "polygon",
  "line",
  "path",
];
const flags = new Set([
  "visible",
  "locked",
  "flipX",
  "flipY",
  "underline",
  "linethrough",
]);
const strings = new Set([
  "label",
  "folder",
  "globalCompositeOperation",
  "text",
  "fontFamily",
  "fontStyle",
  "textAlign",
  "backgroundColor",
]);

function layer(data: any) {
  check(object(data) && object(data.attrs) && typeof data.type === "string");
  const { type, attrs: a, points, path, src } = data;
  if (!types.includes(type)) throw new UnsupportedProject();
  check(
    [a.left, a.top, a.width, a.height].every(number) &&
      a.width >= 0 &&
      a.height >= 0,
  );
  for (const key of keys) {
    if (!Object.hasOwn(a, key)) continue;
    const v = a[key];
    if (flags.has(key)) check(typeof v === "boolean");
    else if (strings.has(key)) check(typeof v === "string");
    else if (key === "fill" || key === "stroke")
      check(v === null || typeof v === "string");
    else if (key === "originX" || key === "originY")
      check(
        number(v) ||
          (key === "originX"
            ? ["left", "center", "right"]
            : ["top", "center", "bottom"]
          ).includes(v),
      );
    else if (key === "fontWeight") check(number(v) || typeof v === "string");
    else if (key === "shadow") {
      if (v !== null)
        check(
          object(v) &&
            typeof v.color === "string" &&
            [v.offsetX, v.offsetY, v.blur].every(number),
        );
    } else if (key === "styles") {
      check(object(v));
      for (const [row, chars] of Object.entries(v)) {
        check(/^\d+$/.test(row) && object(chars));
        for (const [col, style] of Object.entries(chars as object))
          check(/^\d+$/.test(col) && object(style));
      }
    } else check(number(v));
  }
  if (a.opacity !== undefined) check(a.opacity >= 0 && a.opacity <= 1);
  if (type === "image") {
    dimensions(a.width, a.height);
    check(
      typeof src === "string" &&
        /^data:image\/(png|jpeg|jpg|bmp|gif|webp);base64,[a-z0-9+/]+=*$/i.test(
          src,
        ),
    );
  }
  if (type === "i-text" || type === "itext")
    check(typeof a.text === "string" && number(a.fontSize) && a.fontSize > 0);
  if (type === "polygon")
    check(
      Array.isArray(points) &&
        points.length >= 3 &&
        points.every((p: any) => object(p) && number(p.x) && number(p.y)),
    );
  if (type === "line")
    check([data.x1, data.y1, data.x2, data.y2].every(number));
  if (type === "ellipse") check(number(a.rx) && number(a.ry));
  if (type === "path") {
    const sizes = new Map([
      ["M", 3],
      ["L", 3],
      ["Q", 5],
      ["C", 7],
      ["Z", 1],
    ]);
    check(
      Array.isArray(path) &&
        path[0]?.[0] === "M" &&
        path.every(
          (cmd: any) =>
            Array.isArray(cmd) &&
            sizes.get(cmd[0]) === cmd.length &&
            cmd.slice(1).every(number),
        ),
    );
  }
}

// Do not touch the active tab until every layer has decoded and can render.
export async function prepareProject(p: any) {
  check(object(p) && typeof p.format === "string");
  if (p.format !== "PBB1") throw new UnsupportedProject();
  dimensions(p.w, p.h);
  check(
    typeof p.name === "string" &&
      Array.isArray(p.layers) &&
      p.layers.length > 0,
  );
  if (p.active !== undefined)
    check(
      Number.isInteger(p.active) &&
        p.active >= -1 &&
        p.active < p.layers.length,
    );
  if (p.guides !== undefined)
    check(
      Array.isArray(p.guides) &&
        p.guides.every(
          (g: any) =>
            object(g) && number(g.at) && typeof g.vertical === "boolean",
        ),
    );
  p.layers.forEach(layer);
  const objects: any[] = [];
  for (const item of p.layers) {
    const o = await deserialize(item);
    if (item.type === "image")
      check(
        o.getElement().width === o.width && o.getElement().height === o.height,
      );
    o.setCoords();
    objects.push(o);
  }
  composite(objects, p.w, p.h, 0, 0, 64 / Math.max(p.w, p.h));
  return objects;
}
