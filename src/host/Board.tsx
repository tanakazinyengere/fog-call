import { useEffect, useState } from "react";
import { NAME } from "../brand.ts";
import { KEY, load } from "./board.ts";

/** The leaderboard alone, for a second monitor on the booth laptop. It follows the game screen with no network. */
export function Board() {
  const [booth, setBooth] = useState(load);
  useEffect(() => {
    const changed = (e: StorageEvent) => (e.key === KEY || e.key === null) && setBooth(load());
    addEventListener("storage", changed);
    return () => removeEventListener("storage", changed);
  }, []);
  return (
    <main className="flex h-dvh flex-col gap-[2vh] overflow-hidden p-[3vh]">
      <header className="rise flex flex-wrap items-end justify-between gap-2">
        <h1 className="font-head text-[8vh] font-extrabold leading-none text-call">{NAME}</h1>
        <p className="font-head text-[4vh] text-dim">Today's teams · beat <b className="text-wall">{booth.target}</b></p>
      </header>
      <ol className="grid min-h-0 flex-1 grid-rows-8 gap-[1vh]">
        {booth.entries.slice(0, 8).map((e, i) => (
          <li key={`${e.team}-${e.score}-${i}`} className="rise panel grid min-h-0 grid-cols-[3ch_minmax(0,1fr)_auto] items-center gap-3 !py-0 font-head text-[4.5vh]" style={{ animationDelay: `${i * 80}ms` }}>
            <b className={i < 3 ? "text-wall" : "text-dim"}>{i + 1}</b>
            <span className="truncate">{e.team} <span className="text-[2.6vh] text-dim">{e.players}p{e.speed != null && ` · ${e.speed} s call speed`}{e.held && " · core held"}</span></span>
            <b className="tabular-nums">{e.score}</b>
          </li>
        ))}
        {!booth.entries.length && <li className="panel grid place-content-center font-head text-[5vh] text-dim">No teams yet. Be first.</li>}
      </ol>
    </main>
  );
}
