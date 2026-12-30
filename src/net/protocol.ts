/** Messages between the big screen and the phones. The screen is in charge of the game. */
import type { Ability, Game, Lane, Zone } from "../game/sim.ts";

export type ToPhone =
  | { t: "lobby"; players: number; yourName: string; nextCaller: boolean }
  | { t: "caller"; intel: ReturnType<typeof import("../game/sim.ts").intel>; health: number; left: number }
  | { t: "holder"; abilities: { name: Ability; ready: number; of: number }[]; health: number; left: number }
  | { t: "solo"; abilities: { name: Ability; ready: number; of: number }[]; intel: ReturnType<typeof import("../game/sim.ts").intel> | null; health: number; left: number }
  | { t: "countdown"; n: number; caller: boolean; abilities: Ability[] }
  | { t: "result"; score: number; best: boolean; held: boolean; speed: number | null }
  | { t: "wait" };

export type FromPhone = { t: "start" } | { t: "use"; ability: Ability; lane: Lane; zone?: Zone } | { t: "hello" };

export type Snapshot = Pick<Game, "time" | "health" | "score" | "streak" | "attackers" | "effects">;
