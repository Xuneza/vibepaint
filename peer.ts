// One ordered, reliable WebRTC data channel. No media tracks or room service.
const protocol = "vp-draw-1";
const tile = 60; // 14,400 bytes RGBA + four-byte tile number, below 16 KiB.
export function fits(w: number, h: number) {
  return (
    Number.isInteger(w) &&
    Number.isInteger(h) &&
    w > 0 &&
    h > 0 &&
    w <= 4096 &&
    h <= 4096 &&
    w * h <= 8388608
  );
}
export const validName = (name: string) =>
  /^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._-]{0,19}$/u.test(name);
async function code(desc: RTCSessionDescription, id: string, name: string) {
  // An optional SDP line keeps invites readable by older versions.
  const sdp = name
    ? desc.sdp.replace(
        /^m=/m,
        "a=x-vibepaint-name:" + encodeURIComponent(name) + "\r\nm=",
      )
    : desc.sdp;
  const stream = new Blob([sdp])
    .stream()
    .pipeThrough(new CompressionStream("gzip"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return (
    "VP1-" + desc.type + "-" + id + "." + btoa(String.fromCharCode(...bytes))
  );
}
async function description(text: string, type: "offer" | "answer") {
  const clean = text.replace(/\s/g, ""),
    prefix = "VP1-" + type + "-";
  if (!clean.startsWith(prefix) || clean.length > 24000) throw Error();
  const payload = clean.slice(prefix.length);
  const id = payload.slice(0, 36);
  if (
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id) ||
    payload[36] !== "."
  )
    throw Error();
  const compressed = Uint8Array.from(atob(payload.slice(37)), (c) =>
    c.charCodeAt(0),
  );
  const reader = new Blob([compressed])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"))
    .getReader();
  let sdp = "";
  const decoder = new TextDecoder();
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    sdp += decoder.decode(chunk.value, { stream: true });
    if (sdp.length > 48000) {
      await reader.cancel();
      throw Error();
    }
  }
  sdp += decoder.decode();
  if (
    !sdp.startsWith("v=0") ||
    !/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel\r?$/m.test(sdp) ||
    sdp.match(/^m=/gm)?.length !== 1 ||
    !/^a=candidate:/m.test(sdp)
  )
    throw Error();
  // Reject offers from other connection modes before setting remote candidates.
  if (
    sdp
      .split(/\r?\n/)
      .some(
        (line) =>
          line.startsWith("a=candidate:") && !line.includes(" typ host"),
      )
  )
    throw Error();
  let name = "";
  sdp = sdp.replace(/^a=x-vibepaint-name:([^\r\n]*)\r?\n/m, (_, encoded) => {
    name = decodeURIComponent(encoded);
    requireValid(validName(name));
    return "";
  });
  return { id, name, desc: { type, sdp } };
}
// 53 bits from two mixed 32-bit hashes. Collisions are negligible for a session.
// Solid tiles use the colour itself, so tile size does not matter.
function fingerprint(words: Uint32Array) {
  if (words.every((word) => word === words[0])) return -1 - words[0];
  let a = 0x811c9dc5,
    b = 0x9e3779b9;
  for (const word of words) {
    a = Math.imul(a ^ word, 0x85ebca6b);
    a ^= a >>> 15;
    b = Math.imul(b ^ word, 0xc2b2ae35);
    b ^= b >>> 13;
  }
  return (a >>> 0) * 2 ** 21 + (b >>> 11);
}
const blank = -1; // A new paint layer is fully transparent.
type Events = {
  status: (msg: string) => void;
  ready: (
    base: HTMLCanvasElement,
    isHost: boolean,
  ) => { local: HTMLCanvasElement; remote: HTMLCanvasElement };
  paint: (rect: number[]) => void;
  cursor: (x: number, y: number) => void;
  ending: () => void;
  ended: (reason: string) => void;
};
function requireValid(ok: boolean) {
  if (!ok) throw Error("Unexpected co-op packet");
}
export class Peer {
  private sessionId: string = crypto.randomUUID();
  private pc: RTCPeerConnection;
  private channel?: RTCDataChannel;
  private phase:
    "waiting" | "sending" | "receiving" | "ack" | "drawing" | "closed" =
    "waiting";
  private base?: HTMLCanvasElement;
  private local?: HTMLCanvasElement;
  private remote?: HTMLCanvasElement;
  private w = 0;
  private h = 0;
  private nextTile = 0;
  private pending = new Set<number>();
  private tick = 0;
  private deadline = 0;
  private lastCursor = 0;
  private closing = false;
  private sentBye = false;
  private receivedBye = false;
  private sentDone = false;
  private sent = new Map<number, number>();
  partner = "";
  private get cols() {
    return Math.ceil(this.w / tile);
  }
  private get count() {
    return this.cols * Math.ceil(this.h / tile);
  }
  constructor(
    readonly host: boolean,
    private events: Events,
    private nickname = "",
  ) {
    this.pc = new RTCPeerConnection({ iceServers: [] });
    this.pc.onconnectionstatechange = () => {
      if (this.pc.connectionState === "failed")
        this.stop(
          "Connection failed. Try a new invite or a different network.",
        );
      if (this.pc.connectionState === "disconnected")
        this.timeout(
          12000,
          "Connection lost. Recent strokes may not have arrived.",
        );
      if (
        this.pc.connectionState === "connected" &&
        this.phase === "drawing" &&
        !this.closing
      )
        clearTimeout(this.deadline);
    };
    if (host)
      this.attach(this.pc.createDataChannel(protocol, { ordered: true }));
    else
      this.pc.ondatachannel = (e) => {
        if (e.channel.label !== protocol || this.channel) e.channel.close();
        else this.attach(e.channel);
      };
  }
  private timeout(ms: number, message: string) {
    clearTimeout(this.deadline);
    this.deadline = window.setTimeout(() => this.stop(message), ms);
  }
  private async gather() {
    await this.pc.setLocalDescription();
    if (this.pc.iceGatheringState !== "complete")
      await new Promise<void>((resolve) => {
        const finish = () => {
          clearTimeout(t);
          this.pc.onicegatheringstatechange = null;
          resolve();
        };
        const t = setTimeout(finish, 8000);
        this.pc.onicegatheringstatechange = () => {
          if (this.pc.iceGatheringState === "complete") finish();
        };
      });
    const desc = this.pc.localDescription;
    if (!desc || !desc.sdp.includes("a=candidate:"))
      throw Error("No network candidates");
    this.timeout(180000, "Invite expired. Start a new session.");
    return code(desc, this.sessionId, this.nickname);
  }
  async invite(base: HTMLCanvasElement) {
    this.base = base;
    this.w = base.width;
    this.h = base.height;
    requireValid(this.host && fits(this.w, this.h));
    return this.gather();
  }
  async answer(invite: string) {
    const { id, desc, name } = await description(invite, "offer");
    this.partner = name;
    this.sessionId = id;
    await this.pc.setRemoteDescription(desc);
    return this.gather();
  }
  async connect(reply: string) {
    const { id, desc, name } = await description(reply, "answer");
    if (id !== this.sessionId || !this.pc.localDescription) throw Error();
    this.partner = name;
    this.timeout(
      35000,
      "Could not reach your partner. Check your network and create a new invite.",
    );
    await this.pc.setRemoteDescription(desc);
  }
  private attach(dc: RTCDataChannel) {
    this.channel = dc;
    dc.binaryType = "arraybuffer";
    dc.onopen = () => {
      if (this.phase !== "waiting") return;
      this.timeout(90000, "Canvas transfer timed out.");
      this.events.status("Connected · Preparing the shared canvas…");
      if (this.host) {
        this.phase = "sending";
        this.send(["base", this.w, this.h]);
        this.flush();
      }
    };
    dc.onmessage = (e) => {
      try {
        this.receive(e.data);
      } catch {
        this.stop("Invalid session data. Connection closed.");
      }
    };
    dc.onerror = () =>
      this.stop("Connection interrupted. Recent strokes may not have arrived.");
    dc.onclose = () =>
      this.stop(
        this.receivedBye
          ? "Session ended."
          : "Partner disconnected. Recent strokes may not have arrived.",
      );
    dc.bufferedAmountLowThreshold = 128 * 1024;
    dc.onbufferedamountlow = () => this.flush();
  }
  private send(data: (string | number)[]) {
    this.channel!.send(JSON.stringify(data));
  }
  private start() {
    const { local, remote } = this.events.ready(this.base!, this.host);
    this.local = local;
    this.remote = remote;
    this.phase = "drawing";
    clearTimeout(this.deadline);
  }
  private rect(id: number) {
    const x = (id % this.cols) * tile,
      y = Math.floor(id / this.cols) * tile;
    return {
      x,
      y,
      w: Math.min(this.w - x, tile),
      h: Math.min(this.h - y, tile),
    };
  }
  private receive(packet: unknown) {
    if (this.phase === "closed") return;
    if (packet instanceof ArrayBuffer) {
      requireValid(
        this.phase === "receiving" ||
          (this.phase === "drawing" && !this.receivedBye),
      );
      const id = new DataView(packet).getUint32(0);
      requireValid(id < this.count);
      const { x, y, w, h } = this.rect(id);
      requireValid(
        packet.byteLength === 8 || packet.byteLength === 4 + w * h * 4,
      );
      const pixels = new Uint8ClampedArray(packet, 4);
      const im = new ImageData(w, h);
      if (pixels.length === 4)
        new Uint32Array(im.data.buffer).fill(new Uint32Array(packet, 4)[0]);
      else im.data.set(pixels);
      if (this.phase === "receiving") {
        requireValid(id === this.nextTile++);
        this.base!.getContext("2d")!.putImageData(im, x, y);
      } else {
        this.remote!.getContext("2d")!.putImageData(im, x, y);
        this.events.paint([x, y, x + w, y + h]);
      }
      return;
    }
    if (typeof packet !== "string" || packet.length > 128) throw Error();
    const msg = JSON.parse(packet);
    requireValid(Array.isArray(msg));
    const [kind, x, y] = msg;
    if (kind === "base" && !this.host && this.phase === "waiting") {
      requireValid(fits(x, y));
      this.w = x;
      this.h = y;
      this.base = Object.assign(document.createElement("canvas"), {
        width: x,
        height: y,
      });
      this.base.getContext("2d", { willReadFrequently: true });
      this.phase = "receiving";
    } else if (
      kind === "ready" &&
      this.phase === "receiving" &&
      this.nextTile === this.count
    ) {
      this.start();
      this.send(["ack"]);
    } else if (kind === "ack" && this.phase === "ack") this.start();
    else if (kind === "cursor" && this.phase === "drawing") {
      requireValid(
        Number.isInteger(x) &&
          Number.isInteger(y) &&
          x >= -1 &&
          x <= this.w &&
          y >= -1 &&
          y <= this.h,
      );
      this.events.cursor(x, y);
    } else if (
      kind === "bye" &&
      this.phase === "drawing" &&
      !this.receivedBye
    ) {
      this.receivedBye = true;
      this.leave();
    } else if (kind === "done" && this.sentBye && this.receivedBye)
      this.stop("Session ended.");
    else throw Error();
  }
  private sendTile(source: HTMLCanvasElement, id: number) {
    const { x, y, w, h } = this.rect(id);
    const pixels = source.getContext("2d")!.getImageData(x, y, w, h).data;
    const words = new Uint32Array(pixels.buffer);
    if (this.phase === "drawing") {
      // Undo marks the whole layer. Skip tiles the partner already has.
      const hash = fingerprint(words);
      if ((this.sent.get(id) ?? blank) === hash) return;
      this.sent.set(id, hash);
    }
    const solid = words.every((word) => word === words[0]);
    const buf = new ArrayBuffer(4 + (solid ? 4 : pixels.length));
    new DataView(buf).setUint32(0, id);
    new Uint8Array(buf, 4).set(solid ? pixels.subarray(0, 4) : pixels);
    this.channel!.send(buf);
  }
  private flush() {
    const dc = this.channel;
    if (dc?.readyState !== "open") return;
    try {
      while (dc.bufferedAmount < 384 * 1024) {
        if (this.phase === "sending") {
          if (this.nextTile < this.count) {
            this.sendTile(this.base!, this.nextTile++);
            continue;
          }
          this.phase = "ack";
          this.send(["ready"]);
        }
        if (this.phase !== "drawing") return;
        const id = this.pending.values().next().value;
        if (id === undefined) {
          if (this.closing && !this.sentBye) {
            this.send(["bye"]);
            this.sentBye = true;
          }
          if (this.receivedBye && this.sentBye && !this.sentDone) {
            this.send(["done"]);
            this.sentDone = true;
          }
          return;
        }
        this.pending.delete(id);
        this.sendTile(this.local!, id);
      }
    } catch {
      this.stop("Could not send changes. Keep your local copy.");
    }
  }
  changed([l, t, r, b]: number[] = [0, 0, this.w, this.h]) {
    if (this.phase !== "drawing" || this.closing) return;
    for (
      let y = Math.max(0, Math.floor(t / tile));
      y < Math.min(Math.ceil(b / tile), Math.ceil(this.h / tile));
      y++
    )
      for (
        let x = Math.max(0, Math.floor(l / tile));
        x < Math.min(Math.ceil(r / tile), this.cols);
        x++
      )
        this.pending.add(y * this.cols + x);
    if (!this.tick)
      this.tick = window.setTimeout(() => {
        this.tick = 0;
        this.flush();
      }, 64);
  }
  point(x: number, y: number) {
    const now = performance.now();
    if (
      this.phase !== "drawing" ||
      this.closing ||
      this.channel?.readyState !== "open" ||
      this.channel.bufferedAmount > 65536
    )
      return;
    if (x >= 0 && now - this.lastCursor < 32) return;
    this.lastCursor = now;
    try {
      this.send([
        "cursor",
        Math.min(this.w, Math.max(-1, Math.round(x))),
        Math.min(this.h, Math.max(-1, Math.round(y))),
      ]);
    } catch {
      this.stop("Connection lost.");
    }
  }
  get leaving() {
    return this.closing;
  }
  leave() {
    if (this.phase !== "drawing") return this.stop("");
    if (!this.closing) this.events.ending();
    this.closing = true;
    this.timeout(
      6000,
      "Disconnected before sync finished. Keep your local copy.",
    );
    clearTimeout(this.tick);
    this.flush();
  }
  stop(reason: string) {
    if (this.phase === "closed") return;
    this.phase = "closed";
    clearTimeout(this.tick);
    clearTimeout(this.deadline);
    this.channel?.close();
    this.pc.close();
    this.pending.clear();
    this.sent.clear();
    this.events.ended(reason);
  }
}
