/**
 * Fake phones for testing and for filming: a caller and holders who "talk" through memory, with human delay.
 * npm run bots -- ROOM [players] [url]
 */
import WebSocket from "ws";
import { LANES, ZONES, type Ability, type Lane, type Zone } from "../src/game/sim.ts";

const [room, count = "3", base = "ws://localhost:8787"] = process.argv.slice(2);
if (!room) {
  console.log("usage: npm run bots -- ROOM [players] [ws url]");
  process.exit(1);
}
const NAMES = ["Rudo", "Tari", "Nia", "Kuda", "Sam"];
let heard: Record<Lane, Record<Zone, { count: number }>> | null = null; // what the caller last shouted
let rounds = 0;

NAMES.slice(0, Number(count)).forEach((name, seat) => {
  setTimeout(() => {
    const socket = new WebSocket(`${base}/ws?${new URLSearchParams({ room, role: "phone", key: `bot-${seat}`, name })}`);
    let got = 0, taps = 0, first = 0, worst = 0; // how far behind the screen's clock this phone falls
    const send = (data: any) => {
      if (data.t === "use") taps++;
      socket.send(JSON.stringify(data));
    };
    let hand: { name: Ability; ready: number }[] | null = null;
    const thumbs = setInterval(() => hand && heard && act(hand, send), 120);
    socket.on("message", (raw) => {
      const m = JSON.parse(raw.toString());
      if (m.type === "you") send({ t: "hello" });
      if (typeof m.left === "number") {
        const offset = Date.now() / 1000 + m.left; // steady on a good link, growing when messages queue up
        first ||= offset;
        first = Math.min(first, offset);
        worst = Math.max(worst, offset - first);
        got++;
      }
      if (m.t === "lobby" && seat === 0 && rounds === 0) setTimeout(() => rounds++ === 0 && send({ t: "start" }), 2500);
      if ((m.t === "caller" || m.t === "solo") && m.intel) setTimeout(() => (heard = m.intel), 450);
      if (m.t === "holder" || m.t === "solo") hand = m.abilities;
      if (m.t === "result") {
        clearInterval(thumbs);
        console.log(`${name}: score ${m.score}, core ${m.held ? "held" : "lost"}, ${got} updates, ${taps} taps, up to ${worst.toFixed(1)} s behind`);
        if (seat === 0) setTimeout(() => process.exit(0), 500);
      }
    });
    socket.on("close", (_, reason) => console.log(`${name} closed: ${reason}`));
  }, seat * 700);
});

const busy = new Set<Ability>();
function act(hand: { name: Ability; ready: number }[], send: (d: object) => void) {
  const cells = LANES.flatMap((lane) => ZONES.map((zone, depth) => ({ lane, zone, depth, count: heard![lane][zone].count }))).filter((c) => c.count > 0);
  const worst = cells.sort((a, b) => b.depth - a.depth || b.count - a.count)[0];
  if (!worst) return;
  for (const ability of hand) {
    const { name, ready } = ability;
    if (ready > 0 || busy.has(name)) continue;
    if (name === "wall" && worst.zone !== "mid") continue;
    if (name === "slow" && worst.count < 2) continue;
    busy.add(name);
    setTimeout(() => {
      busy.delete(name);
      ability.ready = 99; // until the screen says how long the recharge is
      send({ t: "use", ability: name, lane: worst.lane, zone: worst.zone });
    }, 350 + Math.random() * 400);
  }
}
