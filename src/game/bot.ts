/** A simple player, for the attract loop on an idle screen and for tests. It sees everything. */
import { LANES, readyIn, use, zoneOf, type Game } from "./sim.ts";

export function botMove(game: Game, player = "bot"): Game {
  const front = [...game.attackers].sort((a, b) => b.at - a.at)[0];
  if (!front || front.at < 0.2) return game;
  if (front.at > 0.55 && front.at < 0.66 && readyIn(game, player, "wall") === 0) return use(game, player, "wall", front.lane);
  if (readyIn(game, player, "pulse") === 0) return use(game, player, "pulse", front.lane, zoneOf(front.at));
  const busiest = [...LANES].sort((a, b) => game.attackers.filter((x) => x.lane === b).length - game.attackers.filter((x) => x.lane === a).length)[0];
  if (readyIn(game, player, "slow") === 0 && game.attackers.filter((x) => x.lane === busiest).length > 1) return use(game, player, "slow", busiest);
  return game;
}
