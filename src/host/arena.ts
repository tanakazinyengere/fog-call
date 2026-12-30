/** Draws the arena on a canvas: three lanes side by side, attackers coming down to the core. */
import { COLOURS } from "../brand.ts";
import { LANES, VISIBLE_FROM, WALL_AT, onBigScreen, type Attacker, type Effect, type Game } from "../game/sim.ts";

export function drawArena(canvas: HTMLCanvasElement, game: Game, clock: number) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
  if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
  const c = canvas.getContext("2d")!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  const coreH = Math.max(46, h * 0.09);
  const field = h - coreH;
  const laneW = w / 3;
  const y = (at: number) => at * field;

  LANES.forEach((lane, i) => {
    const x = i * laneW;
    c.fillStyle = i === 1 ? "#10171f" : "#0e141b";
    c.fillRect(x + 3, 0, laneW - 6, field);
    c.fillStyle = COLOURS.dim;
    c.globalAlpha = 0.18;
    c.font = `800 ${laneW * 0.55}px "Barlow Condensed", sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(lane, x + laneW / 2, field * 0.5);
    c.globalAlpha = 1;
  });

  // The fog: drifting bands that only the caller can see through.
  const fogBottom = y(VISIBLE_FROM);
  for (let n = 0; n < 9; n++) {
    const bx = ((n * 173 + clock * (14 + n * 3)) % (w + 360)) - 180;
    const by = (n * 97) % Math.max(1, fogBottom - 40);
    const g = c.createRadialGradient(bx, by, 0, bx, by, 170);
    g.addColorStop(0, "rgba(120,140,165,0.13)");
    g.addColorStop(1, "rgba(120,140,165,0)");
    c.fillStyle = g;
    c.fillRect(bx - 170, by - 170, 340, 340);
  }
  c.strokeStyle = COLOURS.line;
  c.fillStyle = COLOURS.dim;
  c.font = `700 ${Math.max(12, h * 0.022)}px "Barlow Condensed", sans-serif`;
  c.textAlign = "left";
  c.textBaseline = "top";
  (["FAR", "MID", "NEAR"] as const).forEach((label, i) => {
    c.setLineDash([4, 10]);
    c.beginPath();
    c.moveTo(0, y(i / 3));
    c.lineTo(w, y(i / 3));
    c.stroke();
    c.fillText(label, 10, y(i / 3) + 6);
  });
  c.setLineDash([]);

  for (const e of game.effects) drawEffect(c, e, game.time, laneW, field, y);
  for (const a of game.attackers) if (onBigScreen(game, a)) drawAttacker(c, a, LANES.indexOf(a.lane) * laneW + laneW / 2, y(a.at), Math.min(laneW, field) * 0.055, clock);

  const hurt = game.health <= 2;
  c.fillStyle = hurt ? "#2a1210" : "#151d12";
  c.fillRect(0, field, w, coreH);
  c.fillStyle = hurt ? COLOURS.foe : COLOURS.call;
  c.fillRect(0, field, w, 4);
  for (let i = 0; i < 5; i++) {
    c.fillStyle = i < game.health ? (hurt ? COLOURS.foe : COLOURS.call) : COLOURS.line;
    c.fillRect(w / 2 - 137 + i * 56, field + coreH / 2 - 8, 48, 18);
  }
}

function drawAttacker(c: CanvasRenderingContext2D, a: Attacker, x: number, y: number, r: number, clock: number) {
  const sides = a.kind === "tank" ? 6 : a.kind === "sneak" ? 4 : 3;
  const size = a.kind === "tank" ? r * 1.35 : r;
  const bob = Math.sin(clock * 8 + a.id) * size * 0.08;
  c.save();
  c.translate(x, y + bob);
  c.rotate(a.kind === "runner" ? Math.PI / 2 : 0);
  c.beginPath();
  for (let i = 0; i < sides; i++) {
    const t = (i / sides) * Math.PI * 2;
    c.lineTo(Math.cos(t) * size, Math.sin(t) * size);
  }
  c.closePath();
  c.fillStyle = COLOURS.foe;
  c.shadowColor = COLOURS.foe;
  c.shadowBlur = 18;
  c.fill();
  c.restore();
  if (a.health > 1) {
    c.fillStyle = COLOURS.ink;
    c.fillRect(x - size * 0.5, y - size * 1.5, size, 4);
  }
}

function drawEffect(c: CanvasRenderingContext2D, e: Effect, time: number, laneW: number, field: number, y: (at: number) => number) {
  const x = LANES.indexOf(e.lane) * laneW;
  if (e.ability === "wall") {
    c.fillStyle = COLOURS.wall;
    c.shadowColor = COLOURS.wall;
    c.shadowBlur = 22;
    c.fillRect(x + 10, y(WALL_AT) + 14, laneW - 20, 12);
    c.shadowBlur = 0;
  } else if (e.ability === "slow") {
    c.fillStyle = "rgba(90,209,255,0.14)";
    c.fillRect(x + 3, 0, laneW - 6, field);
  } else {
    const zone = e.zone === "far" ? 0 : e.zone === "mid" ? 1 : 2;
    const age = 1 - Math.max(0, e.until - time) / 0.6;
    const cy = y((zone + 0.5) / 3);
    c.strokeStyle = COLOURS.call;
    c.globalAlpha = 1 - age;
    c.lineWidth = 6;
    c.beginPath();
    c.arc(x + laneW / 2, cy, 20 + age * laneW * 0.45, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = "rgba(198,244,50,0.16)";
    c.fillRect(x + 3, y(zone / 3), laneW - 6, field / 3);
    c.globalAlpha = 1;
    c.lineWidth = 1;
  }
}
