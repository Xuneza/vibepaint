import { Peer, fits, validName } from "./peer";

interface Hooks {
  size: () => [number, number];
  capture: () => HTMLCanvasElement;
  ready: (
    base: HTMLCanvasElement,
    host: boolean,
    names: string[],
  ) => { local: HTMLCanvasElement; remote: HTMLCanvasElement };
  paint: (bounds: number[]) => void;
  cursor: (x: number, y: number) => void;
  ending: () => void;
  ended: (reason: string) => void;
}

export class Coop {
  private dialog = document.createElement("dialog");
  private peer?: Peer;
  private connected = false;
  private find = <T extends HTMLElement = HTMLElement>(selector: string) =>
    this.dialog.querySelector<T>(selector)!;
  constructor(private hooks: Hooks) {
    this.dialog.id = "coopDialog";
    this.dialog.setAttribute("aria-labelledby", "coopTitle");
    this.dialog.innerHTML = `
    <div class="coHead"><span>LOCAL NETWORK</span><button id="coCancel" aria-label="Cancel connection">✕</button></div>
    <h2 id="coopTitle">Draw together</h2>
    <div id="coSetup">
      <p>Invite one friend to paint on a copy of your canvas. Each person draws and undoes on their own layer.</p>
      <div class="coRoles"><button id="coHost" class="on">Host a canvas</button><button id="coGuest">Join a friend</button></div>
      <div id="coBase"><strong></strong><p>Only the visible image is shared. Hidden layers, the source file and other tabs stay on your computer.</p></div>
      <label>Your name (optional)<input id="coName" type="text" maxlength="20" placeholder="Shown on your layer and cursor" autocomplete="off" spellcheck="false"></label>
      <label id="coJoin" hidden>Invite from your friend<textarea id="coInvite" placeholder="Paste VP1-offer-…" spellcheck="false" maxlength="24000"></textarea></label>
      <p class="coPrivacy">Use the same local network. Exchange codes privately with a trusted friend. They contain network addresses.</p>
      <button class="primary" id="coStart">Create invite</button>
    </div>
    <div id="coExchange" hidden>
      <p id="coInstruction"></p>
      <textarea id="coCode" aria-label="Connection code" readonly spellcheck="false"></textarea>
      <button id="coCopy">Copy code</button>
      <div id="coFinish">
        <label>Reply from your friend<textarea id="coReply" placeholder="Paste VP1-answer-…" spellcheck="false" maxlength="24000"></textarea></label>
        <button id="coConnect" class="primary">Connect</button>
      </div>
    </div>
    <p role="status" id="coStatus"></p>
    <button id="coReset" hidden>Start over</button>`;
    this.dialog.onclose = () => {
      if (!this.dialog.open) this.dialog.remove();
    };
    const get = this.find;
    this.dialog.oncancel = (e) => {
      e.preventDefault();
      this.cancel();
    };
    get("#coCancel").onclick = () => this.cancel();
    get("#coReset").onclick = () => {
      this.peer?.stop("");
      this.setup(true);
    };
    get("#coHost").onclick = () => this.setup(true);
    get("#coGuest").onclick = () => this.setup(false);
    get("#coCopy").onclick = async () => {
      const el = get<HTMLTextAreaElement>("#coCode");
      el.select();
      try {
        await navigator.clipboard.writeText(el.value);
        get("#coCopy").textContent = "Copied";
      } catch {
        this.status("Press Ctrl+C to copy the selected code.");
      }
    };
    get("#coConnect").onclick = async () => {
      const peer = this.peer;
      if (!peer) return;
      const submit = get<HTMLButtonElement>("#coConnect");
      submit.disabled = true;
      this.status("Connecting…");
      try {
        await peer.connect(get<HTMLTextAreaElement>("#coReply").value);
      } catch {
        if (peer === this.peer) {
          this.status(
            "Invalid reply. Paste the complete reply for this invite.",
          );
          submit.disabled = false;
        }
      }
    };
  }
  get open() {
    return this.dialog.open;
  }
  get live() {
    return this.connected;
  }
  get leaving() {
    return this.peer?.leaving;
  }
  changed(rect?: number[]) {
    this.peer?.changed(rect);
  }
  point(x: number, y: number) {
    this.peer?.point(x, y);
  }
  private cancel() {
    this.peer?.stop("");
    this.clearCodes();
    this.dialog.close();
  }
  private clearCodes() {
    this.dialog.querySelectorAll("textarea").forEach((el) => (el.value = ""));
  }
  private status(msg: string) {
    this.find("#coStatus").textContent = msg;
  }
  show() {
    if (this.connected) {
      this.peer?.leave();
      return;
    }
    this.find<HTMLInputElement>("#coName").value = localStorage.coopName ?? "";
    this.setup(true);
    document.body.append(this.dialog);
    this.dialog.showModal();
  }
  private setup(host: boolean) {
    const get = this.find;
    this.clearCodes();
    get("#coHost").classList.toggle("on", host);
    get("#coGuest").classList.toggle("on", !host);
    get("#coSetup").hidden = false;
    get("#coExchange").hidden = true;
    get("#coReset").hidden = true;
    get("#coJoin").hidden = host;
    get("#coBase").hidden = !host;
    get("#coFinish").hidden = !host;
    const [w, h] = this.hooks.size();
    get("#coBase strong").textContent =
      "Current canvas · " + w + " × " + h + " px";
    const start = get<HTMLButtonElement>("#coStart");
    start.textContent = host ? "Create invite" : "Create reply";
    start.disabled = host && !fits(w, h);
    this.status(
      start.disabled
        ? "For co-op, use a canvas up to 4096 px per side and 8 megapixels."
        : "",
    );
    start.onclick = () => this.begin(host);
  }
  private async begin(host: boolean) {
    const get = this.find;
    const incoming = get<HTMLTextAreaElement>("#coInvite").value.trim();
    if (!host && !incoming) {
      this.status("Paste the host’s invite first.");
      return;
    }
    const name = get<HTMLInputElement>("#coName").value.trim();
    if (name && !validName(name)) {
      this.status("Use letters, numbers, spaces, dots, dashes or underscores.");
      return;
    }
    localStorage.coopName = name;
    get("#coSetup").hidden = true;
    this.status("Collecting connection details…");
    let current: Peer | undefined;
    try {
      current = new Peer(
        host,
        {
          status: (msg) => this.status(msg),
          ready: (base, isHost) => {
            const names = isHost
              ? [name, current!.partner]
              : [current!.partner, name];
            const canvases = this.hooks.ready(base, isHost, [
              names[0] || "Host",
              names[1] || "Guest",
            ]);
            this.connected = true;
            this.clearCodes();
            this.dialog.close();
            return canvases;
          },
          ending: this.hooks.ending,
          paint: this.hooks.paint,
          cursor: this.hooks.cursor,
          ended: (reason) => {
            if (this.peer !== current) return;
            this.peer = undefined;
            if (this.connected) {
              this.connected = false;
              this.hooks.ended(reason);
            } else if (reason) {
              this.status(reason);
              get("#coReset").hidden = false;
              get("#coExchange").hidden = true;
            }
          },
        },
        name,
      );
      this.peer = current;
      const code = host
        ? await current.invite(this.hooks.capture())
        : await current.answer(incoming);
      if (current !== this.peer || this.connected) return;
      this.status(
        host
          ? "Invite ready · expires in three minutes"
          : "Waiting for the host to connect…",
      );
      get("#coExchange").hidden = false;
      get("#coReset").hidden = false;
      get("#coInstruction").textContent = host
        ? "Send this invite privately. Ask your friend to choose Co-op → Join a friend, then paste their reply below."
        : "Send this reply to the host. Keep this window open until the canvas arrives.";
      get<HTMLTextAreaElement>("#coCode").value = code;
      get("#coCopy").textContent = host ? "Copy invite" : "Copy reply";
      get<HTMLButtonElement>("#coConnect").disabled = false;
    } catch {
      if (current !== this.peer) return;
      current?.stop("");
      this.setup(host);
      if (!host) get<HTMLTextAreaElement>("#coInvite").value = incoming;
      this.status(
        host
          ? "Could not create an invite. Check your network and try again."
          : "Check the invite and your network, then try again.",
      );
    }
  }
}
