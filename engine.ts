import * as F from "fabric";
export { F };
export const bitmap = (w: number, h: number) =>
  Object.assign(document.createElement("canvas"), { width: w, height: h });
export const context = (el: HTMLCanvasElement) =>
  el.getContext("2d", { willReadFrequently: true })!;
export const clamp = (n: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, n));
export const dimensions = (w: number, h: number) => {
  if (
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    w < 1 ||
    h < 1 ||
    w > 32767 ||
    h > 32767 ||
    w * h > 90000000
  )
    throw Error(
      "Choose positive whole dimensions up to 32,767 px and 90 megapixels.",
    );
};
export function raster(el: HTMLCanvasElement, name = "Layer 1", x = 0, y = 0) {
  const o: any = new F.FabricImage(el, {
    left: x,
    top: y,
    originX: "left",
    originY: "top",
    objectCaching: false,
  });
  o.label = name;
  // Mip preview for the viewport and thumbnails only. Exports always read the original.
  if (el.width * el.height >= 4000000) {
    const draw = o._renderFill,
      ratio = Math.min(1, 1600 / Math.max(el.width, el.height));
    const preview = bitmap(
      Math.ceil(el.width * ratio),
      Math.ceil(el.height * ratio),
    );
    const sx = preview.width / el.width,
      sy = preview.height / el.height;
    let dirty: number[] | null = [0, 0, el.width, el.height];
    o.invalidate = (r = [0, 0, el.width, el.height]) => {
      dirty = dirty
        ? [
            Math.min(dirty[0], r[0]),
            Math.min(dirty[1], r[1]),
            Math.max(dirty[2], r[2]),
            Math.max(dirty[3], r[3]),
          ]
        : r;
    };
    o._renderFill = function (ctx: CanvasRenderingContext2D) {
      const { a, b, c, d } = ctx.getTransform();
      if (
        (ctx.canvas !== this.canvas?.lowerCanvasEl &&
          !(ctx.canvas as any).thumbnail) ||
        !this.imageSmoothing ||
        Math.max(Math.hypot(a, b), Math.hypot(c, d)) > ratio
      )
        return draw.call(this, ctx);
      if (dirty) {
        const [l, t, r, bottom] = dirty;
        const x = Math.floor(l * sx) - 1,
          y = Math.floor(t * sy) - 1,
          w = Math.ceil(r * sx) - x + 1,
          h = Math.ceil(bottom * sy) - y + 1;
        const target = context(preview);
        target.clearRect(x, y, w, h);
        target.drawImage(el, x / sx, y / sy, w / sx, h / sy, x, y, w, h);
        dirty = null;
      }
      ctx.drawImage(
        preview,
        -this.width / 2,
        -this.height / 2,
        this.width,
        this.height,
      );
    };
  }
  return o;
}
export function empty(w: number, h: number, name = "Layer 1") {
  const o = raster(bitmap(w, h), name);
  o.tiles = new Map();
  return o;
}
export const source = (o: any): HTMLCanvasElement => o.getElement();
export function composite(
  objects: any[],
  w: number,
  h: number,
  x = 0,
  y = 0,
  scale = 1,
) {
  const el = bitmap(Math.round(w * scale), Math.round(h * scale)),
    ctx = context(el);
  if (w * scale <= 40 && h * scale <= 30) (el as any).thumbnail = true;
  ctx.scale(scale, scale);
  ctx.translate(-x, -y);
  for (const o of objects) if (o.visible) o.render(ctx);
  return el;
}
export const keys =
  "left top originX originY width height angle skewX skewY flipX flipY scaleX scaleY opacity visible label folder locked globalCompositeOperation fill stroke strokeWidth rx ry text fontSize fontFamily fontWeight fontStyle underline linethrough textAlign lineHeight charSpacing backgroundColor shadow styles".split(
    " ",
  );
export const props = (o: any) =>
  Object.fromEntries(
    keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]),
  );
const size = 128;
export function snapshot(o: any, changed?: number[]) {
  let pixels = o.tiles;
  if (o instanceof F.FabricImage && (!pixels || changed)) {
    const el = source(o),
      ctx = context(el);
    const [l, t, r, b] = pixels ? changed! : [0, 0, el.width, el.height];
    pixels = new Map(pixels);
    for (
      let y = Math.max(0, Math.floor(t / size) * size);
      y < Math.min(b, el.height);
      y += size
    )
      for (
        let x = Math.max(0, Math.floor(l / size) * size);
        x < Math.min(r, el.width);
        x += size
      ) {
        const tile = ctx.getImageData(
          x,
          y,
          Math.min(size, el.width - x),
          Math.min(size, el.height - y),
        );
        const key = y * 65536 + x;
        if (new Uint32Array(tile.data.buffer).some((v) => v !== 0))
          pixels.set(key, tile);
        else pixels.delete(key);
      }
    (o as any).tiles = pixels;
  }
  return { o, pixels, attrs: structuredClone(props(o)) };
}
export function restore({ o, pixels, attrs }: any) {
  const p = structuredClone(attrs);
  // Optional metadata can disappear between snapshots (e.g. Ungroup).
  for (const key of ["folder", "locked"]) if (!(key in p)) delete o[key];
  if (p.shadow) p.shadow = new F.Shadow(p.shadow);
  o.set(p);
  if (pixels && pixels !== o.tiles) {
    const el = source(o),
      ctx = context(el);
    ctx.clearRect(0, 0, el.width, el.height);
    pixels.forEach((tile: ImageData, key: number) =>
      ctx.putImageData(tile, key % 65536, Math.floor(key / 65536)),
    );
    o.tiles = pixels;
    o.invalidate?.();
  }
  if (o instanceof F.IText) o.initDimensions();
  o.dirty = true;
  o.setCoords();
  return o;
}
export function serialize(o: any) {
  return {
    type: o.type,
    attrs: props(o),
    src: o instanceof F.FabricImage ? source(o).toDataURL() : undefined,
    path: o.path,
    points: o.points,
    x1: o.x1,
    x2: o.x2,
    y1: o.y1,
    y2: o.y2,
  };
}
export async function loadImage(src: string) {
  if (!/^data:image\/(png|jpeg|jpg|bmp|gif|webp);base64,/i.test(src))
    throw Error("Invalid image source");
  const img = new Image();
  img.src = src;
  await img.decode();
  dimensions(img.width, img.height);
  const el = bitmap(img.width, img.height);
  context(el).drawImage(img, 0, 0);
  return el;
}
export async function deserialize(data: any) {
  const { type, attrs, src, path, points, x1, y1, x2, y2 } = data;
  const p = Object.fromEntries(
    keys.filter((k) => Object.hasOwn(attrs, k)).map((k) => [k, attrs[k]]),
  );
  let o: any;
  switch (type) {
    case "image":
      o = raster(await loadImage(src));
      break;
    case "i-text":
    case "itext":
      o = new F.IText(p.text, p);
      break;
    case "rect":
      o = new F.Rect(p);
      break;
    case "ellipse":
      o = new F.Ellipse(p);
      break;
    case "polygon":
      o = new F.Polygon(points, p);
      break;
    case "line":
      o = new F.Line([x1, y1, x2, y2], p);
      break;
    case "path":
      o = new F.Path(path, p);
      break;
    default:
      throw Error("Unsupported layer " + type);
  }
  if (p.shadow) p.shadow = new F.Shadow(p.shadow);
  o.set(p);
  return o;
}
export function region(
  img: ImageData,
  x: number,
  y: number,
  tolerance: number,
  global: boolean,
  gap = 0,
) {
  const { width: w, height: h, data } = img,
    seed = y * w + x,
    n = w * h;
  const match = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    let ok = true;
    for (let c = 0; c < 4; c++)
      if (Math.abs(data[i * 4 + c] - data[seed * 4 + c]) > tolerance) {
        ok = false;
        break;
      }
    if (ok) match[i] = 1;
  }
  if (global) return match;
  let space = match;
  if (gap) {
    space = match.slice();
    for (let i = 0; i < n; i++)
      if (!match[i])
        for (let d = 1; d <= gap; d++) {
          space[i + d] = space[i - d] = space[i + d * w] = space[i - d * w] = 0;
        }
  }
  const mask = new Uint8Array(n),
    stack = new Uint32Array(n);
  let count = 0;
  function visit(i: number) {
    if (space[i] && !mask[i]) {
      mask[i] = 1;
      stack[count++] = i;
    }
  }
  visit(seed);
  while (count) {
    const i = stack[--count];
    if (i % w) visit(i - 1);
    if (i % w < w - 1) visit(i + 1);
    visit(i - w);
    visit(i + w);
  }
  for (let d = 0; d < gap * 2; d++) {
    const before = mask.slice();
    for (let i = 0; i < n; i++)
      if (
        match[i] &&
        (before[i - 1] || before[i + 1] || before[i + w] || before[i - w])
      )
        mask[i] = 1;
  }
  return mask;
}
export function hsv(hex: string) {
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)!
    .map((x) => parseInt(x, 16) / 255);
  const v = Math.max(r, g, b),
    d = v - Math.min(r, g, b);
  return [
    d
      ? ((v === r ? (g - b) / d : v === g ? 2 + (b - r) / d : 4 + (r - g) / d) *
          60 +
          360) %
        360
      : 0,
    v ? d / v : 0,
    v,
  ];
}
export function rgb([h, s, v]: number[]) {
  return (
    "#" +
    [5, 3, 1]
      .map((n) => {
        let k = (n + h / 60) % 6;
        return Math.round(255 * v * (1 - s * clamp(Math.min(k, 4 - k))))
          .toString(16)
          .padStart(2, "0");
      })
      .join("")
  );
}
export function resized(
  el: HTMLCanvasElement,
  w: number,
  h: number,
  method: string,
) {
  dimensions(w, h);
  const out = bitmap(w, h),
    ctx = context(out);
  ctx.imageSmoothingEnabled = method !== "Pixel";
  ctx.imageSmoothingQuality = method === "Bilinear" ? "low" : "high";
  ctx.drawImage(el, 0, 0, w, h);
  return out;
}
