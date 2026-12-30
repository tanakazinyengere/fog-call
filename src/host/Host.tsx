import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { LINE, NAME } from "../brand.ts";
import { botMove } from "../game/bot.ts";
import { CORE_HEALTH, MAX_PLAYERS, ROUND_SECONDS, COOLDOWN, intel, multiplier, newGame, readyIn, roles, advance, use, callSpeed, type Game, type Role } from "../game/sim.ts";
import type { FromPhone, ToPhone } from "../net/protocol.ts";
import { connect, deviceKey } from "../net/socket.ts";
import { drawArena } from "./arena.ts";
import { boardCsv, load, record, save, teamName, type Booth, type Entry } from "./board.ts";
import { cue, unlock } from "./sound.ts";

type Phase = "idle" | "countdown" | "play" | "result";
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function roomCode() {
  const saved = sessionStorage.getItem("room");
  if (saved) return saved;
  const code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => LETTERS[b % LETTERS.length]).join("");
  sessionStorage.setItem("room", code);
  return code;
}

export function Host() {
  const [code] = useState(roomCode);
  const [joinUrl, setJoinUrl] = useState("");
  const [qr, setQr] = useState("");
  const [online, setOnline] = useState(false);
  const [booth, setBooth] = useState<Booth>(load);
  const [staff, setStaff] = useState(false);
  const [view, setView] = useState({ phase: "idle" as Phase, count: 3, players: [] as { id: string; name: string }[], team: "", result: null as Entry | null, score: 0, left: ROUND_SECONDS, streak: 0, feed: [] as string[] });
  const canvas = useRef<HTMLCanvasElement>(null);

  // Everything the game loop needs lives in one ref, so React only redraws the labels.
  const s = useRef({
    phase: "idle" as Phase, game: newGame(1, 3), demo: newGame(2, 3), players: new Map<string, string>(), team: [] as Role[], round: 0,
    until: 0, send: (_to: string, _data: ToPhone) => {}, feed: [] as string[], result: null as Entry | null, name: "", booth: load(), sentAt: 0, botAt: 0,
  });

  useEffect(() => {
    fetch("/lan").then((r) => (r.ok ? r.json() : null)).catch(() => null).then((lan) => {
      const url = `${lan?.origin ?? location.origin}/play?room=${code}`;
      setJoinUrl(url);
      QRCode.toDataURL(url, { margin: 1, width: 640, color: { dark: "#0b0f14", light: "#f2f5f7" } }).then(setQr);
    });
  }, [code]);

  useEffect(() => {
    const g = s.current;
    const names = () => [...g.players].map(([id, name]) => ({ id, name }));
    const nextCaller = (id: string) => roles([...g.players.keys()], g.round).some((r) => r.id === id && r.caller);
    const lobby = () => {
      for (const [id, name] of g.players) g.send(id, { t: "lobby", players: g.players.size, yourName: name, nextCaller: nextCaller(id) });
    };

    const start = () => {
      if ((g.phase !== "idle" && g.phase !== "result") || g.players.size === 0) return;
      unlock();
      g.team = roles([...g.players.keys()], g.round);
      g.name = teamName(Math.floor(Math.random() * 144));
      g.phase = "countdown";
      g.until = performance.now() + 3400;
      g.feed = [];
      cue("start");
    };

    const act = (id: string, m: Extract<FromPhone, { t: "use" }>) => {
      const role = g.team.find((r) => r.id === id);
      if (g.phase !== "play" || !role?.abilities.includes(m.ability)) return;
      const next = use(g.game, id, m.ability, m.lane, m.zone);
      if (next === g.game) return;
      const hits = next.effects.at(-1)!.hits;
      cue(next.takedowns > g.game.takedowns ? "takedown" : m.ability);
      g.feed = [`${g.players.get(id)}: ${m.ability} ${m.lane}${m.ability === "pulse" ? ` ${m.zone}` : ""}${m.ability === "pulse" ? (hits ? `, ${hits} hit` : ", nothing there") : ""}`, ...g.feed].slice(0, 6);
      g.game = next;
    };

    const link = connect({ room: code, role: "host", key: deviceKey(sessionStorage, "screen") }, (m) => {
      if (m.type === "join") {
        g.players.set(m.id, m.name);
        lobby();
      } else if (m.type === "leave") {
        g.players.delete(m.id);
        lobby();
      } else if (m.type === "msg") {
        const d = m.data as FromPhone;
        if (d.t === "start") start();
        else if (d.t === "use") act(m.id, d);
        else if (d.t === "hello") lobby();
      }
    }, setOnline);
    g.send = (to, data) => link.send({ to, data });

    // A phone hears from the screen when something it shows has changed, and once a second regardless.
    // Sending everything eight times a second backed up to ten seconds behind on a slow connection.
    const sent = new Map<string, { text: string; at: number }>();
    const phoneViews = (now: number) => {
      const game = g.game, left = Math.ceil(Math.max(0, ROUND_SECONDS - game.time)), seen = intel(game);
      for (const role of g.team) {
        const abilities = role.abilities.map((name) => ({ name, ready: Math.ceil(readyIn(game, role.id, name)), of: COOLDOWN[name] }));
        const view: ToPhone = g.team.length === 1 ? { t: "solo", abilities, intel: game.time % 5 < 1.8 ? seen : null, health: game.health, left }
          : role.caller ? { t: "caller", intel: seen, health: game.health, left } : { t: "holder", abilities, health: game.health, left };
        const text = JSON.stringify(view), last = sent.get(role.id);
        if (last?.text === text && now - last.at < 1000) continue;
        sent.set(role.id, { text, at: now });
        g.send(role.id, view);
      }
    };

    const finish = () => {
      const entry: Entry = { team: g.name, score: g.game.score, players: g.team.length, held: g.game.health > 0, speed: callSpeed(g.game) };
      const best = !g.booth.entries.length || entry.score > g.booth.entries[0].score;
      g.booth = record(g.booth, entry);
      save(g.booth);
      setBooth(g.booth);
      g.result = entry;
      g.phase = "result";
      g.round += 1;
      g.until = performance.now() + 12_000;
      cue("end");
      for (const role of g.team) g.send(role.id, { t: "result", score: entry.score, best, held: entry.held, speed: entry.speed ?? null });
    };

    let frame = 0, last = performance.now(), painted = 0;
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(2, (now - last) / 1000));
      last = now;
      let shown: Game = g.game;
      if (g.phase === "countdown") {
        const n = Math.ceil((g.until - now) / 1000);
        if (now - g.sentAt > 300) {
          g.sentAt = now;
          for (const role of g.team) g.send(role.id, { t: "countdown", n: Math.min(3, n), caller: role.caller, abilities: role.abilities });
        }
        if (now >= g.until) {
          g.game = newGame(Math.floor(Math.random() * 1e9), g.team.length);
          g.phase = "play";
        }
      } else if (g.phase === "play") {
        const before = g.game.health;
        g.game = advance(g.game, dt);
        shown = g.game;
        if (g.game.health < before) cue("leak");
        if (now - g.sentAt > 120) {
          g.sentAt = now;
          phoneViews(now);
        }
        if (g.game.over) finish();
      } else if (g.phase === "idle") {
        // Attract loop: the game plays itself so people walking past can see what it is.
        g.demo = advance(g.demo, dt);
        if (now - g.botAt > 550) {
          g.botAt = now;
          g.demo = botMove(g.demo);
        }
        if (g.demo.over) g.demo = newGame(Math.floor(now), 3);
        shown = g.demo;
      } else if (now >= g.until) {
        g.phase = "idle";
        lobby();
      }
      if (canvas.current) drawArena(canvas.current, shown, now / 1000);
      if (now - painted > 100) {
        painted = now;
        setView({ phase: g.phase, count: Math.max(1, Math.min(3, Math.ceil((g.until - now) / 1000))), players: names(), team: g.name, result: g.result,
          score: shown.score, left: Math.ceil(Math.max(0, ROUND_SECONDS - shown.time)), streak: shown.streak, feed: g.feed });
      }
    };
    const draw = (now: number) => {
      tick(now);
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    // A tab nobody is looking at gets no animation frames. A worker's clock takes over, so the round never freezes.
    const clockUrl = URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 50)"], { type: "text/javascript" }));
    const clock = new Worker(clockUrl);
    clock.onmessage = () => {
      if (performance.now() - last > 150) tick(performance.now());
    };

    const keys = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === "Space") {
        e.preventDefault();
        start();
      }
      if (e.key.toLowerCase() === "s") setStaff((v) => !v);
    };
    addEventListener("keydown", keys);
    addEventListener("pointerdown", unlock);
    return () => {
      cancelAnimationFrame(frame);
      clock.terminate();
      URL.revokeObjectURL(clockUrl);
      removeEventListener("keydown", keys);
      removeEventListener("pointerdown", unlock);
      link.close();
    };
  }, [code]);

  const change = (next: Booth) => {
    s.current.booth = next;
    save(next);
    setBooth(next);
  };
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([boardCsv(booth.entries)], { type: "text/csv" }));
    a.download = "fog-call-board.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const playing = view.phase === "play" || view.phase === "countdown";
  const caller = roles(view.players.map((p) => p.id), s.current.round).find((r) => r.caller)?.id;

  return (
    <main className="grid min-h-dvh grid-cols-1 gap-4 p-4 lg:h-dvh lg:grid-cols-[minmax(260px,1fr)_minmax(0,1.6fr)_minmax(260px,1fr)] lg:overflow-hidden">
      <aside className="rise flex min-h-0 flex-col gap-4">
        <header>
          <h1 className="font-head text-6xl font-extrabold leading-none text-call xl:text-7xl">{NAME}</h1>
          <p className="mt-2 text-xl text-dim">{LINE}</p>
        </header>
        {playing ? (
          <section className="panel flex-1 overflow-hidden">
            <p className="font-head text-2xl">{view.team}</p>
            <ul className="mt-3 space-y-2 text-lg">
              {view.feed.map((line, i) => <li key={`${line}-${view.feed.length - i}`} className="rise truncate" style={{ opacity: 1 - i * 0.14 }}>{line}</li>)}
              {!view.feed.length && <li className="text-dim">Caller, say what you see.</li>}
            </ul>
          </section>
        ) : (
          <section className="panel flex flex-1 flex-col items-center justify-center text-center">
            {qr && <img src={qr} alt="QR code to join with your phone" className="breathe w-full max-w-[280px] rounded-2xl" />}
            <p className="mt-3 font-head text-3xl">Scan to play</p>
            <p className="text-dim">Room <b className="text-ink">{code}</b> · 1 to {MAX_PLAYERS} players · {ROUND_SECONDS} seconds</p>
            <p className="mt-1 break-all text-sm text-dim">{joinUrl.replace(/^https?:\/\//, "")}</p>
            {!online && <p className="mt-2 text-foe">Reconnecting…</p>}
          </section>
        )}
      </aside>

      <section className="panel relative min-h-[60dvh] overflow-hidden !p-0 lg:min-h-0">
        <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-label="The arena: three lanes leading to your core" />
        {view.phase === "idle" && <span className="absolute right-3 top-3 rounded-full bg-bg/80 px-3 py-1 text-sm text-dim">Demo playing itself</span>}
        {view.phase === "idle" && (
          <ol aria-label="How to play" className="absolute inset-x-3 grid gap-2 sm:grid-cols-3" style={{ bottom: "calc(max(46px, 9%) + 12px)" }}>
            {["Scan the code with your phone", "One of you sees the map, the rest hold the abilities", "Talk. Call the lane, hit it, keep the core"].map((step, i) => (
              <li key={step} className="rise flex items-center gap-2 rounded-xl border border-line bg-bg/90 p-2 text-sm leading-tight" style={{ animationDelay: `${i * 120}ms` }}>
                <b className="font-head text-3xl text-call">{i + 1}</b>{step}
              </li>
            ))}
          </ol>
        )}
        {view.phase === "countdown" && <div key={view.count} className="pop absolute inset-0 grid place-items-center font-head text-[24vh] font-extrabold text-call">{view.count}</div>}
        {view.phase === "result" && view.result && (
          <div className="rise absolute inset-0 grid place-content-center gap-2 bg-bg/90 p-6 text-center">
            <p className="font-head text-4xl">{view.result.team}</p>
            <p className="pop font-head text-[14vh] font-extrabold leading-none text-call">{view.result.score}</p>
            <p className="text-2xl">{view.result.held ? "Core held." : "Core lost."} Place {booth.entries.findIndex((e) => e.team === view.result!.team && e.score === view.result!.score) + 1 || "—"} today.</p>
            <p className="text-dim">{view.result.score > booth.target ? "You beat the booth score." : `${booth.target - view.result.score} short of the booth score.`}</p>
            {view.result.speed != null && <p className="text-2xl">Call speed <b className="text-wall">{view.result.speed} s</b> from spotted to down.</p>}
          </div>
        )}
      </section>

      <aside className="rise flex min-h-0 flex-col gap-4">
        <section className="panel">
          <div className="flex items-end justify-between">
            <p className="font-head text-6xl font-extrabold tabular-nums">{view.score}</p>
            <p className="font-head text-5xl tabular-nums text-dim">{view.left}s</p>
          </div>
          <p className="text-dim">{playing && multiplier(view.streak) > 1 ? <b className="text-call">Streak ×{multiplier(view.streak)}</b> : `Core has ${CORE_HEALTH} lives`}</p>
        </section>
        {view.players.length > 0 && !playing && (
          <section className="panel">
            <p className="font-head text-2xl">Ready to start: press Start on a phone, or Space</p>
            <ul className="mt-2 space-y-1 text-lg">
              {view.players.map((p) => <li key={p.id} className="rise flex justify-between gap-2"><span className="truncate">{p.name}</span><span className={p.id === caller ? "text-call" : "text-dim"}>{p.id === caller ? "caller next" : "abilities"}</span></li>)}
            </ul>
          </section>
        )}
        <section className="panel min-h-0 flex-1 overflow-auto">
          <div className="flex justify-between gap-2"><p className="font-head text-2xl">Today</p><p className="text-dim">Beat <b className="text-wall">{booth.target}</b></p></div>
          <ol className="mt-2 space-y-1">
            {booth.entries.slice(0, 8).map((e, i) => (
              <li key={`${e.team}-${e.score}-${i}`} className="rise grid grid-cols-[2rem_1fr_auto] items-center gap-2 rounded-lg px-2 py-1 odd:bg-white/5" style={{ animationDelay: `${i * 60}ms` }}>
                <span className={i < 3 ? "font-head text-2xl text-wall" : "font-head text-2xl text-dim"}>{i + 1}</span>
                <span className="truncate">{e.team} <span className="text-sm text-dim">· {e.players}p</span></span>
                <span className="font-head text-2xl tabular-nums">{e.score}</span>
              </li>
            ))}
            {!booth.entries.length && <li className="text-dim">No teams yet. Be first.</li>}
          </ol>
        </section>
        {staff && (
          <section className="panel rise text-sm">
            <p className="font-head text-xl">Staff</p>
            <p className="text-dim">{booth.rounds} rounds, {booth.players} seats played.</p>
            <label className="mt-2 flex items-center gap-2">Score to beat
              <input type="number" value={booth.target} onChange={(e) => change({ ...booth, target: Number(e.target.value) || 0 })} className="w-24 rounded bg-bg px-2 py-1" />
            </label>
            <button className="btn mt-2" onClick={() => change({ entries: [], target: booth.target, rounds: 0, players: 0 })}>Clear today's board</button>
            <button className="btn mt-2 ml-2" onClick={download} disabled={!booth.entries.length}>Download today's board</button>
            <a className="btn mt-2 ml-2 inline-block" href="/board" target="_blank">Board for a second screen</a>
          </section>
        )}
      </aside>
    </main>
  );
}
