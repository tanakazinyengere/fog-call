/** Throws the things a bored visitor might at the booth server and checks it is still up. npm run abuse */
import { spawn } from "node:child_process";
import { request } from "node:http";
import WebSocket from "ws";

const port = 8790;
const server = spawn(process.execPath, ["node_modules/tsx/dist/cli.mjs", "server/lan.ts"], { env: { ...process.env, PORT: String(port) }, stdio: "ignore" });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const get = (path: string) => new Promise<number>((resolve) => request({ port, path }, (res) => resolve(res.statusCode ?? 0)).on("error", () => resolve(0)).end());
const socket = (query: string) => new Promise<WebSocket>((resolve) => {
  const ws = new WebSocket(`ws://localhost:${port}/ws?${query}`);
  ws.on("open", () => resolve(ws)).on("error", () => resolve(ws));
});

for (let i = 0; i < 50 && (await get("/lan")) !== 200; i++) await wait(200);
const checks: [string, () => Promise<unknown>][] = [
  ["mangled address", () => get("/%E0%A4%A")],
  ["path outside the site", () => get("/..%2f..%2fpackage.json")],
  ["phone with no screen", () => socket("room=AAAA&role=phone&key=a")],
  ["oversized message", async () => {
    await socket("room=BBBB&role=host&key=h");
    const phone = await socket("room=BBBB&role=phone&key=p");
    phone.send("x".repeat(100_000));
  }],
];
let failed = 0;
for (const [name, attack] of checks.filter(([n]) => n.includes(process.argv[2] ?? ""))) {
  await attack();
  await wait(300);
  const up = (await get("/lan")) === 200;
  if (!up) failed++;
  console.log(`${up ? "ok  " : "DOWN"} server after: ${name}`);
}
server.kill();
process.exit(failed);
