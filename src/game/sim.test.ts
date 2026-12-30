import { describe, expect, it } from "vitest";
import { botMove } from "./bot.ts";
import { CORE_HEALTH, ROUND_SECONDS, WALL_AT, advance, callSpeed, intel, makePlan, newGame, onBigScreen, roles, step, use, zoneOf, type Game } from "./sim.ts";

const run = (game: Game, seconds: number, play = (g: Game) => g) => {
  for (let t = 0; t < seconds; t += 0.1) game = play(step(game, 0.1));
  return game;
};
const one = (at: number, extra: Partial<Game> = {}): Game => ({
  ...newGame(1, 2), plan: [], attackers: [{ id: 1, lane: "B", at, kind: "runner", health: 1, revealed: 0, born: 0 }], ...extra,
});

describe("a round", () => {
  it("gives the same attackers for the same seed, and more of them to a bigger team", () => {
    expect(makePlan(7, 2)).toEqual(makePlan(7, 2));
    expect(makePlan(7, 5).length).toBeGreaterThan(makePlan(7, 2).length);
  });

  it("is lost if nobody does anything, and ends within the minute", () => {
    const end = run(newGame(3, 3), ROUND_SECONDS + 1);
    expect(end.over).toBe(true);
    expect(end.health).toBe(0);
    expect(end.leaks).toBe(CORE_HEALTH);
  });

  it("keeps a wall solid when the clock is slow", () => {
    const late = advance(use(one(0.6), "p1", "wall", "B"), 2);
    expect(late.attackers[0].at).toBeCloseTo(WALL_AT, 5);
    expect(late.time).toBeCloseTo(2, 5);
  });

  it("can be held by a player who sees everything", () => {
    const end = run(newGame(3, 3), ROUND_SECONDS + 1, (g) => botMove(g));
    expect(end.health).toBeGreaterThan(0);
    expect(end.takedowns).toBeGreaterThan(10);
  });
});

describe("abilities", () => {
  it("pulse hits only the lane and zone that was called", () => {
    const game = one(0.5);
    expect(use(game, "p1", "pulse", "A", "mid").attackers).toHaveLength(1);
    expect(use(game, "p1", "pulse", "B", "far").attackers).toHaveLength(1);
    const hit = use(game, "p1", "pulse", "B", "mid");
    expect(hit.attackers).toHaveLength(0);
    expect(hit.score).toBe(100);
  });

  it("cannot be used again until it has recharged", () => {
    const first = use(one(0.5), "p1", "pulse", "A", "far");
    expect(use(first, "p1", "pulse", "B", "mid")).toBe(first);
    expect(use(run(first, 2.6), "p1", "pulse", "A", "far")).not.toBe(first);
  });

  it("wall holds attackers where it stands", () => {
    const walled = run(use(one(0.6), "p1", "wall", "B"), 2);
    expect(walled.attackers[0].at).toBeCloseTo(WALL_AT, 5);
  });

  it("slow also shows a hidden attacker on the big screen", () => {
    const game = one(0.2);
    expect(onBigScreen(game, game.attackers[0])).toBe(false);
    const slowed = use(game, "p1", "slow", "B");
    expect(onBigScreen(slowed, slowed.attackers[0])).toBe(true);
  });

  it("ignores a lane or zone that does not exist", () => {
    const game = one(0.5);
    expect(use(game, "p1", "pulse", "D" as never, "mid")).toBe(game);
  });
});

describe("the team", () => {
  it("has one caller who holds nothing, and everything is in someone's hands", () => {
    for (const size of [2, 3, 4, 5]) {
      const team = roles(["a", "b", "c", "d", "e"].slice(0, size), 0);
      expect(team.filter((r) => r.caller)).toHaveLength(1);
      expect(team.find((r) => r.caller)!.abilities).toEqual([]);
      expect(new Set(team.flatMap((r) => r.abilities))).toEqual(new Set(["pulse", "wall", "slow"]));
    }
  });

  it("passes the caller's job round", () => {
    expect([0, 1, 2].map((n) => roles(["a", "b", "c"], n).find((r) => r.caller)!.id)).toEqual(["a", "b", "c"]);
  });

  it("counts attackers by lane and zone for the caller", () => {
    expect(intel(one(0.9)).B.near.count).toBe(1);
    expect(intel(one(0.9)).A.near.count).toBe(0);
  });
});

it("reports how long attackers lived before the team took them down", () => {
  let game = newGame(1, 2);
  expect(callSpeed(game)).toBeNull();
  game = { ...game, plan: [{ at: 0, lane: "A", kind: "runner" }] };
  game = advance(game, 3);
  game = use(game, "p1", "pulse", "A", zoneOf(game.attackers[0].at));
  expect(callSpeed(game)).toBe(3);
});

it("still catches an attacker that has only just left the called zone", () => {
  const at = (where: number): Game => ({ ...newGame(1, 2), plan: [], attackers: [{ id: 1, lane: "A", at: where, kind: "runner", health: 1, revealed: 0, born: 0 }] });
  expect(use(at(0.37), "p1", "pulse", "A", "far").takedowns).toBe(1);
  expect(use(at(0.55), "p1", "pulse", "A", "far").takedowns).toBe(0);
  expect(use(at(0.3), "p1", "pulse", "A", "mid").takedowns).toBe(0);
});
