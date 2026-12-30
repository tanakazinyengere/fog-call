/** The online relay: one Durable Object per room, running the same Room as the booth laptop. */
import { Room, validRoom } from "../server/room.ts";

export class RoomObject {
  private room = new Room();

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("upgrade") !== "websocket") return new Response("expected a websocket", { status: 426 });
    const q = new URL(request.url).searchParams;
    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    const seat = this.room.join(server, q.get("role") ?? "", q.get("key") ?? "", q.get("name") ?? "");
    if (seat) {
      server.addEventListener("message", (e) => typeof e.data === "string" && seat.message(e.data));
      const closed = () => seat.closed();
      server.addEventListener("close", closed);
      server.addEventListener("error", closed);
    }
    return new Response(null, { status: 101, webSocket: client });
  }
}

interface Env { ROOMS: DurableObjectNamespace }

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const code = new URL(request.url).searchParams.get("room") ?? "";
    if (!validRoom(code)) return new Response("bad room", { status: 400 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
  },
};
