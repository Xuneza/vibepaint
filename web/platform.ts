// Browser implementation of the editor's existing small desktop interface.
// Only the web entry imports this file. All project and image data stays local.
const scope = new URL(".", document.baseURI).pathname;
const database = new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open("vibepaint:" + scope, 1);
  request.onupgradeneeded = () => request.result.createObjectStore("drafts");
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
async function draft(key: string, data?: string) {
  const db = await database;
  return new Promise<string | null>((resolve, reject) => {
    const tx = db.transaction(
      "drafts",
      data === undefined ? "readonly" : "readwrite",
    );
    const store = tx.objectStore("drafts");
    const req = data === undefined ? store.get(key) : store.put(data, key);
    tx.oncomplete = () => resolve(req.result ?? null);
    tx.onabort = () => reject(tx.error);
  });
}
function read(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
function openFile() {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".pbb,image/png,image/jpeg,image/webp,image/bmp,image/gif";
    input.oncancel = () => resolve(null);
    input.onchange = async () => {
      try {
        const file = input.files?.[0];
        if (!file) return resolve(null);
        const data = /\.pbb$/i.test(file.name)
          ? await file.text()
          : await read(file);
        resolve({ name: file.name, data });
      } catch (error) {
        reject(error);
      }
    };
    input.click();
  });
}
function download({ name, data, ext }: any) {
  const type =
    ext === "pbb"
      ? "application/octet-stream"
      : ext === "jpg"
        ? "image/jpeg"
        : "image/" + ext;
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.download = name.replace(/[\\/:*?"<>|]/g, "-") + "." + ext;
  a.href = url;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return a.download;
}
async function encode({ data, ext, quality }: any) {
  const image = await createImageBitmap(
    new Blob([data], { type: "image/png" }),
  );
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d")!;
  if (ext === "jpg") {
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(image, 0, 0);
  image.close();
  const type = ext === "jpg" ? "image/jpeg" : "image/webp";
  const file = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) =>
        b?.type === type ? resolve(b) : reject(Error("Unsupported format")),
      type,
      quality / 100,
    ),
  );
  return new Uint8Array(await file.arrayBuffer());
}
let clipboard = "",
  shared = false; // The system clipboard holds the latest copy.
// Only one tab keeps the recovery copy, so tabs cannot overwrite each other.
// A reload can overlap the closing page, so wait briefly for its lock.
const owner = new Promise<boolean>((resolve) => {
  if (!navigator.locks) return resolve(true);
  navigator.locks
    .request(
      "vibepaint:" + scope,
      { signal: AbortSignal.timeout(1500) },
      () => {
        resolve(true);
        return new Promise(() => {}); // Held until this tab closes.
      },
    )
    .catch(() => resolve(false));
});
const formats = ["PNG", "JPG"];
if (
  document
    .createElement("canvas")
    .toDataURL("image/webp")
    .startsWith("data:image/webp")
)
  formats.push("WebP");
const actions: Record<string, (data: any) => any> = {
  init: async () =>
    (await owner)
      ? { session: await draft("session").catch(() => null) }
      : { session: null, second: true },
  open: openFile,
  save: download,
  encode,
  copy: async (data) => {
    const blob = new Blob([data], { type: "image/png" });
    clipboard = await read(blob);
    shared = await navigator.clipboard
      ?.write([new ClipboardItem({ "image/png": blob })])
      .then(
        () => true,
        () => false,
      );
    return shared;
  },
  // Prefer the system clipboard. Without permission, use the last copy made here.
  paste: async () => {
    try {
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((t) => t.startsWith("image/"));
        if (type) return read(await item.getType(type));
      }
      return shared ? "" : clipboard;
    } catch {
      return clipboard;
    }
  },
  recover: async (data) => ((await owner) ? draft("session", data) : undefined),
  backupRecovery: async () => {
    const original = await draft("session");
    if (original !== null) await draft("damaged-" + Date.now(), original);
  },
};
(window as any).paintBrowser = {
  formats,
  call: async (key: string, arg: any) => actions[key](arg),
};
if ("serviceWorker" in navigator)
  navigator.serviceWorker
    .register("./sw.js")
    .catch(() => console.warn("Offline startup unavailable"));
export {};
