/**
 * The relay's whole job, shared by the booth laptop (server/lan.ts) and Cloudflare (worker/relay.ts):
 * one big screen and up to five phones in a room, passing messages between them. It knows no game rules.
 */
export interface Peer { send(text: string): void; close(code: number, reason: string): void }

export const MAX_PHONES = 5;
export const MAX_MESSAGE = 8_000;
const PER_SECOND = { host: 120, phone: 20 };

export class Room {
  private host: Peer | null = null;
  private key = "";
  private phones = new Map<string, Peer>();
  private rate = new Map<Peer, { second: number; count: number }>();
  private names = new Map<string, string>();
  private keys = new Map<string, string>();

  get empty() {
    return !this.host && this.phones.size === 0;
  }

  /** Returns the handlers for this connection, or null if it was turned away. */
  join(peer: Peer, role: string, key: string, name: string, now: () => number = Date.now) {
    if (role === "host") {
      // The first screen claims the room. Only the same screen may come back to it.
      if (this.key && key !== this.key) return this.refuse(peer, "room in use");
      if (!key) return this.refuse(peer, "missing key");
      this.key = key;
      this.host?.close(4000, "replaced");
      this.host = peer;
      for (const id of this.phones.keys()) this.toHost({ type: "join", id, name: this.names.get(id) });
      return { message: (text: string) => this.fromHost(peer, text, now), closed: () => this.hostClosed(peer) };
    }
    if (!this.host) return this.refuse(peer, "no screen");
    // A phone that reconnects (locked screen, weak signal) keeps its seat.
    let id = [...this.keys].find(([, k]) => k === key && key)?.[0];
    if (!id) {
      for (let i = 1; i <= MAX_PHONES; i++) {
        const p = `p${i}`;
        if (!this.phones.has(p)) {
          id = p;
          break;
        }
      }
    }
    if (!id) return this.refuse(peer, "room full");
    this.phones.get(id)?.close(4000, "replaced");
    this.phones.set(id, peer);
    this.keys.set(id, key);
    this.names.set(id, name.replace(/[^\p{L}\p{N} _-]/gu, "").slice(0, 14) || "Player");
    peer.send(JSON.stringify({ type: "you", id }));
    this.toHost({ type: "join", id, name: this.names.get(id) });
    const seat = id;
    return { message: (text: string) => this.fromPhone(seat, peer, text, now), closed: () => this.phoneClosed(seat, peer) };
  }

  private refuse(peer: Peer, reason: string) {
    peer.close(4001, reason);
    return null;
  }

  private allowed(peer: Peer, limit: number, text: string, now: () => number) {
    if (text.length > MAX_MESSAGE) return false;
    const second = Math.floor(now() / 1000);
    const r = this.rate.get(peer);
    if (!r || r.second !== second) this.rate.set(peer, { second, count: 1 });
    else if (++r.count > limit) return false;
    return true;
  }

  private toHost(message: object) {
    this.host?.send(JSON.stringify(message));
  }

  private fromHost(peer: Peer, text: string, now: () => number) {
    if (peer !== this.host || !this.allowed(peer, PER_SECOND.host, text, now)) return;
    const message = parse(text);
    if (!message || typeof message.to !== "string") return;
    const out = JSON.stringify(message.data ?? null);
    if (message.to === "*") for (const phone of this.phones.values()) phone.send(out);
    else this.phones.get(message.to)?.send(out);
  }

  private fromPhone(id: string, peer: Peer, text: string, now: () => number) {
    if (this.phones.get(id) !== peer || !this.allowed(peer, PER_SECOND.phone, text, now)) return;
    const data = parse(text);
    if (data) this.toHost({ type: "msg", id, data });
  }

  private hostClosed(peer: Peer) {
    if (this.host === peer) {
      this.host = null;
      this.rate.delete(peer);
    }
  }

  private phoneClosed(id: string, peer: Peer) {
    if (this.phones.get(id) !== peer) return;
    this.phones.delete(id);
    this.rate.delete(peer);
    this.toHost({ type: "leave", id });
  }
}

function parse(text: string): any {
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}

export const validRoom = (code: string) => /^[A-HJ-NP-Z2-9]{4}$/.test(code);
