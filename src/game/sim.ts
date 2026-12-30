/** The whole game as plain data and functions. No clock, DOM or network in here, so it can be tested. */

export const LANES = ["A", "B", "C"] as const;
export const ZONES = ["far", "mid", "near"] as const;
export type Lane = (typeof LANES)[number];
export type Zone = (typeof ZONES)[number];
export type Ability = "pulse" | "wall" | "slow";

export const ROUND_SECONDS = 60;
export const CORE_HEALTH = 5;
export const MAX_PLAYERS = 5;
export const COOLDOWN: Record<Ability, number> = { pulse: 2.5, wall: 8, slow: 7 };
/** An attacker is drawn on the big screen only once it is this close to the core. */
export const VISIBLE_FROM = 0.72;
export const WALL_AT = 0.66;
const WALL_SECONDS = 3.5;
/** A call takes a moment to say and a tap a moment to arrive, so a pulse still catches what has only just moved on. */
export const GRACE_SECONDS = 1;
const SLOW_SECONDS = 5;
const REVEAL_SECONDS = 1.6;

export type Kind = "runner" | "tank" | "sneak";
const SPEED: Record<Kind, number> = { runner: 0.085, tank: 0.055, sneak: 0.12 };
const HEALTH: Record<Kind, number> = { runner: 1, tank: 2, sneak: 1 };

export interface Attacker { id: number; lane: Lane; at: number; kind: Kind; health: number; revealed: number; born: number }
export interface Effect { ability: Ability; lane: Lane; zone?: Zone; until: number; hits: number; by: string }
export interface Game {
  time: number;
  health: number;
  score: number;
  streak: number;
  takedowns: number;
  /** Seconds between appearing and going down, added up over every takedown. */
  reaction: number;
  leaks: number;
  attackers: Attacker[];
  effects: Effect[];
  ready: Record<string, number>; // "player:ability" -> time it can be used again
  plan: { at: number; lane: Lane; kind: Kind }[];
  nextId: number;
  over: boolean;
}

/** Small seeded generator, so a round can be replayed and a test gets the same attackers every time. */
export function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Attackers arrive faster as the minute goes on. Bigger teams get more of them. */
export function makePlan(seed: number, players: number): Game["plan"] {
  const next = random(seed);
  const plan: Game["plan"] = [];
  const crowd = 1 + Math.max(0, players - 2) * 0.12;
  for (let at = 2; at < ROUND_SECONDS - 6; ) {
    const progress = at / ROUND_SECONDS;
    const lane = LANES[Math.floor(next() * LANES.length)];
    const roll = next();
    const kind: Kind = progress > 0.3 && roll < 0.2 ? "tank" : progress > 0.5 && roll > 0.82 ? "sneak" : "runner";
    plan.push({ at, lane, kind });
    at += (3.2 - 2 * progress + next() * 0.8) / crowd;
  }
  return plan;
}

export function newGame(seed: number, players: number): Game {
  return { time: 0, health: CORE_HEALTH, score: 0, streak: 0, takedowns: 0, reaction: 0, leaks: 0, attackers: [], effects: [], ready: {}, plan: makePlan(seed, players), nextId: 1, over: false };
}

export const zoneOf = (at: number): Zone => (at < 1 / 3 ? "far" : at < 2 / 3 ? "mid" : "near");
export const multiplier = (streak: number) => (streak >= 10 ? 2 : streak >= 5 ? 1.5 : 1);

/** Moves the round on by `dt` seconds. Returns a new game; the old one is left alone. */
export function step(game: Game, dt: number): Game {
  if (game.over) return game;
  const time = game.time + dt;
  const effects = game.effects.filter((e) => e.until > time);
  const attackers = game.attackers.map((a) => ({ ...a }));
  let { nextId, health, streak, leaks, score } = game;
  const plan = [...game.plan];
  while (plan.length && plan[0].at <= time) {
    const p = plan.shift()!;
    attackers.push({ id: nextId++, lane: p.lane, kind: p.kind, at: 0, health: HEALTH[p.kind], revealed: 0, born: p.at });
  }
  const alive: Attacker[] = [];
  for (const a of attackers) {
    const slowed = effects.some((e) => e.ability === "slow" && e.lane === a.lane);
    const walled = effects.some((e) => e.ability === "wall" && e.lane === a.lane);
    let at = a.at + SPEED[a.kind] * dt * (slowed ? 0.45 : 1);
    if (walled && a.at <= WALL_AT && at > WALL_AT) at = WALL_AT;
    if (at >= 1) {
      health -= 1;
      leaks += 1;
      streak = 0;
    } else alive.push({ ...a, at });
  }
  health = Math.max(0, health);
  const over = health === 0 || time >= ROUND_SECONDS;
  if (over) score += health * 250;
  return { ...game, time, effects, attackers: alive, plan, nextId, health, streak, leaks, score, over };
}

/** Moves the round on by any amount of time in small steps, so a slow clock cannot skip past a wall. */
export function advance(game: Game, seconds: number): Game {
  for (let left = seconds; left > 1e-9 && !game.over; left -= 0.1) game = step(game, Math.min(0.1, left));
  return game;
}

export const readyIn = (game: Game, player: string, ability: Ability) => Math.max(0, (game.ready[`${player}:${ability}`] ?? 0) - game.time);

/** A player uses an ability. Ignored (same game back) if it is still recharging or the round has ended. */
export function use(game: Game, player: string, ability: Ability, lane: Lane, zone: Zone = "mid"): Game {
  if (game.over || readyIn(game, player, ability) > 0) return game;
  if (!LANES.includes(lane) || !ZONES.includes(zone)) return game;
  const ready = { ...game.ready, [`${player}:${ability}`]: game.time + COOLDOWN[ability] };
  let { score, streak, takedowns, reaction } = game;
  let hits = 0;
  let attackers = game.attackers;
  if (ability === "pulse") {
    attackers = [];
    for (const a of game.attackers) {
      const justLeft = zoneOf(Math.max(0, a.at - SPEED[a.kind] * GRACE_SECONDS));
      if (a.lane !== lane || (zoneOf(a.at) !== zone && justLeft !== zone)) {
        attackers.push(a);
        continue;
      }
      hits += 1;
      if (a.health > 1) attackers.push({ ...a, health: a.health - 1, revealed: game.time + REVEAL_SECONDS });
      else {
        takedowns += 1;
        reaction += game.time - a.born;
        streak += 1;
        score += Math.round(100 * multiplier(streak));
      }
    }
  } else if (ability === "slow") {
    attackers = game.attackers.map((a) => (a.lane === lane ? { ...a, revealed: game.time + SLOW_SECONDS } : a));
    hits = game.attackers.filter((a) => a.lane === lane).length;
  }
  const seconds = ability === "wall" ? WALL_SECONDS : ability === "slow" ? SLOW_SECONDS : 0.6;
  const effect: Effect = { ability, lane, zone: ability === "pulse" ? zone : undefined, until: game.time + seconds, hits, by: player };
  return { ...game, ready, attackers, score, streak, takedowns, reaction, effects: [...game.effects, effect] };
}

/** The gamer skill on show: how long a threat lives once it exists, which is how fast the team calls and hits. */
export const callSpeed = (game: Game) => (game.takedowns ? Math.round((game.reaction / game.takedowns) * 10) / 10 : null);

export const onBigScreen = (game: Game, a: Attacker) => a.at >= VISIBLE_FROM || a.revealed > game.time;

/** What the caller sees: how many attackers are in each part of each lane. */
export function intel(game: Game): Record<Lane, Record<Zone, { count: number; tanks: number }>> {
  const empty = () => ({ far: { count: 0, tanks: 0 }, mid: { count: 0, tanks: 0 }, near: { count: 0, tanks: 0 } });
  const out = { A: empty(), B: empty(), C: empty() };
  for (const a of game.attackers) {
    const cell = out[a.lane][zoneOf(a.at)];
    cell.count += 1;
    if (a.kind === "tank") cell.tanks += 1;
  }
  return out;
}

export interface Role { id: string; caller: boolean; abilities: Ability[] }

/** One caller, everyone else holds abilities. Alone, one person does both. The caller changes each round. */
export function roles(players: string[], round: number): Role[] {
  const team = players.slice(0, MAX_PLAYERS);
  if (team.length === 0) return [];
  if (team.length === 1) return [{ id: team[0], caller: true, abilities: ["pulse", "wall", "slow"] }];
  const caller = team[round % team.length];
  const holders = team.filter((id) => id !== caller);
  const split: Ability[][][] = [[["pulse", "wall", "slow"]], [["pulse"], ["wall", "slow"]], [["pulse"], ["wall"], ["slow"]], [["pulse"], ["wall"], ["slow"], ["pulse"]]];
  const hands = split[holders.length - 1];
  return [{ id: caller, caller: true, abilities: [] }, ...holders.map((id, i) => ({ id, caller: false, abilities: hands[i] }))];
}
