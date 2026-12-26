// Pulls the dashboard's status rules out of the page, so the server can decide pushes with the page's own code and words.
// Run: node jobs/status/build.mjs   (writes engine.mjs; test.mjs fails when the page and engine.mjs drift)
// What comes out: the top card (ALL CLEAR / HEADS UP / TAKE ACTION and its sentence), the day calls under the strips,
// the What's Next story, the lightning clock, the rain-within-30-miles rule and the alert words, each as a function the
// server can call with the same data the page reads. push.mjs (hand-written) turns them into pushes.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const page = fs.readFileSync(path.join(here, "../../site/greenville/index.html"), "utf8");
const lines = page.split("\n");
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const must = (txt, re, what) => { if (!(re instanceof RegExp ? re.test(txt) : txt.includes(re))) throw new Error("expected " + what); };
const none = (txt, re, what) => { const m = re.exec(txt); if (m) throw new Error("left behind: " + what + " → " + m[0]); };
const swap = (txt, from, to, what) => { must(txt, from, what || from); return txt.split(from).join(to); };
const lineStarting = (s, from = 0) => { const i = lines.findIndex((x, k) => k >= from && x.startsWith(s)); if (i < 0) throw new Error("missing line: " + s); return i; };
const span = (startsWith, endRe, from = 0) => { const i = lineStarting(startsWith, from); const j = lines.findIndex((x, k) => k >= i && endRe.test(x)); if (j < 0) throw new Error("no end for: " + startsWith); return lines.slice(i, j + 1).join("\n"); };
const one = (startsWith) => lines[lineStarting(startsWith)];
const CLOCK = /getHours|getMinutes|getMonth|setHours|toDateString|toLocaleDateString\("en-US",\{weekday|toLocaleTimeString\("en-US",\{hour|new Date\(\)|Date\.now\(\)|window\.|localStorage|document\./;

// ---------- small page helpers, verbatim or with the phone's clock swapped for the place's zone ----------
const RULES = one("  const RULES = {");
must(RULES, /nowWindowH:3, nowPct:60, headsUpWindowH:12, headsUpPrecipPct:40, headsUpPrecipPctSummer:60, summerMonths:\[6,7,8,9\]/, "the RULES numbers");
const isWarn = one("  const isWarn = a => {");
const isWatch = one("  const isWatch = a => ");
let SF = one("window.SDR_SF=function(ev){"); SF = swap(SF, "window.SDR_SF=function(ev){", "const SF=function(ev){");
let WARNDO = span("  window.SDR_WARNDO = e => {", /^    return ""; \};$/); WARNDO = swap(WARNDO, "window.SDR_WARNDO = e => {", "const WARNDO = e => {");
must(WARNDO, /Take shelter now in an interior room on the lowest floor\./, "the tornado line");
let real = one("  const real = a => { const P=a.properties||{}; if(P.status&&P.status!==\"Actual\") return false;");
let hhmm = one("  const hhmm = d => { let h=d.getHours(), m=d.getMinutes(), ap=h>=12?\"PM\":\"AM\"; h=h%12||12; return h+(m?");
hhmm = swap(hhmm, "let h=d.getHours(), m=d.getMinutes()", "let h=_h(d), m=_m(d)");
let shortLine = span("  function shortLine(a){", /^  \}$/, lineStarting("  function shortLine(a){"));
must(shortLine, /return t \|\| P\.event;/, "shortLine's return");
// the river-warning quiet rule (v465): the page remembers first issuance on the phone; here the alert's own 'sent' history is all we have
let RIVQ = span("  window.SDR_RIVQ=(a,d)=>{", /return \(Date\.now\(\)-st\)\/36e5 > \(lv>=2\?48:12\); \}catch\(e\)\{ return false; \} \};$/);
RIVQ = swap(RIVQ, "window.SDR_RIVQ=(a,d)=>{", "const RIVQ=(a,d,now)=>{");
{ const i = RIVQ.indexOf("    const k=m[2]+\".\"+m[3]; let st=first; try{"), j = RIVQ.indexOf("    return (Date.now()-st)"); if (i < 0 || j < 0) throw new Error("RIVQ phone memory block not found");
  RIVQ = RIVQ.slice(0, i) + "    const st=first;   /* the page also remembers a rise on the phone; the server keeps no such memory here */\n" + RIVQ.slice(j); }
RIVQ = swap(RIVQ, "return (Date.now()-st)/36e5", "return (now-st)/36e5");
none(RIVQ, CLOCK, "a phone call in RIVQ");
let WETNOW = span("window.SDR_WETNOW=function(){", /^  return ""; \}catch\(e\)\{ return ""; \} \};$/);
WETNOW = swap(WETNOW, "window.SDR_WETNOW=function(){ try{ const c=String(window._NOWCOND||\"\");", "const WETNOW=function(cond,W,now){ try{ const c=String(cond||\"\");");
WETNOW = swap(WETNOW, "const W=window.OBS_WET; if(W&&W.wet&&Date.now()-(W.at||0)<40*60000)", "if(W&&W.wet&&now-(W.at||0)<40*60000)");
none(WETNOW, CLOCK, "a phone call in WETNOW");
// alert words: WHAT excerpt, "until 4:45 PM today"
const clean = one("  const clean=t=>String(t||\"\").replace(/\\s*\\n\\s*/g,\" \")");
const sent = one("  const sent=t=>{ t=clean(t);");
const parts = one("  function parts(desc){");
let tm = one("  const tm=d=>{ d=new Date(d); const h=d.getHours(), m=d.getMinutes();");
tm = swap(tm, "const h=d.getHours(), m=d.getMinutes();", "const h=_h(d), m=_m(d);"); tm = swap(tm, "d.toLocaleTimeString(\"en-US\",{", "d.toLocaleTimeString(\"en-US\",{timeZone:_tz,");
must(one("  const dayOf=d=>{ d=new Date(d); const n=new Date(), t=new Date(n); t.setDate(n.getDate()+1);"), /"today":.*"tomorrow":d\.toLocaleDateString\("en-US",\{weekday:"long"\}\)/, "dayOf today/tomorrow/weekday");
const dayOf = "  const dayOf=d=>{ const n=Math.round(_dayN(d)-_dayN(_now())); return n===0?\"today\":n===1?\"tomorrow\":_fmt(d,{weekday:\"long\"}); };   // the page's dayOf, in the place's zone";
const whenTxt = one("  const whenTxt=d=>{ const x=dayOf(d);");
let alertBody = one("      SDR_NOTIFY(\"alert\",`${ev}${ends?` until ${whenTxt(ends)}`:\"\"}`,");
{ const m = /SDR_NOTIFY\("alert",(`\$\{ev\}\$\{ends\?` until \$\{whenTxt\(ends\)\}`:""\}`),(`\$\{\(w=>\{.*?\}\)\(X\.WHAT\)\} Tap for the briefing\.`\.trim\(\)),"overview","#sdrgo-ab","ab-"/.exec(alertBody);
  if (!m) throw new Error("the advisory push words moved"); alertBody = `const ALERTWORDS=(ev,ends,X)=>[${m[1]}, ${m[2]}];`; }
// the RIGHT NOW list: every alert's rank, which statements count, and which rank lifts the word
let rankOf; { const l = one("      const ev=String(P.event||\"\"), rank="); const m = /rank=(.*);$/.exec(l); if (!m) throw new Error("rank rule"); rankOf = `const rankOf=ev=>${m[1]};`; }
let skipStatement; { const l = one("      if(/Statement$/.test(P.event||\"\")&&!/^(Special Weather|Rip Current|Beach Hazards) Statement$/.test(P.event||\"\")) return;"); skipStatement = "const skipStatement=ev=>" + l.trim().replace(/^if\(/, "").replace(/\) return;$/, "").split("P.event||\"\"").join("ev") + ";"; }
let wantOf; { const l = one("    const top=L[0].rank, call=$(\"call\"), h=$(\"st-h\"); if(call&&h){ const want="); const m = /const want=(top>=5\?"action":top>=3\?"headsup":null);/.exec(l); if (!m) throw new Error("want rule"); wantOf = `const wantOf=top=>${m[1]};`; }
// the twice-a-day slots and the page's own push words
let slotOf; { const l = one("  setInterval(() => { const d = new Date(), hm = d.getHours() * 60 + d.getMinutes(); const slot ="); const m = /const slot = (hm >= 500 && hm < 540 \? "am" : hm >= 980 && hm < 1020 \? "pm" : null);/.exec(l); if (!m) throw new Error("daily slots"); slotOf = `const slotOf=hm=>${m[1]};`; }
const callWords = {}; for (const k of ["action", "headsup", "clear"]) { const l = lines.find((x) => x.includes(`notify("call", \`${k === "action" ? "🔴 TAKE ACTION" : k === "headsup" ? "🟡 HEADS UP" : "🟢 ALL CLEAR"} · \${SITE}\``)); if (!l) throw new Error("call push words: " + k);
  const m = /notify\("call", (`[^`]*`), (`[^`]*`\.slice\(0, 180\)), "overview", "([^"]*)", "call"\)/.exec(l); if (!m) throw new Error("call push shape: " + k); callWords[k] = `[${m[1]}, ${m[2].split("whyOf()").join("why")}, "${m[3]}"]`; }
const CALLWORDS = `const CALLWORDS={ action:(SITE,why)=>${callWords.action}, headsup:(SITE,why)=>${callWords.headsup}, clear:(SITE,why)=>${callWords.clear} };`;
must(page, 'label=key==="clear"?(_wn==="snow"?"SNOW NOW":_wn==="mix"?"WINTRY MIX":_wn?"RAIN NOW":_lv?(V<=0.25?"DENSE FOG":V<1?"FOG":"LOW VISIBILITY"):"ALL CLEAR")', "the right-now labels (fog thresholds)");
must(page, "// moderate or major flooding (now or forecast) within 40 miles lifts ALL CLEAR to HEADS UP; minor flooding stays a quiet row.", "the river rule");
must(page, "Low roads and areas along the river flood first.", "the river sentence");

// ---------- the day call under the strips: callOf(day, hours) → [level, word, reasons] ----------
const g5 = one("  const r5 = n => Math.max(5, Math.round(n/5)*5), g5 = n => Math.ceil(n/5)*5;");
const r10 = one("  const _r10=v=>v==null?v:(v<10?0:Math.round(v/10)*10);");
let callOf = span("  const callOf = x0 => {", /return \[lvl, \{clear:"ALL CLEAR",headsup:"HEADS UP",action:"TAKE ACTION"\}\[lvl\], r\.slice\(0,2\)\.join\(" · "\)\]; \};$/);
callOf = swap(callOf, "const callOf = x0 => {", "const callOf = (x0,HRS) => {");
callOf = swap(callOf, "const m=(x.date||new Date()).getMonth(), rainT", "const m=_month(x.date||_now()), rainT");
callOf = swap(callOf, "return hoursOf(x)||[];", "return hoursOf(x,HRS)||[];");
none(callOf, CLOCK, "a phone call in callOf");
const hoursOf = "  const hoursOf=(x,H)=>{ const day=_day(x.date||_now()); return (H||[]).filter(h=>_day(h.t)===day); };   // the page's hoursOf, in the place's zone";

// ---------- What's Next: SDR_STORY(hours, days, spc, now) → {level, h, p} ----------
let story = span("function SDR_STORY(H, D, spc, nowMs){", /^\}$/);
story = swap(story, "function SDR_STORY(H, D, spc, nowMs){", "function SDR_STORY(H, D, spc, nowMs, wetNow){");
story = swap(story, "const now=nowMs||Date.now(), mo=new Date(now).getMonth(), summer", "const now=nowMs||_now(), mo=_month(now), summer");
story = swap(story, "const day0=new Date(now); day0.setHours(0,0,0,0);", "const day0=_dayN(now);");
story = swap(story, "const idxOf=d=>Math.round((new Date(new Date(d).setHours(0,0,0,0))-day0)/864e5);", "const idxOf=d=>Math.round(_dayN(d)-day0);");
story = swap(story, 'const w=x.toLocaleDateString("en-US",{weekday:"long"});', 'const w=_fmt(x,{weekday:"long"});');
story = swap(story, 'const w=x.toLocaleDateString("en-US",{weekday:"short"});', 'const w=_fmt(x,{weekday:"short"});');
story = swap(story, "const hm=d=>{ d=new Date(d); let h=d.getHours(), ap", "const hm=d=>{ d=new Date(d); let h=_h(d), ap");
story = swap(story, "const part=d=>{ const h=new Date(d).getHours();", "const part=d=>{ const h=_h(d);");
story = swap(story, "window.SDR_WETNOW?SDR_WETNOW():\"\"", "wetNow||\"\"");
{ const i = story.indexOf("    try{ const ST=window.SDR_WEEKSTORY&&SDR_WEEKSTORY("); const j = story.indexOf("      return {level:\"clear\",ico:\"sun\",h,p:ST.sub}; } }catch(e){}\n"); if (i < 0 || j < 0) throw new Error("the week-story block moved");
  story = story.slice(0, i) + "    /* the page tries its week story here (first frost, big cooldown): a quiet-week headline, never a push */\n" + story.slice(j + "      return {level:\"clear\",ico:\"sun\",h,p:ST.sub}; } }catch(e){}\n".length); }
none(story, CLOCK, "a phone call in SDR_STORY");

// ---------- the lightning clock ----------
let ltgConst = one("  const POLICY_MI = 10, HOLD_MIN = 30, WATCH_MI = 30, WINDOW_MIN = 30;");
ltgConst = swap(ltgConst, "WATCH_MI = 30", "LTG_WATCH_MI = 30");
const mi = one("  const mi = (a,b,c,d)=>{ const R=3958.8,t=x=>x*Math.PI/180;");
const brg = one("  const brg = (a,b,c,d)=>{ const t=x=>x*Math.PI/180;");
let assess = span("  function assess(){", /^  \}$/, lineStarting("  function assess(){"));
assess = swap(assess, "function assess(){\n    const v = D.venue(), now = Date.now();\n    L.strikes = L.strikes.filter(s => now - s.t < WINDOW_MIN*60000);\n    const dist = L.strikes.map(", "function assess(place, strikes0, now){\n    const v = place;\n    const strikes = strikes0.filter(s => now - s.t < WINDOW_MIN*60000);\n    const dist = strikes.map(", "the assess() header");
must(assess, /return \{ v, dist, inside, near, last, end, hold: !!\(end && end > now\), remaining: end \? Math\.max\(0, end-now\) : 0 \};/, "assess() result");
none(assess, CLOCK, "a phone call in assess");
const ltgIn = one("      $(\"st-why\").textContent = `Lightning ${a.last.d.toFixed(0)} mi ${a.last.b} at ${hhmm(new Date(a.last.t))}. Get crews and events under cover.`;").trim().replace(/^\$\("st-why"\)\.textContent = /, "").replace(/;$/, "").split("a.last").join("LT.last");
const ltgNear = one("      $(\"st-why\").textContent = `Lightning ${a.near.d.toFixed(0)} mi ${a.near.b}, ${Math.round((now-a.near.t)/60000)} min ago. Watch the next 15 minutes.`;").trim().replace(/^\$\("st-why"\)\.textContent = /, "").replace(/;$/, "").split("a.near").join("LT.near");
must(one("    } else if (a.near && a.near.d <= WATCH_MI && call.className.includes(\"clear\")) {"), /a\.near\.d <= WATCH_MI && call\.className\.includes\("clear"\)/, "the 30-mile lightning condition");

// ---------- rain within 30 miles: the yellow rule ----------
let r30 = span("    const M=window.RAIN30_MOVE, MR=window.RAIN30_MORE, sp=M&&M.sp?M.sp:0, eta=d=>sp?d/sp*60:999, RN=window.RADAR_NEAR,", /wet=close\|\|coming\|\|storms;$/);
r30 = swap(r30, "const M=window.RAIN30_MOVE, MR=window.RAIN30_MORE,", "const M=R&&R.move, MR=R&&R.more,");
r30 = swap(r30, "RN=window.RADAR_NEAR,", "RN=RN0,");
none(r30, CLOCK, "a phone call in the rain-within-30 rule");
const rain30 = "  function rain30(R, RN0){ if(!R||!R.cls) return {wet:false};\n" + r30 + "\n    return {wet, close, coming, storms, txt:R.txt||\"\", d:R.d}; }";

// ---------- the top card: the status engine inside the page's loader ----------
let card = span("    const mine = siteAlerts.features;", /^    let _heat=false; \{ const wb=window\._NOWO&&window\._NOWO\.wbgt;/);
card = swap(card, "const mine = siteAlerts.features;", "const mine = A.mine;");
card = swap(card, "if(window.SDR_SF&&a&&a.properties&&SDR_SF(a.properties.event)) return false;", "if(a&&a.properties&&SF(a.properties.event)) return false;");
card = swap(card, "return !!o&&+new Date(o)>Date.now()+6*3600e3; }", "return !!o&&+new Date(o)>now+6*3600e3; }");
card = swap(card, "_ud=d=>{ d=new Date(d); const n=Math.round((new Date(+d).setHours(0,0,0,0)-new Date().setHours(0,0,0,0))/864e5); return hhmm(d)+(n<=0?\"\":n===1?\" tomorrow\":\" \"+d.toLocaleDateString(\"en-US\",{weekday:\"long\"})); };", "_ud=d=>{ d=new Date(d); const n=Math.round(_dayN(d)-_dayN(now)); return hhmm(d)+(n<=0?\"\":n===1?\" tomorrow\":\" \"+_fmt(d,{weekday:\"long\"})); };");
card = swap(card, "const _rq=a=>!!(window.SDR_RIVQ&&SDR_RIVQ(a,(nearestWarning([a])||{}).d)), near = nearestWarning(seAlerts.features.filter(a=>isWarn(a)&&!_rq(a))), nearRiv = nearestWarning(seAlerts.features.filter(a=>isWarn(a)&&_rq(a)));", "const _rq=a=>!!RIVQ(a,(nearestWarning([a])||{}).d,now), near = nearestWarning(A.near.filter(a=>isWarn(a)&&!_rq(a))), nearRiv = nearestWarning(A.near.filter(a=>isWarn(a)&&_rq(a)));");
card = swap(card, "RULES.summerMonths.includes(now.getMonth()+1)", "RULES.summerMonths.includes(_month(now)+1)");
card = card.split("SITE.watchMi").join("watchMi"); must(card, /watchMi/, "watchMi");
card = card.split("window.RADAR_NEAR").join("RN0"); must(card, /RN0&&!RN0\.none/, "the radar-near rule");
card = swap(card, "window.ALERTINFO.shortLine(watch)", "shortLine(watch)");
card = swap(card, "(window.SDR_WARNDO&&SDR_WARNDO(warn.properties.event))||\"Get crews and events under cover.\"", "WARNDO(warn.properties.event)||\"Get crews and events under cover.\"");
card = swap(card, "at ${SITE.name} right now.", "at ${place.name} right now.");
card = card.split("Date.now()").join("now");
card = swap(card, "let _heat=false; { const wb=window._NOWO&&window._NOWO.wbgt; if(wb!=null&&key!==\"action\"&&!window._ltgHold){", "let _heat=false; { const wb=O.wbgt; if(wb!=null&&key!==\"action\"&&!LH){");
must(card, /Heat stress: WBGT \$\{wb\}°\. Stop or move strenuous outdoor work and activities indoors\./, "the heat-stress sentence");
none(card, CLOCK, "a phone call in the card");
none(card, /\$\(|SITE\./, "a DOM or SITE read in the card");

const out = `// Status engine, generated from site/greenville/index.html by jobs/status/build.mjs. Do not edit: edit the page, rebuild.
// The dashboard's own rules and words, as functions the server can run for any place, with the same data the page reads.
//   setZone(tz)                        → the place's time zone (IANA name): every hour, day and weekday in the words
//   status(place, data, now)           → the top card: {key "clear"|"headsup"|"action", word, why, nh, np, heat, ltg, mine, near}
//   dayCalls(place, data, now)         → the call under each day strip: [{date, i, lvl 0|1|2, word, why}]  (i = days from today)
//   whatsNext(place, data, now)        → the What's Next card: {level, h, p}
//   lightning(place, data, now)        → the clock: {hold, remaining, last, inside, near}  (10 miles starts it, 30 minutes, 30 miles is the watch ring)
//   rainNear(place, data, now)         → rain within 30 miles: {wet, close, coming, storms, txt}
//   nowLabel(place, data, now)         → "RAIN NOW" | "SNOW NOW" | "WINTRY MIX" | "DENSE FOG" | "FOG" | "LOW VISIBILITY" | "" (what the card shows under ALL CLEAR)
//   alertStories(place, data, now)     → every alert covering the place, with the page's level and words: [{key, lvl, event, title, body, ends, a}]
//   words: CALLWORDS, ALERTWORDS, WARNDO, RULES, slotOf
// place: {name, la, lo, tz?, watchMi? (30), kind? "site"|"person"}
// data:  see README.md (hours, days, alerts, spc, radar, rain30, strikes, obs, wet)

let _tz = (typeof Intl !== "undefined" && Intl.DateTimeFormat().resolvedOptions().timeZone) || "UTC", _nowMs = Date.now();
export function setZone(tz){ if (tz) _tz = tz; }
const _setNow = (ms) => { _nowMs = +ms || Date.now(); };
const _now = () => _nowMs;
const _part = (d, o) => new Intl.DateTimeFormat("en-US", Object.assign({ timeZone: _tz }, o)).format(new Date(d));
const _h = (d) => +_part(d, { hour: "numeric", hourCycle: "h23" }) % 24;
const _m = (d) => +_part(d, { minute: "numeric" });
const _day = (d) => _part(d, { year: "numeric", month: "2-digit", day: "2-digit" });
const _dayN = (d) => { const [m, dd, y] = _day(d).split("/").map(Number); return Date.UTC(y, m - 1, dd) / 864e5; };
const _month = (d) => +_part(d, { month: "numeric" }) - 1;
const _fmt = (d, o) => new Date(d).toLocaleDateString("en-US", Object.assign({ timeZone: _tz }, o));
const cap = (t) => String(t || "").charAt(0).toUpperCase() + String(t || "").slice(1);
const ico = () => "";
export const WORD = { clear: "ALL CLEAR", headsup: "HEADS UP", action: "TAKE ACTION" }, LVL = { clear: 0, headsup: 1, action: 2 };

// ---- the page's helpers ----
${RULES}
${isWarn}
${isWatch}
${SF}
${WARNDO}
${real}
${hhmm}
${shortLine}
${RIVQ}
${WETNOW}
${clean}
${sent}
${parts}
${tm}
${dayOf}
${whenTxt}
${alertBody}
${rankOf}
${skipStatement}
${wantOf}
${slotOf}
${CALLWORDS}
${g5}
${r10}
${hoursOf}
${callOf}
${ltgConst}
${mi}
${brg}
${assess}
${rain30}
${story}

// ---- where an alert is: covering the place (its shape, or a zone alert the caller marked _mine), else miles to its nearest edge ----
const inRing = (x, y, r) => { let ok = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) ok = !ok; } return ok; };
const rings = (g) => !g ? [] : g.type === "Polygon" ? g.coordinates : g.type === "MultiPolygon" ? g.coordinates.flat() : [];
function nearestWarning(alerts){ let best = null; for (const a of alerts) { const d = a._d; if (d == null) continue; if (!best || d < best.d) best = { d, a }; } return best; }
export function placeAlerts(place, features, now){
  const out = [];
  for (const a0 of features || []) { const a = Object.assign({}, a0); const P = a.properties || {}; if (!real(a)) continue;
    const end = +new Date(P.ends || P.expires || 0); if (end && end < now) continue;
    const R = rings(a.geometry); let mine = a._mine != null ? !!a._mine : (R.length ? R.some((r) => inRing(place.lo, place.la, r)) : true);
    let d = mine ? 0 : Infinity; if (!mine) for (const r of R) for (const [lon, lat] of r) { const x = mi(place.la, place.lo, lat, lon); if (x < d) d = x; }
    if (!mine && !(d <= 100)) continue;
    a._mine = mine; a._d = d; out.push(a); }
  out.sort((x, y) => x._d - y._d);
  return { mine: out.filter((a) => a._mine), near: out };
}
const hoursFrom = (data, now) => (data.hours || []).map((h) => Object.assign({}, h, { t: +new Date(h.t) })).filter((h) => h.t + 3600e3 > now).sort((a, b) => a.t - b.t);
const daysFrom = (data) => (data.days || []).map((x) => Object.assign({}, x, { date: x.date ? new Date(x.date) : x.date }));

// ---- the top card ----
export function status(place, data, now){
  _setNow(now); now = _now(); data = data || {};
  const hours = hoursFrom(data, now), days = daysFrom(data);
  const hp = hours.map((h) => ({ startTime: new Date(h.t).toISOString(), shortForecast: h.short || "", probabilityOfPrecipitation: { value: h.pop || 0 } }));
  const A = placeAlerts(place, data.alerts, now), RN0 = data.radar || null, O = data.obs || {}, LT = assess(place, strikesOf(data), now), LH = LT.hold, watchMi = place.watchMi || 30, WN = WETNOW(O.cond, data.wet, now);
${card}
  let cause = warn ? "warn" : watch ? "watch" : _heat ? "heat" : soon ? "soon" : (near && near.d<=watchMi) ? "nearwarn" : (RN0&&!RN0.none&&!RN0.light&&RN0.d<=watchMi) ? "radar" : "";
  // the page's other hands on the card, in the order they win: the lightning clock (TAKE ACTION, or HEADS UP inside 30 miles when the card is clear),
  // rain within 30 miles headed in (HEADS UP when clear), moderate or major river flooding within 40 miles (HEADS UP when clear)
  if (LH) { key = "action"; why = ${ltgIn}; cause = "lightning"; }
  else if (LT.near && LT.near.d <= LTG_WATCH_MI && key === "clear") { key = "headsup"; why = ${ltgNear}; cause = "lightning-near"; }
  const R30 = rain30(data.rain30, RN0);
  if (R30.wet && key === "clear") { key = "headsup"; why = R30.txt || why; cause = "rain"; }
  const RV = (data.rivers || []).filter((g) => (g.level || 0) >= 3).sort((a, b) => (b.level || 0) - (a.level || 0))[0];
  if (RV && key === "clear") { key = "headsup"; why = RV.name + (RV.now ? " is at " : " is forecast to reach ") + (RV.level >= 4 ? "major flooding" : "moderate flooding") + (!RV.now && RV.crest ? ", cresting near " + (+RV.crest[1]).toFixed(1) + " ft around " + hhmm(new Date(RV.crest[0])) : "") + ". Low roads and areas along the river flood first."; cause = "river"; }
  return { key, word: WORD[key], why, nh, np, cause, heat: _heat, ltg: LT, rain: R30, wetNow: WN, mine: A.mine, near: A.near, soon: soon ? { t: +new Date(soon.startTime), short: soon.shortForecast } : null, nearWarn: near && near.d <= watchMi ? { d: near.d, event: near.a.properties.event, key: vtecKey(near.a) } : null };
}
const strikesOf = (data) => (data.strikes || []).map((s) => ({ lat: +s.lat, lon: +s.lon, t: +new Date(s.t || s.time) }));
export function lightning(place, data, now){ _setNow(now); return assess(place, strikesOf(data || {}), _now()); }
export function rainNear(place, data, now){ _setNow(now); return rain30((data || {}).rain30, (data || {}).radar || null); }
export function dayCalls(place, data, now){ _setNow(now); now = _now(); const hours = hoursFrom(data || {}, now);
  return daysFrom(data || {}).map((x) => { const [k, word, why] = callOf(x, hours); return { date: x.date, d: x.d, i: x.date ? Math.round(_dayN(x.date) - _dayN(now)) : null, lvl: LVL[k], key: k, word, why }; }); }
export function whatsNext(place, data, now){ _setNow(now); now = _now(); data = data || {}; const O = data.obs || {};
  return SDR_STORY(hoursFrom(data, now), daysFrom(data), data.spc || [], now, WETNOW(O.cond, data.wet, now)); }
export function nowLabel(place, data, now){ _setNow(now); now = _now(); data = data || {}; const O = data.obs || {}; const wn = WETNOW(O.cond, data.wet, now), V = O.vis;
  return wn === "snow" ? "SNOW NOW" : wn === "mix" ? "WINTRY MIX" : wn ? "RAIN NOW" : (V != null && V < 3) ? (V <= 0.25 ? "DENSE FOG" : V < 1 ? "FOG" : "LOW VISIBILITY") : ""; }
// every alert covering the place: the card's level for it (a listed warning or a Tornado Watch → TAKE ACTION; any other warning, watch, advisory or statement → HEADS UP) and the page's push words
const NEVER = /^(911 Telephone Outage|Administrative Message|Blue Alert|Child Abduction Emergency|Civil Danger Warning|Civil Emergency Message|Evacuation - Immediate|Evacuation Immediate|Hazardous Materials Warning|Law Enforcement Warning|Local Area Emergency|Nuclear Power Plant Warning|Radiological Hazard Warning|Shelter In Place Warning|Test Message|Test)$/;
export const vtecKey = (a) => { const P = a.properties || {}, vt = String(((P.parameters || {}).VTEC || [])[0] || ""), k = vt.split(".").slice(2, 6).join("."); return k || (P.event === "Special Weather Statement" ? "sws:" + shortLine(a).toLowerCase() : a.id || P.headline || ""); };
export function alertStories(place, data, now){
  _setNow(now); now = _now(); const A = placeAlerts(place, (data || {}).alerts, now), out = [];
  for (const a of A.mine) { const P = a.properties || {}, ev = String(P.event || ""); if (NEVER.test(ev) || skipStatement(ev)) continue;
    const onset = +new Date(P.onset || P.effective || 0), future = !SF(ev) && onset > now + 6 * 3600e3;   // the page shows a far-off onset as "later", not on the card
    const ta = (isWarn(a) || ev === "Tornado Watch") && !future, hu = !ta && (/Warning$|Emergency$/.test(ev) || isWatch(a) || rankOf(ev) >= 1.5);
    if (!ta && !hu) continue;
    const ends = P.ends || P.expires; let title, body, target = "#status";
    if (ta) { const why = \`\${ev} until \${hhmm(new Date(ends))}. \${ev === "Tornado Watch" ? "Tornadoes are possible. Know where you would shelter and be ready to move fast if a warning is issued." : WARNDO(ev) || "Get crews and events under cover."}\`; [title, body, target] = CALLWORDS.action(place.name, why); }
    else { const X = parts(P.description); [title, body] = ALERTWORDS(ev, ends, X); if (future) body = \`Starts \${whenTxt(onset)}. \` + body; target = "#sdrgo-ab"; }
    out.push({ key: "official:" + vtecKey(a), lvl: ta ? 2 : 1, event: ev, title, body, target, ends: ends ? +new Date(ends) : null, future, a }); }
  return out;
}
const dayName = (d, now) => { const n = Math.round(_dayN(d) - _dayN(now)); return n <= 0 ? "today" : n === 1 ? "tomorrow" : n < 7 ? _fmt(d, { weekday: "long" }) : _fmt(d, { weekday: "short", month: "short", day: "numeric" }); };
const localHM = (now) => _h(now) * 60 + _m(now);
export const words = { CALLWORDS, ALERTWORDS, WARNDO, RULES, slotOf, rankOf, wantOf, hhmm, whenTxt, cap, dayName, localHM, dayKey: _day };
`;
fs.writeFileSync(path.join(here, "engine.mjs"), out);
console.log("engine.mjs written:", out.split("\n").length, "lines");
