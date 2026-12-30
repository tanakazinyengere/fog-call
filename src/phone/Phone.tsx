import { useEffect, useRef, useState } from "react";
import { NAME } from "../brand.ts";
import { LANES, ZONES, intel as countIntel, type Ability, type Lane, type Zone } from "../game/sim.ts";
import type { FromPhone, ToPhone } from "../net/protocol.ts";
import { connect, deviceKey } from "../net/socket.ts";

type Intel = ReturnType<typeof countIntel>;
type Hand = { name: Ability; ready: number; of: number }[];
const WHAT: Record<Ability, string> = { pulse: "Tap a lane and depth", wall: "Holds one lane", slow: "Slows and reveals a lane" };

export function Phone() {
  const room = (new URLSearchParams(location.search).get("room") ?? "").toUpperCase();
  const [code, setCode] = useState(room);
  const [name, setName] = useState(localStorage.getItem("name") ?? "");
  const [joined, setJoined] = useState(false);
  const [problem, setProblem] = useState("");
  const [screen, setScreen] = useState<ToPhone>({ t: "wait" });
  const send = useRef((_: FromPhone) => {});

  useEffect(() => {
    if (!joined) return;
    const link = connect({ room: code, role: "phone", key: deviceKey(localStorage, "seat"), name }, (m) => {
      if (m.type === "you") link.send({ t: "hello" });
      else if (typeof m.t === "string") setScreen(m as ToPhone);
    }, (open, reason) => setProblem(open ? "" : reason === "no screen" ? "That game is not on. Check the code on the big screen." : reason === "room full" ? "That team is full. Join the next round." : "Reconnecting…"));
    send.current = (data) => link.send(data);
    return () => link.close();
  }, [joined]);

  const use = (ability: Ability, lane: Lane, zone?: Zone) => {
    navigator.vibrate?.(25);
    send.current({ t: "use", ability, lane, zone });
  };

  if (!joined)
    return (
      <Shell>
        <form className="rise flex flex-1 flex-col justify-center gap-4" onSubmit={(e) => { e.preventDefault(); if (code.length === 4) { localStorage.setItem("name", name); setJoined(true); } }}>
          <h1 className="font-head text-6xl font-extrabold text-call">{NAME}</h1>
          <label className="block">Code on the big screen
            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 4))} autoCapitalize="characters" className="field font-head text-3xl tracking-[0.4em]" />
          </label>
          <label className="block">Your nickname
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={14} placeholder="Optional" className="field text-xl" />
          </label>
          <button className="btn btn-go" disabled={code.length !== 4}>Join</button>
          <p className="text-sm text-dim">No account, no email. The nickname stays in this room.</p>
        </form>
      </Shell>
    );

  return (
    <Shell note={problem}>
      {screen.t === "wait" && <Big title="Joining…" text="One moment." />}
      {screen.t === "lobby" && (
        <div className="rise flex flex-1 flex-col justify-center gap-4 text-center">
          <p className="text-dim">{screen.yourName} · {screen.players} in the team</p>
          <p className="font-head text-5xl font-extrabold">{screen.players === 1 ? "Solo run" : screen.nextCaller ? "You call" : "You hold"}</p>
          <p className="text-xl">{screen.players === 1 ? "Your map flickers. Remember what you saw." : screen.nextCaller ? "Only you will see the attackers. Shout where they are." : "You cannot see them. Listen, then tap."}</p>
          <button className="btn btn-go" onClick={() => send.current({ t: "start" })}>Start</button>
          <p className="text-sm text-dim">Friends can still scan in.</p>
        </div>
      )}
      {screen.t === "countdown" && <Big key={screen.n} title={String(screen.n)} text={screen.caller && !screen.abilities.length ? "You call. Talk fast." : `You have ${screen.abilities.join(" + ")}`} />}
      {screen.t === "caller" && (
        <div className="flex flex-1 flex-col gap-3">
          <Top health={screen.health} left={screen.left} />
          <p className="font-head text-2xl text-call">You see them. Shout it.</p>
          <Map intel={screen.intel} />
        </div>
      )}
      {screen.t === "holder" && (
        <div className="flex flex-1 flex-col gap-3">
          <Top health={screen.health} left={screen.left} />
          <Hands hand={screen.abilities} use={use} />
        </div>
      )}
      {screen.t === "solo" && (
        <div className="flex flex-1 flex-col gap-3">
          <Top health={screen.health} left={screen.left} />
          <p className={`text-center font-head text-2xl ${screen.intel ? "text-foe" : "text-dim"}`}>{screen.intel ? "Map lit. Remember it." : "Map dark."}</p>
          <Hands hand={screen.abilities} use={use} intel={screen.intel} />
        </div>
      )}
      {screen.t === "result" && (
        <div className="rise flex flex-1 flex-col justify-center gap-4 text-center">
          <p className="text-xl">{screen.held ? "Core held." : "Core lost."}</p>
          <p className="pop font-head text-7xl font-extrabold text-call">{screen.score}</p>
          {screen.best && <p className="font-head text-2xl text-wall">Top of today's board</p>}
          {screen.speed != null && <p className="text-dim">Call speed {screen.speed} s</p>}
          <button className="btn btn-go" onClick={() => send.current({ t: "start" })}>Play again</button>
        </div>
      )}
    </Shell>
  );
}

function Shell({ children, note }: { children: React.ReactNode; note?: string }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md select-none flex-col gap-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      {note && <p role="status" className="rounded-lg bg-foe/20 px-3 py-2 text-center">{note}</p>}
      {children}
    </main>
  );
}

const Big = ({ title, text }: { title: string; text: string }) => (
  <div className="pop flex flex-1 flex-col items-center justify-center gap-3 text-center">
    <p className="font-head text-8xl font-extrabold text-call">{title}</p>
    <p className="text-2xl">{text}</p>
  </div>
);

const Top = ({ health, left }: { health: number; left: number }) => (
  <div className="flex items-center justify-between">
    <div className="flex gap-1" aria-label={`${health} lives left`}>{[0, 1, 2, 3, 4].map((i) => <span key={i} className={`h-3 w-7 rounded ${i < health ? "bg-call" : "bg-line"}`} />)}</div>
    <p className="font-head text-3xl tabular-nums">{Math.ceil(left)}s</p>
  </div>
);

/** Same way round as the big screen: lanes left to right, attackers coming down. */
const Map = ({ intel }: { intel: Intel }) => (
  <div className="grid flex-1 grid-cols-3 grid-rows-[auto_repeat(3,1fr)] gap-2">
    {LANES.map((lane) => <p key={lane} className="text-center font-head text-3xl font-extrabold">{lane}</p>)}
    {ZONES.map((zone) => LANES.map((lane) => {
      const cell = intel[lane][zone];
      return (
        <div key={lane + zone} className={`grid place-content-center rounded-xl text-center transition-colors ${cell.count ? "bg-foe text-bg" : "bg-panel text-dim"}`}>
          <p className="font-head text-5xl font-extrabold leading-none">{cell.count || "·"}</p>
          <p className="text-xs uppercase">{cell.tanks ? `${cell.tanks} tank` : zone}</p>
        </div>
      );
    }))}
  </div>
);

function Hands({ hand, use, intel }: { hand: Hand; use: (a: Ability, lane: Lane, zone?: Zone) => void; intel?: Intel | null }) {
  return (
    <div className="flex flex-1 flex-col gap-3">
      {hand.map(({ name, ready, of }) => (
        <section key={name} className={`rise flex flex-col gap-1.5 ${name === "pulse" ? "flex-[3]" : "flex-1"}`}>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-head text-3xl font-extrabold uppercase">{name}</p>
            <p className="truncate text-sm text-dim">{ready > 0 ? `ready in ${ready.toFixed(0)}s` : WHAT[name]}</p>
          </div>
          <div className="h-1 overflow-hidden rounded bg-line"><div className="h-full bg-call transition-[width] duration-100" style={{ width: `${100 - (Math.min(ready, of) / of) * 100}%` }} /></div>
          <div className="grid flex-1 grid-cols-3 gap-2">
            {name === "pulse"
              ? ZONES.map((zone) => LANES.map((lane) => {
                  const seen = intel?.[lane][zone].count ?? 0;
                  return (
                    <button key={lane + zone} disabled={ready > 0} onPointerDown={() => use(name, lane, zone)} className={`key ${seen ? "key-lit" : ""}`}>
                      <b>{seen || lane}</b><span>{seen ? `${lane} ${zone}` : zone}</span>
                    </button>
                  );
                }))
              : LANES.map((lane) => <button key={lane} disabled={ready > 0} onPointerDown={() => use(name, lane)} className="key"><b>{lane}</b></button>)}
          </div>
        </section>
      ))}
    </div>
  );
}
