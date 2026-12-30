import {
  F,
  empty,
  bitmap,
  context,
  clamp,
  dimensions,
  raster,
  source,
  composite,
  snapshot,
  restore,
  serialize,
  deserialize,
  loadImage,
  region,
  hsv,
  rgb,
  resized,
  props,
} from "./engine";
import { prepareProject, UnsupportedProject } from "./project";
import { Coop } from "./coop";
import { icons } from "lucide";
import {
  Stroke,
  symmetry,
  symmetries,
  brushPreview,
  applyGrain,
  type Rect,
} from "./brush";
import { outline } from "./outline";
const $ = (s: string): any => document.querySelector(s);
const browser = (window as any).paintBrowser;
const desktop = (window as any).desktop;
const call = (desktop ?? browser).call;
const esc = (s: any) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const icon = (name: string, size = 17) =>
  '<svg aria-hidden="true" width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
  icons[name]
    .map(
      ([tag, attrs]) =>
        "<" +
        tag +
        " " +
        Object.entries(attrs)
          .map(([k, v]) => k + '="' + v + '"')
          .join(" ") +
        "/>",
    )
    .join("") +
  "</svg>";
function btn(
  parent: any,
  name: string,
  title: string,
  fn: Function,
  label = "",
  cls = "",
  size = 17,
) {
  const b = document.createElement("button");
  b.title = title;
  b.setAttribute("aria-label", title);
  b.innerHTML = (name ? icon(name, size) : "") + esc(label);
  b.className = cls;
  b.onclick = (e) => {
    b.blur();
    fn(e, b);
  };
  parent.append(b);
  return b;
}
let toastTimer;
function toast(msg: any, ms = 3800) {
  clearTimeout(toastTimer);
  $("#toast").hidden = false;
  $("#toast").textContent = String(msg);
  toastTimer = setTimeout(() => ($("#toast").hidden = true), ms);
}
window.onunhandledrejection = (e) => toast(e.reason);
window.onerror = (msg) => {
  toast(msg);
  return false;
};
const menu = $("#menu");
function popup(anchor: any, items: any) {
  menu.replaceChildren();
  for (const [name, action] of Object.entries(items) as any) {
    const b = btn(
      menu,
      "",
      name,
      () => {
        menu.hidden = true;
        action();
      },
      name,
    );
    if (shortcuts[name])
      b.innerHTML += "<small>" + esc(shortcuts[name]) + "</small>";
  }
  const r = anchor.getBoundingClientRect();
  menu.hidden = false;
  menu.style.left = Math.min(r.left, innerWidth - menu.offsetWidth - 6) + "px";
  menu.style.top =
    Math.max(0, Math.min(r.bottom + 2, innerHeight - menu.offsetHeight - 5)) +
    "px";
}
document.addEventListener(
  "pointerdown",
  (e) => {
    if (!menu.contains(e.target)) menu.hidden = true;
  },
  true,
);
function field(name: string, val: any, min = 0, max = 100, step = 1) {
  const key = esc(name),
    id = ' name="' + key + '" aria-label="' + key + '"';
  return (
    "<label>" +
    key +
    (Array.isArray(val)
      ? "<select" +
        id +
        ">" +
        val.map((v) => "<option>" + esc(v) + "</option>").join("") +
        "</select>"
      : "<input" +
        id +
        (typeof val === "boolean"
          ? ' type="checkbox" ' + (val ? "checked" : "")
          : typeof val === "number"
            ? ' type="number" min="' +
              min +
              '" max="' +
              max +
              '" step="' +
              step +
              '" value="' +
              val +
              '"'
            : ' value="' + esc(val) + '"') +
        ">") +
    "</label>"
  );
}
const options = (v: any, list: any[]) => [v, ...list.filter((x) => x !== v)];
const dialog = $("dialog"),
  form = $("form");
function ask(
  title: string,
  html = "",
  yes = "Apply",
  live?: (v: any, f: any) => void,
): Promise<any> {
  form.innerHTML =
    "<h2>" +
    esc(title) +
    "</h2>" +
    html +
    '<section><button type="button">Cancel</button><button class="primary">' +
    esc(yes) +
    "</button></section>";
  const read = () =>
    Object.fromEntries(
      [...form.querySelectorAll("[name]")].map((el) => [
        el.name,
        el.type === "checkbox"
          ? el.checked
          : el.type === "number"
            ? +el.value
            : el.value,
      ]),
    );
  form.querySelector("button").onclick = () => dialog.close("cancel");
  form.onsubmit = (e) => {
    e.preventDefault();
    dialog.close("yes");
  };
  form.oninput = (e) => live?.(read(), e.target);
  dialog.returnValue = "";
  dialog.showModal();
  live?.(read(), null);
  return new Promise(
    (res) =>
      (dialog.onclose = () =>
        res(dialog.returnValue === "yes" ? read() : null)),
  );
}
const cfg = Object.assign(
  {
    theme: "Dark",
    accent: "",
    width: 1200,
    height: 800,
    budget: 192,
    left: false,
    scale: 100,
    restore: false,
    contrast: false,
    still: false,
    keys: {},
    presets: {},
    favorites: [],
    recent: [],
    palettes: {},
    hidden: [],
  },
  browser
    ? {
        budget: 48,
        ...(matchMedia("(max-width:600px) and (orientation:portrait)").matches
          ? { width: 900, height: 1200 }
          : {}),
      }
    : {},
  JSON.parse(localStorage.settings || "{}"),
);
const persist = () => (localStorage.settings = JSON.stringify(cfg));
function theme() {
  const root = document.documentElement;
  root.classList.toggle(
    "dark",
    cfg.theme === "Dark" ||
      (cfg.theme === "System" &&
        matchMedia("(prefers-color-scheme: dark)").matches),
  );
  for (let name of ["left", "contrast", "still"])
    root.classList.toggle(name, cfg[name]);
  if (cfg.sideWidth) root.style.setProperty("--side", cfg.sideWidth + "px");
  root.style.setProperty("--a", cfg.accent);
  root.style.zoom = String(cfg.scale / 100);
  document.body.style.height = 10000 / cfg.scale + (browser ? "dvh" : "vh");
  persist();
}
theme();
const stage = $("#stage"),
  overlay = $("#overlay"),
  paper = $("#paper"),
  cursor = $("#cursor");
const cv = new F.Canvas("surface", {
  preserveObjectStacking: true,
  selection: false,
  enablePointerEvents: true,
  enableRetinaScaling: true,
  renderOnAddRemove: false,
  fireRightClick: true,
  stopContextMenu: true,
});
F.FabricObject.ownDefaults = {
  ...F.FabricObject.ownDefaults,
  cornerColor: "white",
  cornerStrokeColor: "#6752e5",
  cornerSize: 10,
  transparentCorners: false,
  borderColor: "#6752e5",
  cornerStyle: "circle",
};
let guides: any[] = [];
let recovering = true;
let tool = "Brush",
  group = "Layers",
  doc: any,
  docs: any[] = [],
  active: any,
  initial: any,
  serial = 0,
  stroke: any,
  space = false,
  alt = false,
  grid = false,
  rulers = false,
  pixel = false,
  snap = false,
  selection: any,
  poly: any[] = [],
  timer,
  busy = false,
  verifying = false;
let coop: Coop | undefined;
let room:
  { local: any; remote: any; host: boolean; revision: number } | undefined;
const peerColors = ["#6652ee", "#197966"];
const sharedTools = [
  "Brush",
  "Pencil",
  "Eraser",
  "Fill",
  "Gradient",
  "Picker",
  "Hand",
  "Zoom",
];
const layers = (): any[] => cv.getObjects();
const all = () => composite(layers(), doc.w, doc.h);
const zoom = () => cv.getZoom();
const brushNames = [
  "Round",
  "Soft",
  "Marker",
  "Airbrush",
  "Calligraphy",
  "Oil",
  "Crayon",
  "Colored pencil",
  "Pixel",
];
let brush = "Round",
  prefs: any = cfg.presets.Round || {
    size: 12,
    opacity: 100,
    hardness: 100,
    steady: 0,
    pressure: true,
  },
  eraser = "Transparent",
  fillType = "Contiguous",
  tolerance = 10,
  gap = 0,
  sampleAll = false,
  shape = "Rectangle",
  style = "Outline",
  thick = 3,
  textSize = 40,
  font = "Segoe UI",
  gradient = "Linear",
  selectMode = "Replace",
  marquee = "Rectangle",
  lasso = "Freehand",
  transparent = false;
let mirror = "Off";
let midStop = "",
  midAt = 50;
let fg = "#6747ed",
  bg = "#ffffff",
  alpha = 100,
  hsvColor = hsv(fg),
  palette = "Default";
const ink = () =>
  fg +
  Math.round((alpha * 255) / 100)
    .toString(16)
    .padStart(2, "0");
function color(hex = fg, sync = true) {
  fg = hex;
  if (sync) hsvColor = hsv(hex);
  const [h, s, v] = hsvColor;
  $("#sv").style.setProperty("--hue", "hsl(" + h + " 100% 50%)");
  $("#sv b").style.cssText =
    "left:" + s * 100 + "%;top:" + (1 - v) * 100 + "%;background:" + fg;
  $("#hue b").style.left = h / 3.6 + "%";
  $("#hue b").style.background = "hsl(" + h + " 100% 50%)";
  $("#pair").style.cssText = "--primary:" + fg + ";--secondary:" + bg;
  $("#hex").value =
    $("#model").value === "HEX"
      ? fg.toUpperCase()
      : $("#model").value === "RGB"
        ? fg
            .slice(1)
            .match(/../g)!
            .map((x) => parseInt(x, 16))
            .join(",")
        : [h, s * 100, v * 100].map(Math.round).join(",");
  $("#alpha").value = alpha;
  if (browser) document.documentElement.style.setProperty("--ink-color", fg);
}
function swap() {
  let c = fg;
  fg = bg;
  bg = c;
  color();
}
$("#pair").onclick = swap;
$("#pair").title = "Swap colors (X)";
$("#alpha").onchange = (e) => {
  alpha = clamp(+e.target.value, 0, 100);
  color();
};
$("#model").onchange = () => color();
$("#hex").onchange = (e) => {
  const v = e.target.value.trim(),
    a = v.split(/[, ]+/).map(Number);
  if ($("#model").value === "HEX" && /^#?[a-f0-9]{6}$/i.test(v))
    color("#" + v.replace("#", ""));
  else if (a.length === 3 && a.every(Number.isFinite))
    color(
      $("#model").value === "RGB"
        ? "#" +
            a
              .map((n) =>
                Math.round(clamp(n, 0, 255))
                  .toString(16)
                  .padStart(2, "0"),
              )
              .join("")
        : rgb([a[0], clamp(a[1] / 100), clamp(a[2] / 100)]),
    );
  else color();
};
for (const el of [$("#sv"), $("#hue")]) {
  const change = (e) => {
    let r = el.getBoundingClientRect(),
      x = clamp((e.clientX - r.left) / r.width);
    if (el.id === "sv") {
      hsvColor[1] = x;
      hsvColor[2] = 1 - clamp((e.clientY - r.top) / r.height);
    } else hsvColor[0] = x * 360;
    color(rgb(hsvColor), false);
  };
  el.onpointerdown = (e) => {
    el.setPointerCapture(e.pointerId);
    change(e);
  };
  el.onpointermove = (e) => {
    if (el.hasPointerCapture(e.pointerId)) change(e);
  };
}
const defaults =
  "191a24 525665 9398a6 cdd0d9 ffffff 834527 cf8858 f6bf94 ffdbce ffe7ba ef4444 ff7d32 ffb928 f9de32 a2d83b 2dbe77 10baad 22bdeb 4386fc 6654ed 981e42 d64481 fa7ec0 ba65ed 8a42dc 4434a3 23459e 127f99 137c54 627a32"
    .split(" ")
    .map((x) => "#" + x);
function swatches() {
  const p = $("#swatches");
  p.replaceChildren();
  const list =
    {
      Default: defaults,
      Favorites: cfg.favorites,
      Recent: cfg.recent,
      ...cfg.palettes,
    }[palette] || [];
  for (const hex of list) {
    let b = btn(p, "", hex + " · Right-click for secondary", () => color(hex));
    b.style.background = hex;
    b.oncontextmenu = (e) => {
      e.preventDefault();
      bg = hex;
      color();
    };
  }
}
btn($("#paltools"), "Plus", "Add favorite", () => {
  cfg.favorites = [...new Set([...cfg.favorites, fg])];
  persist();
  palette = "Favorites";
  swatches();
});
btn($("#paltools"), "Ellipsis", "Palettes", (_, b) =>
  popup(b, {
    ...Object.fromEntries(
      ["Default", "Recent", "Favorites", ...Object.keys(cfg.palettes)].map(
        (k) => [
          k,
          () => {
            palette = k;
            swatches();
          },
        ],
      ),
    ),
    "Save palette": async () => {
      let v = await ask(
        "Save palette",
        field("Name", "Custom") +
          field(
            "Colors",
            [...$("#swatches").children]
              .map((x) => x.title.slice(0, 7))
              .join(" "),
          ),
      );
      if (v && v.Name) {
        cfg.palettes[v.Name] = v.Colors.match(/#[a-f0-9]{6}/gi) || [];
        palette = v.Name;
        persist();
        swatches();
      }
    },
    "Export palette": () => {
      const a = document.createElement("a");
      a.href =
        "data:text/plain," +
        encodeURIComponent(
          [...$("#swatches").children]
            .map((x) => x.title.slice(0, 7))
            .join("\n"),
        );
      a.download = palette + ".txt";
      a.click();
    },
    "Import palette": () => {
      const input = document.createElement("input");
      input.type = "file";
      input.onchange = async () => {
        const file = input.files![0];
        cfg.palettes[file.name] =
          (await file.text()).match(/#[a-f0-9]{6}/gi) || [];
        palette = file.name;
        persist();
        swatches();
      };
      input.click();
    },
  }),
);
color();
swatches();
function view(
  z = zoom(),
  x = cv.viewportTransform[4],
  y = cv.viewportTransform[5],
) {
  if (!doc) return;
  cv.setViewportTransform([z, 0, 0, z, x, y]);
  Object.assign(paper.style, {
    left: x + "px",
    top: y + "px",
    width: doc.w * z + "px",
    height: doc.h * z + "px",
  });
  cv.lowerCanvasEl.style.clipPath =
    "inset(" +
    Math.max(0, y) +
    "px " +
    Math.max(0, cv.width - x - doc.w * z) +
    "px " +
    Math.max(0, cv.height - y - doc.h * z) +
    "px " +
    Math.max(0, x) +
    "px)";
  $("#zoom input").value = Math.log2(z);
  $("#percent").textContent = +(z * 100).toFixed(1) + "%";
  doc.view = [z, x, y];
  if (room) positionPeer();
  drawOverlay();
  cv.requestRenderAll();
}
function fit(actual = false) {
  const margin = browser && cv.width < 900 ? 32 : 82;
  const z = actual
    ? 1
    : clamp(
        Math.min((cv.width - margin) / doc.w, (cv.height - margin) / doc.h),
        0.01,
        64,
      );
  view(
    z,
    Math.round((cv.width - doc.w * z) / 2),
    Math.round((cv.height - doc.h * z) / 2),
  );
}
function scale(z: number, x = cv.width / 2, y = cv.height / 2) {
  const [, , , , a, b] = cv.viewportTransform;
  z = clamp(z, 0.01, 64);
  view(z, x - ((x - a) * z) / zoom(), y - ((y - b) * z) / zoom());
}
function layout() {
  const w = stage.clientWidth,
    h = stage.clientHeight;
  cv.setDimensions({ width: w, height: h });
  overlay.width = w;
  overlay.height = h;
  if (doc) fit();
}
new ResizeObserver(layout).observe(stage);
function drawOverlay() {
  const c = context(overlay),
    { width: w, height: h } = overlay,
    [z, , , , x, y] = cv.viewportTransform;
  c.clearRect(0, 0, w, h);
  c.save();
  c.translate(x, y);
  c.lineWidth = 1;
  for (const g of guides) {
    c.strokeStyle = "#14a4e9";
    c.beginPath();
    if (g.vertical) {
      c.moveTo(g.at * z, -y);
      c.lineTo(g.at * z, h - y);
    } else {
      c.moveTo(-x, g.at * z);
      c.lineTo(w - x, g.at * z);
    }
    c.stroke();
  }
  if (grid || (pixel && z >= 8)) {
    const unit = z >= 6 ? z : z * 2 ** Math.ceil(Math.log2(20 / z));
    c.strokeStyle = "#7777a048";
    c.beginPath();
    for (
      let i = Math.max(0, Math.floor(-x / unit)) * unit;
      i < Math.min(doc.w * z, w - x);
      i += unit
    ) {
      c.moveTo(Math.round(i) + 0.5, 0);
      c.lineTo(Math.round(i) + 0.5, doc.h * z);
    }
    for (
      let i = Math.max(0, Math.floor(-y / unit)) * unit;
      i < Math.min(doc.h * z, h - y);
      i += unit
    ) {
      c.moveTo(0, Math.round(i) + 0.5);
      c.lineTo(doc.w * z, Math.round(i) + 0.5);
    }
    c.stroke();
  }
  if (selection) {
    const { x: a, y: b, w: sw, h: sh, mask, path } = selection;
    if (tool === "Crop") {
      c.fillStyle = "#0d0e14a6";
      c.beginPath();
      c.rect(0, 0, doc.w * z, doc.h * z);
      c.rect(a * z, b * z, sw * z, sh * z);
      c.fill("evenodd");
      c.strokeStyle = "#ffffff55";
      c.beginPath();
      for (const k of [1 / 3, 2 / 3]) {
        c.moveTo((a + sw * k) * z, b * z);
        c.lineTo((a + sw * k) * z, (b + sh) * z);
        c.moveTo(a * z, (b + sh * k) * z);
        c.lineTo((a + sw) * z, (b + sh * k) * z);
      }
      c.stroke();
    }
    if (mask && !path) {
      c.globalAlpha = 0.2;
      c.drawImage(mask, 0, 0, doc.w * z, doc.h * z);
      c.globalAlpha = 1;
    }
    const edge = new Path2D();
    if (path) edge.addPath(path, new DOMMatrix([z, 0, 0, z, 0, 0]));
    else edge.rect(a * z, b * z, sw * z, sh * z);
    c.strokeStyle = "white";
    c.stroke(edge);
    c.setLineDash([5, 4]);
    c.lineDashOffset = -march;
    c.strokeStyle = "#27253c";
    c.stroke(edge);
    c.setLineDash([]);
  }
  if (poly.length) {
    c.beginPath();
    for (let p of poly) c.lineTo(p.x * z, p.y * z);
    c.strokeStyle = "#6752e5";
    c.stroke();
  }
  if (mirror !== "Off" && ["Brush", "Pencil", "Eraser"].includes(tool)) {
    const w2 = (doc.w * z) / 2,
      h2 = (doc.h * z) / 2,
      far = Math.hypot(w2, h2);
    c.beginPath();
    c.rect(0, 0, doc.w * z, doc.h * z);
    c.clip();
    c.strokeStyle = "#8f7bffaa";
    c.setLineDash([6, 5]);
    c.beginPath();
    const angles =
      mirror === "Left / right"
        ? [90]
        : mirror === "Top / bottom"
          ? [0]
          : mirror === "Four way"
            ? [0, 90]
            : [30, 90, 150];
    for (const angle of angles) {
      const u = Math.cos((angle * Math.PI) / 180) * far,
        v = Math.sin((angle * Math.PI) / 180) * far;
      c.moveTo(w2 - u, h2 - v);
      c.lineTo(w2 + u, h2 + v);
    }
    c.stroke();
    c.setLineDash([]);
  }
  c.restore();
  if (rulers) {
    c.fillStyle = "#eeeeef";
    c.fillRect(0, 0, w, 17);
    c.fillRect(0, 0, 17, h);
    c.fillStyle = "#353348";
    const step = 2 ** Math.ceil(Math.log2(48 / z));
    for (let i = 0; i < Math.max(doc.w, doc.h); i += step) {
      c.fillText("│" + i, x + i * z, 12);
      c.fillText(String(i), 1, y + i * z, 16);
    }
  }
  if (!marching) status();
}
// Moving dashes keep the selection edge visible on any artwork.
let march = 0,
  marching = false;
setInterval(() => {
  if (!selection || cfg.still || stroke || document.hidden || verifying) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  march = (march + 1) % 9;
  marching = true;
  drawOverlay();
  marching = false;
}, 110);
function status(p?: any) {
  $("#info").innerHTML =
    icon(tools[tool], 15) +
    tool +
    "<i></i>" +
    icon("Scan", 14) +
    doc.w +
    " × " +
    doc.h +
    " px" +
    (selection ? "<i></i>Selection " + selection.w + " × " + selection.h : "") +
    (p ? "<i></i>" + Math.floor(p.x) + ", " + Math.floor(p.y) : "");
}
function setup(o: any) {
  o.set({
    selectable: !o.locked,
    evented: !o.locked,
    objectCaching: false,
    perPixelTargetFind: o instanceof F.FabricImage,
    cornerColor: "white",
    cornerStrokeColor: "#6752e5",
    transparentCorners: false,
    cornerSize: 10,
    borderColor: "#6752e5",
    imageSmoothing: !pixel,
  });
  o.setCoords();
  return o;
}
function activate(o: any) {
  active = o;
  cv.discardActiveObject();
  if (o && tool === "Move" && !o.locked && o.visible) cv.setActiveObject(o);
  cv.requestRenderAll();
}
// Store both sides of a geometry edit. Ordinary drawing undo keeps the user's current view.
function fitAndRecord(label: string) {
  const before = doc.view;
  fit();
  record(label, undefined, { before, after: doc.view });
}
function record(
  label: string,
  dirty?: number[],
  framing?: { before: number[]; after: number[] },
) {
  if (!doc || busy) return;
  if (room && active === room.local) coop?.changed(dirty);
  if (dirty || !active?.tiles) active?.invalidate?.(dirty);
  doc.log.splice(doc.pos + 1);
  const state = {
    label,
    framing,
    w: doc.w,
    h: doc.h,
    guides: [...guides],
    layers: layers().map((o) => snapshot(o, o === active ? dirty : undefined)),
    active,
  };
  doc.log.push(state);
  doc.pos++;
  const seen = new Set();
  let bytes = 0;
  for (let i = doc.pos; i >= 0; i--) {
    for (const { pixels, o } of doc.log[i].layers) {
      if (i !== doc.pos && pixels && !seen.has(o) && !layers().includes(o)) {
        seen.add(o);
        bytes += o.width * o.height * 4;
      }
      pixels?.forEach((t) => {
        if (!seen.has(t)) {
          if (i !== doc.pos) bytes += t.data.byteLength;
          seen.add(t);
        }
      });
    }
    if (i < doc.pos && bytes > cfg.budget * 1048576) {
      doc.log.splice(0, i + 1);
      doc.pos -= i + 1;
      break;
    }
  }
  doc.serialized = null;
  refresh();
  recoverSoon();
}
function jump(pos: number) {
  const state = doc.log[pos];
  if (!state) return;
  busy = true;
  let frame = doc.view;
  for (let i = doc.pos; i > pos; i--)
    frame = doc.log[i].framing?.before ?? frame;
  for (let i = doc.pos + 1; i <= pos; i++)
    frame = doc.log[i].framing?.after ?? frame;
  doc.pos = pos;
  guides = state.guides;
  doc.w = state.w;
  doc.h = state.h;
  selection = null;
  poly = [];
  cv.discardActiveObject();
  cv.remove(...layers());
  cv.add(...state.layers.map((s) => setup(restore(s))));
  activate(state.active);
  busy = false;
  doc.serialized = null;
  view(...frame);
  if (room) coop?.changed();
  refresh();
  recoverSoon();
}
const dirty = (d = doc) => d.log[d.pos] !== d.saved;
function project() {
  return {
    format: "PBB1",
    guides,
    w: doc.w,
    h: doc.h,
    name: doc.name,
    layers: layers().map(serialize),
    active: layers().indexOf(active),
  };
}
let recoveryBlocked = false;
function recoverSoon() {
  clearTimeout(timer);
  if (!verifying && !recovering)
    timer = setTimeout(
      () =>
        recover().catch(() =>
          toast(
            "Automatic recovery could not save. Please save your project manually.",
          ),
        ),
      2200,
    );
}
async function recover() {
  if (verifying || recoveryBlocked || recovering) return;
  if (
    doc &&
    !doc.serialized &&
    (cfg.restore ||
      dirty() ||
      (cv.getActiveObject() as any)?.isEditing ||
      !!(cv as any)._currentTransform)
  )
    doc.serialized = project();
  await call(
    "recover",
    JSON.stringify(
      docs
        .filter(
          (d) =>
            dirty(d) ||
            cfg.restore ||
            (d === doc &&
              ((cv.getActiveObject() as any)?.isEditing ||
                !!(cv as any)._currentTransform)),
        )
        .map((d) => d.serialized)
        .filter(Boolean),
    ),
  );
}
function change(d: any) {
  if (doc === d) return;
  if (doc) {
    cv.discardActiveObject();
    doc.current = active;
    if (!doc.serialized && (dirty() || cfg.restore)) doc.serialized = project();
  }
  doc = d;
  selection = null;
  poly = [];
  busy = true;
  cv.remove(...layers());
  busy = false;
  if (d.log.length) {
    jump(d.pos);
    activate(d.current);
    refresh();
  }
}
function create(
  w = cfg.width,
  h = cfg.height,
  name = "Untitled " + ++serial,
  objects?: any[],
  file?: string,
  index?: number,
  lines: any[] = [],
) {
  dimensions(w, h);
  const d = { w, h, name, file, log: [], pos: -1, saved: null, view: null };
  docs.push(d);
  change(d);
  guides = lines;
  const list = objects || [
    Object.assign(
      new F.Rect({
        width: w,
        height: h,
        left: 0,
        top: 0,
        originX: "left",
        originY: "top",
        strokeWidth: 0,
        fill: "#ffffff",
      }),
      { label: "Background", locked: true },
    ),
    empty(w, h),
  ];
  if (!list.length) list.push(empty(w, h));
  cv.add(...list.map(setup));
  active = list[index ?? list.length - 1] || list.at(-1);
  fit();
  record(objects ? "Open" : "New canvas");
  doc.saved = doc.log[0];
  choose("Brush");
  refresh();
}
async function openProject(p: any, file?: string) {
  const objects = await prepareProject(p);
  create(p.w, p.h, p.name, objects, file, p.active, p.guides || []);
}
function openError(error: unknown) {
  if (error instanceof UnsupportedProject)
    return toast(
      "This project uses an unsupported version or layer. Try a newer version of Paint but Better.",
    );
  toast(
    "Could not open this project. It may be damaged or incomplete. Try another copy.",
  );
}
async function open(data?: any, index?: number) {
  let entry;
  try {
    entry = data ?? (await call("open", index));
    if (!entry) return;
    if (entry.unavailable) throw Error();
  } catch {
    return toast(
      "Could not read the file. Check its location and access permissions.",
    );
  }
  if (/\.pbb$/i.test(entry.name)) {
    try {
      await openProject(JSON.parse(entry.data), entry.file);
    } catch (error) {
      openError(error);
    }
    return;
  }
  try {
    const el = await loadImage(entry.data);
    create(el.width, el.height, entry.name, [raster(el, entry.name)]);
  } catch {
    toast("Could not open this image. Check the format or try another copy.");
  }
}
async function save(as = false) {
  finishText();
  const revision = room?.revision;
  const d = doc,
    state = d.log[d.pos],
    p = project();
  const path = await call("save", {
    name: d.name.replace(/\.[^.]+$/, ""),
    ext: "pbb",
    file: as ? undefined : d.file,
    data: JSON.stringify(p),
  }).catch(() => {
    toast(
      "Could not save the project. Choose a writable folder and try again.",
    );
    return null;
  });
  if (path) {
    d.file = path;
    d.name = path.split(/[\\/]/).pop();
    if (revision === room?.revision) d.saved = state;
    d.serialized = null;
    refresh();
    recoverSoon();
    toast(browser ? "Project download requested" : "Project saved");
  }
  return !!path;
}
async function closeDoc(d: any) {
  if (
    dirty(d) &&
    !(await ask(
      "Discard changes?",
      esc(d.name) + " has unsaved edits. Cancel to save first.",
      "Discard",
    ))
  )
    return;
  docs.splice(docs.indexOf(d), 1);
  if (doc === d) {
    doc = null;
    if (docs.length) change(docs.at(-1));
    else create();
  }
  refresh();
  recoverSoon();
}
function refresh() {
  cv.requestRenderAll();
  drawOverlay();
  const tabs = $("#tabs");
  tabs.replaceChildren();
  for (let d of docs) {
    const b = btn(
      tabs,
      "FileImage",
      d.name,
      () => change(d),
      d.name + (dirty(d) ? " •" : ""),
      "tab " + (doc === d ? "on" : ""),
      15,
    );
    const close = document.createElement("span");
    close.innerHTML = icon("X", 14);
    close.title = "Close";
    close.onclick = (e) => {
      e.stopPropagation();
      closeDoc(d);
    };
    b.append(close);
  }
  btn(tabs, "Plus", "New document", () => create());
  $("#undo").disabled = !doc.pos;
  $("#redo").disabled = doc.pos === doc.log.length - 1;
  panel();
}
function insert(o: any, label: string, move = false) {
  o.label = o.label || label;
  cv.add(setup(o));
  activate(o);
  if (move) choose("Move");
  record(label);
}
function editable() {
  if (!active || active.locked || !active.visible) {
    toast("Choose a visible, unlocked layer");
    return false;
  }
  return true;
}
function remove() {
  if (!editable()) return;
  cv.discardActiveObject();
  cv.remove(active);
  if (!layers().length) cv.add(setup(empty(doc.w, doc.h)));
  activate(layers().at(-1));
  record("Delete layer");
}
function flatten(list = layers(), label = "Flatten image") {
  if (!list.length) return;
  const index = layers().indexOf(list[0]),
    el = composite(list, doc.w, doc.h);
  cv.discardActiveObject();
  cv.remove(...list);
  const o = setup(raster(el, "Merged"));
  cv.insertAt(index, o);
  activate(o);
  record(label);
}
function rasterize() {
  if (!editable()) return;
  if (
    active instanceof F.FabricImage &&
    active.left === 0 &&
    active.top === 0 &&
    active.originX === "left" &&
    active.originY === "top" &&
    active.width === doc.w &&
    active.height === doc.h &&
    active.scaleX === 1 &&
    active.scaleY === 1 &&
    !active.flipX &&
    !active.flipY &&
    !active.angle &&
    !active.skewX &&
    !active.skewY
  )
    return active;
  if (!(active instanceof F.FabricImage)) {
    toast("Rasterize this layer first from Layer");
    return;
  }
  const i = layers().indexOf(active),
    o = setup(raster(composite([active], doc.w, doc.h), (active as any).label));
  cv.remove(active);
  cv.insertAt(i, o);
  activate(o);
  return o;
}
async function duplicate() {
  if (selection) {
    insert(
      raster(selected(false), "Selection", selection.x + 8, selection.y + 8),
      "Duplicate",
      true,
    );
    selection = null;
    return;
  }
  const o = await deserialize(serialize(active));
  o.set({ left: o.left + 10, top: o.top + 10, locked: false });
  insert(o, "Duplicate", true);
}
const collapsed = new Set();
async function groupLayers() {
  const list = layers().reverse();
  const v = await ask(
    "Group layers",
    field("Name", "Group " + (new Set(list.map((o) => o.folder)).size + 1)) +
      list
        .map((o, i) =>
          field(
            i + 1 + " · " + o.label,
            o === active || (!!active.folder && active.folder === o.folder),
          ),
        )
        .join(""),
  );
  if (!v?.Name) return;
  const members = list.filter((o, i) => v[i + 1 + " · " + o.label]);
  if (!members.length) return;
  const at = layers().indexOf(members[0]);
  // Moving each member to the top index requires bottom-to-top iteration.
  for (const o of members.reverse()) {
    o.folder = v.Name;
    cv.moveObjectTo(o, at);
  }
  record("Group layers");
}
function panel() {
  const p = $("#panel"),
    bar = $("#layerbar"),
    g = $("#groups");
  p.replaceChildren();
  bar.replaceChildren();
  g.replaceChildren();
  if (room) {
    showParticipants(p);
    return;
  }
  for (let name of ["Layers", "History", "Brushes"])
    btn(
      g,
      "",
      name,
      () => {
        group = name;
        panel();
      },
      name,
      group === name ? "on" : "",
    );
  if (group === "History") {
    doc.log.forEach((state, i) =>
      btn(
        p,
        "History",
        state.label,
        () => jump(i),
        state.label,
        i === doc.pos ? "on" : "",
      ),
    );
    p.querySelector(".on")?.scrollIntoView({ block: "nearest" });
    return;
  }
  if (group === "Brushes") {
    const shade = document.documentElement.classList.contains("dark")
      ? "#c9c3ff"
      : "#3c3560";
    for (let key of new Set([
      ...brushNames,
      ...Object.keys(cfg.presets).filter((k) => !k.startsWith("@")),
    ])) {
      const row = btn(
        p,
        "",
        key,
        () => {
          setBrush(key);
          choose("Brush");
          panel();
        },
        key,
        "brushRow" + (key === brush ? " on" : ""),
      );
      const set = key === brush && tool === "Brush" ? prefs : undefined,
        now = set ?? cfg.presets[key] ?? brushDefaults(key),
        kind = now.base || key;
      const picture = brushPreview(
        {
          ...now,
          kind,
          color: shade,
          hard: kind === "Pixel",
        },
        122,
        34,
      );
      picture.style.opacity = String(Math.max(0.25, now.opacity / 100));
      row.append(picture);
    }
    btn(bar, "Plus", "Save current brush", saveBrush, "Save preset");
    return;
  }
  const row = document.createElement("section");
  const modes = {
    Normal: "source-over",
    Multiply: "multiply",
    Screen: "screen",
    Overlay: "overlay",
    Darken: "darken",
    Lighten: "lighten",
    Difference: "difference",
    "Soft light": "soft-light",
    "Hard light": "hard-light",
    "Color dodge": "color-dodge",
    "Color burn": "color-burn",
    Exclusion: "exclusion",
    Add: "lighter",
    Hue: "hue",
    Saturation: "saturation",
    Color: "color",
    Luminosity: "luminosity",
  };
  row.innerHTML =
    '<select aria-label="Blend mode">' +
    Object.entries(modes)
      .map(([n, v]) => '<option value="' + v + '">' + n + "</option>")
      .join("") +
    '</select><input type="range" aria-label="Layer opacity" value="' +
    Math.round(active.opacity * 100) +
    '"><small>' +
    Math.round(active.opacity * 100) +
    "%</small>";
  const sel = row.querySelector("select")!,
    range = row.querySelector("input")!;
  sel.value = active.globalCompositeOperation;
  sel.disabled = range.disabled = !!active.locked;
  sel.onchange = () => {
    active.globalCompositeOperation = sel.value;
    record("Blend mode");
  };
  range.oninput = () => {
    active.opacity = +range.value / 100;
    row.querySelector("small")!.textContent = range.value + "%";
    cv.requestRenderAll();
  };
  range.onchange = () => record("Opacity");
  p.append(row);
  const folders = new Set();
  for (const o of layers()
    .reverse()
    .sort((a, b) => {
      const list = layers().reverse();
      const rank = (x) =>
        x.folder
          ? list.findIndex((t) => t.folder === x.folder)
          : list.indexOf(x);
      return rank(a) - rank(b);
    })) {
    if (o.folder && !folders.has(o.folder)) {
      folders.add(o.folder);
      const folder = document.createElement("div");
      folder.className = "row";
      const members = layers().filter((t) => t.folder === o.folder),
        visible = members.some((t) => t.visible);
      btn(folder, visible ? "Eye" : "EyeOff", "Toggle group", () => {
        for (const t of members) t.visible = !visible;
        activate(active);
        record("Group visibility");
      });
      btn(
        folder,
        "Folder",
        o.folder,
        () => {
          collapsed.has(o.folder)
            ? collapsed.delete(o.folder)
            : collapsed.add(o.folder);
          panel();
        },
        o.folder,
      );
      p.append(folder);
    }
    if (o.folder && collapsed.has(o.folder)) continue;
    const r = document.createElement("div");
    if (o.folder) r.style.marginLeft = "12px";
    r.className = "row " + (o === active ? "on" : "");
    r.draggable = true;
    r.onclick = () => {
      if (active !== o) {
        activate(o);
        panel();
      }
    };
    r.ondragstart = (e) =>
      e.dataTransfer!.setData("text/layer", String(layers().indexOf(o)));
    r.ondragover = (e) => e.preventDefault();
    r.ondrop = (e) => {
      e.preventDefault();
      let k = e.dataTransfer!.getData("text/layer");
      if (k) {
        cv.moveObjectTo(layers()[+k], layers().indexOf(o));
        record("Reorder");
      }
    };
    btn(
      r,
      o.visible ? "Eye" : "EyeOff",
      "Toggle visibility",
      (e) => {
        e.stopPropagation();
        o.visible = !o.visible;
        activate(active);
        record("Visibility");
      },
      "",
      "",
      15,
    );
    const scale = Math.min(40 / doc.w, 30 / doc.h);
    const thumb = composite([o], doc.w, doc.h, 0, 0, scale);
    thumb.className = "thumb";
    r.append(thumb);
    const label = document.createElement("span");
    label.textContent = o.label;
    label.title = "Double-click to rename";
    label.ondblclick = () => rename(o);
    r.append(label);
    btn(
      r,
      o.locked ? "Lock" : "LockOpen",
      "Toggle lock",
      (e) => {
        e.stopPropagation();
        o.locked = !o.locked;
        setup(o);
        activate(active);
        record("Lock");
      },
      "",
      "",
      15,
    );
    p.append(r);
  }
  for (const [name, title, action] of [
    ["Plus", "Add layer", addLayer],
    ["Copy", "Duplicate", duplicate],
    [
      "ChevronUp",
      "Raise",
      () => {
        cv.bringObjectForward(active);
        record("Raise");
      },
    ],
    [
      "ChevronDown",
      "Lower",
      () => {
        cv.sendObjectBackwards(active);
        record("Lower");
      },
    ],
    ["Trash2", "Delete layer", remove],
  ] as any)
    btn(bar, name, title, action);
}
function addLayer() {
  insert(empty(doc.w, doc.h, "Layer " + layers().length), "Add layer");
}
async function rename(o = active) {
  const v = await ask("Rename layer", field("Name", o.label));
  if (v?.Name) {
    o.label = v.Name;
    record("Rename");
  }
}
const tools = {
  Move: "MousePointer2",
  Selection: "SquareDashed",
  Lasso: "Lasso",
  Wand: "WandSparkles",
  Crop: "Crop",
  Brush: "Brush",
  Pencil: "Pencil",
  Eraser: "Eraser",
  Fill: "PaintBucket",
  Gradient: "Blend",
  Picker: "Pipette",
  Text: "Type",
  Shapes: "Shapes",
  Hand: "Hand",
  Zoom: "ZoomIn",
};
const shortDefault = {
  Brush: "B",
  Pencil: "P",
  Eraser: "E",
  Fill: "G",
  Picker: "I",
  Text: "T",
  Selection: "M",
  Move: "V",
  Wand: "W",
  Hand: "H",
  Zoom: "Z",
  Shapes: "U",
  Lasso: "L",
  Crop: "C",
  Gradient: "D",
  "Swap colors": "X",
  New: "Ctrl+N",
  Open: "Ctrl+O",
  "Save project": "Ctrl+S",
  "Save as": "Ctrl+Shift+S",
  Undo: "Ctrl+Z",
  Redo: "Ctrl+Y",
  Copy: "Ctrl+C",
  Cut: "Ctrl+X",
  Paste: "Ctrl+V",
  "Select all": "Ctrl+A",
  Deselect: "Ctrl+D",
  "Free transform": "Ctrl+T",
  "Resize image": "Ctrl+R",
  Grid: "Ctrl+G",
  Duplicate: "Ctrl+J",
  Export: "Ctrl+Shift+E",
  "Search commands": "Ctrl+K",
};
const shortcuts = { ...shortDefault, ...cfg.keys };
function rail() {
  const r = $("#rail");
  r.replaceChildren();
  for (const [key, name] of Object.entries(tools)) {
    if (room ? !sharedTools.includes(key) : cfg.hidden.includes(key)) continue;
    if (["Brush", "Text", "Hand"].includes(key))
      r.append(document.createElement("i"));
    btn(
      r,
      name,
      key + " (" + shortcuts[key] + ")",
      () => choose(key),
      "",
      tool === key ? "on" : "",
      20,
    );
  }
}
function setBrush(name: string) {
  if (tool === "Brush") cfg.presets[brush] = { ...prefs };
  else choose("Brush");
  brush = name;
  prefs = cfg.presets[name] || brushDefaults(name);
  persist();
}
const brushDefaults = (name: string): any => ({
  size:
    { Pixel: 1, Soft: 42, Airbrush: 60, Oil: 30, Crayon: 22, Marker: 24 }[
      name
    ] ?? 14,
  opacity: name === "Marker" ? 40 : 100,
  hardness: name === "Soft" ? 15 : 100,
  steady: 0,
  pressure: true,
});
async function saveBrush() {
  let v = await ask("Brush preset", field("Name", "Custom"));
  if (v?.Name) {
    cfg.presets[v.Name] = { ...prefs, base: prefs.base || brush };
    setBrush(v.Name);
    choose("Brush");
    panel();
  }
}
function finishText() {
  const a = cv.getActiveObject();
  if (a instanceof F.IText && a.isEditing) a.exitEditing();
}
function choose(name: string) {
  finishText();
  if (["Brush", "Pencil", "Eraser"].includes(tool))
    cfg.presets[tool === "Brush" ? brush : "@" + tool] = { ...prefs };
  tool = name;
  if (tool === "Brush") prefs = cfg.presets[brush] || prefs;
  if (["Pencil", "Eraser"].includes(tool))
    prefs = cfg.presets["@" + tool] || {
      opacity: 100,
      size: tool === "Pencil" ? 1 : 26,
      hardness: 100,
      steady: 0,
      pressure: true,
    };
  poly = [];
  cv.skipTargetFind = tool !== "Move";
  cv.defaultCursor =
    tool === "Hand"
      ? "grab"
      : tool === "Zoom"
        ? "zoom-in"
        : tool === "Move"
          ? "default"
          : "crosshair";
  cursor.style.display = "none";
  activate(active);
  rail();
  if (browser)
    $("#rail .on")?.scrollIntoView({ inline: "nearest", block: "nearest" });
  contextual();
  drawOverlay();
}
const shapes = [
  "Rectangle",
  "Rounded rectangle",
  "Ellipse",
  "Line",
  "Curve",
  "Triangle",
  "Polygon",
  "Arrow",
  "Star",
  "Speech bubble",
  "Number",
  "Highlight",
  "Redact",
];
function contextual() {
  const p = $("#options");
  p.innerHTML =
    "<span>" +
    icon(tools[tool], 19) +
    "<strong>" +
    tool +
    "</strong></span><i></i>";
  function control(
    k: string,
    val: any,
    fn: Function,
    min = 0,
    max = 100,
    label = k,
  ) {
    p.insertAdjacentHTML("beforeend", field(k, val, min, max));
    const input = p.lastElementChild.lastElementChild;
    input.setAttribute("aria-label", label || tool + " type");
    input.onchange = () => {
      if (input.checkValidity())
        fn(
          input.type === "checkbox"
            ? input.checked
            : input.type === "number"
              ? +input.value
              : input.value,
        );
    };
    if (k === "Size" || k === "Opacity" || k === "Hardness") {
      const range = document.createElement("input");
      range.type = "range";
      range.min = "" + min;
      range.max = "" + max;
      range.value = val;
      range.ariaLabel = k;
      range.oninput = () => {
        input.value = range.value;
        fn(+range.value);
      };
      input.before(range);
      input.oninput = () => {
        if (input.checkValidity()) {
          range.value = input.value;
          fn(+input.value);
        }
      };
    }
  }
  if (["Brush", "Pencil", "Eraser"].includes(tool)) {
    if (tool === "Brush")
      control(
        "",
        options(brush, [
          ...new Set([
            ...brushNames,
            ...Object.keys(cfg.presets).filter((k) => !k.startsWith("@")),
          ]),
        ]),
        (v) => {
          setBrush(v);
          contextual();
        },
      );
    if (tool === "Eraser")
      control(
        "",
        options(eraser, ["Transparent", "Secondary", "Replace color"]),
        (v) => (eraser = v),
      );
    control("Size", prefs.size, (v) => (prefs.size = v), 1, 500);
    control("Opacity", prefs.opacity, (v) => (prefs.opacity = v));
    if (tool !== "Pencil")
      control("Hardness", prefs.hardness, (v) => (prefs.hardness = v));
    control("Symmetry", options(mirror, symmetries), (v) => {
      mirror = v;
      drawOverlay();
    });
    btn(p, "SlidersHorizontal", "Stroke settings", async () => {
      let v = await ask(
        "Stroke settings",
        field("Stabilization", prefs.steady, 0, 90) +
          field("Pen pressure", prefs.pressure),
      );
      if (v) {
        prefs.steady = v.Stabilization;
        prefs.pressure = v["Pen pressure"];
      }
    });
  }
  if (["Fill", "Wand"].includes(tool)) {
    control(
      "",
      options(fillType, ["Contiguous", "Global"]),
      (v) => (fillType = v),
    );
    control("Tolerance", tolerance, (v) => (tolerance = v), 0, 255);
    control("Close gaps", gap, (v) => (gap = v), 0, 5);
    control("All layers", sampleAll, (v) => (sampleAll = v));
  }
  if (tool === "Gradient") {
    control("", options(gradient, ["Linear", "Radial"]), (v) => (gradient = v));
    btn(p, "SlidersHorizontal", "Gradient stops", async () => {
      let a = await ask(
        "Gradient stops",
        field("Start", fg) +
          field("Middle (optional)", midStop) +
          field("Position %", midAt, 1, 99) +
          field("End", bg),
      );
      if (
        a &&
        [a.Start, a.End, a["Middle (optional)"] || fg].every((v) =>
          /^#[a-fA-F0-9]{6}$/.test(v),
        )
      ) {
        bg = a.End;
        color(a.Start);
        midStop = a["Middle (optional)"];
        midAt = a["Position %"];
      }
    });
    p.insertAdjacentHTML(
      "beforeend",
      "<small>Drag from primary to secondary color</small>",
    );
  }
  if (tool === "Selection")
    control(
      "",
      options(marquee, ["Rectangle", "Ellipse"]),
      (v) => (marquee = v),
    );
  if (tool === "Lasso")
    control("", options(lasso, ["Freehand", "Polygonal"]), (v) => (lasso = v));
  if (["Lasso", "Wand", "Selection"].includes(tool)) {
    control(
      "Mode",
      options(selectMode, ["Replace", "Add", "Subtract", "Intersect"]),
      (v) => (selectMode = v),
    );
    control("Transparent", transparent, (v) => (transparent = v));
    btn(p, "Scissors", "Lift selection", lift, "Lift selection");
    btn(p, "Crop", "Crop to selection", crop, "Crop");
  }
  if (tool === "Text") {
    control("Font", font, (v) => (font = v));
    control("Size", textSize, (v) => (textSize = v), 1, 400);
    btn(p, "Type", "Style selected text", textStyle, "Text style");
    p.insertAdjacentHTML(
      "beforeend",
      "<small>Click to type · Double-click with Move to edit</small>",
    );
  }
  if (tool === "Shapes") {
    control("", options(shape, shapes), (v) => (shape = v));
    control(
      "",
      options(style, ["Outline", "Solid", "Both"]),
      (v) => (style = v),
    );
    control("Stroke", thick, (v) => (thick = v), 1, 100);
    btn(p, "Settings2", "Edit selected shape", editShape, "Edit shape");
  }
  if (tool === "Move") {
    btn(p, "RotateCw", "Transform", transform, "Transform");
    btn(p, "FlipHorizontal", "Flip horizontally", () => flip("flipX"));
    btn(p, "FlipVertical", "Flip vertically", () => flip("flipY"));
    control("Snap", snap, (v) => (snap = v));
    btn(p, "Copy", "Duplicate", duplicate, "Duplicate");
  }
  if (tool === "Crop") btn(p, "Check", "Apply crop", crop, "Apply crop");
  if (tool === "Zoom" || tool === "Hand") {
    btn(p, "Maximize", "Fit", () => fit(), "Fit canvas");
    btn(p, "Scan", "Actual size", () => fit(true), "100%");
  }
  if (tool === "Picker")
    p.insertAdjacentHTML(
      "beforeend",
      "<small>Click to sample · Right-click to set secondary color</small>",
    );
  p.insertAdjacentHTML("beforeend", '<div class="grow"></div>');
  btn(
    p,
    "Grid3x3",
    "Pixel art mode",
    () => {
      pixel = !pixel;
      layers().forEach(setup);
      choose(pixel ? "Pencil" : tool);
      if (pixel) {
        prefs.size = 1;
        contextual();
      }
    },
    "Pixel mode",
    pixel ? "on" : "",
  );
}
async function editShape() {
  if (
    !editable() ||
    active instanceof F.FabricImage ||
    active instanceof F.IText
  )
    return toast("Select a shape layer");
  const v = await ask(
    "Edit shape",
    field("Fill", active.fill || "transparent") +
      field("Stroke", active.stroke || "transparent") +
      field("Thickness", active.strokeWidth, 0, 500),
  );
  if (v) {
    active.set({ fill: v.Fill, stroke: v.Stroke, strokeWidth: v.Thickness });
    active.setCoords();
    record("Style shape");
  }
}
async function textStyle() {
  if (!(active instanceof F.IText) || !editable())
    return toast("Select a text layer");
  const a = active,
    v = await ask(
      "Text style",
      field("Font", a.fontFamily) +
        field("Size", a.fontSize, 1, 1200) +
        field("Color", a.fill) +
        field("Background", a.backgroundColor || "transparent") +
        field("Bold", a.fontWeight === "bold") +
        field("Italic", a.fontStyle === "italic") +
        field("Underline", a.underline) +
        field("Strike", a.linethrough) +
        field("Align", options(a.textAlign, ["left", "center", "right"])) +
        field("Line spacing", Math.round(a.lineHeight * 100), 25, 500) +
        field("Tracking", a.charSpacing, -500, 2000) +
        field("Outline", a.strokeWidth && a.stroke ? a.strokeWidth : 0, 0, 50) +
        field("Shadow", !!a.shadow),
    );
  if (v) {
    a.set({
      fontFamily: v.Font,
      fontSize: v.Size,
      fill: v.Color,
      backgroundColor: v.Background,
      fontWeight: v.Bold ? "bold" : "normal",
      fontStyle: v.Italic ? "italic" : "normal",
      underline: v.Underline,
      linethrough: v.Strike,
      textAlign: v.Align,
      lineHeight: v["Line spacing"] / 100,
      charSpacing: v.Tracking,
      strokeWidth: v.Outline,
      stroke: v.Outline ? bg : null,
      shadow: v.Shadow ? new F.Shadow("2px 3px 5px #0008") : null,
    });
    a.setCoords();
    record("Text style");
  }
}
function makeShape(p, q) {
  const x = Math.min(p.x, q.x),
    y = Math.min(p.y, q.y),
    w = Math.abs(q.x - p.x) || 1,
    h = Math.abs(q.y - p.y) || 1;
  const a: any = {
    left: x,
    top: y,
    originX: "left",
    originY: "top",
    width: w,
    height: h,
    fill: style === "Outline" ? "transparent" : style === "Both" ? bg : ink(),
    stroke: style === "Solid" ? null : ink(),
    strokeWidth: style === "Solid" ? 0 : thick,
  };
  if (shape === "Highlight" || shape === "Redact")
    return new F.Rect({
      ...a,
      fill: shape === "Redact" ? "#000" : "#ffdc0055",
      strokeWidth: 0,
    });
  if (shape === "Ellipse") return new F.Ellipse({ ...a, rx: w / 2, ry: h / 2 });
  if (shape === "Line" || shape === "Curve")
    return new F.Path(
      "M " +
        p.x +
        " " +
        p.y +
        (shape === "Line"
          ? " L "
          : " Q " + (x + w * 0.5) + " " + (y - h / 2) + " ") +
        q.x +
        " " +
        q.y,
      { fill: null, stroke: ink(), strokeWidth: thick, strokeLineCap: "round" },
    );
  if (shape === "Arrow") {
    const len = Math.hypot(q.x - p.x, q.y - p.y),
      t = Math.min(len / 5, Math.max(thick, 4));
    return new F.Polygon(
      [
        { x: 0, y: -t / 2 },
        { x: len - 3 * t, y: -t / 2 },
        { x: len - 3 * t, y: -2 * t },
        { x: len, y: 0 },
        { x: len - 3 * t, y: 2 * t },
        { x: len - 3 * t, y: t / 2 },
        { x: 0, y: t / 2 },
      ],
      {
        left: p.x,
        top: p.y,
        originX: "left",
        originY: "center",
        angle: (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI,
        fill: ink(),
        strokeWidth: 0,
      },
    );
  }
  if (shape === "Number")
    return new F.IText(
      String(1 + layers().filter((o) => o.label === "Number").length),
      {
        left: p.x,
        top: p.y,
        fontFamily: font,
        fontSize: textSize,
        fill: bg,
        backgroundColor: fg,
      },
    );
  if (["Triangle", "Star", "Polygon", "Speech bubble"].includes(shape)) {
    const n = shape === "Triangle" ? 3 : shape === "Star" ? 10 : 6;
    const pts =
      shape === "Speech bubble"
        ? [
            [0, 0],
            [1, 0],
            [1, 0.75],
            [0.45, 0.75],
            [0.2, 1],
            [0.25, 0.75],
            [0, 0.75],
          ]
        : Array.from({ length: n }, (_, i) => {
            const t = (i * 2 * Math.PI) / n,
              r = n === 10 && i % 2 ? 0.23 : 0.5;
            return [0.5 + r * Math.sin(t), 0.5 - r * Math.cos(t)];
          });
    return new F.Polygon(
      pts.map(([u, v]) => ({ x: w * u, y: h * v })),
      a,
    );
  }
  return new F.Rect({
    ...a,
    rx: shape === "Rectangle" ? 0 : Math.min(w, h) / 6,
    ry: shape === "Rectangle" ? 0 : Math.min(w, h) / 6,
  });
}
function maskOf(sel = selection) {
  if (sel?.mask) return sel.mask;
  const m = bitmap(doc.w, doc.h);
  if (sel) context(m).fillRect(sel.x, sel.y, sel.w, sel.h);
  return m;
}
function setMask(m: HTMLCanvasElement, mode = selectMode) {
  if (selection && mode !== "Replace") {
    const prev = maskOf(),
      c = context(prev);
    c.globalCompositeOperation =
      mode === "Add"
        ? "source-over"
        : mode === "Intersect"
          ? "destination-in"
          : "destination-out";
    c.drawImage(m, 0, 0);
    c.globalCompositeOperation = "source-over";
    m = prev;
  }
  const { width: w, height: h } = m,
    data = context(m).getImageData(0, 0, w, h).data;
  let x = w,
    y = h,
    r = -1,
    b = -1;
  for (let i = 0; i < w * h; i++)
    if (data[4 * i + 3]) {
      const u = i % w,
        v = Math.floor(i / w);
      x = Math.min(x, u);
      y = Math.min(y, v);
      r = Math.max(r, u);
      b = v;
    }
  selection =
    r < 0
      ? null
      : {
          x,
          y,
          w: r - x + 1,
          h: b - y + 1,
          mask: m,
          path: outline(
            (u, v) => data[4 * (v * w + u) + 3] > 127,
            [x, y, r + 1, b + 1],
          ),
        };
  drawOverlay();
}
function deselect() {
  selection = null;
  poly = [];
  drawOverlay();
}
function selected(merged = true) {
  let out = merged ? all() : composite([active], doc.w, doc.h);
  if (selection) {
    const c = context(out);
    c.globalCompositeOperation = "destination-in";
    c.drawImage(maskOf(), 0, 0);
    const { x, y, w, h } = selection,
      cut = bitmap(w, h);
    context(cut).drawImage(out, -x, -y);
    out = cut;
    if (transparent) {
      const ctx = context(out),
        img = ctx.getImageData(0, 0, w, h),
        a = parseInt(bg.slice(1), 16);
      for (let i = 0; i < img.data.length; i += 4)
        if (
          ((img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2]) ===
          a
        )
          img.data[i + 3] = 0;
      ctx.putImageData(img, 0, 0);
    }
  }
  return out;
}
function clearSelected(commit = true) {
  if (!selection || !rasterize()) return false;
  const c = context(source(active));
  c.save();
  c.globalCompositeOperation = "destination-out";
  c.drawImage(maskOf(), 0, 0);
  c.restore();
  active.tiles = null;
  if (commit) record("Clear selection");
  return true;
}
function lift() {
  if (!selection) return toast("Make a selection first");
  const patch = selected(false),
    { x, y } = selection;
  if (!clearSelected(false)) return;
  deselect();
  insert(raster(patch, "Selection", x, y), "Lift selection", true);
}
function finishPoly() {
  if (poly.length < 3) return;
  const m = bitmap(doc.w, doc.h),
    c = context(m);
  c.beginPath();
  poly.forEach((p) => c.lineTo(p.x, p.y));
  c.fill();
  poly = [];
  setMask(m);
}
async function bytes(el: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) =>
    el.toBlob(async (b) =>
      b
        ? resolve(new Uint8Array(await b.arrayBuffer()))
        : reject(Error("Image encoding failed")),
    ),
  );
}
async function copy(cut = false) {
  const state = doc.log[doc.pos],
    layer = active,
    area = selection;
  let shared;
  try {
    shared = await call("copy", await bytes(selected(!cut)));
  } catch {
    return toast("Could not copy the image. Try again.");
  }
  if (cut) {
    if (state !== doc.log[doc.pos] || layer !== active || area !== selection)
      return toast(
        "Copied only. The selection changed before the cut finished.",
      );
    if (selection) clearSelected();
    else remove();
  }
  toast(browser && !shared ? "Copied inside Paint" : "Copied to clipboard");
}
async function paste() {
  const data = await call("paste");
  if (!data || data === "data:,") return toast("Clipboard has no image");
  const el = await loadImage(data);
  if (!dirty() && !doc.file && doc.log[0].label === "New canvas") {
    cv.remove(...layers());
    doc.w = el.width;
    doc.h = el.height;
  } else {
    doc.w = Math.max(el.width, doc.w);
    doc.h = Math.max(el.height, doc.h);
  }
  deselect();
  const pasted = setup(raster(el, "Pasted image"));
  cv.add(pasted);
  activate(pasted);
  choose("Move");
  fitAndRecord("Paste");
}
function flood(image: ImageData, x: number, y: number) {
  if (image.width * image.height < 1500000)
    return Promise.resolve(
      region(image, x, y, tolerance, fillType === "Global", gap),
    );
  return new Promise<Uint8Array>((resolve, reject) => {
    const worker = new Worker("mask-worker.js");
    worker.onmessage = (e) => {
      worker.terminate();
      resolve(e.data);
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(Error(e.message));
    };
    worker.postMessage(
      { image, x, y, tolerance, global: fillType === "Global", gap },
      [image.data.buffer],
    );
  });
}
async function fill(p, right) {
  if (tool === "Fill" && !rasterize()) return;
  const el = sampleAll ? all() : composite([active], doc.w, doc.h),
    ctx = context(el);
  const state = doc.log[doc.pos],
    layer = active,
    mode = tool;
  const data = ctx.getImageData(0, 0, doc.w, doc.h),
    mask = await flood(data, Math.floor(p.x), Math.floor(p.y));
  if (
    coop?.leaving ||
    doc.log[doc.pos] !== state ||
    layer !== active ||
    tool !== mode
  )
    return;
  const a = bitmap(doc.w, doc.h),
    c = context(a),
    im = c.createImageData(doc.w, doc.h);
  for (let i = 0; i < mask.length; i++) im.data[i * 4 + 3] = 255 * mask[i];
  c.putImageData(im, 0, 0);
  let rim: HTMLCanvasElement | undefined;
  if (tool === "Fill" && !pixel) {
    // Smooth line edges are partly transparent. Slip color beneath them so no
    // pale fringe is left. Only climb toward the solid middle of a line, so
    // color never comes out on the other side of a thin one.
    const under = context(source(active)).getImageData(0, 0, doc.w, doc.h).data,
      reached = new Uint8Array(mask),
      edge = c.createImageData(doc.w, doc.h);
    let from: number[] = [];
    const climb = (i: number, next: number[]) => {
      const x = i % doc.w,
        level = under[i * 4 + 3];
      for (const n of [
        x ? i - 1 : -1,
        x < doc.w - 1 ? i + 1 : -1,
        i - doc.w,
        i + doc.w,
      ]) {
        if (n < 0 || n >= reached.length || reached[n]) continue;
        const alpha = under[n * 4 + 3];
        if (!alpha || alpha === 255 || alpha < level) continue;
        reached[n] = 1;
        edge.data[n * 4 + 3] = 255;
        next.push(n);
      }
    };
    for (let i = 0; i < mask.length; i++) if (mask[i]) climb(i, from);
    for (let step = 0; step < 2; step++) {
      const next: number[] = [];
      for (const i of from) climb(i, next);
      from = next;
    }
    rim = bitmap(doc.w, doc.h);
    context(rim).putImageData(edge, 0, 0);
  }
  if (tool === "Wand") {
    setMask(a);
    return;
  }
  const layerCtx = context(source(active));
  for (const [el, mode] of [
    [a, "source-over"],
    [rim, "destination-over"],
  ] as const) {
    if (!el) continue;
    const t = context(el);
    t.globalCompositeOperation = "source-in";
    t.fillStyle = right ? bg : ink();
    t.fillRect(0, 0, doc.w, doc.h);
    if (selection) {
      t.globalCompositeOperation = "destination-in";
      t.drawImage(maskOf(), 0, 0);
    }
    layerCtx.globalCompositeOperation = mode;
    layerCtx.drawImage(el, 0, 0);
  }
  layerCtx.globalCompositeOperation = "source-over";
  active.tiles = null;
  record("Fill");
}
// The stroke in progress, before opacity and selection are applied.
let wet: HTMLCanvasElement | undefined, wetArea: Rect | undefined;
const scratch = bitmap(1, 1);
let lastEnd: { d: any; x: number; y: number } | undefined;
function beginStroke(s: any) {
  if (wet?.width !== doc.w || wet?.height !== doc.h) wet = bitmap(doc.w, doc.h);
  else if (wetArea) {
    const [l, t, r, b] = wetArea;
    context(wet!).clearRect(l, t, r - l, b - t);
  }
  wetArea = undefined;
  const buffer = wet!;
  const erasing = tool === "Eraser",
    kind = tool === "Brush" ? prefs.base || brush : tool;
  // The last snapshot is the layer as it was before this stroke.
  s.tiles = snapshot(active).pixels;
  s.erase = erasing && eraser === "Transparent";
  s.replace = erasing && eraser === "Replace color";
  s.mask = selection && maskOf();
  // The color's own opacity multiplies the brush opacity.
  s.strength =
    (prefs.opacity / 100) *
    (erasing ? 1 : parseInt(s.color.slice(7) || "ff", 16) / 255);
  s.brush = new Stroke(
    context(buffer),
    {
      kind,
      size: prefs.size,
      hardness: tool === "Pencil" ? 100 : prefs.hardness,
      steady: prefs.steady,
      color: erasing ? bg : s.color.slice(0, 7),
      hard: pixel || kind === "Pixel" || kind === "Pencil",
    },
    symmetry(mirror, doc.w, doc.h),
  );
}
function strokeTo(s: any, p: any, e: any) {
  const surface = cv.upperCanvasEl.getBoundingClientRect(),
    unit = cv.width / surface.width / zoom();
  // Browsers merge fast movement into one event per frame. Recover every sample.
  const samples = e.getCoalescedEvents?.() ?? [];
  const rects: Rect[] = [];
  for (const q of samples.length ? samples : [e])
    s.brush
      .add(
        p.x + (q.clientX - e.clientX) * unit,
        p.y + (q.clientY - e.clientY) * unit,
        e.pointerType === "pen" && prefs.pressure
          ? Math.max(0.1, q.pressure)
          : 1,
        q.timeStamp,
      )
      .forEach((r, i) => (rects[i] = rects[i] ? join(rects[i], r) : r));
  s.end = p;
  blend(s, rects);
}
const join = (a: Rect, b: Rect): Rect => [
  Math.min(a[0], b[0]),
  Math.min(a[1], b[1]),
  Math.max(a[2], b[2]),
  Math.max(a[3], b[3]),
];
// Rebuild each touched area from the original pixels plus the whole stroke.
function blend(s: any, rects: Rect[]) {
  const el = source(active),
    c = context(el),
    size = 128;
  for (const area of rects) {
    if (!area) continue;
    const l = Math.max(0, area[0]),
      t = Math.max(0, area[1]),
      w = Math.min(doc.w, area[2]) - l,
      h = Math.min(doc.h, area[3]) - t;
    if (w <= 0 || h <= 0) continue;
    const painted: Rect = [l, t, l + w, t + h];
    wetArea = wetArea ? join(wetArea, painted) : painted;
    s.bounds = join(s.bounds, painted);
    if (s.replace) replaceColor(s, l, t, w, h);
    c.clearRect(l, t, w, h);
    for (let y = Math.floor(t / size) * size; y < t + h; y += size)
      for (let x = Math.floor(l / size) * size; x < l + w; x += size) {
        const tile = s.tiles.get(y * 65536 + x);
        if (tile) c.putImageData(tile, x, y, l - x, t - y, w, h);
      }
    let from: HTMLCanvasElement = wet!,
      x = l,
      y = t;
    if (s.mask || s.brush.grain) {
      // Add paper grain and keep paint inside the selection while drawing.
      if (scratch.width < w) scratch.width = w;
      if (scratch.height < h) scratch.height = h;
      const m = context(scratch);
      m.globalCompositeOperation = "copy";
      m.drawImage(wet!, l, t, w, h, 0, 0, w, h);
      if (s.brush.grain) applyGrain(m, s.brush.grain, l, t, w, h);
      m.globalCompositeOperation = "destination-in";
      if (s.mask) m.drawImage(s.mask, l, t, w, h, 0, 0, w, h);
      from = scratch;
      x = y = 0;
    }
    c.save();
    c.globalAlpha = s.strength;
    if (s.erase) c.globalCompositeOperation = "destination-out";
    c.drawImage(from, x, y, w, h, l, t, w, h);
    c.restore();
    active.invalidate?.(painted);
    if (room) coop?.changed(painted);
  }
  cv.requestRenderAll();
}
// Replace color keeps only the parts of the stroke that cover the primary color.
function replaceColor(s: any, l: number, t: number, w: number, h: number) {
  const c = context(wet!),
    paint = c.getImageData(l, t, w, h),
    old = context(s.original).getImageData(l, t, w, h).data,
    want = parseInt(fg.slice(1), 16);
  for (let i = 0; i < old.length; i += 4)
    if (
      ((old[i] << 16) | (old[i + 1] << 8) | old[i + 2]) !== want ||
      !old[i + 3]
    )
      paint.data[i + 3] = 0;
  c.putImageData(paint, l, t);
}
function box(a, b) {
  let x = clamp(Math.floor(Math.min(a.x, b.x)), 0, doc.w - 1),
    y = clamp(Math.floor(Math.min(a.y, b.y)), 0, doc.h - 1);
  return {
    x,
    y,
    w: clamp(Math.round(Math.max(a.x, b.x)) - x, 1, doc.w - x),
    h: clamp(Math.round(Math.max(a.y, b.y)) - y, 1, doc.h - y),
  };
}
if (browser) {
  // In Hand mode, keep multi-touch navigation independent of Fabric transforms.
  const points = new Map<number, { x: number; y: number }>();
  const surface = cv.upperCanvasEl;
  function gesture() {
    const [a, b = a] = Array.from(points.values());
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      d: Math.hypot(a.x - b.x, a.y - b.y),
    };
  }
  for (const event of [
    "pointerdown",
    "pointermove",
    "pointerup",
    "pointercancel",
    "lostpointercapture",
  ] as const) {
    surface.addEventListener(
      event,
      (e: PointerEvent) => {
        if (
          !points.has(e.pointerId) &&
          !(
            event === "pointerdown" &&
            tool === "Hand" &&
            e.pointerType === "touch"
          )
        )
          return;
        e.stopImmediatePropagation();
        const r = surface.getBoundingClientRect();
        const point = {
          x: ((e.clientX - r.left) * cv.width) / r.width,
          y: ((e.clientY - r.top) * cv.height) / r.height,
        };
        if (event === "pointerdown") {
          points.set(e.pointerId, point);
          surface.setPointerCapture(e.pointerId);
          return;
        }
        if (event !== "pointermove") {
          points.delete(e.pointerId);
          return;
        }
        const start = gesture();
        points.set(e.pointerId, point);
        const end = gesture();
        const z = clamp(zoom() * (start.d ? end.d / start.d : 1), 0.01, 64);
        const [, , , , x, y] = cv.viewportTransform;
        view(
          z,
          end.x - ((start.x - x) * z) / zoom(),
          end.y - ((start.y - y) * z) / zoom(),
        );
      },
      true,
    );
  }
}
function panEvent(e) {
  return space || tool === "Hand" || e.button === 1;
}
cv.upperCanvasEl.addEventListener(
  "pointerdown",
  (e) => {
    if (panEvent(e) || e.altKey) {
      cv.skipTargetFind = true;
    }
    cv.upperCanvasEl.setPointerCapture(e.pointerId);
  },
  true,
);
cv.on("mouse:down", ({ e, scenePoint: p, target }: any) => {
  if (stroke || busy || coop?.leaving) return;
  if (panEvent(e)) {
    stroke = {
      mode: "Pan",
      x: e.clientX,
      y: e.clientY,
      v: [...cv.viewportTransform],
    };
    return;
  }
  const right = e.button === 2;
  if (e.altKey || tool === "Picker") {
    const [r, g, b, a] = context(
      composite(layers(), 1, 1, Math.floor(p.x), Math.floor(p.y)),
    ).getImageData(0, 0, 1, 1).data;
    const hex =
      "#" + [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("");
    if (right) bg = hex;
    else {
      alpha = Math.round(a / 2.55);
      color(hex);
    }
    color();
    return;
  }
  if (tool === "Move") {
    if (target) {
      active = target;
      panel();
    }
    return;
  }
  if (tool === "Zoom") {
    scale(zoom() * (right ? 0.5 : 2), e.offsetX, e.offsetY);
    return;
  }
  if (p.x < 0 || p.y < 0 || p.x >= doc.w || p.y >= doc.h) return;
  if (tool === "Text") {
    const o = new F.IText("Text", {
      left: p.x,
      top: p.y,
      originX: "left",
      originY: "top",
      fontFamily: font,
      fontSize: textSize,
      fill: ink(),
    });
    insert(o, "Text", true);
    o.enterEditing();
    o.selectAll();
    return;
  }
  if (tool === "Fill" || tool === "Wand") {
    fill(p, right);
    return;
  }
  if (tool === "Lasso" && lasso === "Polygonal") {
    poly.push(p);
    drawOverlay();
    return;
  }
  stroke = {
    mode: tool,
    p,
    color: right ? bg : ink(),
    bounds: [doc.w, doc.h, 0, 0],
    previous: selection,
  };
  if (["Brush", "Pencil", "Eraser", "Gradient"].includes(tool)) {
    if (!(active instanceof F.FabricImage) && tool !== "Eraser") addLayer();
    if (!rasterize()) {
      stroke = null;
      return;
    }
    if (tool === "Gradient") {
      if (selection) {
        stroke.before = bitmap(doc.w, doc.h);
        context(stroke.before).drawImage(source(active), 0, 0);
      }
    } else {
      beginStroke(stroke);
      if (stroke.replace) {
        stroke.original = bitmap(doc.w, doc.h);
        context(stroke.original).drawImage(source(active), 0, 0);
      }
      // Shift continues in a straight line from the end of the last stroke.
      if (e.shiftKey && lastEnd?.d === doc)
        blend(
          stroke,
          stroke.brush.add(lastEnd!.x, lastEnd!.y, 1, e.timeStamp - 1000),
        );
      strokeTo(stroke, p, e);
    }
  } else if (tool === "Lasso") poly = [p];
});
function constrained(p, e, a = stroke.p) {
  if (!e.shiftKey) return p;
  if (["Line", "Arrow"].includes(shape) && tool === "Shapes") {
    let t =
        (Math.round((Math.atan2(p.y - a.y, p.x - a.x) * 4) / Math.PI) *
          Math.PI) /
        4,
      d = Math.hypot(p.x - a.x, p.y - a.y);
    return { x: a.x + d * Math.cos(t), y: a.y + d * Math.sin(t) };
  }
  return { x: p.x, y: a.y + Math.abs(p.x - a.x) * (p.y < a.y ? -1 : 1) };
}
cv.on("mouse:move", ({ e, scenePoint: p, viewportPoint: v }: any) => {
  if (room) coop?.point(p.x, p.y);
  status(p);
  if (
    e.pointerType !== "touch" &&
    ["Brush", "Pencil", "Eraser"].includes(tool) &&
    !space &&
    !alt
  ) {
    const d = Math.max(2, prefs.size * zoom()) + "px";
    Object.assign(cursor.style, {
      display: "block",
      width: d,
      height: d,
      left: v.x + "px",
      top: v.y + "px",
    });
  } else cursor.style.display = "none";
  if (!stroke) return;
  const s = stroke;
  if (s.mode === "Pan") {
    view(zoom(), s.v[4] + e.clientX - s.x, s.v[5] + e.clientY - s.y);
    return;
  }
  if (["Brush", "Pencil", "Eraser"].includes(s.mode)) strokeTo(s, p, e);
  if (s.mode === "Lasso") {
    poly.push(p);
    drawOverlay();
  }
  if (s.mode === "Crop" || s.mode === "Selection") {
    selection = box(s.p, constrained(p, e, s.p));
    if (s.mode === "Selection" && marquee === "Ellipse") {
      const { x, y, w, h } = selection;
      selection.path = new Path2D();
      selection.path.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 7);
    }
    drawOverlay();
  }
  if (s.mode === "Gradient") {
    poly = [s.p, p];
    drawOverlay();
  }
  if (s.mode === "Shapes") {
    if (s.temp) cv.remove(s.temp);
    s.temp = makeShape(s.p, constrained(p, e, s.p));
    cv.add(s.temp);
    cv.requestRenderAll();
  }
});
cv.upperCanvasEl.onpointerleave = () => {
  cursor.style.display = "none";
  coop?.point(-1, -1);
};
cv.on("mouse:up", ({ scenePoint: p, e }: any) => {
  cv.skipTargetFind = tool !== "Move";
  if (!stroke) return;
  const s = stroke;
  stroke = null;
  if (s.mode === "Pan") return;
  if (s.mode === "Shapes") {
    if (s.temp) cv.remove(s.temp);
    insert(s.temp || makeShape(s.p, p), shape, true);
    return;
  }
  if (s.mode === "Lasso") {
    finishPoly();
    return;
  }
  if (s.mode === "Selection" || s.mode === "Crop") {
    selection = box(s.p, constrained(p, e, s.p));
    if (
      tool === "Selection" &&
      (marquee === "Ellipse" || selectMode !== "Replace")
    ) {
      const { x, y, w, h } = selection,
        m = bitmap(doc.w, doc.h),
        c = context(m);
      if (marquee === "Ellipse") {
        c.beginPath();
        c.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 7);
        c.fill();
      } else c.fillRect(x, y, w, h);
      selection = s.previous;
      setMask(m);
    }
    drawOverlay();
    return;
  }
  if (s.brush) {
    blend(s, s.brush.end());
    lastEnd = { d: doc, ...s.end };
  }
  const el = source(active),
    c = context(el);
  if (s.mode === "Gradient") {
    const g =
      gradient === "Linear"
        ? c.createLinearGradient(s.p.x, s.p.y, p.x, p.y)
        : c.createRadialGradient(
            s.p.x,
            s.p.y,
            0,
            s.p.x,
            s.p.y,
            Math.hypot(p.x - s.p.x, p.y - s.p.y),
          );
    g.addColorStop(0, s.color);
    if (midStop) g.addColorStop(midAt / 100, midStop);
    g.addColorStop(1, bg);
    c.fillStyle = g;
    c.fillRect(0, 0, doc.w, doc.h);
    poly = [];
    active.tiles = null;
  }
  if (s.before) {
    const mask = maskOf(),
      b = context(s.before);
    b.globalCompositeOperation = "destination-out";
    b.drawImage(mask, 0, 0);
    c.save();
    c.globalCompositeOperation = "destination-in";
    c.drawImage(mask, 0, 0);
    c.globalCompositeOperation = "source-over";
    c.drawImage(s.before, 0, 0);
    c.restore();
  }
  cfg.recent = [...new Set([fg, ...cfg.recent])].slice(0, 30);
  cfg.presets[tool === "Brush" ? brush : "@" + tool] = { ...prefs };
  persist();
  if (palette === "Recent") swatches();
  record(s.mode, s.mode === "Gradient" ? undefined : s.bounds);
});
cv.on("mouse:wheel", ({ e }) => {
  e.preventDefault();
  scale(zoom() * Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY);
});
cv.on("mouse:dblclick", () => {
  if (tool === "Lasso") finishPoly();
});
for (const event of [
  "object:moving",
  "object:scaling",
  "object:rotating",
] as const)
  cv.on(event, () => {
    doc.serialized = null;
    recoverSoon();
  });
cv.on("object:modified", ({ target, transform }) => {
  active = target;
  record(target instanceof F.IText && !transform ? "Edit text" : "Transform");
});
cv.on("object:moving", ({ target: o }) => {
  if (!snap) return;
  // Fabric emits moving before refreshing the cached corners.
  o.setCoords();
  const b = o.getBoundingRect();
  for (const [k, n, w, v] of [
    ["left", b.left, b.width, doc.w],
    ["top", b.top, b.height, doc.h],
  ] as any) {
    let d = [
      -n,
      v - n - w,
      (v - w) / 2 - n,
      ...guides
        .filter((g) => g.vertical === (k === "left"))
        .flatMap((g) => [g.at - n, g.at - n - w, g.at - n - w / 2]),
    ].find((x) => Math.abs(x) * zoom() < 6);
    if (d) o[k] += d;
  }
});
cv.on("text:changed", () => {
  doc.serialized = null;
  recoverSoon();
});
function flip(key: string) {
  if (editable()) {
    active.set(key, !active[key]);
    record("Flip");
  }
}
async function transform() {
  if (selection) lift();
  if (!editable()) return;
  choose("Move");
  const o = active,
    base = props(o),
    w = Math.round(o.width * o.scaleX),
    h = Math.round(o.height * o.scaleY);
  let v = await ask(
    "Transform",
    field("Width", w, 1, 32767) +
      field("Height", h, 1, 32767) +
      field("Proportional", true) +
      field("Angle", Math.round(o.angle), -360, 360) +
      field("Skew X", Math.round(o.skewX), -85, 85) +
      field("Skew Y", Math.round(o.skewY), -85, 85),
    "Apply",
    (a, f) => {
      if (a.Proportional && f?.name === "Width")
        form.elements.Height.value = a.Height = Math.max(
          1,
          Math.round((a.Width * h) / w),
        );
      if (a.Proportional && f?.name === "Height")
        form.elements.Width.value = a.Width = Math.max(
          1,
          Math.round((a.Height * w) / h),
        );
      o.set({
        scaleX: a.Width / o.width,
        scaleY: a.Height / o.height,
        skewX: a["Skew X"],
        skewY: a["Skew Y"],
      });
      o.rotate(a.Angle);
      o.setCoords();
      cv.requestRenderAll();
    },
  );
  if (v) record("Transform");
  else {
    o.set(base);
    o.setCoords();
    cv.requestRenderAll();
  }
}
function crop() {
  if (!selection) return toast("Select the area to keep");
  const { x, y, w, h } = selection;
  cv.discardActiveObject();
  for (let o of layers()) {
    o.left -= x;
    o.top -= y;
    o.setCoords();
  }
  doc.w = w;
  doc.h = h;
  deselect();
  fitAndRecord("Crop");
}
function orient(angle: number, mirror = false, vertical = false) {
  cv.discardActiveObject();
  const { w, h } = doc;
  for (const o of layers()) {
    const center = o.getCenterPoint();
    if (mirror) {
      if (vertical) o.flipY = !o.flipY;
      else o.flipX = !o.flipX;
      o.angle = -o.angle;
      o.setPositionByOrigin(
        vertical
          ? new F.Point(center.x, h - center.y)
          : new F.Point(w - center.x, center.y),
        "center",
        "center",
      );
    } else {
      o.angle += angle;
      o.setPositionByOrigin(
        angle === 90
          ? new F.Point(h - center.y, center.x)
          : new F.Point(center.y, w - center.x),
        "center",
        "center",
      );
    }
    o.setCoords();
  }
  if (!mirror) {
    doc.w = h;
    doc.h = w;
  }
  deselect();
  fitAndRecord(mirror ? "Mirror" : "Rotate");
}
async function resize(mode = "Resize image") {
  const image = mode === "Resize image",
    blank = mode === "New",
    w = blank ? cfg.width : doc.w,
    h = blank ? cfg.height : doc.h;
  const v = await ask(
    mode,
    (blank
      ? field("Preset", [
          "Custom",
          "1920 × 1080",
          "1200 × 800",
          "1080 × 1080",
          "800 × 600",
          "80 × 80",
        ])
      : "") +
      field("Width", w, 1, 32767) +
      field("Height", h, 1, 32767) +
      (image
        ? field("Lock ratio", true) +
          field("Percent", 100, 1, 6400) +
          field(
            "Sampling",
            options(pixel ? "Pixel" : "High quality", [
              "Pixel",
              "Bilinear",
              ...(browser ? [] : ["Bicubic"]),
              "High quality",
            ]),
          ) +
          (browser
            ? "<small>Choose Pixel for sharp edges and High quality for photos.</small>"
            : "<small>Pixel keeps sharp edges. Bilinear is fast. Bicubic and high quality smooth photos.</small>")
        : blank
          ? field("Transparent", false)
          : "<small>Anchored at the top left. Objects outside the canvas remain in the project.</small>"),
    blank ? "Create" : "Apply",
    (a, f) => {
      if (!f) return;
      const t = form.elements;
      if (f.name === "Preset" && f.value !== "Custom")
        [t.Width.value, t.Height.value] = f.value.split(" × ");
      if (f.name === "Percent") {
        t.Width.value = Math.round((w * a.Percent) / 100);
        t.Height.value = Math.round((h * a.Percent) / 100);
      }
      if (a["Lock ratio"] && f.name === "Width")
        t.Height.value = Math.round((h * a.Width) / w);
      if (a["Lock ratio"] && f.name === "Height")
        t.Width.value = Math.round((w * a.Height) / h);
    },
  );
  if (!v) return;
  const W = v.Width,
    H = v.Height;
  dimensions(W, H);
  if (blank) {
    create(W, H, undefined, v.Transparent ? [empty(W, H)] : undefined);
    return;
  }
  cv.discardActiveObject();
  if (image) {
    const sx = W / w,
      sy = H / h;
    for (const o of layers()) {
      if (
        o instanceof F.FabricImage &&
        o.width === w &&
        o.height === h &&
        !o.angle &&
        !o.skewX &&
        !o.skewY &&
        o.scaleX === 1 &&
        o.scaleY === 1
      ) {
        let el = resized(source(o), W, H, v.Sampling);
        if (v.Sampling === "Bicubic")
          el = await loadImage(
            await call("cubic", { data: await bytes(source(o)), w: W, h: H }),
          );
        const next = setup(raster(el));
        next.set({
          ...props(o),
          width: W,
          height: H,
          left: o.left * sx,
          top: o.top * sy,
        });
        const i = layers().indexOf(o);
        cv.remove(o);
        cv.insertAt(i, next);
        if (o === active) active = next;
      } else {
        o.set({
          left: o.left * sx,
          top: o.top * sy,
          scaleX: o.scaleX * sx,
          scaleY: o.scaleY * sy,
          imageSmoothing: v.Sampling !== "Pixel",
        });
        o.setCoords();
      }
    }
  }
  doc.w = W;
  doc.h = H;
  deselect();
  fitAndRecord(mode);
}
const effects = [
  "Brightness",
  "Contrast",
  "Saturation",
  "Hue",
  "Grayscale",
  "Invert",
  "Gaussian blur",
  "Sharpen",
  "Pixelate",
  "Sepia",
  "Color balance",
];
async function effect(name: string) {
  if (!editable()) return;
  const original = composite([active], doc.w, doc.h),
    o = setup(raster(bitmap(doc.w, doc.h), (active as any).label)),
    i = layers().indexOf(active),
    prev = active;
  cv.discardActiveObject();
  cv.remove(prev);
  cv.insertAt(i, o);
  let last = Promise.resolve(),
    generation = 0;
  const v = await ask(
    name,
    (name === "Color balance"
      ? ["Red", "Green", "Blue"].map((k) => field(k, 0, -100, 100)).join("")
      : field(
          "Amount",
          ["Grayscale", "Invert", "Sepia"].includes(name) ? 100 : 20,
          ["Brightness", "Contrast", "Saturation", "Hue"].includes(name)
            ? -100
            : 0,
          100,
        )) +
      "<small>Apply to a rasterized copy of this layer. Undo restores the original.</small>",
    "Apply",
    (a) => {
      const id = ++generation;
      last = (async () => {
        const el = await loadImage(
          await call("effect", { name, data: await bytes(original), a }),
        );
        if (id !== generation) return;
        const c = context(source(o));
        c.clearRect(0, 0, doc.w, doc.h);
        if (selection) {
          const m = maskOf();
          c.drawImage(original, 0, 0);
          c.globalCompositeOperation = "destination-out";
          c.drawImage(m, 0, 0);
          const f = context(el);
          f.globalCompositeOperation = "destination-in";
          f.drawImage(m, 0, 0);
          c.globalCompositeOperation = "source-over";
        }
        c.drawImage(el, 0, 0);
        o.invalidate?.();
        cv.requestRenderAll();
      })();
    },
  );
  try {
    if (v) {
      await last;
      activate(o);
      record(name);
      return;
    }
  } finally {
    if (active !== o) {
      generation++;
      cv.remove(o);
      cv.insertAt(i, prev);
      activate(prev);
    }
  }
}
async function exportImage() {
  finishText();
  const original = all();
  let id = 0,
    previewUrl = "",
    encoded: any,
    latest: Promise<any>;
  const v = await ask(
    "Export image",
    field(
      "Format",
      browser?.formats ?? ["PNG", "JPG", "WebP", "BMP", "TIFF", "GIF"],
    ) +
      field("Scale", ["1×", "2×", "4×", "8×", "16×"]) +
      field("Quality", 92, 1, 100) +
      '<img id="preview" alt="Flattened image preview"><small id="estimate"></small><p>Exports visible pixels only. For redaction, cover sensitive content with opaque black and share only the flattened export.</p>',
    "Export",
    (a) => {
      const ticket = ++id;
      latest = (async () => {
        const scale = parseInt(a.Scale),
          ext = a.Format.toLowerCase();
        const out =
          scale === 1
            ? original
            : resized(original, doc.w * scale, doc.h * scale, "Pixel");
        const data = await bytes(out);
        const result =
          ext === "png"
            ? data
            : await call("encode", { data, ext, quality: a.Quality });
        if (ticket !== id) return;
        const preview =
          ext === "tiff" ? await call("tiffPreview", result) : result;
        if (ticket !== id) return;
        encoded = result;
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl =
          ext === "tiff"
            ? preview
            : URL.createObjectURL(
                new Blob([new Uint8Array(preview)], {
                  type:
                    "image/" +
                    (ext === "jpg" ? "jpeg" : ext === "tiff" ? "png" : ext),
                }),
              );
        $("#preview").src = previewUrl;
        $("#estimate").textContent =
          out.width +
          " × " +
          out.height +
          " px · " +
          (encoded.length / 1024).toFixed(1) +
          " KB";
      })().catch(() => {
        if (ticket !== id) return;
        encoded = null;
        $("#preview")?.removeAttribute("src");
        if ($("#estimate"))
          $("#estimate").textContent =
            "Cannot encode this image. Try a smaller scale or another format.";
      });
    },
  );
  if (!v) id++;
  else await latest!;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  if (!v) return;
  if (!encoded)
    return toast(
      "Could not export the image. Try a smaller scale or another format.",
    );
  try {
    const path = await call("save", {
      data: encoded,
      name: doc.name.replace(/\.[^.]+$/, ""),
      ext: v.Format.toLowerCase(),
    });
    if (path) toast((browser ? "Download requested for " : "Exported ") + path);
  } catch {
    toast("Could not save the image. Choose a writable folder and try again.");
  }
}
async function settings() {
  const v = await ask(
    "Preferences",
    field("Theme", options(cfg.theme, ["Light", "Dark", "System"])) +
      field("Accent HEX", cfg.accent || "") +
      field("Left-handed", cfg.left) +
      field("High contrast", cfg.contrast) +
      field("Reduce motion", cfg.still) +
      field("UI scale %", cfg.scale, 75, 150) +
      field("Default width", cfg.width, 1, 16384) +
      field("Default height", cfg.height, 1, 16384) +
      field("History MB", cfg.budget, 16, 4096) +
      field("Restore session", cfg.restore),
  );
  if (!v) return;
  Object.assign(cfg, {
    theme: v.Theme,
    accent: v["Accent HEX"],
    left: v["Left-handed"],
    contrast: v["High contrast"],
    still: v["Reduce motion"],
    scale: v["UI scale %"],
    width: v["Default width"],
    height: v["Default height"],
    budget: v["History MB"],
    restore: v["Restore session"],
  });
  theme();
  layout();
  recoverSoon();
}
async function customize(keys = true) {
  const v = await ask(
    keys ? "Keyboard shortcuts" : "Visible tools",
    Object.keys(keys ? shortcuts : tools)
      .map((k) => field(k, keys ? shortcuts[k] : !cfg.hidden.includes(k)))
      .join(""),
  );
  if (v) {
    if (keys) {
      cfg.keys = v;
      Object.assign(shortcuts, v);
    } else cfg.hidden = Object.keys(tools).filter((k) => !v[k]);
    persist();
    rail();
  }
}
// Find any tool, menu command or brush by typing part of its name.
function searchCommands() {
  const entries: { name: string; place: string; run: () => void }[] = [
    ...Object.keys(tools).map((name) => ({
      name,
      place: "Tool",
      run: () => choose(name),
    })),
    ...Object.entries(menus).flatMap(([place, items]: any) =>
      Object.entries(items)
        .filter(([name]) => name !== "Search commands")
        .map(([name, run]: any) => ({ name, place, run })),
    ),
    ...brushNames.map((name) => ({
      name: name + " brush",
      place: "Brush",
      run: () => {
        setBrush(name);
        choose("Brush");
        panel();
      },
    })),
    ...symmetries.map((name) => ({
      name: "Symmetry: " + name,
      place: "Drawing",
      run: () => {
        mirror = name;
        if (!["Brush", "Pencil", "Eraser"].includes(tool)) choose("Brush");
        contextual();
        drawOverlay();
      },
    })),
  ];
  form.innerHTML =
    '<div id="finder"><input id="finderText" type="text" placeholder="Search tools, commands and brushes" aria-label="Search commands" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="finderList"><div id="finderList" role="listbox"></div></div>';
  const input = $("#finderText"),
    list = $("#finderList");
  let found = entries,
    at = 0;
  const run = (entry) => {
    // The close event arrives later and would cancel a dialog opened now.
    dialog.onclose = () => {
      dialog.onclose = null;
      entry?.run();
    };
    dialog.close();
  };
  const show = () => {
    list.replaceChildren();
    found.forEach((entry, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.id = "found" + i;
      b.setAttribute("role", "option");
      b.setAttribute("aria-selected", String(i === at));
      b.className = i === at ? "on" : "";
      b.innerHTML =
        "<span>" +
        esc(entry.name) +
        "</span><small>" +
        esc(entry.place) +
        (shortcuts[entry.name]
          ? " <kbd>" + esc(shortcuts[entry.name]) + "</kbd>"
          : "") +
        "</small>";
      b.onclick = () => run(entry);
      list.append(b);
    });
    if (!found.length) list.innerHTML = "<small>No matching command</small>";
    input.setAttribute(
      "aria-activedescendant",
      found.length ? "found" + at : "",
    );
    list.children[at]?.scrollIntoView({ block: "nearest" });
  };
  input.oninput = (e) => {
    e.stopPropagation();
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    const rank = (n: string) =>
      n.toLowerCase().startsWith(words[0] ?? "") ? 0 : 1;
    found = entries
      .filter(({ name, place }) =>
        words.every((w) => (name + " " + place).toLowerCase().includes(w)),
      )
      .sort((a, b) => rank(a.name) - rank(b.name));
    at = 0;
    show();
  };
  input.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      run(found[at]);
    } else if (/^Arrow(Up|Down)$/.test(e.key) && found.length) {
      e.preventDefault();
      at = (at + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length;
      show();
    }
  };
  form.oninput = null;
  form.onsubmit = (e) => e.preventDefault();
  dialog.onclose = null;
  dialog.showModal();
  show();
  input.focus();
}
function toggleGrid() {
  grid = !grid;
  drawOverlay();
}
const menus: any = {
  File: {
    New: () => resize("New"),
    Open: () => open(),
    "Open recent": async () => {
      const recent = await call("recent");
      if (!recent.length) return toast("No recent projects");
      const v = await ask("Open recent", field("File", recent), "Open");
      if (v) {
        await open(undefined, recent.indexOf(v.File));
      }
    },
    "Save project": () => save(),
    "Save as": () => save(true),
    Export: exportImage,
    "Close document": () => closeDoc(doc),
    Preferences: settings,
  },
  Edit: {
    Undo: () => jump(doc.pos - 1),
    Redo: () => jump(doc.pos + 1),
    Copy: () => copy(),
    Cut: () => copy(true),
    Paste: paste,
    Duplicate: duplicate,
    "Select all": () => {
      selection = { x: 0, y: 0, w: doc.w, h: doc.h };
      drawOverlay();
    },
    Deselect: deselect,
    "Invert selection": () => {
      let m = bitmap(doc.w, doc.h),
        c = context(m);
      c.fillRect(0, 0, doc.w, doc.h);
      c.globalCompositeOperation = "destination-out";
      c.drawImage(maskOf(), 0, 0);
      setMask(m, "Replace");
    },
    "Free transform": transform,
    "Distort raster": distort,
    "Text style": textStyle,
    "Shape style": editShape,
    "Swap colors": swap,
  },
  View: {
    "Fit canvas": () => fit(),
    "Actual size": () => fit(true),
    Grid: toggleGrid,
    Rulers: () => {
      rulers = !rulers;
      drawOverlay();
    },
    "Add guide": async () => {
      let v = await ask(
        "Add guide",
        field("Direction", ["Vertical", "Horizontal"]) +
          field("Position", 0, 0, 32767),
      );
      if (v) {
        guides.push({ vertical: v.Direction === "Vertical", at: v.Position });
        snap = true;
        record("Add guide");
      }
    },
    "Clear guides": () => {
      guides = [];
      record("Clear guides");
    },
    "Toggle panels": () => document.body.classList.toggle("focus"),
    "Customize toolbar": () => customize(false),
    "Reset workspace": () => {
      cfg.hidden = [];
      cfg.scale = 100;
      cfg.left = false;
      cfg.accent = "";
      cfg.theme = "Dark";
      delete cfg.sideWidth;
      document.documentElement.style.removeProperty("--side");
      theme();
      rail();
      layout();
    },
  },
  Image: {
    "Resize image": () => resize(),
    "Resize canvas": () => resize("Resize canvas"),
    "Crop to selection": crop,
    "Crop to content": () => {
      setMask(all(), "Replace");
      if (selection) crop();
    },
    "Rotate right": () => orient(90),
    "Rotate left": () => orient(-90),
    "Flip image horizontally": () => orient(0, true),
    "Flip image vertically": () => orient(0, true, true),
  },
  Layer: {
    "New layer": addLayer,
    "Group layers": groupLayers,
    Ungroup: () => {
      if (active.folder) {
        const folder = active.folder;
        layers().forEach((o) => {
          if (o.folder === folder) delete o.folder;
        });
        record("Ungroup");
      }
    },
    Rename: () => rename(),
    Duplicate: duplicate,
    "Rasterize layer": () => {
      if (editable()) flatten([active], "Rasterize");
    },
    "Merge down": () => {
      const i = layers().indexOf(active);
      if (i > 0) flatten(layers().slice(i - 1, i + 1), "Merge down");
    },
    "Merge visible": () =>
      flatten(
        layers().filter((o) => o.visible),
        "Merge visible",
      ),
    "Flatten image": () => flatten(),
    "Background color": () => {
      const o = layers().find((o) => o.label === "Background");
      if (o) {
        o.set({ fill: bg, visible: true });
        record("Background");
      } else {
        const a = setup(
          Object.assign(
            new F.Rect({
              left: 0,
              top: 0,
              originX: "left",
              originY: "top",
              width: doc.w,
              height: doc.h,
              strokeWidth: 0,
              fill: bg,
            }),
            { label: "Background", locked: true },
          ),
        );
        cv.insertAt(0, a);
        record("Background");
      }
    },
    Delete: remove,
  },
  Effects: Object.fromEntries(effects.map((k) => [k, () => effect(k)])),
  Help: {
    "Search commands": () => searchCommands(),
    "Keyboard shortcuts": () => customize(),
    "Using Paint but Better": () =>
      ask(
        "Paint but Better",
        "<p>Right-click to use the secondary color. Hold Alt to sample, Space to pan, or scroll to zoom. Brackets change brush size. Shift-click draws a straight line from the last stroke. Press Ctrl+K to find any command.</p><p>Use Move to transform objects. Double-click text to edit. Choose a raster layer for painting. Lift a selection to move pixels. Enter applies a crop or polygon. Tab hides panels.</p><p>Save a .pbb project to keep layers. Export shares a flattened image. Use the Redact shape for opaque coverage. Blur and pixelation are cosmetic.</p>",
        "Done",
      ),
  },
};
if (browser) {
  // No desktop file paths, Sharp or native clipboard in the browser.
  delete menus.File["Open recent"];
  delete menus.File["Save as"];
  delete menus.Effects;
  delete menus.View["Toggle panels"];
  menus.Help["Using Paint but Better"] = () =>
    ask(
      "Paint on your phone",
      "<p>Draw with a finger or pen. Swipe the tool and settings bars for more choices. Use Hand to pan or pinch, and Fit to recenter.</p><p>Tap the color circle for colors, layers and brush presets. Copy and paste stay in this tab.</p><p>Save downloads an editable .pbb copy. Export downloads an image. Keep your own copies because browsers can clear local drafts.</p>",
      "Done",
    );
  const header = $("header");
  const launcher = btn(
    header,
    "Menu",
    "Main menu",
    (_, anchor) =>
      popup(
        anchor,
        Object.fromEntries(
          Object.entries(menus).map(([name, items]) => [
            name,
            () => popup(anchor, items),
          ]),
        ),
      ),
    "",
    "compact",
    22,
  );
  header.prepend(launcher);
  const toggle = btn(
    header,
    "",
    "Colors and layers",
    () => document.body.classList.toggle("showPanel"),
    "",
    "compact",
  );
  toggle.id = "colorsToggle";
  const dismiss = btn(
    $("#side"),
    "X",
    "Close panel",
    () => document.body.classList.remove("showPanel"),
    "Done",
  );
  dismiss.id = "dismissPanel";
  $("#side").prepend(dismiss);
  window.addEventListener(
    "pointerdown",
    (e) => {
      if (
        document.body.classList.contains("showPanel") &&
        !$("#side").contains(e.target) &&
        !toggle.contains(e.target as Node) &&
        !dialog.open &&
        !menu.contains(e.target)
      ) {
        document.body.classList.remove("showPanel");
        if (stage.contains(e.target)) {
          e.stopPropagation();
          e.preventDefault();
        }
      }
    },
    true,
  );
  document.addEventListener("visibilitychange", () => {
    if (document.hidden)
      recover().catch(() =>
        toast("Save a project copy. Browser storage is unavailable."),
      );
  });
  window.addEventListener("beforeunload", (e) => {
    if (docs.some((d) => dirty(d))) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
}
for (const [name, items] of Object.entries(menus))
  btn($("#menus"), "", name, (_, b) => popup(b, items), name);
const commands = Object.assign({}, ...Object.values(menus));
if (browser) commands["Save as"] = commands["Save project"];
for (const [name, key] of [
  ["Search", "Search commands"],
  ["FilePlus2", "New"],
  ["FolderOpen", "Open"],
  ["Save", "Save project"],
  ["Undo2", "Undo"],
  ["Redo2", "Redo"],
  ["Settings2", "Preferences"],
  ["Download", "Export"],
]) {
  if (["Undo", "Export"].includes(key))
    $("#quick").append(document.createElement("i"));
  const b = btn(
    $("#quick"),
    name,
    key + (shortcuts[key] ? " (" + shortcuts[key] + ")" : ""),
    () => commands[key](),
    key === "Export" ? key : "",
    key === "Export" ? "primary" : "",
  );
  b.id = key.toLowerCase().replace(" ", "-");
}
// Co-op owns a separate three-layer document. During the session only the
// local paint layer is mutable from the editor. The peer receives no project JSON.
let partnerPoint = [-1, -1],
  cursorTimer = 0,
  refreshTimer = 0;
function positionPeer() {
  const el = $("#peerPointer"),
    [x, y] = partnerPoint;
  if (!el) return;
  el.hidden = !room || x < 0 || y < 0 || x > doc.w || y > doc.h;
  el.style.left = cv.viewportTransform[4] + x * zoom() + "px";
  el.style.top = cv.viewportTransform[5] + y * zoom() + "px";
}
function showParticipants(p: HTMLElement) {
  if (!room) return;
  p.innerHTML =
    '<div class="coLive"><strong>Drawing together</strong><small>Local network · 2 people</small></div>';
  for (const obj of layers().reverse()) {
    const row = document.createElement("div");
    row.className = "row" + (obj === room.local ? " on" : "");
    row.innerHTML = icon(obj === room.local ? "Brush" : "Lock", 15);
    if (obj === room.local || obj === room.remote)
      row.style.borderLeft =
        "4px solid " + peerColors[(obj === room.local) === room.host ? 0 : 1];
    const thumb = composite(
      [obj],
      doc.w,
      doc.h,
      0,
      0,
      Math.min(40 / doc.w, 30 / doc.h),
    );
    thumb.className = "thumb";
    row.append(
      thumb,
      document.createTextNode(obj.label + (obj === room.local ? " · You" : "")),
    );
    p.append(row);
  }
  p.insertAdjacentHTML(
    "beforeend",
    '<p class="coNote">Each person paints, erases and undoes on their own layer. Layers higher in the list paint over the ones below.</p><p class="coNote">Save a project copy anytime. Leave to keep all three layers and use the full editor.</p>',
  );
}
if (desktop) {
  const marker = document.createElement("div");
  marker.id = "peerPointer";
  marker.hidden = true;
  stage.append(marker);
  const invite = btn(
    $("#quick"),
    "Users",
    "Co-op",
    () => {
      if (stroke || busy || dialog.open || !doc) return;
      finishText();
      menu.hidden = true;

      coop!.show();
    },
    "Co-op",
    "coopButton",
  );
  $("#quick").insertBefore(invite, $("#export"));
  function lock(on: boolean) {
    document.body.classList.toggle("cooperative", on);
    for (const id of ["#tabs", "#menus", "#new", "#open", "#preferences"])
      $(id).inert = on;
    invite.disabled = false;
    invite.innerHTML = icon(on ? "LogOut" : "Users") + (on ? "Leave" : "Co-op");
    invite.title = on ? "Leave co-op and keep a local copy" : "Co-op";
    invite.setAttribute("aria-label", on ? "Leave co-op" : "Co-op");
  }
  coop = new Coop({
    size: () => [doc.w, doc.h],
    capture: () => all(),
    ready: (base, host, names) => {
      const { width: w, height: h } = base;
      const background = raster(base, "Shared canvas"),
        a = empty(w, h, names[0]),
        b = empty(w, h, names[1]);
      const local = host ? a : b,
        remote = host ? b : a;
      create(
        w,
        h,
        "Co-op painting",
        [background, a, b],
        undefined,
        host ? 1 : 2,
      );
      room = { local, remote, host, revision: 0 };
      doc.saved = null;
      doc.serialized = null;
      group = "Layers";
      const paint = peerColors[host ? 1 : 0];
      marker.innerHTML = icon("MousePointer2", 18);
      marker.append(names[host ? 1 : 0]);
      marker.style.background = paint;
      marker.querySelector("svg")!.style.fill = paint;
      lock(true);
      rail();
      refresh();
      recoverSoon();
      return { local: source(local), remote: source(remote) };
    },
    paint: (rect) => {
      if (!room) return;
      room.revision++;
      room.remote.invalidate?.(rect);
      doc.serialized = null;
      doc.saved = null;
      cv.requestRenderAll();
      recoverSoon();
      if (!refreshTimer)
        refreshTimer = window.setTimeout(() => {
          refreshTimer = 0;
          if (room) refresh();
        }, 180);
    },
    cursor: (x, y) => {
      partnerPoint = [x, y];
      positionPeer();
      clearTimeout(cursorTimer);
      cursorTimer = window.setTimeout(() => (marker.hidden = true), 2400);
    },
    ending: () => {
      invite.disabled = true;
      invite.textContent = "Ending…";
      $("#undo").inert = $("#redo").inert = true;
    },
    ended: (reason) => {
      if (!room) return;
      // While live, every local undo state shares the same peer canvas. Freeze
      // its final pixels into each state so later offline edits undo correctly.
      const remote = room.remote;
      remote.tiles = null;
      const final = snapshot(remote);
      for (const state of doc.log)
        state.layers = state.layers.map((s) => (s.o === remote ? final : s));
      room = undefined;
      partnerPoint = [-1, -1];
      marker.hidden = true;
      $("#undo").inert = $("#redo").inert = false;
      lock(false);
      rail();
      refresh();
      recoverSoon();
      toast(reason + " Your copy is in this tab.", 8000);
    },
  });
}
const zbar = $("#zoom");
btn(zbar, "Minus", "Zoom out", () => scale(zoom() / 1.25));
zbar.insertAdjacentHTML(
  "beforeend",
  '<input aria-label="Zoom" type="range" min="-6.644" max="6" step=".01">',
);
$("#zoom input").oninput = (e) => scale(2 ** +e.target.value);
btn(zbar, "Plus", "Zoom in", () => scale(zoom() * 1.25));
btn(zbar, "", "Actual size", () => fit(true), "100%").id = "percent";
btn(zbar, "Maximize", "Fit canvas", () => fit());
$("#resize").onpointerdown = (e) => {
  e.target.setPointerCapture(e.pointerId);
  e.target.onpointermove = (f) => {
    if (!f.buttons) return;
    const distance = cfg.left ? f.clientX : innerWidth - f.clientX;
    cfg.sideWidth = clamp(Math.round((distance * 100) / cfg.scale), 225, 420);
    document.documentElement.style.setProperty("--side", cfg.sideWidth + "px");
  };
  e.target.onlostpointercapture = persist;
};
window.onkeydown = (e) => {
  if (coop?.open || coop?.leaving) return;
  if (
    dialog.open ||
    // A field in a dialog that just closed can keep focus for one frame.
    (!dialog.contains(e.target) &&
      /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) ||
    (cv.getActiveObject() as any)?.isEditing
  )
    return;
  const k = e.key;
  if (k === "Escape") {
    menu.hidden = true;
    if ((cv as any)._currentTransform) {
      (cv as any)._currentTransform = null;
      jump(doc.pos);
    }
    if (stroke) {
      active.tiles = null;
      stroke = null;
      jump(doc.pos);
    }
    deselect();
    cv.discardActiveObject();
    cv.requestRenderAll();
    return;
  }
  if (k === "Alt") {
    e.preventDefault();
    alt = true;
    return;
  }
  if (k === " ") {
    space = true;
    e.preventDefault();
    return;
  }
  if (stroke) return;
  if (room && (k === "Tab" || k === "Delete" || k.startsWith("Arrow"))) return;
  if (k === "Tab" && !e.ctrlKey && !e.shiftKey && e.target === document.body) {
    e.preventDefault();
    if (browser) document.body.classList.toggle("showPanel");
    else menus.View["Toggle panels"]();
    return;
  }
  if (k === "Enter") {
    if (tool === "Crop") crop();
    else if (poly.length) finishPoly();
    else {
      cv.discardActiveObject();
      cv.requestRenderAll();
    }
    return;
  }
  if (k === "Delete") {
    if (selection) clearSelected();
    else remove();
    return;
  }
  if (k.startsWith("Arrow") && editable()) {
    const speed = e.shiftKey ? 10 : 1;
    active.left +=
      speed * ((k === "ArrowRight" ? 1 : 0) - (k === "ArrowLeft" ? 1 : 0));
    active.top +=
      speed * ((k === "ArrowDown" ? 1 : 0) - (k === "ArrowUp" ? 1 : 0));
    active.setCoords();
    record("Nudge");
    return;
  }
  if (k === "[" || k === "]") {
    const step = Math.max(1, Math.round(prefs.size * 0.1));
    prefs.size = clamp(prefs.size + (k === "[" ? -step : step), 1, 500);
    contextual();
    return;
  }
  const combo =
    (e.ctrlKey ? "Ctrl+" : "") + (e.shiftKey ? "Shift+" : "") + k.toUpperCase();
  const action =
    combo === "Ctrl+Shift+Z"
      ? "Redo"
      : Object.keys(shortcuts).find(
          (n) => shortcuts[n].toLowerCase() === combo.toLowerCase(),
        );
  if (action) {
    e.preventDefault();
    if (
      room &&
      ![
        ...sharedTools,
        "Swap colors",
        "Undo",
        "Redo",
        "Save project",
        "Save as",
        "Export",
        "Grid",
      ].includes(action)
    )
      return;
    if (Object.hasOwn(tools, action)) choose(action);
    else commands[action]?.();
  }
};
window.onkeyup = (e) => {
  if (e.key === " ") space = false;
  if (e.key === "Alt") alt = false;
};
window.onblur = () => {
  space = alt = false;
};
window.ondragover = (e) => e.preventDefault();
window.ondrop = async (e) => {
  e.preventDefault();
  if (room || coop?.open) return;
  for (const f of e.dataTransfer!.files) {
    try {
      const data = /\.pbb$/i.test(f.name)
        ? await f.text()
        : await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(f);
          });
      await open({ name: f.name, data });
    } catch {
      toast("Could not read the dropped file. Try opening it from File.");
    }
  }
};
desktop?.closing(async () => {
  if (coop?.open) {
    $("#coopDialog").dispatchEvent(new Event("cancel"));
    return;
  }
  if (room) {
    coop?.show();
    toast("Ending co-op. Your drawing stays in this tab.");
    return;
  }
  if (dialog.open) return;
  finishText();
  if (
    docs.some((d) => dirty(d)) &&
    !(await ask(
      "Close Paint but Better?",
      "Unsaved work will be kept locally for recovery. Cancel to save a project first.",
      "Close",
    ))
  )
    return;
  try {
    await recover();
  } catch {
    if (
      !(await ask(
        "Recovery failed",
        "Automatic recovery could not save. Cancel to save your project manually.",
        "Close anyway",
      ))
    )
      return;
  }
  call("quit");
});
async function start() {
  initial = await call("init");
  verifying = initial.verify;
  layout();
  create();
  if (verifying) {
    await verify();
    return;
  }
  let damaged = false;
  if (initial.session !== null) {
    let files: any[] = [];
    try {
      const parsed = JSON.parse(initial.session);
      if (!Array.isArray(parsed)) throw Error();
      files = parsed;
    } catch {
      damaged = true;
    }
    if (
      files.length &&
      (cfg.restore ||
        (await ask(
          "Recover work?",
          files.length +
            " documents from the previous session. Cancel to discard.",
          "Restore",
        )))
    ) {
      const blank = doc;
      for (const p of files) {
        try {
          await openProject(p);
          doc.saved = null;
        } catch {
          damaged = true;
        }
      }
      if (doc !== blank && !dirty(blank)) docs.splice(docs.indexOf(blank), 1);
      refresh();
    }
    if (damaged) {
      try {
        await call("backupRecovery");
        toast(
          "Some recovery data was damaged or unsupported. The original session was backed up.",
        );
      } catch {
        recoveryBlocked = true;
        toast(
          "Could not back up the damaged session. Automatic recovery is paused. Save your work manually.",
        );
      }
    }
  }
  if (initial.second)
    toast(
      "Paint is open in another tab, which keeps the recovery copy. Save work from this tab yourself.",
      9000,
    );
  if (initial.open) await open(initial.open);
  recovering = false;
  recoverSoon();
}
start().catch((e) => {
  console.error(e.stack);
  toast(e);
  if (!browser) call("verify", { report: "Startup", error: e.stack });
});

async function verify() {
  let report = "";
  const ok = (b: any, label: string) => {
    if (!b) throw Error(label);
    report += label + " passed\n";
  };
  try {
    const first = doc;
    const map = await flood(new ImageData(1500, 1000), 0, 0);
    ok(map[1499999] === 1, "worker flood fill");
    create(80, 80);
    const el = source(active),
      c = context(el);
    c.fillStyle = "red";
    c.fillRect(5, 7, 1, 1);
    record("test", [5, 7, 6, 8]);
    jump(0);
    ok(!c.getImageData(5, 7, 1, 1).data[3], "undo");
    jump(1);
    ok(c.getImageData(5, 7, 1, 1).data[3] === 255, "redo");
    const out = resized(all(), 160, 160, "Pixel"),
      d = context(out).getImageData(0, 0, 160, 160).data;
    ok(d.filter((v, i) => i % 4 === 1 && !v).length === 4, "pixel scaling");
    for (let s of shapes) {
      shape = s;
      insert(makeShape({ x: 1, y: 2 }, { x: 50, y: 55 }), s);
    }
    await openProject(JSON.parse(JSON.stringify(project())));
    ok(layers().length === shapes.length + 2, "project round trip");
    for (let ext of ["jpg", "webp", "tiff", "bmp", "gif"])
      ok(
        (await call("encode", { data: await bytes(all()), ext, quality: 90 }))
          .length,
        ext,
      );
    for (let name of effects)
      ok(
        (
          await call("effect", {
            name,
            data: await bytes(all()),
            a: { Amount: 40, Red: 1, Green: 2, Blue: 3 },
          })
        ).length,
        name,
      );
    for (let t of Object.keys(tools)) choose(t);
    change(first);
    docs = [first];
    shape = "Rectangle";
    choose("Brush");
    refresh();
    const begin = performance.now();
    create(8192, 8192);
    const t = performance.now();
    for (let i = 0; i < 30; i++) {
      context(source(active)).fillRect(200 + i, 400, 5, 5);
      record("Benchmark", [200 + i, 400, 205 + i, 405]);
      cv.renderAll();
    }
    const end = performance.now();
    jump(0);
    ok(
      !context(source(active)).getImageData(200, 400, 1, 1).data[3],
      "8192 undo",
    );
    report +=
      "8192 creation " +
      Math.round(t - begin) +
      " ms, 30 patches with synchronous render " +
      Math.round(end - t) +
      " ms\n";
    change(first);
    docs = [first];
    choose("Brush");
    refresh();
    await new Promise((r) => setTimeout(r, 750));
    await call("verify", { report });
  } catch (e: any) {
    await call("verify", { report, error: e.stack });
  }
}
async function distort() {
  if (!editable() || !(active instanceof F.FabricImage))
    return toast("Select an image layer");
  const prev: any = active,
    src = source(prev),
    w = src.width,
    h = src.height,
    index = layers().indexOf(prev);
  const dst = bitmap(w, h),
    c = context(dst),
    next = setup(raster(dst));
  next.set(props(prev));
  cv.discardActiveObject();
  cv.remove(prev);
  cv.insertAt(index, next);
  const result = await ask(
    "Distort raster",
    "<small>Inset edges by a percentage to taper this layer. Apply resamples pixels.</small>" +
      ["Top", "Bottom", "Left", "Right"]
        .map((k) => field(k, 0, 0, 49))
        .join(""),
    "Apply",
    (a) => {
      const temp = bitmap(w, h),
        t = context(temp);
      c.clearRect(0, 0, w, h);
      for (let y = 0; y < h; y++) {
        const x = Math.round(
          (w * (a.Top + ((a.Bottom - a.Top) * y) / h)) / 100,
        );
        t.drawImage(src, 0, y, w, 1, x, y, w - 2 * x, 1);
      }
      for (let x = 0; x < w; x++) {
        const y = Math.round(
          (h * (a.Left + ((a.Right - a.Left) * x) / w)) / 100,
        );
        c.drawImage(temp, x, 0, 1, h, x, y, 1, h - 2 * y);
      }
      next.invalidate?.();
      cv.requestRenderAll();
    },
  );
  if (result) {
    activate(next);
    record("Distort");
  } else {
    cv.remove(next);
    cv.insertAt(index, prev);
    activate(prev);
  }
}
