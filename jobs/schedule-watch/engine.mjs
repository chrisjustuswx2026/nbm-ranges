// Schedule Watch engine, generated from site/greenville/index.html by jobs/schedule-watch/build.mjs. Do not edit: edit the page, rebuild.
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
  const r10=n=>Math.round(n/10)*10, H12=h=>h===0?"midnight":h===12?"noon":(h%12)+(h<12?" AM":" PM");
  const tfmt=d=>{ const h=_h(d), m=_m(d); return m?`${h%12||12}:${String(m).padStart(2,"0")} ${h<12?"AM":"PM"}`:H12(h); };
  const ICON=["✅","⚠️","⛔"], WORD=["looking good","heads up","take action"];
  const cap=t=>t[0].toUpperCase()+t.slice(1);
  const ALLST=[16,10,7,4,1], stepsOf=e=>Array.isArray(e&&e.steps)?e.steps.filter(x=>ALLST.includes(x)):ALLST.slice();
export function rate(e,H,now){ if(now!=null) _setNow(now); const s=+new Date(e.start), en=e.end?+new Date(e.end):s+2*3600e3; if(!H||!H.length) return null;
    const W=H.filter(h=>h.t>=s-30*60e3&&h.t<en); if(!W.length) return null;
    const pop=Math.max(...W.map(h=>h.pop)), th=W.some(h=>h.code>=95), snow=W.some(h=>(h.code>=71&&h.code<=77)||h.code===85||h.code===86), fz=W.some(h=>h.code===56||h.code===57||h.code===66||h.code===67);
    const gust=Math.round(Math.max(...W.map(h=>h.gust))), hi=Math.round(Math.max(...W.map(h=>h.temp))), lo=Math.round(Math.min(...W.map(h=>h.temp)));
    const wet=W.filter(h=>h.pop>=Math.max(30,pop-25)); const win=wet.length&&wet.length<W.length?`${H12(_h(new Date(wet[0].t)))}–${H12((_h(new Date(wet[wet.length-1].t))+1)%24)}`:"";
    const far=s-_now()>7*864e5;
    let lv=0; const why=[];
    if(th&&pop>=50){ lv=2; why.push(`Storms likely (${r10(pop)}%)`); } else if(th){ lv=Math.max(lv,1); why.push(`Storms possible (${r10(pop)}%)`); }
    if(!th&&(snow||fz)&&pop>=30){ lv=Math.max(lv,pop>=60?2:1); why.push(`${fz?"Freezing rain":"Snow"} ${pop>=60?"likely":"possible"} (${r10(pop)}%)`); }
    if(!th&&!snow&&!fz){ if(pop>=80){ lv=Math.max(lv,2); why.push(`Rain likely (${r10(pop)}%)`); } else if(pop>=60){ lv=Math.max(lv,1); why.push(`Rain likely (${r10(pop)}%)`); } else if(pop>=40){ lv=Math.max(lv,1); why.push(`Rain possible (${r10(pop)}%)`); } }
    if(gust>=40){ lv=2; why.push(`Gusts to ${gust} mph`); } else if(gust>=25){ lv=Math.max(lv,1); why.push(`Breezy, gusts to ${gust}`); }
    if(hi>=100){ lv=2; why.push(`Dangerous heat, ${hi}°`); } else if(hi>=92){ lv=Math.max(lv,1); why.push(`Hot, ${hi}°`); }
    if(lo<=32){ lv=Math.max(lv,1); why.push(`Cold, ${lo}°`); }
    /* v443 an outdoor event isn't all clear when rain is likely in the hours just before or after it */ const N2=H.filter(h=>h.t>=s-2*3600e3&&h.t<en+2*3600e3), np=N2.length?Math.max(...N2.map(h=>h.pop)):0; if(np>=40&&np>pop&&!(th&&pop>=50)){ lv=Math.max(lv,1); why.push(`Rain chances up to ${r10(np)}% in the hours around it`); }
    if(far&&lv>1) lv=1;
    const good=pop<20&&np<30?"dry":pop<40&&np<40?"mostly dry":"";
    /* v451 a 20–39% rain chance is worth watching, not all clear */ const wt=!lv&&!snow&&!fz&&(pop>=20||np>=30);
    const reason=wt?`Watching · could be a passing shower or drizzle (${r10(Math.max(pop,np))}%) · ${hi===lo?hi:`${lo}–${hi}`}°`:lv?`${why.slice(0,2).join(" · ")}${win&&pop>=40?` · ${win}`:""}`:`Looks good · ${hi===lo?hi:`${lo}–${hi}`}°${good?`, ${good}`:""}`;
    return {lv,pop:r10(pop),th,gust,hi,lo,reason:(far?"Early look · ":"")+reason,far,wt,src:H.src||"om"}; }
export function decide(e,R,n,now,mode,send){ _setNow(now); const s=+new Date(e.start); if(!R||s<now||s-now>16*864e5) return; n=n||(e.n=e.n||{}); const M=mode||"changes"; if(M==="off") return;
    const when=`${dayName(s)}${_h(new Date(s))||_m(new Date(s))?" at "+tfmt(new Date(s)):""}`, dl=(s-now)/864e5;
    const say=R.long?R.reason.replace(/^Long range · /,"The long-range outlook ").replace(/\.?$/,".").replace("The long-range outlook first look","First long-range look"):R.lv?`${R.lv===2?"Take action":"Heads up"}: ${R.reason}.`:`Looking good: ${R.reason.replace(/^(Early look · )?Looks good · /,"")}.`;
    // what we last TOLD them is the yardstick, not the last forecast we saw. Small wiggles (40% to 30%) never alert;
    // they add up quietly until they matter.
    const told=()=>({pop:R.pop,lv:R.lv,hi:R.hi,lo:R.lo,th:!!R.th,gust:R.gust,lean:R.lean||null,src:R.src||"om",at:R.at||null});
    if(n.pop===undefined){ Object.assign(n,told(),{ms:{}}); if(R.long){ n.pop=null; n.lv=null; }
      ALLST.forEach(d=>{ if(dl<=d) n.ms[d]=1; }); return; }
    /* v443 a change of forecast source is not a change in the weather: take the new numbers quietly, no "looking drier" alert */ if(!R.long&&((n.src||"om")!==(R.src||"om")||(n.at&&R.at&&n.at!==R.at)||(!n.at&&R.at))){ Object.assign(n,told()); return; }
    n.ms=n.ms||{};
    const sent=(t,bd)=>{ send(t,bd.slice(0,180),"sw-"+e.id); Object.assign(n,told()); if(R.long){ n.pop=null; n.lv=null; } };
    // 1) real changes, in every mode
    if(R.long){ if(n.lean&&R.lean&&n.lean!==R.lean){ sent(`🔭 ${e.name}: long-range update`,`${cap(when)}: ${say}`); return; } if(!n.lean) n.lean=R.lean; }
    else { if(n.pop==null){ Object.assign(n,told()); }
      const C=[]; const dp=R.pop-n.pop, dh=R.hi-(n.hi==null?R.hi:n.hi), dg=R.gust-(n.gust==null?R.gust:n.gust);
      if(R.th&&!n.th&&R.pop>=30) C.push({w:5,t:`${ICON[Math.max(1,R.lv)]} ${e.name}: storms now in the forecast`,b:`${cap(when)}: storms now ${R.pop>=50?"likely":"possible"} (${R.pop}%)${R.gust>=25?`, gusts to ${R.gust} mph`:""}. Lightning is the main risk.`});
      else if(!R.th&&n.th) C.push({w:3,t:`✅ ${e.name}: storms dropped from the forecast`,b:`${cap(when)}: no thunder in the forecast now. ${R.lv?R.reason+".":"Looks good."}`});
      if(Math.abs(dp)>=20&&Math.max(R.pop,n.pop)>=30){ const rs=/^(Early look · )?Rain/.test(R.reason)?(R.reason.match(/ · (\d.*)$/)?` Most likely ${R.reason.match(/ · (\d.*)$/)[1]}.`:""):` ${R.reason}.`;
        C.push({w:4,t:dp>0?`${ICON[Math.max(1,R.lv)]} ${e.name}: rain chance up`:`✅ ${e.name}: looking drier`,b:`${cap(when)}: rain chance ${dp>0?"up":"down"} to ${R.pop}% (was ${n.pop}%).${R.lv?rs:" Looks good."}`}); }
      if(Math.abs(dh)>=8) C.push({w:3,t:`${dh<0?"🥶":"🥵"} ${e.name}: looking ${dh<0?"colder":"warmer"}`,b:`${cap(when)}: high now ${R.hi}° (was ${n.hi}°)${R.lo<=36&&dh<0?`, down to ${R.lo}° during your event`:""}. ${dh<0?"Bring layers.":R.hi>=90?"Plan water and shade.":""}`.trim()});
      if((R.gust>=40&&n.gust<40)||(Math.abs(dg)>=15&&Math.max(R.gust,n.gust)>=30)) C.push({w:2,t:`💨 ${e.name}: ${dg>0?"windier":"less windy"}`,b:`${cap(when)}: gusts ${dg>0?"up":"down"} to ${R.gust} mph (was ${n.gust}).${R.gust>=30?" Secure tents and canopies.":""}`});
      if(!C.length&&R.lv===2&&n.lv<2) C.push({w:4,t:`⛔ ${e.name}: take action`,b:`${cap(when)}: ${R.reason}.`});
      /* v444 no flip-flop alerts: a change has to hold on a check at least 40 minutes later before anyone is buzzed. Storms turning likely, or TAKE ACTION within 6 hours of the event, still go right away. */
      if(!C.length) delete n.pend; else { const urgent=(R.th&&R.pop>=50&&!n.th)||(R.lv===2&&n.lv<2&&s-now<6*3600e3);
        if(!urgent){ if(!n.pend||Math.abs(n.pend.pop-R.pop)>=20||n.pend.lv!==R.lv){ n.pend={pop:R.pop,lv:R.lv,t:now}; return; } if(now-n.pend.t<40*60e3) return; } delete n.pend; }
      if(C.length){ C.sort((x,y)=>y.w-x.w); const top=C[0]; const more=C.slice(1).map(c=>c.t.replace(/^\S+ [^:]+: /,"")).join(", "); sent(top.t,top.b+(more?` Also ${more}.`:"")); ALLST.forEach(d=>{ if(dl<=d) n.ms[d]=1; }); return; } }
    // 2) the check-ins this event is signed up for (16, 10, 7, 4 and 1 day out; each can be switched off), in every mode but off
    const ST=stepsOf(e);
    // 3) each check-in says "Looking good" or the heads-up as it stands, changed or not; then a note the morning of
    const LAB={16:"16 days out · early look",10:"10 days out",7:"One week out",4:"4 days out",1:"Tomorrow"};
    for(const d of ALLST){ if(dl<=d&&dl>d-1.5&&!n.ms[d]){ n.ms[d]=1; if(!ST.includes(d)) continue;
      const later=ST.filter(x=>x<d)[0], nxt=later?(later===1?" Next update the day before.":` Next update at ${later} days.`):"", early=d>=10?" It's early; expect this to change.":"";
      sent(`${R.long?"🔭":ICON[R.lv]} ${LAB[d]}: ${e.name}`,`${say}${early}${nxt}`); return; } }
    const hNow=_h(new Date(now)); if(!R.long&&!n.ms.am&&_day(s)===_day(now)&&hNow>=6&&now<s-60*60e3){ n.ms.am=1; sent(`${ICON[R.lv]} Today: ${e.name}`,say); } }
export const ICONS = ICON, STEPS = ALLST, words = { ICON, WORD };
