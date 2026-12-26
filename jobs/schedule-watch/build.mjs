// Pulls the Schedule Watch engine out of the dashboard page, so the server can run the same rules with the same words.
// Run: node jobs/schedule-watch/build.mjs   (writes engine.mjs; test.mjs fails when the page and engine.mjs drift)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const page = fs.readFileSync(path.join(here, "../../site/greenville/index.html"), "utf8");
const a = page.indexOf("/* v309 SCHEDULE WATCH"), z = page.indexOf("  window.SDR_SW={", a);
if (a < 0 || z < 0) throw new Error("Schedule Watch block not found in the page");
const lines = page.slice(a, z).split("\n");
const lineStarting = (s) => { const l = lines.find((x) => x.startsWith(s)); if (!l) throw new Error("missing: " + s); return l; };
const span = (startsWith, endRe) => { const i = lines.findIndex((x) => x.startsWith(startsWith)); if (i < 0) throw new Error("missing: " + startsWith); const j = lines.findIndex((x, k) => k >= i && endRe.test(x)); if (j < 0) throw new Error("no end for: " + startsWith); return lines.slice(i, j + 1).join("\n"); };
const must = (txt, re, what) => { if (!re.test(txt)) throw new Error("expected " + what); };
const none = (txt, re, what) => { if (re.test(txt)) throw new Error("left behind: " + what); };

// helpers from the page, with the phone's clock replaced by zone-aware helpers
const r10 = lineStarting("  const r10=");
let tfmt = lineStarting("  const tfmt=");
must(tfmt, /const h=d\.getHours\(\), m=d\.getMinutes\(\);/, "tfmt uses getHours/getMinutes");
tfmt = tfmt.replace("const h=d.getHours(), m=d.getMinutes();", "const h=_h(d), m=_m(d);");
const icon = lineStarting("  const ICON=");
const cap = lineStarting("  const cap=");
const allst = lineStarting("  const ALLST=");

// rate(e, H): the status of one event from the hourly forecast. Verbatim, except hours read in the event's zone.
let rate = span("  function rate(e,H){", /return \{lv,pop:r10\(pop\).*\}; \}$/);
must(rate, /const far=s-Date\.now\(\)>7\*864e5;/, "the far-out test in rate()");
rate = rate.replace("const far=s-Date.now()>7*864e5;", "const far=s-_now()>7*864e5;");
rate = rate.replace("function rate(e,H){", "function rate(e,H,now){ if(now!=null) _setNow(now);");
rate = rate.replace(/new Date\(([^()]*)\)\.getHours\(\)/g, "_h(new Date($1))");
none(rate, /getHours|getMinutes|new Date\(\)|Date\.now\(\)/, "a phone clock call in rate()");

// watch(e, R) → decide(e, R, n, now, mode, send): the same decisions, with the memory, the clock, the mode and the push handed in.
let watch = span("  function watch(e,R){", /^  window\.SDR_SWMODE=/).split("\n").slice(0, -1).join("\n");
const head = 'function watch(e,R){ const now=Date.now(), s=+new Date(e.start); if(!R||s<now||s-now>16*864e5) return; const n=e.n||(e.n={}); const M=modeOf(e); if(M==="off") return;';
must(watch, new RegExp(head.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), "the watch() header as written");
watch = watch.replace(head, 'export function decide(e,R,n,now,mode,send){ _setNow(now); const s=+new Date(e.start); if(!R||s<now||s-now>16*864e5) return; n=n||(e.n=e.n||{}); const M=mode||"changes"; if(M==="off") return;');
must(watch, /push\(t,bd\.slice\(0,180\),"sw-"\+e\.id\)/, "the push call in sent()");
watch = watch.replace('push(t,bd.slice(0,180),"sw-"+e.id)', 'send(t,bd.slice(0,180),"sw-"+e.id)');
must(watch, /new Date\(s\)\.getHours\(\)\|\|new Date\(s\)\.getMinutes\(\)/, "the start-time test");
watch = watch.replace("new Date(s).getHours()||new Date(s).getMinutes()", "_h(new Date(s))||_m(new Date(s))");
must(watch, /new Date\(s\)\.toDateString\(\)===new Date\(\)\.toDateString\(\)/, "the same-day test");
watch = watch.replace("new Date(s).toDateString()===new Date().toDateString()", "_day(s)===_day(now)");
must(watch, /const hNow=new Date\(\)\.getHours\(\);/, "the morning-of hour");
watch = watch.replace("const hNow=new Date().getHours();", "const hNow=_h(new Date(now));");
none(watch, /getHours|getMinutes|toDateString|new Date\(\)|Date\.now\(\)|modeOf\(|localStorage|[^.]push\(t,bd/, "a phone call in decide()");

const out = `// Schedule Watch engine, generated from site/greenville/index.html by jobs/schedule-watch/build.mjs. Do not edit: edit the page, rebuild.
// The same rules and the same words as the dashboard, for the server to run against a person's saved schedule.
//   rate(event, hours)                       → the rating of one event, or null: {lv 0|1|2, pop, th, gust, hi, lo, reason, far, wt, src}
//   decide(event, rating, memory, now, mode, send) → calls send(title, body, tag) when the person should hear something, and
//                                              updates memory (what they were last told, the hold against flip-flops, the steps sent)
//   setZone(tz)                              → the event's time zone (IANA name), used for every hour, day and weekday in the words
// event:  {id, name, start (ISO), end (ISO or null), steps?: [16,10,7,4,1] subset}
// hours:  [{t: ms, pop: %, code: WMO weather code, gust: mph, temp: °F}] covering the event (30 min before to 2 h after), hours.src optional
// memory: one object per event, kept between runs ({} the first time)
// mode:   "all" (every step and every change) | "changes" (changes, and the day before if not all clear) | "off"

let _tz = (typeof Intl !== "undefined" && Intl.DateTimeFormat().resolvedOptions().timeZone) || "UTC", _nowMs = Date.now();
export function setZone(tz){ if (tz) _tz = tz; }
const _setNow = (ms) => { _nowMs = +ms || Date.now(); };
const _now = () => _nowMs;
const _part = (d, o) => new Intl.DateTimeFormat("en-US", Object.assign({ timeZone: _tz }, o)).format(new Date(d));
const _h = (d) => +_part(d, { hour: "numeric", hourCycle: "h23" }) % 24;
const _m = (d) => +_part(d, { minute: "numeric" });
const _day = (d) => _part(d, { year: "numeric", month: "2-digit", day: "2-digit" });
const _dayN = (d) => { const [m, dd, y] = _day(d).split("/").map(Number); return Date.UTC(y, m - 1, dd) / 864e5; };
const _fmt = (d, o) => new Date(d).toLocaleDateString("en-US", Object.assign({ timeZone: _tz }, o));
const dayName = (d) => { const n = Math.round(_dayN(d) - _dayN(_now())); return n === 0 ? "today" : n === 1 ? "tomorrow" : n < 7 ? _fmt(d, { weekday: "long" }) : _fmt(d, { weekday: "short", month: "short", day: "numeric" }); };
${r10}
${tfmt}
${icon}
${cap}
${allst}
export ${rate.replace(/^  /, "")}
${watch.replace(/^  export/, "export")}
export const ICONS = ICON, STEPS = ALLST, words = { ICON, WORD };
`;
fs.writeFileSync(path.join(here, "engine.mjs"), out);
console.log("engine.mjs written:", out.split("\n").length, "lines");
