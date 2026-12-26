// node jobs/schedule-watch/test.mjs: (1) engine.mjs matches the page (rebuild and compare), (2) the rules say what the page says.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const before = fs.readFileSync(path.join(here, "engine.mjs"), "utf8");
execFileSync(process.execPath, [path.join(here, "build.mjs")], { stdio: "ignore" });
const after = fs.readFileSync(path.join(here, "engine.mjs"), "utf8");
if (before !== after) { console.error("engine.mjs was out of date with the page: rebuilt. Commit it."); process.exit(1); }
const { rate, decide, setZone } = await import("./engine.mjs");
setZone("America/New_York");
let fails = 0; const ok = (name, c, got) => { if (c) console.log("ok   " + name); else { fails++; console.log("FAIL " + name + (got !== undefined ? " → " + JSON.stringify(got) : "")); } };

// a 10 AM to noon event, local time, on a given day
const NOW = Date.parse("2026-03-05T20:00:00-05:00"); // Thursday evening
const day = (n, h = 10) => Date.parse(`2026-03-${String(5 + n).padStart(2, "0")}T${String(h).padStart(2, "0")}:00:00-05:00`);
const hours = (start, f) => { const H = []; for (let t = start - 3 * 3600e3; t <= start + 5 * 3600e3; t += 3600e3) H.push(Object.assign({ t, pop: 10, code: 1, gust: 8, temp: 70 }, f(t))); return H; };
const ev = (n, name = "Soccer practice") => ({ id: "e1", name, start: new Date(day(n)).toISOString(), end: new Date(day(n, 12)).toISOString() });

// 1) looking good
{ const e = ev(2), R = rate(e, hours(day(2), () => ({})), NOW);
  ok("looking good: level 0", R && R.lv === 0 && /^Looks good/.test(R.reason), R); }
// 2) storms appear: urgent, pushed at once with the page's words
{ const e = ev(2), n = {}, sent = [];
  decide(e, rate(e, hours(day(2), () => ({})), NOW), n, NOW, "changes", (t, b, tag) => sent.push({ t, b, tag }));
  ok("first look only remembers", sent.length === 0 && n.pop === 10, { sent, n });
  const R2 = rate(e, hours(day(2), (t) => (t >= day(2) && t < day(2, 12) ? { pop: 70, code: 95, gust: 30 } : {})), NOW + 3600e3);
  decide(e, R2, n, NOW + 3600e3, "changes", (t, b, tag) => sent.push({ t, b, tag }));
  ok("storms now in the forecast, at once (take action, with the other changes)", sent.length === 1 && sent[0].t === "⛔ Soccer practice: storms now in the forecast" && /^Saturday at 10 AM: storms now likely \(70%\), gusts to 30 mph\. Lightning is the main risk\. Also rain chance up, windier\.$/.test(sent[0].b) && sent[0].tag === "sw-e1", sent); }
// 3) good news: storms drop, after the 40-minute hold
{ const e = ev(2), n = {}, sent = []; const stormy = () => rate(e, hours(day(2), (t) => (t >= day(2) && t < day(2, 12) ? { pop: 70, code: 95 } : {})), NOW);
  decide(e, stormy(), n, NOW, "changes", () => {}); n.th = true; n.pop = 70; n.lv = 2;
  const dry = (at) => rate(e, hours(day(2), () => ({})), at);
  decide(e, dry(NOW + 3600e3), n, NOW + 3600e3, "changes", (t, b) => sent.push({ t, b }));
  ok("a change waits 40 minutes", sent.length === 0 && n.pend, { sent, pend: n.pend });
  decide(e, dry(NOW + 3600e3 + 41 * 60e3), n, NOW + 3600e3 + 41 * 60e3, "changes", (t, b) => sent.push({ t, b }));
  ok("good news: looking drier, storms dropped", sent.length === 1 && sent[0].t === "✅ Soccer practice: looking drier" && /^Saturday at 10 AM: rain chance down to 10% \(was 70%\)\. Looks good\. Also storms dropped from the forecast\.$/.test(sent[0].b), sent); }
// 4) colder
{ const e = ev(3, "Trip to the lake"), n = {}, sent = [];
  decide(e, rate(e, hours(day(3), () => ({ temp: 75 })), NOW), n, NOW, "changes", () => {});
  const cold = (at) => rate(e, hours(day(3), () => ({ temp: 58 })), at);
  decide(e, cold(NOW + 3600e3), n, NOW + 3600e3, "changes", (t, b) => sent.push({ t, b }));
  decide(e, cold(NOW + 3600e3 + 41 * 60e3), n, NOW + 3600e3 + 41 * 60e3, "changes", (t, b) => sent.push({ t, b }));
  ok("looking colder, bring layers", sent.length === 1 && sent[0].t === "🥶 Trip to the lake: looking colder" && /high now 58° \(was 75°\)\. Bring layers\./.test(sent[0].b), sent); }
// 5) the day-before check-in a person signed up for
{ const e = ev(1, "Birthday party"), n = {}, sent = [];
  decide(e, rate(e, hours(day(1), () => ({})), NOW), n, NOW, "all", (t, b) => sent.push({ t, b }));
  ok("first look marks the steps already passed, says nothing", sent.length === 0 && n.ms && n.ms[1] === 1, { sent, ms: n.ms });
  const e2 = ev(1, "Birthday party"), n2 = { pop: 10, lv: 0, hi: 70, lo: 70, th: false, gust: 8, src: "om", ms: { 16: 1, 10: 1, 7: 1, 4: 1 } };
  decide(e2, rate(e2, hours(day(1), () => ({})), NOW), n2, NOW, "all", (t, b) => sent.push({ t, b }));
  ok("tomorrow: looking good", sent.length === 1 && sent[0].t === "✅ Tomorrow: Birthday party" && /^Looking good: 70°\.? ?/.test(sent[0].b) && / Next update the day before\.|$/.test(sent[0].b), sent); }
// 6) off
{ const e = ev(2), n = {}, sent = []; decide(e, rate(e, hours(day(2), () => ({ pop: 90, code: 95 })), NOW), n, NOW, "off", (t) => sent.push(t)); ok("off says nothing", sent.length === 0, sent); }
console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
