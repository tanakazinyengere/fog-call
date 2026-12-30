// Records the demo video: one real round in booth mode (big screen + two phones driven by this script),
// with the commentary in film-lines.json read by a synthetic voice. Run `npm run build` first.
const fs = require("fs");
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const WORK = path.join(ROOT, "film-out");
const OUT = path.join(WORK, "Fog Call demo.mp4");
const URL8 = "http://localhost:8791";
const LINES = require("./film-lines.json");

const font = (family, weight) => {
  const file = path.join(ROOT, "node_modules/@fontsource", family.toLowerCase().replace(/ /g, "-"), "files", `${family.toLowerCase().replace(/ /g, "-")}-latin-${weight}-normal.woff2`);
  return `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${fs.readFileSync(file).toString("base64")}) format('woff2')}`;
};

const stage = () => `<!doctype html><meta charset=utf-8><style>
${font("Barlow", 400)}${font("Barlow", 700)}${font("Barlow Condensed", 800)}
body{margin:0;width:1600px;height:900px;background:#0b0f14;color:#f2f5f7;font-family:Barlow,sans-serif;overflow:hidden}
#host{position:absolute;left:16px;top:16px;width:1280px;height:720px;border:0;transform:scale(.9);transform-origin:0 0;border-radius:14px}
.phone{position:absolute;top:16px;width:360px;height:740px;border:6px solid #263241;border-radius:30px;transform:scale(.55);transform-origin:0 0;background:#0b0f14}
#p1{left:1184px}#p2{left:1388px}
.tag{position:absolute;top:436px;width:204px;text-align:center;font-size:20px;font-weight:700}
#cap{position:absolute;left:16px;right:16px;bottom:20px;min-height:110px;display:grid;place-content:center;text-align:center;font-size:31px;line-height:1.3;padding:0 80px}
#card{position:absolute;left:0;right:0;top:0;bottom:150px;z-index:9;pointer-events:none;background:#0b0f14;display:grid;place-content:center;text-align:center;transition:opacity .5s}
#card h1{font-family:'Barlow Condensed';font-size:170px;margin:0;color:#c6f432;letter-spacing:2px;animation:up .7s both}#card p{font-size:38px;margin:8px 0 0;color:#8a97a8;animation:up .7s .25s both}
@keyframes up{from{opacity:0;transform:translateY(30px)}}
</style><iframe id=host></iframe><iframe id=p1 class=phone></iframe><iframe id=p2 class=phone></iframe>
<div class=tag style="left:1184px;color:#c6f432">Rudo's phone</div><div class=tag style="left:1388px">Tari's phone</div><div id=cap></div>
<div id=card><h1>FOG CALL</h1><p>Basically you shout where the bad guys are and hope your mate's listening.</p></div>`;

// Speak every line first, so each scene can stay up exactly as long as its sentence.
function speak() {
  const seconds = {};
  for (const [key, text] of Object.entries(LINES)) {
    const file = path.join(WORK, `${key}.mp3`);
    execFileSync("edge-tts", ["--voice", "en-ZA-LukeNeural", "--rate=+6%", "--text", text, "--write-media", file], { timeout: 90000 });
    seconds[key] = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString());
  }
  return seconds;
}

async function record(seconds) {
  const server = spawn(process.execPath, [path.join(ROOT, "node_modules/tsx/dist/cli.mjs"), path.join(ROOT, "server/lan.ts")], { cwd: ROOT, env: { ...process.env, PORT: "8791" }, stdio: "inherit" });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let browser;
  try {
    for (let i = 0; i < 60; i++) {
      if (await fetch(`${URL8}/lan`).then((r) => r.ok, () => false)) break;
      await wait(500);
    }
    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, recordVideo: { dir: path.join(WORK, "raw"), size: { width: 1600, height: 900 } } });
    const page = await context.newPage();
    const t0 = Date.now(), marks = [];
    const now = () => (Date.now() - t0) / 1000;
    let quietAt = 0; // when the voice will have finished what it has been given so far
    const say = async (key) => {
      const start = Math.max(now() + 0.3, quietAt);
      quietAt = start + seconds[key] + 0.35;
      marks.push({ key, start });
      await page.evaluate((text) => (document.getElementById("cap").textContent = text), LINES[key].replace("fog call dot pages dot dev", "fog-call.pages.dev"));
      console.log(key, now().toFixed(1));
    };
    const hush = () => wait(Math.max(0, quietAt - now()) * 1000);

    page.on("console", (m) => console.log("page:", m.text().slice(0, 200)));
    page.on("pageerror", (e) => console.log("page error:", e.message));
    fs.writeFileSync(path.join(ROOT, "dist", "stage.html"), stage()); // served by the booth itself, so the phones may load inside it
    await page.goto(`${URL8}/stage.html`);
    const src = (id, url) => page.evaluate(([i, u]) => (document.getElementById(i).src = u), [id, url]);
    const frame = async (id) => (await page.$(`#${id}`)).contentFrame();
    await src("host", `${URL8}/`);
    await wait(1500);
    await say("title");
    await hush();
    const room = await (await frame("host")).evaluate(() => sessionStorage.getItem("room"));
    await page.evaluate(() => (document.getElementById("card").style.opacity = "0"));
    await src("p1", `http://127.0.0.1:8791/play?room=${room}`);
    await src("p2", `http://[::1]:8791/play?room=${room}`);
    await say("idle");
    await wait((seconds.idle - 3) * 1000);
    const phones = [await frame("p1"), await frame("p2")];
    console.log("phones:", phones.map((f) => f.url()).join("  "));
    for (const [i, name] of ["Rudo", "Tari"].entries()) {
      await phones[i].locator("input").nth(1).fill(name);
      await phones[i].getByRole("button", { name: "Join" }).click();
      await wait(900);
    }
    for (const f of phones) console.log("phone shows:", (await f.locator("main").innerText()).replace(/\n+/g, " | "));
    await hush();
    await say("joined");
    await hush();
    await phones[0].getByRole("button", { name: "Start" }).click();
    await wait(3400);
    await say("round");
    const started = Date.now();
    const later = [[13, "fog"], [28, "powers"]];
    const lanes = ["A", "B", "C"];
    // Attackers only come out of the fog close to the core, so this team lets them: it calls a spot a moment
    // after something gets "near", which is when the people watching can see it too.
    const nearSince = [0, 0, 0];
    let nextSlow = 8;
    while (Date.now() - started < 75_000) {
      const secs = (Date.now() - started) / 1000;
      if (later.length && secs > later[0][0]) await say(later.shift()[1]);
      if (await phones[1].getByRole("button", { name: "Play again" }).count()) break;
      await wait(150);
      // What the caller can see: nine counts, row by row (far, mid, near) and lane by lane.
      const seen = await phones[0].evaluate(() => [...document.querySelectorAll("div.grid > div.grid")].map((d) => Number(d.firstElementChild.textContent) || 0));
      if (seen.length !== 9) continue;
      const tap = async (section, label) => {
        const button = phones[1].locator("section", { hasText: section }).locator("button:not([disabled])").filter({ hasText: label });
        if (!(await button.count())) return false;
        await button.first().click({ timeout: 500 }).catch(() => {});
        return true;
      };
      const perLane = lanes.map((_, l) => seen[l] + seen[3 + l] + seen[6 + l]);
      const busiest = perLane.indexOf(Math.max(...perLane));
      if (perLane[busiest] > 0 && (secs > nextSlow || perLane[busiest] > 2) && (await tap("slow", lanes[busiest]))) nextSlow = secs + 11;
      for (const l of [0, 1, 2]) nearSince[l] = seen[6 + l] ? nearSince[l] || secs : 0;
      const due = [0, 1, 2].filter((l) => nearSince[l] && secs - nearSince[l] > 0.9).sort((a, b) => nearSince[a] - nearSince[b]);
      if (!due.length) continue;
      const lane = due[0];
      if ((await tap("pulse", new RegExp(`${lanes[lane]}.*near`, "i"))) || (await tap("wall", lanes[lane]))) nearSince[lane] = 0;
    }
    console.log("round took", ((Date.now() - started) / 1000).toFixed(0), "s:", (await phones[1].locator("main").innerText()).replace(/\n+/g, " | "));
    await hush();
    await say("result");
    await hush();
    await src("host", `${URL8}/board`);
    await say("board");
    await hush();
    await page.evaluate(() => {
      const card = document.getElementById("card");
      card.querySelector("p").textContent = "fog-call.pages.dev";
      card.style.opacity = "1";
    });
    await say("end");
    await hush();
    await wait(1500);
    const video = page.video();
    await context.close();
    return { webm: await video.path(), marks };
  } finally {
    await browser?.close();
    server.kill();
  }
}

function mix({ webm, marks }) {
  const inputs = ["-i", webm], filters = [], names = [];
  marks.forEach(({ key, start }, i) => {
    inputs.push("-i", path.join(WORK, `${key}.mp3`));
    filters.push(`[${i + 1}:a]adelay=${Math.round(start * 1000)}:all=1[a${i}]`);
    names.push(`[a${i}]`);
  });
  filters.push(`${names.join("")}amix=inputs=${names.length}:normalize=0,loudnorm=I=-16:TP=-1.5[a]`, "[0:v]scale=1920:1080:flags=lanczos,fps=30[v]");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-filter_complex", filters.join(";"), "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", OUT], { stdio: "inherit" });
}

(async () => {
  fs.mkdirSync(WORK, { recursive: true });
  mix(await record(speak()));
  console.log("saved", OUT);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
