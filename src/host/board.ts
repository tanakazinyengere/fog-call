/** The day's leaderboard, kept on the booth laptop. Team names are made up, so nothing personal is stored. */
export interface Entry { team: string; score: number; players: number; held: boolean }
export interface Booth { entries: Entry[]; target: number; rounds: number; players: number }

const KEY = "booth";
const FIRST = ["Amber", "Cobalt", "Quiet", "Loud", "Neon", "Iron", "Paper", "Solar", "Frost", "Lucky", "Rapid", "Velvet"];
const SECOND = ["Falcons", "Otters", "Comets", "Lanterns", "Foxes", "Anchors", "Sparrows", "Pilots", "Wolves", "Kettles", "Herons", "Mantis"];

export const teamName = (seed: number) => `${FIRST[seed % FIRST.length]} ${SECOND[Math.floor(seed / FIRST.length) % SECOND.length]}`;

export function load(): Booth {
  try {
    return { entries: [], target: 2500, rounds: 0, players: 0, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { entries: [], target: 2500, rounds: 0, players: 0 };
  }
}
export const save = (booth: Booth) => localStorage.setItem(KEY, JSON.stringify(booth));

export function record(booth: Booth, entry: Entry): Booth {
  const entries = [...booth.entries, entry].sort((a, b) => b.score - a.score).slice(0, 20);
  return { ...booth, entries, rounds: booth.rounds + 1, players: booth.players + entry.players };
}
