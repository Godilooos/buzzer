import { DurableObject } from "cloudflare:workers";

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/ws") {
      if (req.headers.get("Upgrade") !== "websocket") {
        return new Response("WebSocket attendu", { status: 426 });
      }
      // Une seule salle pour tout le monde
      const stub = env.ROOM.get(env.ROOM.idFromName("salle-unique"));
      return stub.fetch(req);
    }
    return new Response("Introuvable", { status: 404 });
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.s = { round: 1, open: true, buzzes: [] };
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get("s");
      if (saved) this.s = saved;
    });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch() {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ role: null });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    const a = ws.deserializeAttachment() || {};

    switch (m.type) {
      case "join": {
        const name = String(m.name || "").trim().slice(0, 20);
        const id = String(m.id || "").slice(0, 40);
        if (!name || !id) return;
        ws.serializeAttachment({ role: "p", name, id });
        this.send(ws, { type: "joined" });
        break;
      }
      case "master": {
        if (String(m.code ?? "").trim() === String(this.env.MASTER_CODE)) {
          ws.serializeAttachment({ role: "m" });
          this.send(ws, { type: "master", ok: true });
        } else {
          this.send(ws, { type: "master", ok: false });
          return;
        }
        break;
      }
      case "buzz": {
        if (a.role !== "p" || !this.s.open) return;
        if (m.round !== this.s.round) return;
        if (this.s.buzzes.some((b) => b.id === a.id)) return;
        this.s.buzzes.push({ id: a.id, name: a.name, t: Date.now() });
        await this.save();
        break;
      }
      case "reset": {
        if (a.role !== "m") return;
        this.s = { round: this.s.round + 1, open: true, buzzes: [] };
        await this.save();
        break;
      }
      case "lock": {
        if (a.role !== "m") return;
        this.s.open = !!m.open;
        await this.save();
        break;
      }
      case "drop": {
        // Le maître retire un buzz (mauvaise réponse, faux départ)
        if (a.role !== "m") return;
        this.s.buzzes = this.s.buzzes.filter((b) => b.id !== m.id);
        await this.save();
        break;
      }
      default:
        return;
    }
    this.broadcast();
  }

  async webSocketClose(ws, code) {
    try { ws.close(code, "bye"); } catch {}
    this.broadcast();
  }

  async webSocketError() {
    this.broadcast();
  }

  async save() {
    await this.ctx.storage.put("s", this.s);
  }

  send(ws, obj) {
    try { ws.send(JSON.stringify(obj)); } catch {}
  }

  broadcast() {
    const socks = this.ctx.getWebSockets().filter((w) => w.readyState === 1);
    const seen = new Map();
    let masters = 0;
    for (const w of socks) {
      const a = w.deserializeAttachment() || {};
      if (a.role === "p") seen.set(a.id, a.name);
      if (a.role === "m") masters++;
    }
    const msg = JSON.stringify({
      type: "state",
      round: this.s.round,
      open: this.s.open,
      buzzes: this.s.buzzes,
      players: [...seen].map(([id, name]) => ({ id, name })),
      master: masters > 0,
    });
    for (const w of socks) {
      try { w.send(msg); } catch {}
    }
  }
}
