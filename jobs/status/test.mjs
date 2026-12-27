// node jobs/status/test.mjs: (1) engine.mjs matches the page (rebuild and compare), (2) the card says what the page says,
// (3) the one-push rule: once per story, rises push, wiggles don't, official events once, lightning once a minute, ALL CLEAR once.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const before = fs.readFileSync(path.join(here, "engine.mjs"), "utf8");
execFileSync(process.execPath, [path.join(here, "build.mjs")], { stdio: "ignore" });
const after = fs.readFileSync(path.join(here, "engine.mjs"), "utf8");
if (before !== after) { console.error("engine.mjs was out of date with the page: rebuilt. Commit it."); process.exit(1); }
const { status, dayCalls, whatsNext, alertStories, lightning, setZone } = await import("./engine.mjs");
const { stories, decide, material } = await import("./push.mjs");
setZone("America/New_York");
let fails = 0; const ok = (name, c, got) => { if (c) console.log("ok   " + name); else { fails++; console.log("FAIL " + name + (got !== undefined ? " → " + JSON.stringify(got).slice(0, 400) : "")); } };

// ---- a place, a Thursday afternoon, a week of forecast ----
const place = { name: "Greenville", la: 34.85, lo: -82.39, tz: "America/New_York" };
const NOW = Date.parse("2026-03-05T15:00:00-05:00");
const H = (f) => { const out = []; for (let i = 0; i < 48; i++) { const t = NOW + i * 3600e3; out.push(Object.assign({ t, temp: 70, feel: 70, pop: 10, thunder: 0, short: "Partly Cloudy", gust: 20, vis: 10 }, (f && f(i, t)) || {})); } return out; };
const D0 = Date.parse("2026-03-05T06:00:00-05:00");
const day = (n, o) => Object.assign({ date: new Date(D0 + n * 864e5).toISOString(), d: ["THU", "FRI", "SAT", "SUN", "MON", "TUE", "WED", "THU"][n], hi: 72, lo: 50, pp: 10, ppN: 10, thunder: 0, snowP: 0, iceP: 0, gust: 20, short: "Partly Cloudy" }, o);
const quietDays = () => [0, 1, 2, 3, 4, 5, 6].map((n) => day(n));
const poly = { type: "Polygon", coordinates: [[[-82.6, 34.7], [-82.2, 34.7], [-82.2, 35.0], [-82.6, 35.0], [-82.6, 34.7]]] };
const far = { type: "Polygon", coordinates: [[[-81.3, 33.9], [-81.0, 33.9], [-81.0, 34.1], [-81.3, 34.1], [-81.3, 33.9]]] };
const alert = (event, g, vt, o) => ({ id: "urn:" + event + (vt || ""), geometry: g, properties: Object.assign({ event, status: "Actual", messageType: "Alert", headline: event, description: "* WHAT...Winds 25 to 35 mph with gusts up to 50 mph expected.\n\n* WHERE...Greenville County.", onset: new Date(NOW - 3600e3).toISOString(), effective: new Date(NOW - 3600e3).toISOString(), ends: new Date(NOW + 165 * 60e3).toISOString(), expires: new Date(NOW + 165 * 60e3).toISOString(), sent: new Date(NOW - 3600e3).toISOString(), parameters: vt ? { VTEC: ["/O.NEW.KGSP." + vt + ".260305T2000Z-260305T2345Z/"] } : {} }, o || {}) });
const run = (data, L, at, opts) => { const sent = []; const S = stories(place, data, at); const r = decide(S, L, at, (t, b, tag, target) => sent.push({ t, b, tag, target }), Object.assign({ place }, opts || {})); return { S, r, sent }; };

// ---- (2) the card, in the page's words, in the place's zone (this process may run in UTC) ----
{ const S = status(place, { hours: H(), days: quietDays(), alerts: [alert("Tornado Warning", poly, "TO.W.0012")] }, NOW);
  ok("card: tornado warning is TAKE ACTION with the page's sentence", S.key === "action" && S.why === "Tornado Warning until 5:45 PM. Take shelter now in an interior room on the lowest floor.", S); }
{ const S = status(place, { hours: H(), days: quietDays(), alerts: [alert("Wind Advisory", poly, "WI.Y.0012")] }, NOW);
  ok("card: an advisory is HEADS UP", S.key === "headsup" && S.why === "Wind Advisory until 5:45 PM.", S.why); }
{ const S = status(place, { hours: H(), days: quietDays(), alerts: [alert("Severe Thunderstorm Warning", far, "SV.W.0031")] }, NOW);
  ok("card: a warning 80 miles away leaves the card clear and names the distance", S.key === "clear" && /^Nearest warning 8\d miles away\. Nothing here\.$/.test(S.why), S.why); }
{ const S = status(place, { hours: H((i) => (i < 2 ? { pop: 70, short: "Rain Likely" } : {})), days: quietDays(), alerts: [] }, NOW);
  ok("card: rain in the next 3 hours is HEADS UP", S.key === "headsup" && S.why === "Rain now or starting soon." && S.cause === "soon", S); }
{ const S = status(place, { hours: H(), days: quietDays(), alerts: [], radar: { d: 18, dir: "W", kind: "storms", heavy: true } }, NOW);
  ok("card: storms on radar inside 30 miles", S.key === "headsup" && S.why === "Storms within 30 miles: 18 miles to your W, closing in. Have the plan ready.", S.why); }
{ const S = status(place, { hours: H(), days: quietDays(), alerts: [], strikes: [{ lat: 34.90, lon: -82.39, t: NOW - 5 * 60e3 }] }, NOW);
  ok("card: a strike 3 miles out starts the clock", S.key === "action" && S.cause === "lightning" && S.why === "Lightning 3 mi N at 2:55 PM. Get crews and events under cover." && S.ltg.remaining === 25 * 60e3, S.why); }
{ const S = status(place, { hours: H(), days: quietDays(), alerts: [], obs: { wbgt: 88 } }, NOW);
  ok("card: heat stress 88 is HEADS UP with the page's sentence", S.key === "headsup" && S.why === "Heat stress: WBGT 88°. Extra water and rest breaks for anyone working outside.", S.why); }
{ const S = status(place, { hours: H(), days: quietDays(), alerts: [], rain30: { cls: "wet", txt: "Rain 12 miles southwest, headed your way at 25 mph.", d: 12, move: { toward: true, sp: 25 } } }, NOW);
  ok("card: rain within 30 miles headed in is HEADS UP with the rain line", S.key === "headsup" && S.cause === "rain" && /^Rain 12 miles southwest/.test(S.why), S.why); }
{ const days = quietDays(); days[1] = day(1, { pp: 70, thunder: 40, storm: true, short: "Showers And Thunderstorms Likely", gust: 35, rr: [20, 60, 120] }); days[3] = day(3, { pp: 50 }); days[5] = day(5, { lo: 24 });
  const C = dayCalls(place, { hours: H(), days }, NOW);
  ok("days: storms 70% with gusts is TAKE ACTION, rain 50% HEADS UP, a hard freeze HEADS UP, quiet days clear", C[1].lvl === 2 && C[1].why === "Storms 70% · Gusts 35" && C[3].lvl === 1 && C[3].why === "Rain 50%" && C[5].lvl === 1 && C[5].why === "Hard freeze 24°" && C[0].lvl === 0 && C[2].lvl === 0, C.map((c) => [c.d, c.lvl, c.why]));
  const N = whatsNext(place, { hours: H((i, t) => (i >= 20 && i < 26 ? { pop: 70, thunder: 40, short: "Showers And Thunderstorms Likely" } : {})), days }, NOW);
  ok("what's next: the page's headline for storms tomorrow", N.level === "headsup" && N.h === "Storms tomorrow morning, more rain Sunday" && N.p === "Tomorrow: 70% chance. Lightning is the main concern.", N); }
{ const S = alertStories(place, { alerts: [alert("Special Weather Statement", poly, null, { description: "...Patchy black ice possible on bridges and overpasses through 9 AM...\n\n* WHAT...Patchy black ice on bridges and overpasses." })] }, NOW);
  ok("statement: HEADS UP, keyed by its first line, with the WHAT line", S.length === 1 && S[0].lvl === 1 && S[0].key === "official:sws:patchy black ice" && S[0].title === "Special Weather Statement until 5:45 PM today" && S[0].body === "Patchy black ice on bridges and overpasses. Tap for the briefing.", S); }

// ---- (3) the one-push rule ----
// a) rain Sunday seen on three checks pushes once; a wiggle to 55% says nothing; 85% with an inch is a rise and pushes
{ const L = {}; const days = quietDays(); days[3] = day(3, { pp: 50 });
  const a = run({ hours: H(), days }, L, NOW); ok("rain Sunday: first look holds 40 minutes (nothing yet)", a.sent.length === 0 && L.pend["next:rain:03/08/2026"], a.sent);
  const b = run({ hours: H(), days }, L, NOW + 20 * 60e3); ok("rain Sunday: still holding at 20 minutes", b.sent.length === 0, b.sent);
  const c = run({ hours: H(), days }, L, NOW + 41 * 60e3); ok("rain Sunday: pushed once after the hold, HEADS UP in the page's words", c.sent.length === 1 && c.sent[0].t === "🟡 HEADS UP · Greenville" && c.sent[0].b === "Sunday: Rain 50%." && c.sent[0].tag === "next-03/08/2026", c.sent);
  const d = run({ hours: H(), days }, L, NOW + 2 * 3600e3); ok("rain Sunday: seen again, nothing", d.sent.length === 0, d.sent);
  days[3] = day(3, { pp: 55 }); const e = run({ hours: H(), days }, L, NOW + 3 * 3600e3); const e2 = run({ hours: H(), days }, L, NOW + 4 * 3600e3); ok("rain Sunday: 50 → 60 (a wiggle) says nothing", e.sent.length === 0 && e2.sent.length === 0, [e.sent, e2.sent]);
  days[3] = day(3, { pp: 85, rr: [60, 110, 180] }); const f = run({ hours: H(), days }, L, NOW + 5 * 3600e3); ok("rain Sunday: 85% with an inch is TAKE ACTION, pushed at once", f.sent.length === 1 && f.sent[0].t === "🔴 TAKE ACTION · Greenville" && f.sent[0].b === "Sunday: Rain 90%.", f.sent);
  days[3] = day(3, { pp: 50 }); const g = run({ hours: H(), days }, L, NOW + 6 * 3600e3); const g2 = run({ hours: H(), days }, L, NOW + 7 * 3600e3); ok("rain Sunday: falling back to HEADS UP says nothing", g.sent.length === 0 && g2.sent.length === 0, [g.sent, g2.sent]); }
// b) an official warning pushes once, a continuation says nothing, a new event pushes, expiry is one ALL CLEAR
{ const L = {}; const TOR = alert("Tornado Warning", poly, "TO.W.0012"), base = { hours: H(), days: quietDays() };
  const a = run(Object.assign({ alerts: [TOR] }, base), L, NOW); ok("warning: TAKE ACTION at once with the page's words", a.sent.length === 1 && a.sent[0].t === "🔴 TAKE ACTION · Greenville" && a.sent[0].b === "Tornado Warning until 5:45 PM. Take shelter now in an interior room on the lowest floor. Tap for radar." && a.sent[0].tag === "call", a.sent);
  const cont = alert("Tornado Warning", poly, "TO.W.0012", { parameters: { VTEC: ["/O.CON.KGSP.TO.W.0012.000000T0000Z-260305T2345Z/"] }, headline: "Tornado Warning continues", id: "urn:other" });
  const b = run(Object.assign({ alerts: [cont] }, base), L, NOW + 10 * 60e3); ok("warning: the continuation (same event number) says nothing", b.sent.length === 0, b.sent);
  const FFW = alert("Flash Flood Warning", poly, "FF.W.0004");
  const c = run(Object.assign({ alerts: [cont, FFW] }, base), L, NOW + 20 * 60e3); ok("warning: a flood warning after the tornado warning is a new event, pushed", c.sent.length === 1 && /^Flash Flood Warning until 5:45 PM\. Never drive through water/.test(c.sent[0].b), c.sent);
  const d = run(Object.assign({ alerts: [FFW] }, base), L, NOW + 30 * 60e3); ok("warning: the tornado warning gone is one ALL CLEAR", d.sent.length === 1 && d.sent[0].t === "🟢 ALL CLEAR · Greenville" && /^The warning has ended\. Flash Flood Warning until 5:45 PM\./.test(d.sent[0].b), d.sent);
  const e = run(Object.assign({ alerts: [FFW] }, base), L, NOW + 40 * 60e3); ok("warning: and nothing more", e.sent.length === 0, e.sent); }
// c) advisories and statements: once each; the same statement line again within two hours is a repeat
{ const L = {}, base = { hours: H(), days: quietDays() }; const WA = alert("Wind Advisory", poly, "WI.Y.0012");
  const a = run(Object.assign({ alerts: [WA] }, base), L, NOW); ok("advisory: HEADS UP once, with the page's title and WHAT line", a.sent.length === 1 && a.sent[0].t === "Wind Advisory until 5:45 PM today" && a.sent[0].b === "Winds 25 to 35 mph with gusts up to 50 mph expected. Tap for the briefing." && /^ab-/.test(a.sent[0].tag), a.sent);
  const b = run(Object.assign({ alerts: [WA] }, base), L, NOW + 3600e3); ok("advisory: seen again, nothing", b.sent.length === 0, b.sent);
  const SWS = alert("Special Weather Statement", poly, null, { description: "* WHAT...Patchy black ice on bridges and overpasses." }), SWS2 = alert("Special Weather Statement", poly, null, { id: "urn:sws2", description: "* WHAT...Patchy black ice on bridges and overpasses through 9 AM.", sent: new Date(NOW + 3600e3).toISOString() });
  const c = run(Object.assign({ alerts: [WA, SWS] }, base), L, NOW + 2 * 3600e3); ok("statement: pushed once", c.sent.length === 1 && c.sent[0].t === "Special Weather Statement until 5:45 PM today", c.sent);
  const d = run(Object.assign({ alerts: [WA, SWS2] }, base), L, NOW + 2.5 * 3600e3); ok("statement: reissued with the same first line, nothing", d.sent.length === 0, d.sent);
  const e = run(Object.assign({ alerts: [] }, base), L, NOW + 3 * 3600e3); ok("advisory ending: nothing (only TAKE ACTION gets an ALL CLEAR)", e.sent.length === 0, e.sent); }
// d) lightning: every strike inside 10 miles restarts the clock and pushes, at most once a minute, on one line; the clock running out is one ALL CLEAR; 10 to 30 miles is one HEADS UP per episode
{ const L = {}, base = { hours: H(), days: quietDays(), alerts: [] }; const st = (d, at) => ({ lat: 34.85 + d / 69, lon: -82.39, t: at });
  let T = NOW; const a = run(Object.assign({ strikes: [st(4, T)] }, base), L, T);
  ok("lightning: first strike 4 miles out, TAKE ACTION at once in Chris's words", a.sent.length === 1 && a.sent[0].t === "⚡ TAKE ACTION · Greenville" && a.sent[0].b === "Lightning detected 4 miles from Greenville. Clock started: 30 minutes." && a.sent[0].tag === "ltg", a.sent);
  T += 20e3; const b = run(Object.assign({ strikes: [st(4, NOW), st(3, T)] }, base), L, T); ok("lightning: a second strike 20 seconds later waits (once a minute)", b.sent.length === 0, b.sent);
  T = NOW + 61e3; const c = run(Object.assign({ strikes: [st(4, NOW), st(3, NOW + 20e3), st(6, T)] }, base), L, T); ok("lightning: a strike after a minute pushes again, clock restarted, same tag", c.sent.length === 1 && c.sent[0].b === "Lightning detected 6 miles from Greenville. Clock restarted: 30 minutes." && c.sent[0].tag === "ltg", c.sent);
  T = NOW + 10 * 60e3; const d = run(Object.assign({ strikes: [st(4, NOW), st(3, NOW + 20e3), st(6, NOW + 61e3)] }, base), L, T); ok("lightning: no new strike, nothing (the clock runs)", d.sent.length === 0, d.sent);
  T = NOW + 61e3 + 30 * 60e3 + 1e3; const e = run(Object.assign({ strikes: [] }, base), L, T); ok("lightning: the clock runs out, one ALL CLEAR", e.sent.length === 1 && e.sent[0].t === "🟢 ALL CLEAR · Greenville" && /^30 minutes with no lightning inside 10 miles\./.test(e.sent[0].b) && e.sent[0].tag === "ltg", e.sent);
  T += 60e3; const f = run(Object.assign({ strikes: [st(18, T)] }, base), L, T); ok("lightning: 18 miles out is one HEADS UP", f.sent.length === 1 && f.sent[0].t === "🟡 HEADS UP · Greenville" && f.sent[0].b === "Lightning detected 18 miles from Greenville. Start heading in.", f.sent);
  T += 60e3; const g = run(Object.assign({ strikes: [st(18, T - 60e3), st(22, T)] }, base), L, T); ok("lightning: another at 22 miles, nothing (same episode)", g.sent.length === 0, g.sent);
  T += 60e3; const h = run(Object.assign({ strikes: [st(22, T - 60e3), st(7, T)] }, base), L, T); ok("lightning: then one inside 10 miles: TAKE ACTION, clock started", h.sent.length === 1 && h.sent[0].b === "Lightning detected 7 miles from Greenville. Clock started: 30 minutes.", h.sent); }
// e) rain within 30 miles: one HEADS UP per episode; a new episode after three dry hours
{ const L = {}, base = { hours: H(), days: quietDays(), alerts: [] }; const wet = { cls: "wet", txt: "Rain 12 miles southwest, headed your way at 25 mph.", d: 12, move: { toward: true, sp: 25 } };
  const a = run(Object.assign({ rain30: wet }, base), L, NOW); ok("rain nearby: HEADS UP at once with the page's line", a.sent.length === 1 && a.sent[0].t === "🟡 HEADS UP · Greenville" && a.sent[0].b === wet.txt, a.sent);
  const b = run(Object.assign({ rain30: Object.assign({}, wet, { d: 8, txt: "Rain 8 miles southwest, headed your way at 25 mph." }) }, base), L, NOW + 10 * 60e3); ok("rain nearby: closer, still the same episode, nothing", b.sent.length === 0, b.sent);
  const c = run(Object.assign({ rain30: { cls: "dry" } }, base), L, NOW + 60 * 60e3); const d = run(Object.assign({ rain30: wet }, base), L, NOW + 120 * 60e3); ok("rain nearby: back after an hour, nothing", c.sent.length === 0 && d.sent.length === 0, [c.sent, d.sent]);
  const e = run(Object.assign({ rain30: { cls: "dry" } }, base), L, NOW + 130 * 60e3); const f = run(Object.assign({ rain30: wet }, base), L, NOW + 130 * 60e3 + 3 * 3600e3 + 60e3); ok("rain nearby: back after three dry hours is a new episode, pushed", e.sent.length === 0 && f.sent.length === 1, [e.sent, f.sent]); }
// f) several stories in one check go as one push and count once; the safety net (30 routine pushes a day) folds what comes past it
{ const L = {}; const days = quietDays(); days[1] = day(1, { pp: 70, thunder: 40, storm: true, short: "Showers And Thunderstorms Likely", gust: 35, rr: [20, 60, 120] }); days[3] = day(3, { pp: 50 }); days[5] = day(5, { lo: 24 });
  const a = run({ hours: H(), days, alerts: [] }, L, NOW); ok("bundle: TAKE ACTION tomorrow goes at once and carries the held stories? no: holds hold", a.sent.length === 1 && a.sent[0].b === "Tomorrow: Storms 70% · Gusts 35.", a.sent);
  const b = run({ hours: H(), days, alerts: [] }, L, NOW + 41 * 60e3); ok("bundle: the two HEADS UP days after the hold go as one push, lead first then Also", b.sent.length === 1 && b.sent[0].b === "Sunday: Rain 50%. Also: Hard freeze Tuesday." && b.sent[0].tag === "next-03/08/2026", b.sent);
  ok("budget: a bundle of two HEADS UPs counts once, and TAKE ACTION never counted (1 of 30 used)", L.day.n === 1, L.day); }
{ const L = { day: { d: "03/05/2026", n: 30 } }; const days = quietDays(); days[3] = day(3, { pp: 50 });
  run({ hours: H(), days, alerts: [] }, L, NOW); const a = run({ hours: H(), days, alerts: [] }, L, NOW + 41 * 60e3);
  ok("budget: past the safety net (30 routine pushes) a story is folded, not sent, and marked told", a.sent.length === 0 && a.r.folded.length === 1 && a.r.folded[0].why === "budget" && L.told["next:rain:03/08/2026"], a.r);
  const L9 = { day: { d: "03/05/2026", n: 8 } }; run({ hours: H(), days, alerts: [] }, L9, NOW); const a9 = run({ hours: H(), days, alerts: [] }, L9, NOW + 41 * 60e3);
  ok("budget: the ninth HEADS UP of a busy day still goes (no daily cap on weather)", a9.sent.length === 1 && a9.r.folded.length === 0, a9.r);
  const TOR = alert("Tornado Warning", poly, "TO.W.0012"); const b = run({ hours: H(), days, alerts: [TOR] }, L, NOW + 42 * 60e3); ok("budget: TAKE ACTION is never counted or held", b.sent.length === 1 && b.sent[0].t === "🔴 TAKE ACTION · Greenville", b.sent); }
// g) a switch that is off still writes the ledger (turning it on later does not replay the day)
{ const L = {}; const days = quietDays(); days[3] = day(3, { pp: 50 });
  run({ hours: H(), days, alerts: [] }, L, NOW, { on: (k) => k !== "headsup" }); const a = run({ hours: H(), days, alerts: [] }, L, NOW + 41 * 60e3, { on: (k) => k !== "headsup" });
  ok("settings: HEADS UP off is folded as off and marked told", a.sent.length === 0 && a.r.folded[0] && a.r.folded[0].why === "off" && L.told["next:rain:03/08/2026"], a.r);
  const b = run({ hours: H(), days, alerts: [] }, L, NOW + 2 * 3600e3, { on: () => true }); ok("settings: switched on later, no replay", b.sent.length === 0, b.sent); }
// h) the twice-a-day headline: once per slot, only when the card is not clear
{ const L = {}; const days = quietDays(); days[1] = day(1, { pp: 70, thunder: 40, storm: true, short: "Showers And Thunderstorms Likely" }); const AM = Date.parse("2026-03-05T08:30:00-05:00");   // the page's morning window is 8:20 to 9 AM (afternoon 4:20 to 5 PM)
  const hours = H((i, t) => (t >= Date.parse("2026-03-06T11:00:00-05:00") && t < Date.parse("2026-03-06T17:00:00-05:00") ? { pop: 70, thunder: 40, short: "Showers And Thunderstorms Likely" } : {}));
  run({ hours, days, alerts: [] }, L, AM - 2 * 3600e3); run({ hours, days, alerts: [] }, L, AM - 3600e3);   // the storm day was told overnight
  const a = run({ hours, days, alerts: [] }, L, AM); const daily = a.sent.find((s) => s.tag === "daily");
  ok("daily: the morning slot sends the What's Next headline once, on its own", a.sent.length === 1 && daily && daily.t === "Storms tomorrow morning" && daily.b === "Greenville · 70% chance. Lightning is the main concern." && daily.target === "#next", a.sent);
  const b = run({ hours, days, alerts: [] }, L, AM + 10 * 60e3); ok("daily: not twice", !b.sent.find((s) => s.tag === "daily"), b.sent);
  const c = run({ hours: H(), days: quietDays(), alerts: [] }, {}, AM); ok("daily: a quiet card sends nothing", c.sent.length === 0, c.sent); }
ok("material: 20 points, a band, 8 degrees", material({ pp: 40 }, { pp: 60 }) && !material({ pp: 40 }, { pp: 55 }) && material({ amt: 1 }, { amt: 2 }) && material({ hi: 70 }, { hi: 78 }) && !material({ hi: 70 }, { hi: 77 }));
console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
