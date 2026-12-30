/**
 * Booth mode: one laptop serves the game and relays the phones over the local network or its own hotspot,
 * so the game keeps working when the venue Wi-Fi does not. `npm run booth`
 */
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { extname, join, normalize, sep } from "node:path";
import { WebSocketServer } from "ws";
import { MAX_MESSAGE, Room, validRoom } from "./room.ts";

const port = Number(process.env.PORT ?? 8787);
const dist = join(import.meta.dirname, "..", "dist");
const rooms = new Map<string, Room>();
const types: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff" };
const address = Object.values(networkInterfaces()).flat().find((n) => n && n.family === "IPv4" && !n.internal)?.address ?? "localhost";

const server = createServer((req, res) => {
  let path: string;
  try {
    path = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
  } catch {
    return res.writeHead(400).end("bad address"); // a mangled address must not stop the booth
  }
  if (path === "/lan") {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ origin: `http://${address}:${port}` }));
  }
  let file = normalize(join(dist, path));
  if (!file.startsWith(dist + sep) || !existsSync(file) || !statSync(file).isFile()) file = join(dist, "index.html");
  res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(res);
});

const sockets = new WebSocketServer({ server, path: "/ws", maxPayload: MAX_MESSAGE });
sockets.on("connection", (socket, req) => {
  socket.on("error", () => {}); // an oversized or broken frame closes that phone, not the server
  const q = new URL(req.url ?? "", "http://x").searchParams;
  const code = q.get("room") ?? "";
  if (!validRoom(code)) return socket.close(4001, "bad room");
  const room = rooms.get(code) ?? new Room();
  rooms.set(code, room);
  const seat = room.join(socket, q.get("role") ?? "", q.get("key") ?? "", q.get("name") ?? "");
  if (!seat) {
    if (room.empty) rooms.delete(code);
    return;
  }
  socket.on("message", (data) => seat.message(data.toString()));
  socket.on("close", () => {
    seat.closed();
    // Kept for a minute so a refreshed screen finds its room and its players again.
    setTimeout(() => { if (room.empty) rooms.delete(code); }, 60_000);
  });
});

server.listen(port, () => console.log(`Booth is up. Big screen: http://localhost:${port}   Phones join through the QR code (${address}).`));
