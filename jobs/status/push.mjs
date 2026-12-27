// The one-push rule: what the server tells a person about a place, and how it knows it already said it.
// Hand-written on top of engine.mjs (the page's own status code). Run on every check (every few minutes per place):
//   const S = stories(place, data, now);                 // everything the page would show at HEADS UP or TAKE ACTION, as stories with keys
//   const r = decide(S, ledger, now, send, opts);        // pushes what is new per the rule below, writes the ledger; returns {sent, folded, cleared}
// A story is one thing at one place with a key; the ledger (one object per person and place, kept between checks, {} the first time)
// remembers what was told, at what level, with what details, so every check can find the same story again and say nothing.
// The rule (wx-notes, Dec 26): push when a story first reaches HEADS UP or TAKE ACTION, rises a level, changes materially while
// at HEADS UP or above, or when TAKE ACTION ends (one ALL CLEAR); an official event pushes once when it covers the place.
// Never: the same story at the same level with the same details; a level falling (except that ALL CLEAR); a wiggle; a story that
// dropped and came back inside its window; a forecast story more than 7 days out. A forecast change holds 40 minutes before it goes
// (TAKE ACTION, anything within 6 hours and official events go at once). Stories that fire together go as one push. Lightning
// inside 10 miles is TAKE ACTION on every strike that restarts the clock, at most once a minute, on one updating line; 10 to 30
// miles is one HEADS UP per episode. No daily cap on weather (Chris, Dec 26: "some days need more"): the one-push-per-story rule,
// the rearm windows and the hold are the limiters. BUDGET is only a safety net against a runaway (a key that changes every check):
// 30 routine pushes a day, counted per push, never TAKE ACTION, official events or lightning; past it a story is folded into the next briefing.
import { status, dayCalls, whatsNext, alertStories, setZone, words, WORD } from "./engine.mjs";

const EMO = { 0: "🟢", 1: "🟡", 2: "🔴" };
const HOLD = 40 * 60e3, URGENT_H = 6 * 3600e3, BUDGET = 30, LTG_MIN = 60e3;
// how long a story may be gone and still be the same episode (no second push when it comes back inside this)
const REARM = { official: 24 * 3600e3, lightning: 30 * 60e3, "lightning-near": 30 * 60e3, rain: 3 * 3600e3, radar: 3 * 3600e3, soon: 3 * 3600e3, fog: 2 * 3600e3, wintry: 2 * 3600e3, heat: 6 * 3600e3, river: 12 * 3600e3, nearwarn: 6 * 3600e3, next: 12 * 3600e3, daily: 24 * 3600e3 };
const KEEP = 24 * 3600e3;   // a told story stays in the ledger this long past its end

const kindOf = (why) => { const r = String(why || "").split(" · ")[0];
  if (/^Storms/.test(r)) return "storms"; if (/^Rain/.test(r)) return "rain"; if (/^Ice/.test(r)) return "ice"; if (/^Snow/.test(r)) return "snow";
  if (/^Gusts/.test(r)) return "wind"; if (/freeze|^Frost/i.test(r)) return "cold"; if (/^Wind chill/.test(r)) return "cold"; if (/^Heat/.test(r)) return "heat"; if (/^Fog/.test(r)) return "fog"; return r.toLowerCase().replace(/\W+/g, "-") || "weather"; };
const num = (why, re) => { const m = re.exec(String(why || "")); return m ? +m[1] : null; };
const band = (v, cuts) => v == null ? null : cuts.filter((c) => v >= c).length;
const AMT = [50, 100, 200], GUST = [30, 40, 50, 60];
const miles = (d) => d < 1 ? "less than a mile" : Math.round(d) + (Math.round(d) === 1 ? " mile" : " miles");
const whoOf = (place) => place.kind === "person" ? "your location" : place.name;

// ---- every story the page would show for this place right now ----
export function stories(place, data, now){
  if (place.tz) setZone(place.tz);
  data = data || {}; const out = [], S = status(place, data, now);
  // official events covering the place: the page's level and words, keyed by the event (office, phenomenon, significance, number)
  for (const a of alertStories(place, data, now)) out.push({ key: a.key, kind: "official", lvl: a.lvl, title: a.title, body: a.body, short: a.event, tag: a.lvl === 2 ? "call" : "ab-" + a.key.slice(-24), target: a.target, det: { ends: a.ends }, urgent: true, ends: a.ends });
  // lightning: inside 10 miles is TAKE ACTION on every strike (the clock restarts); 10 to 30 miles is one HEADS UP while the card is clear
  const LT = S.ltg, who = whoOf(place);
  if (LT.hold && LT.last) out.push({ key: "ltg:inside", kind: "lightning", lvl: 2, title: `⚡ TAKE ACTION · ${place.name}`, body: `Lightning detected ${miles(LT.last.d)} from ${who}. Clock restarted: 30 minutes.`, first: `Lightning detected ${miles(LT.last.d)} from ${who}. Clock started: 30 minutes.`, short: "Lightning", tag: "ltg", target: "#status", det: { last: LT.last.t, d: Math.round(LT.last.d) }, urgent: true });
  else if (LT.near && LT.near.d <= 30) out.push({ key: "ltg:near", kind: "lightning-near", lvl: 1, title: `🟡 HEADS UP · ${place.name}`, body: `Lightning detected ${miles(LT.near.d)} from ${who}. Start heading in.`, short: "Lightning nearby", tag: "ltg", target: "#status", det: { t: LT.near.t, d: Math.round(LT.near.d) }, urgent: true });
  // what is happening now, as the card says it (one story per cause, so a wet afternoon is one push, not one per look)
  const nowStory = (cause, lvl, body, extra) => out.push(Object.assign({ key: "now:" + cause, kind: cause, lvl, title: `${EMO[lvl]} ${WORD[lvl === 2 ? "action" : "headsup"]} · ${place.name}`, body: lvl === 2 ? `${body} Tap for radar.`.slice(0, 180) : String(body).slice(0, 180), short: cap1(cause), tag: "call", target: lvl === 2 ? ".radar" : "#status", det: {}, urgent: true }, extra || {}));
  if (S.cause === "heat") nowStory("heat", S.key === "action" ? 2 : 1, S.why);
  if (S.cause === "soon" && S.key === "headsup") nowStory("soon", 1, S.why, { det: { t: S.soon && S.soon.t } });
  if (S.cause === "nearwarn" && S.nearWarn) nowStory("nearwarn", 1, S.why, { key: "now:nearwarn:" + S.nearWarn.key, short: S.nearWarn.event + " nearby" });
  if (S.cause === "radar") nowStory("radar", 1, S.why, { short: /Storms/.test(S.why) ? "Storms nearby" : "Rain nearby" });
  if (S.cause === "rain") nowStory("rain", 1, S.why, { short: "Rain nearby" });
  if (S.cause === "river") nowStory("river", 1, S.why, { short: "River flooding" });
  // the card's quiet-state labels that matter: fog (under a mile) and wintry precipitation falling
  const O = data.obs || {}, V = O.vis, wet = S.wetNow;
  if (!LT.hold && V != null && V < 1) nowStory("fog", 1, `${V <= 0.25 ? "Dense fog" : "Fog"}: visibility ${V <= 0.25 ? "under a quarter mile" : "about " + (V < 0.6 ? "half a mile" : "three quarters of a mile")} at ${place.name}. Slow down and allow extra time.`, { short: V <= 0.25 ? "Dense fog" : "Fog" });
  if (wet === "mix") nowStory("wintry", O.temp != null && O.temp <= 32 ? 2 : 1, O.temp != null && O.temp <= 32 ? `Freezing rain or sleet is falling at ${place.name} with the temperature at ${Math.round(O.temp)}°. Roads are icing.` : `Wintry mix falling at ${place.name}. Roads and bridges can ice quickly.`, { short: "Wintry mix" });
  else if (wet === "snow") nowStory("wintry", 1, `Snow falling at ${place.name}.`, { short: "Snow" });
  // the days ahead, as the call under each strip says them (today through day 6; nothing further out)
  for (const d of dayCalls(place, data, now)) { if (d.i == null || d.i < 0 || d.i > 6 || d.lvl < 1) continue;
    const kind = kindOf(d.why), dn = words.dayName(d.date, now), dayKey = words.dayKey(d.date), x = (data.days || []).find((y) => y.date === d.date || +new Date(y.date) === +new Date(d.date)) || {};
    out.push({ key: `next:${kind}:${dayKey}`, kind: "next", lvl: d.lvl, title: `${EMO[d.lvl]} ${d.word} · ${place.name}`, body: `${cap1(dn)}: ${d.why}.`, short: `${cap1(kind === "cold" ? d.why.split(" · ")[0].replace(/ -?\d+°$/, "") : kind)} ${dn}`, tag: "next-" + dayKey, target: "#next",
      det: { pp: num(d.why, /(?:Storms|Rain|Snow|Ice) (\d+)%/), amt: band(x.rr && x.rr[1], AMT), gust: band(num(d.why, /Gusts (\d+)/), GUST), hi: x.hi, lo: x.lo }, urgent: d.lvl === 2 || (d.i === 0), i: d.i }); }
  // twice a day: the What's Next headline, in the page's two windows, when the card is not clear
  const slot = words.slotOf(words.localHM(now)); if (slot) { const N = whatsNext(place, data, now); if (N && N.level !== "clear" && N.h)
    out.push({ key: `daily:${words.dayKey(now)}:${slot}`, kind: "daily", lvl: 0, title: String(N.h).slice(0, 70), body: `${place.name} · ${N.p || "Open the app for the full forecast."}`.slice(0, 180), short: N.h, tag: "daily", target: "#next", det: {}, urgent: true }); }   // the slot is its own gate: no 40-minute hold
  out.card = S;
  return out;
}
const cap1 = (t) => String(t || "").charAt(0).toUpperCase() + String(t || "").slice(1);

// a material change for a forecast story: the chance moves 20 points, an amount or gust crosses a band, a temperature moves 8°
export function material(a, b){ a = a || {}; b = b || {};
  if (a.pp != null && b.pp != null && Math.abs(a.pp - b.pp) >= 20) return true;
  if (a.amt != null && b.amt != null && a.amt !== b.amt) return true;
  if (a.gust != null && b.gust != null && a.gust !== b.gust) return true;
  if (a.hi != null && b.hi != null && Math.abs(a.hi - b.hi) >= 8) return true;
  if (a.lo != null && b.lo != null && Math.abs(a.lo - b.lo) >= 8) return true;
  return false; }

// ---- the decision ----
// ledger: { told: {key: {kind, lvl, det, at, seen, ended}}, pend: {key: {lvl, det, t}}, day: {d, n} }
// send(title, body, tag, target, meta): deliver one push. opts: {on: kind => true|false (the person's switches), budget, place}
export function decide(S, L, now, send, opts){
  opts = opts || {}; L.told = L.told || {}; L.pend = L.pend || {}; L.day = L.day || { d: "", n: 0 };
  const on = opts.on || (() => true), budget = opts.budget != null ? opts.budget : BUDGET, place = opts.place || (S.card && S.card.ltg && S.card.ltg.v) || { name: "" };
  const today = words.dayKey(now); if (L.day.d !== today) L.day = { d: today, n: 0 };
  const present = new Set(S.map((s) => s.key)), go = [], sent = [], folded = [], cleared = [];
  // 1) what was told and is gone: TAKE ACTION ending is one ALL CLEAR; everything else just ends (and may come back inside its window)
  for (const [key, T] of Object.entries(L.told)) { if (present.has(key)) continue;
    if (!T.ended) { T.ended = now;
      if (T.lvl === 2 && (T.kind === "official" || T.kind === "lightning" || T.kind === "heat" || T.kind === "wintry")) {
        const why = S.card ? S.card.why : "", body = T.kind === "lightning" ? `30 minutes with no lightning inside 10 miles. ${why}`.slice(0, 180) : T.kind === "official" ? words.CALLWORDS.clear(place.name, why)[1] : `${T.short || "The threat"} has ended. ${why}`.slice(0, 180);
        const tag = T.kind === "lightning" ? "ltg" : "call"; if (on("action")) send(`🟢 ALL CLEAR · ${place.name}`, body, tag, "#status", { keys: [key], kind: "clear" }); cleared.push(key);
        if (T.kind === "lightning") delete L.told[key]; } }   // the clock is the memory: the next strike inside 10 miles starts a new clock
    else if (now - T.ended > KEEP) delete L.told[key]; }
  // 2) each story against the ledger
  for (const s of S) { let T = L.told[s.key];
    if (T) { T.seen = now; if (T.ended) { if (now - T.ended < (REARM[s.kind] || REARM.next)) T.ended = 0; else { delete L.told[s.key]; T = null; } } }
    let push = false, urgent = s.urgent;
    if (s.kind === "lightning") { if (!T) { push = true; s.body = s.first || s.body; } else if (s.det.last > (T.det.last || 0) && now - T.at >= LTG_MIN) push = true; }
    else if (!T) push = true;
    else if (s.lvl > T.lvl) { push = true; urgent = urgent || s.lvl === 2; }
    else if (s.kind === "next" && s.lvl === T.lvl && T.lvl >= 1 && material(s.det, T.det)) push = true;
    if (!push) { delete L.pend[s.key]; continue; }
    if (!urgent) { const P = L.pend[s.key];
      if (!P || P.lvl !== s.lvl || material(P.det, s.det)) { L.pend[s.key] = { lvl: s.lvl, det: s.det, t: now }; continue; }
      if (now - P.t < HOLD) continue; }
    delete L.pend[s.key]; go.push(s); }
  for (const k of Object.keys(L.pend)) if (!present.has(k)) delete L.pend[k];
  // 3) the budget, then one push for everything that fires together (lightning keeps its own updating line)
  const mark = (s) => { L.told[s.key] = { kind: s.kind, lvl: s.lvl, det: s.det, at: now, seen: now, ended: 0, short: s.short }; };
  const free = (s) => s.lvl === 2 || s.kind === "official" || s.kind === "lightning" || s.kind === "lightning-near";
  const bundle = [], over = L.day.n >= budget;   // the safety net: counted per push below, so a bundle of three HEADS UPs is one
  for (const s of go) { mark(s);
    if (!on(settingOf(s))) { folded.push({ key: s.key, why: "off" }); continue; }
    if (!free(s) && over) { folded.push({ key: s.key, why: "budget", title: s.title, body: s.body }); continue; }
    if (s.kind === "lightning" || s.kind === "lightning-near") { send(s.title, s.body, s.tag, s.target, { keys: [s.key], kind: s.kind }); sent.push({ title: s.title, body: s.body, tag: s.tag, keys: [s.key] }); }
    else bundle.push(s); }
  if (bundle.length) { if (bundle.some((s) => !free(s))) L.day.n++; bundle.sort((a, b) => b.lvl - a.lvl || rankKind(a) - rankKind(b)); const lead = bundle[0], rest = bundle.slice(1);
    const body = rest.length ? `${lead.body.replace(/ Tap for (radar|the briefing)\.$/, "")} Also: ${rest.map((r) => r.short).join("; ")}.`.slice(0, 180) : lead.body;
    send(lead.title, body, lead.tag, lead.target, { keys: bundle.map((s) => s.key), kind: lead.kind }); sent.push({ title: lead.title, body, tag: lead.tag, keys: bundle.map((s) => s.key) }); }
  return { sent, folded, cleared };
}
const rankKind = (s) => ({ official: 0, lightning: 1, heat: 2, wintry: 2, radar: 3, rain: 3, soon: 3, nearwarn: 4, fog: 4, river: 5, next: 6, daily: 7 })[s.kind] ?? 6;
// the Settings switch a story falls under (channel.json names): action, headsup, adv (statements and advisories), daily
export const settingOf = (s) => s.kind === "daily" ? "daily" : s.kind === "official" && s.lvl < 2 ? "adv" : s.lvl === 2 ? "action" : "headsup";
export { setZone };
