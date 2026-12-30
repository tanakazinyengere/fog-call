import { advance, intel, newGame, use, readyIn, LANES, ZONES } from "../src/game/sim.ts";
/** How much network delay costs a team: the fake phones' choices, with delay added both ways. npm run lag */
function play(seed: number, delay: number) {
  let game = newGame(seed, 4), t = 0;
  const seen: { at: number; map: ReturnType<typeof intel> }[] = [], queue: { at: number; who: string; ability: any; lane: any; zone: any }[] = [], busy = new Set<string>();
  while (!game.over) {
    t += 0.1; game = advance(game, 0.1);
    seen.push({ at: t + delay + 0.45, map: intel(game) });
    while (seen.length > 1 && seen[1].at <= t) seen.shift();
    for (const q of queue.filter((q) => q.at <= t)) { game = use(game, q.who, q.ability, q.lane, q.zone); busy.delete(q.ability); queue.splice(queue.indexOf(q), 1); }
    if (seen[0].at > t) continue;
    const cells = LANES.flatMap((lane) => ZONES.map((zone, depth) => ({ lane, zone, depth, count: seen[0].map[lane][zone].count }))).filter((c) => c.count);
    const worst = cells.sort((a, b) => b.depth - a.depth || b.count - a.count)[0];
    if (!worst) continue;
    for (const [who, ability] of [["a", "pulse"], ["b", "wall"], ["c", "slow"]] as const) {
      if (readyIn(game, who, ability) > 0 || busy.has(ability) || (ability === "wall" && worst.zone !== "mid") || (ability === "slow" && worst.count < 2)) continue;
      busy.add(ability); queue.push({ at: t + 0.55 + delay, who, ability, lane: worst.lane, zone: worst.zone });
    }
  }
  return game;
}
for (const delay of [0, 0.15, 0.35, 0.6, 1]) {
  const runs = Array.from({ length: 40 }, (_, i) => play(i + 1, delay));
  const mean = (f: (g: (typeof runs)[0]) => number) => (runs.reduce((s, g) => s + f(g), 0) / runs.length).toFixed(1);
  console.log(`one-way delay ${delay}s: score ${mean((g) => g.score)}, takedowns ${mean((g) => g.takedowns)}, core held ${mean((g) => (g.health > 0 ? 100 : 0))}%`);
}
