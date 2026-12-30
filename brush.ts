// A stroke is painted at full strength into a buffer. The caller blends that
// buffer once, so opacity applies to the stroke and never builds up per dab.
import { bitmap, context, clamp } from "./engine";
export type Rect = [number, number, number, number]; // left, top, right, bottom
export type BrushSettings = {
  kind: string;
  size: number;
  hardness: number;
  steady: number;
  color: string; // #rrggbb
  hard: boolean; // Pixel-aligned squares without smoothing
};
type Point = { x: number; y: number; r: number };
export const symmetries = [
  "Off",
  "Left / right",
  "Top / bottom",
  "Four way",
  "Radial 6",
  "Kaleidoscope",
];
export function symmetry(name: string, w: number, h: number): DOMMatrix[] {
  const flipX = new DOMMatrix([-1, 0, 0, 1, w, 0]),
    flipY = new DOMMatrix([1, 0, 0, -1, 0, h]);
  const turns = () =>
    Array.from({ length: 6 }, (_, i) =>
      new DOMMatrix()
        .translate(w / 2, h / 2)
        .rotate(i * 60)
        .translate(-w / 2, -h / 2),
    );
  switch (name) {
    case "Left / right":
      return [new DOMMatrix(), flipX];
    case "Top / bottom":
      return [new DOMMatrix(), flipY];
    case "Four way":
      return [new DOMMatrix(), flipX, flipY, flipX.multiply(flipY)];
    case "Radial 6":
      return turns();
    case "Kaleidoscope":
      return turns().flatMap((m) => [m, m.multiply(flipX)]);
    default:
      return [new DOMMatrix()];
  }
}
const channels = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
// Paper tooth, fixed to the canvas so repeated passes catch the same raised grain.
// It is applied when the stroke is blended, so overlaps never fill it in.
const grains = new Map<string, HTMLCanvasElement>();
function grain(kind: string) {
  const saved = grains.get(kind);
  if (saved) return saved;
  const n = 256,
    fine = kind === "Colored pencil";
  let seed = 7;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const noise = Float32Array.from({ length: n * n }, random);
  // Blur wraps at the edges so the tile repeats without seams.
  const smooth = (x: number, y: number, reach: number) => {
    let sum = 0;
    for (let v = -reach; v <= reach; v++)
      for (let u = -reach; u <= reach; u++)
        sum += noise[((y + v + n) % n) * n + ((x + u + n) % n)];
    return (sum / (2 * reach + 1) ** 2 - 0.5) * (2 * reach + 1);
  };
  const el = bitmap(n, n),
    c = context(el),
    img = c.createImageData(n, n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const v = fine
        ? smooth(x, y, 1) * 0.55 + smooth(x, y, 0) * 0.45
        : smooth(x, y, 1) * 0.65 + smooth(x, y, 2) * 0.35;
      img.data[(y * n + x) * 4 + 3] =
        255 *
        (fine
          ? clamp(0.5 + v * 0.8, 0.1, 0.85)
          : clamp(0.78 + v * 1.15, 0.08, 1));
    }
  c.putImageData(img, 0, 0);
  grains.set(kind, el);
  return el;
}
export function applyGrain(
  c: CanvasRenderingContext2D,
  tile: HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  c.save();
  c.globalCompositeOperation = "destination-in";
  c.translate(-x, -y);
  c.fillStyle = c.createPattern(tile, "repeat")!;
  c.fillRect(x, y, w, h);
  c.restore();
}
function softTip(color: string, core: number) {
  const el = bitmap(128, 128),
    c = context(el),
    g = c.createRadialGradient(64, 64, 0, 64, 64, 64),
    rgb = channels(color).join(",");
  // Fade the same color. "transparent" is black and darkens the edge.
  for (let i = 0; i <= 12; i++) {
    const t = i / 12,
      a = t * t * (3 - 2 * t);
    g.addColorStop(core + (1 - core) * t, "rgba(" + rgb + "," + (1 - a) + ")");
  }
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  return el;
}
export class Stroke {
  private last?: Point; // Newest smoothed input
  private mid?: Point; // End of the drawn curve
  private raw?: Point;
  private time = 0;
  private travelled = 0;
  private untilDab = 0;
  private tip?: HTMLCanvasElement;
  private flow = 1;
  private paint: string;
  readonly grain?: HTMLCanvasElement;
  private bristles: { x: number; y: number; w: number; color: string }[] = [];
  private rects: Rect[] = [];
  constructor(
    private ctx: CanvasRenderingContext2D,
    private s: BrushSettings,
    private copies: DOMMatrix[] = [new DOMMatrix()],
  ) {
    const { kind, color, hardness } = s;
    this.paint = color;
    if (s.hard) return;
    if (kind === "Crayon" || kind === "Colored pencil")
      this.grain = grain(kind);
    else if (kind === "Oil") {
      const rgb = channels(color),
        n = Math.round(clamp(s.size * 1.1, 10, 70));
      for (let i = 0; i < n; i++) {
        // An even spiral covers the round tip. Jitter keeps streaks irregular.
        const t = i * 2.39996 + Math.random() * 0.5,
          d = Math.sqrt((i + 0.5) / n) * 0.92,
          tone = (Math.random() - 0.5) * 52;
        this.bristles.push({
          x: Math.cos(t) * d,
          y: Math.sin(t) * d,
          w: (2.6 / Math.sqrt(n)) * (0.55 + Math.random() * 0.7),
          color:
            "rgb(" +
            rgb.map((v) => Math.round(clamp(v + tone, 0, 255))).join() +
            ")",
        });
      }
    } else if (kind === "Airbrush") {
      this.tip = softTip(color, 0);
      this.flow = 0.09;
    } else if (hardness < 100 && kind !== "Calligraphy") {
      this.tip = softTip(color, (hardness / 100) * 0.98);
      this.flow = clamp(0.38 + ((hardness - 50) / 50) * 0.62, 0.38, 1);
    }
  }
  // Returns the areas painted since the previous call.
  private take() {
    const out = this.rects;
    this.rects = [];
    return out;
  }
  add(x: number, y: number, pressure = 1, time = 0) {
    const r = Math.max(0.5, (this.s.size * pressure) / 2);
    this.raw = { x, y, r };
    const previous = this.last;
    if (!previous) {
      this.last = this.mid = this.raw;
      this.time = time;
      if (this.s.hard) this.square(this.raw, this.raw);
      else if (this.tip) this.dab(this.raw, this.flow);
      else this.curve(this.raw, this.raw, this.raw);
      return this.take();
    }
    // Independent of the pointer's report rate. 0 follows exactly.
    const hold = clamp(this.s.steady / 100, 0, 0.95),
      f = hold ? 1 - hold ** (Math.max(1, time - this.time) / 16.7) : 1;
    this.time = time;
    const mix = (a: number, b: number) => a + (b - a) * f;
    this.advance({
      x: mix(previous.x, x),
      y: mix(previous.y, y),
      r: mix(previous.r, r),
    });
    return this.take();
  }
  private advance(p: Point) {
    const c = this.last!;
    this.travelled += Math.hypot(p.x - c.x, p.y - c.y);
    this.last = p;
    if (this.s.hard) return this.square(c, p);
    const to = { x: (c.x + p.x) / 2, y: (c.y + p.y) / 2, r: (c.r + p.r) / 2 };
    this.curve(this.mid!, c, to);
    this.mid = to;
  }
  end() {
    if (!this.last) return [];
    // Stabilized strokes lag behind the pointer. Finish where it was lifted.
    if (Math.hypot(this.raw!.x - this.last.x, this.raw!.y - this.last.y) > 0.1)
      this.advance(this.raw!);
    if (!this.s.hard) {
      if (this.travelled < 0.5) {
        if (this.tip) this.dab(this.last, this.s.kind === "Airbrush" ? 0.3 : 1);
      } else this.curve(this.mid!, this.last, this.last);
    }
    return this.take();
  }
  private each(points: Point[], draw: () => void) {
    const c = this.ctx;
    const pad = Math.max(...points.map((p) => p.r)) + 2;
    const l = Math.min(...points.map((p) => p.x)) - pad,
      t = Math.min(...points.map((p) => p.y)) - pad,
      r = Math.max(...points.map((p) => p.x)) + pad,
      b = Math.max(...points.map((p) => p.y)) + pad;
    this.copies.forEach((m, i) => {
      c.save();
      c.setTransform(m);
      draw();
      c.restore();
      const corners = [
        [l, t],
        [r, t],
        [r, b],
        [l, b],
      ].map(([x, y]) => m.transformPoint({ x, y }));
      const old = this.rects[i] ?? [Infinity, Infinity, -Infinity, -Infinity];
      this.rects[i] = [
        Math.min(old[0], ...corners.map((p) => Math.floor(p.x))),
        Math.min(old[1], ...corners.map((p) => Math.floor(p.y))),
        Math.max(old[2], ...corners.map((p) => Math.ceil(p.x))),
        Math.max(old[3], ...corners.map((p) => Math.ceil(p.y))),
      ];
    });
  }
  private square(a: Point, b: Point) {
    const ax = Math.floor(a.x),
      ay = Math.floor(a.y),
      dx = Math.floor(b.x) - ax,
      dy = Math.floor(b.y) - ay;
    // One step per pixel on the longer axis leaves no doubled corners.
    const steps = Math.max(1, Math.abs(dx), Math.abs(dy));
    this.each([a, b], () => {
      this.ctx.fillStyle = this.paint;
      for (let i = 0; i <= steps; i++) {
        const r = a.r + ((b.r - a.r) * i) / steps;
        this.ctx.fillRect(
          Math.round(ax + (dx * i) / steps) - Math.floor(r),
          Math.round(ay + (dy * i) / steps) - Math.floor(r),
          Math.round(r * 2),
          Math.round(r * 2),
        );
      }
    });
  }
  private dab(p: Point, alpha: number) {
    this.each([p], () => {
      this.ctx.globalAlpha = alpha;
      this.ctx.drawImage(this.tip!, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    });
  }
  private curve(a: Point, c: Point, b: Point) {
    const ctx = this.ctx;
    const length =
      Math.hypot(c.x - a.x, c.y - a.y) + Math.hypot(b.x - c.x, b.y - c.y);
    const at = (t: number): Point => {
      const u = 1 - t,
        q = (k: "x" | "y") => u * u * a[k] + 2 * u * t * c[k] + t * t * b[k];
      return { x: q("x"), y: q("y"), r: a.r + (b.r - a.r) * t };
    };
    if (this.tip) {
      const parts = Math.max(1, Math.ceil(length / Math.max(1, a.r * 0.1)));
      let from = a;
      for (let i = 1; i <= parts; i++) {
        const to = at(i / parts),
          d = Math.hypot(to.x - from.x, to.y - from.y);
        let along = this.untilDab;
        while (along <= d && d > 0) {
          const k = along / d,
            r = from.r + (to.r - from.r) * k;
          this.dab(
            {
              x: from.x + (to.x - from.x) * k,
              y: from.y + (to.y - from.y) * k,
              r,
            },
            this.flow,
          );
          along += Math.max(0.5, r * 0.15);
        }
        this.untilDab = along - d;
        from = to;
      }
      return;
    }
    this.each([a, c, b], () => {
      ctx.lineCap = ctx.lineJoin = "round";
      // Canvas skips lines without length, so a tap needs its own dot.
      const still = length < 0.05;
      const dot = (x: number, y: number, r: number, color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      };
      if (this.bristles.length) {
        for (const h of this.bristles) {
          const shift = (p: Point) => [p.x + h.x * p.r, p.y + h.y * p.r];
          const [x, y] = shift(a),
            [cx, cy] = shift(c),
            [ex, ey] = shift(b);
          if (still) {
            dot(x, y, Math.max(0.3, (h.w * b.r) / 2), h.color);
            continue;
          }
          ctx.strokeStyle = h.color;
          ctx.lineWidth = Math.max(0.6, h.w * b.r);
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(cx, cy, ex, ey);
          ctx.stroke();
        }
        return;
      }
      ctx.strokeStyle = this.paint;
      // A calligraphy nib is a round one squashed along a tilted axis.
      let place = (p: Point) => [p.x, p.y];
      if (this.s.kind === "Calligraphy") {
        const cos = Math.cos(0.7),
          sin = Math.sin(0.7);
        ctx.rotate(-0.7);
        ctx.scale(1, 0.25);
        place = (p) => [p.x * cos - p.y * sin, (p.x * sin + p.y * cos) * 4];
      }
      if (still) {
        const [x, y] = place(b);
        dot(x, y, b.r, this.paint);
        return;
      }
      const parts =
        Math.abs(a.r - b.r) < 0.05 ? 1 : Math.ceil(clamp(length / 2, 1, 24));
      let from = a;
      for (let i = 1; i <= parts; i++) {
        const to = at(i / parts);
        ctx.lineWidth = from.r + to.r;
        ctx.beginPath();
        ctx.moveTo(...(place(from) as [number, number]));
        if (parts === 1)
          ctx.quadraticCurveTo(
            ...(place(c) as [number, number]),
            ...(place(to) as [number, number]),
          );
        else ctx.lineTo(...(place(to) as [number, number]));
        ctx.stroke();
        from = to;
      }
    });
  }
}
// The same engine draws the panel previews, so they always match the brush.
export function brushPreview(s: BrushSettings, w: number, h: number) {
  const el = bitmap(w * 2, h * 2),
    c = context(el),
    stroke = new Stroke(c, {
      ...s,
      steady: 0,
      size: clamp(s.size, s.hard ? 4 : 5, h * 0.62) * 2,
    });
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    stroke.add(
      (0.12 + 0.76 * t) * w * 2,
      (0.5 - Math.sin(t * Math.PI * 2) * 0.2) * h * 2,
    );
  }
  stroke.end();
  if (stroke.grain) applyGrain(c, stroke.grain, 0, 0, w * 2, h * 2);
  return el;
}
