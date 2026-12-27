// Status engine, generated from site/greenville/index.html by jobs/status/build.mjs. Do not edit: edit the page, rebuild.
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
  const RULES = { nowWindowH:3, nowPct:60, headsUpWindowH:12, headsUpPrecipPct:40, headsUpPrecipPctSummer:60, summerMonths:[6,7,8,9] };
  const isWarn = a => { const e=String(a.properties.event||""); return /Emergency$/.test(e) || (/Warning$/.test(e) && e!=="Storm Warning" && !/Freeze|Frost|Gale|Small Craft|Hazardous Seas|Heavy Freezing Spray|Brisk Wind|Low Water|Special Marine|Lake Wind|Hurricane Force Wind/.test(e)); };   // v149: avalanche, winter storm, ice storm, flood, wind, heat, cold … all warnings
  const isWatch = a => /Watch|Advisory|Special Weather Statement/.test(a.properties.event);   // routine Statements (rip current, coastal flood, hydrologic) stay in the list/crawl only
const SF=function(ev){ return /^(Flood|Flash Flood|Severe Thunderstorm|Tornado|Special Marine|Snow Squall|Extreme Wind|Dust Storm) Warning$/.test(String(ev||"")); };
  const WARNDO = e => { e=String(e||"");
    if(/Tornado/.test(e)) return "Take shelter now in an interior room on the lowest floor.";
    if(/Avalanche/.test(e)) return "Stay off and out from under steep, snow-covered slopes.";
    if(/Blizzard|Winter Storm|Ice Storm|Lake Effect|Snow Squall|Heavy Snow/.test(e)) return "Avoid travel if you can. Roads will be slick and visibility poor.";
    if(/Flood/.test(e)) return "Never drive through water on a road. Move to higher ground if water rises.";
    if(/Extreme Cold|Wind Chill|Cold Weather/.test(e)) return "Limit time outdoors, dress in layers and protect pipes.";
    if(/Heat/.test(e)) return "Limit outdoor work. Water, shade and rest breaks.";
    if(/High Wind|Extreme Wind|Dust/.test(e)) return "Secure loose items and watch for falling trees and power lines.";
    if(/Red Flag|Fire/.test(e)) return "No outdoor burning. Fires can spread fast.";
    if(/Hurricane|Tropical Storm|Storm Surge/.test(e)) return "Follow local officials. Finish preparations now.";
    return ""; };
  const real = a => { const P=a.properties||{}; if(P.status&&P.status!=="Actual") return false; if(P.messageType==="Cancel") return false; return !/\bTEST\b|THIS IS A TEST|\bEXERCISE\b/i.test([P.event,P.headline,(P.description||"").slice(0,300)].join(" ")); };
  const hhmm = d => { let h=_h(d), m=_m(d), ap=h>=12?"PM":"AM"; h=h%12||12; return h+(m?":"+String(m).padStart(2,"0"):"")+" "+ap; };
  function shortLine(a){
    const P=a.properties, prm=P.parameters||{};
    let t = (prm.NWSheadline&&prm.NWSheadline[0]) || ((P.description||"").match(/HAZARD\.\.\.([^\n]+)/i)||[])[1] || (P.description||"").split(/\.\s/)[0] || "";
    t = t.replace(/\s+/g," ").trim().replace(/^[.\s…]+/,""); if(t&&t===t.toUpperCase()) t=t.toLowerCase();
    t = t.replace(/\b(this|tonight|today|tomorrow|through|until|into|by|during|from|late|early)\b.*$/i,"").replace(/\b(in|across|for|over|near|along|portions of|parts of)\s+[A-Z][\w .,'-]*$/,"").replace(/\b(will|is|are|may|possible|expected|likely|could)\b.*$/i,"").trim();
    t = t.replace(/wind gusts? (?:up to |of |to )?(\d+) mph/i,"$1 mph gusts").replace(/(\w+) size hail/i,"$1-size hail");
    t = t.replace(/\s+and\s+/gi," & ").replace(/[,.;:\s-]+$/,"");
    if(t.length>34){ t=t.slice(0,35); t=t.slice(0,t.lastIndexOf(" ")); }
    for(let k=0;k<3;k++) t = t.replace(/\s+(&|and|the|of|with|to|over|in|across|for|near|along|above|at|on)$/i,"");
    t = t.replace(/\b\w/g, c=>c.toUpperCase()).replace(/\bMph\b/g,"mph");
    return t || P.event;
  }
  const RIVQ=(a,d,now)=>{ try{ const P=a&&a.properties||{}; if(P.event!=="Flood Warning") return false; const m=((P.parameters&&P.parameters.VTEC)||[]).join(" ").match(/\/O\.(\w+)\.(\w{4})\.FL\.W\.(\d{4})\./); if(!m) return false;
    if(!(d>10)) return false; const tx=String(P.description||"")+" "+String(P.headline||""), lv=/\bmajor flooding (is|was)? ?(forecast|occurring|expected|ongoing)/i.test(tx)?3:/\bmoderate flooding (is|was)? ?(forecast|occurring|expected|ongoing)/i.test(tx)?2:1; if(lv>=3) return false;
    let first=Math.min(...[P.sent,...(P.references||[]).map(r=>r&&r.sent)].map(t=>+new Date(t)).filter(x=>isFinite(x)&&x>0)); if(!isFinite(first)) return false;
    const st=first;   /* the page also remembers a rise on the phone; the server keeps no such memory here */
    return (now-st)/36e5 > (lv>=2?48:12); }catch(e){ return false; } };
const WETNOW=function(cond,W,now){ try{ const c=String(cond||"");
  if(/sleet|freez|ice|mix/i.test(c)) return "mix"; if(/snow|flurr/i.test(c)) return "snow"; if(/rain|shower|drizzle|sprinkle|thunder|storm/i.test(c)) return "rain";
  if(W&&W.wet&&now-(W.at||0)<40*60000){ const h=(W.hits||[]).filter(x=>(x.mi||99)<=8)[0]; if(h) return /snow|flurr/i.test(h.txt||"")?"snow":/sleet|freez|ice/i.test(h.txt||"")?"mix":"rain"; }
  return ""; }catch(e){ return ""; } };
  const clean=t=>String(t||"").replace(/\s*\n\s*/g," ").replace(/\s{2,}/g," ").replace(/\b(the )?National Weather Service( in [A-Z][\w .\/-]+?)?( has (issued|extended|continued|cancelled))?/gi,"").replace(/\bNWS\b/g,"").replace(/\bNOAA\b/g,"").trim();
  const sent=t=>{ t=clean(t); if(!t) return ""; if(t===t.toUpperCase()) t=t.toLowerCase(); t=t[0].toUpperCase()+t.slice(1); return /[.!?]$/.test(t)?t:t+"."; };
  function parts(desc){ const o={}; const re=/\*\s*(WHAT|WHERE|WHEN|IMPACTS?|ADDITIONAL DETAILS)\.\.\.([\s\S]*?)(?=\n\s*\*\s*[A-Z ]+\.\.\.|$)/g; let m; while((m=re.exec(desc||""))) o[m[1].replace(/S$/,"").replace("IMPACT","IMPACT")]=sent(m[2]); if(!o.WHAT){ const hz=(String(desc||"").match(/HAZARD\.\.\.([^\n]+)/i)||[])[1]; o.WHAT=hz?sent(hz):sent(String(desc||"").split(/\n\s*\n/)[0]).slice(0,320); } if(!o.IMPACT){ const im=(String(desc||"").match(/IMPACT\.\.\.([^\n]+(?:\n(?!\n)[^\n]+)*)/i)||[])[1]; if(im) o.IMPACT=sent(im); } return o; }
  const tm=d=>{ d=new Date(d); const h=_h(d), m=_m(d); return m===0&&h===12?"noon":m===0&&h===0?"midnight":d.toLocaleTimeString("en-US",{timeZone:_tz,hour:"numeric",minute:m?"2-digit":undefined}); };
  const dayOf=d=>{ const n=Math.round(_dayN(d)-_dayN(_now())); return n===0?"today":n===1?"tomorrow":_fmt(d,{weekday:"long"}); };   // the page's dayOf, in the place's zone
  const whenTxt=d=>{ const x=dayOf(d); return `${tm(d)} ${x==="today"?"today":x}`; };
const ALERTWORDS=(ev,ends,X)=>[`${ev}${ends?` until ${whenTxt(ends)}`:""}`, `${(w=>{ w=String(w||"").trim(); if(w.length<=130) return w; const c=w.slice(0,130), i=Math.max(c.lastIndexOf(". "),c.lastIndexOf("! ")); return i>40?c.slice(0,i+1):c.replace(/\s+\S*$/,"")+"…"; })(X.WHAT)} Tap for the briefing.`.trim()];
const rankOf=ev=>/Emergency/.test(ev)?6:/Warning/.test(ev)?5:ev==="Tornado Watch"?5:/Watch/.test(ev)?3:/Statement$/.test(ev)?1.5:2;
const skipStatement=ev=>/Statement$/.test(ev)&&!/^(Special Weather|Rip Current|Beach Hazards) Statement$/.test(ev);
const wantOf=top=>top>=5?"action":top>=3?"headsup":null;
const slotOf=hm=>hm >= 500 && hm < 540 ? "am" : hm >= 980 && hm < 1020 ? "pm" : null;
const CALLWORDS={ action:(SITE,why)=>[`🔴 TAKE ACTION · ${SITE}`, `${why} Tap for radar.`.slice(0, 180), ".radar"], headsup:(SITE,why)=>[`🟡 HEADS UP · ${SITE}`, `${why}`.slice(0, 180), "#status"], clear:(SITE,why)=>[`🟢 ALL CLEAR · ${SITE}`, `The warning has ended. ${why}`.slice(0, 180), "#status"] };
  const r5 = n => Math.max(5, Math.round(n/5)*5), g5 = n => Math.ceil(n/5)*5;
  const _r10=v=>v==null?v:(v<10?0:Math.round(v/10)*10);
  const hoursOf=(x,H)=>{ const day=_day(x.date||_now()); return (H||[]).filter(h=>_day(h.t)===day); };   // the page's hoursOf, in the place's zone
  const callOf = (x0,HRS) => { const x=Object.assign({},x0,{pp:_r10(x0.pp),ppN:_r10(x0.ppN),thunder:_r10(x0.thunder),snowP:_r10(x0.snowP),iceP:_r10(x0.iceP)}); const m=_month(x.date||_now()), rainT=(m>=5&&m<=8)?60:40, r=[], pp=Math.max(x.pp||0,x.ppN||0); let lvl="clear";
    const stormy=x.storm||(x.thunder||0)>=30;
    if(stormy){ r.push(`Storms ${Math.max(pp,x.thunder||0)}%`); lvl = pp>=70 ? "action" : "headsup"; }
    else if(pp>=rainT){ r.push(`Rain ${pp}%`); lvl = (pp>=80 && x.rr && x.rr[1]>=100) ? "action" : "headsup"; }
    if((x.iceP||0)>=20){ r.unshift(`Ice ${x.iceP}%`); lvl="action"; } else if((x.snowP||0)>=30){ r.unshift(`Snow ${x.snowP}%`); if(lvl==="clear") lvl="headsup"; }
    if((x.gust||0)>=45){ r.push(`Gusts ${g5(x.gust)}`); lvl="action"; } else if((x.gust||0)>=30){ r.push(`Gusts ${g5(x.gust)}`); if(lvl==="clear") lvl="headsup"; }
    {      const _H=(()=>{ try{ return hoursOf(x,HRS)||[]; }catch(e){ return []; } })(); const _fl=_H.map(h=>h.feel).filter(v=>v!=null);
      const _wc=_fl.length?Math.min(..._fl):null, _hx=_fl.length?Math.max(..._fl):null;
      if(x.lo!=null&&x.lo<=25){ r.push(`Hard freeze ${x.lo}°`); if(lvl==="clear") lvl="headsup"; } else if(x.lo!=null&&x.lo<=32){ r.push("Freeze"); } else if(x.lo!=null&&x.lo<=36){ r.push("Frost"); }
      if(_wc!=null&&_wc<=9&&!(x.lo!=null&&x.lo<=25)){ r.push(`Wind chill ${_wc}°`); if(lvl==="clear") lvl="headsup"; }
      if(x.hi!=null&&x.hi>=95){ r.push(`Heat ${x.hi}°`); if(lvl==="clear") lvl="headsup"; } else if(_hx!=null&&_hx>=105){ r.push(`Heat index ${_hx}°`); if(lvl==="clear") lvl="headsup"; } }
    if(/fog/i.test(x.short||"")){ r.push("Fog"); if(lvl==="clear") lvl="headsup"; }
    return [lvl, {clear:"ALL CLEAR",headsup:"HEADS UP",action:"TAKE ACTION"}[lvl], r.slice(0,2).join(" · ")]; };
  const POLICY_MI = 10, HOLD_MIN = 30, LTG_WATCH_MI = 30, WINDOW_MIN = 30;
  const mi = (a,b,c,d)=>{ const R=3958.8,t=x=>x*Math.PI/180; const h=Math.sin(t(c-a)/2)**2+Math.cos(t(a))*Math.cos(t(c))*Math.sin(t(d-b)/2)**2; return 2*R*Math.asin(Math.sqrt(h)); };
  const brg = (a,b,c,d)=>{ const t=x=>x*Math.PI/180; const y=Math.sin(t(d-b))*Math.cos(t(c)), x=Math.cos(t(a))*Math.sin(t(c))-Math.sin(t(a))*Math.cos(t(c))*Math.cos(t(d-b)); return ["N","NE","E","SE","S","SW","W","NW"][Math.round(((Math.atan2(y,x)*180/Math.PI)+360)%360/45)%8]; };
  function assess(place, strikes0, now){
    const v = place;
    const strikes = strikes0.filter(s => now - s.t < WINDOW_MIN*60000);
    const dist = strikes.map(s => ({...s, d: mi(v.la,v.lo,s.lat,s.lon), b: brg(v.la,v.lo,s.lat,s.lon)}));
    const inside = dist.filter(s => s.d <= POLICY_MI).sort((a,b)=>b.t-a.t);
    const near = dist.filter(s => s.d <= 50).sort((a,b)=>a.d-b.d)[0] || null;
    const last = inside[0] || null;
    const end = last ? last.t + HOLD_MIN*60000 : null;
    return { v, dist, inside, near, last, end, hold: !!(end && end > now), remaining: end ? Math.max(0, end-now) : 0 };
  }
  function rain30(R, RN0){ if(!R||!R.cls) return {wet:false};
    const M=R&&R.move, MR=R&&R.more, sp=M&&M.sp?M.sp:0, eta=d=>sp?d/sp*60:999, RN=RN0,
      close=R.cls==="near", coming=(R.cls==="wet"&&M&&M.toward&&eta(R.d)<=30)||(R.cls!=="dry"&&MR&&MR.coming&&eta(MR.dist)<=30),
      storms=RN&&!RN.none&&(RN.kind==="storms"||RN.kind==="heavy rain")&&RN.d<=15, wet=close||coming||storms;
    return {wet, close, coming, storms, txt:R.txt||"", d:R.d}; }
function SDR_STORY(H, D, spc, nowMs, wetNow){
  const now=nowMs||_now(), mo=_month(now), summer=mo>=5&&mo<=8, rainT=summer?60:40;
  const day0=_dayN(now);
  const idxOf=d=>Math.round(_dayN(d)-day0);
  const dn=d=>{ const n=idxOf(d), x=new Date(d); if(n<=0) return "today"; if(n===1) return "tomorrow"; const w=_fmt(x,{weekday:"long"}); return n>=7?"next "+w:w; };
  const dns=d=>{ const n=idxOf(d), x=new Date(d); if(n<=0) return "today"; if(n===1) return "tomorrow"; const w=_fmt(x,{weekday:"short"}); return n>=7?"next "+w:w; };
  const hm=d=>{ d=new Date(d); let h=_h(d), ap=h>=12?"PM":"AM"; h=h%12||12; return h+" "+ap; };
  const part=d=>{ const h=_h(d); return h<5?"overnight":h<12?"morning":h<17?"afternoon":h<21?"evening":"night"; };
  const cap=s=>s.charAt(0).toUpperCase()+s.slice(1), lf=s=>s.charAt(0).toLowerCase()+s.slice(1);
  const LVN=["","Marginal","Slight","Enhanced","Moderate","High"];
  spc=spc||[];

  // ---------- 1. next 12 hours ----------
  const h12=(H||[]).filter(h=>+new Date(h.t)-now<12*3600e3 && +new Date(h.t)-now>-3600e3);
  const st=h12.find(h=>(h.thunder||0)>=30||(/thunder|storm/i.test(h.short||"")&&(h.pop||0)>=40)), rn=h12.find(h=>(h.pop||0)>=rainT);
  if(st||rn){ const x=st||rn, t=+new Date(x.t), end=h12.filter(h=>+new Date(h.t)>t).find(h=>(h.pop||0)<30), soon=t-now<90*60e3, lv=spc[0]||0;
    const tail=end?` Winding down by ${hm(end.t)}.`:"";
    if(st) return {level:"headsup",ico:"ts", h: lv>=2?(soon?"Severe storms possible now":`Severe storms possible by ${hm(t)}`):lv===1?(soon?"Isolated severe storms possible":`Isolated severe storms possible by ${hm(t)}`):(soon?"Storms nearby now":`Storms possible by ${hm(t)}`),
      p: (lv>=2?`Level ${lv} of 5 risk. `:lv===1?"Level 1 of 5: a few storms could turn severe; not everyone gets one. ":"")+(lv>=1?"":"Lightning is the main concern.")+tail};
    const _wn=wetNow||"", _W=_wn==="snow"?"Snow":_wn==="mix"?"Wintry mix":"Rain"; if(_wn){ if(soon) return {level:"headsup",ico:_wn==="snow"?"sn":"rn", h: end?`${_W} continues until ${hm(end.t)}`:`${_W} continues into the night`, p: end?`Drying out by ${hm(end.t)}.`:"Lasting into the night."}; return {level:"headsup",ico:_wn==="snow"?"sn":"rn", h:`More ${_W.toLowerCase()} around ${hm(t)}`, p:`${_W} now, with more around ${hm(t)}.`+(end?` Clearing by ${hm(end.t)}.`:" Lasting into the night.")}; } return {level:"headsup",ico:"rn", h: soon?"Rain arriving now":`Rain moves in around ${hm(t)}`, p: end?`Clearing by ${hm(end.t)}.`:"Lasting into the night."}; }

  { const _wn=wetNow||""; if(_wn){ const _w=_wn==="snow"?"snow":_wn==="mix"?"wintry mix":"rain"; return {level:"clear",ico:_wn==="snow"?"sn":"rn", h:`Light ${_w} for now`, p:`Spotty ${_w} at times; nothing steady in the next 12 hours.`}; } }
  // ---------- 2. events over 10 days ----------
  const days=(D||[]).slice(0,10).map((x,i)=>Object.assign({i:x.date!=null?idxOf(x.date):i},x));
  const ev=[];
  days.forEach((x,k)=>{ const i=x.i, pp=Math.max(x.pp||0,x.ppN||0), lv=spc[i]||0, far=i>=7, w=far?0.6:(1-0.015*Math.max(0,i));
    const add=(type,ico,score,fact,rank)=>ev.push({type,ico,score:score*(/snow|ice|severe/.test(type)?Math.max(w,0.9):w),fact,i,date:x.date,x,wet:/rain|storm|severe/.test(type),rank});
    if(lv>=2) add("severe","ts",70+lv*12,`Level ${lv} of 5 (${LVN[lv]}) severe risk.`,5);
    else if(lv===1) add("severe","ts",66,`Level 1 of 5: isolated severe storms possible; not everyone gets one.`,5);
    else if((x.thunder||0)>=30||(x.storm&&(x.thunder||0)>=20&&pp>=rainT)) add("storms","ts",55+(x.thunder||pp)/3+(lv===1?8:0),`${pp}% chance.${lv===1?" Isolated severe storms possible.":" Lightning is the main concern."}`,4);
    else if(pp>=rainT){ const heavy=x.rr&&x.rr[1]>=100; add(heavy?"heavy rain":"rain","rn",(heavy?55:30)+pp/3,heavy?`Around ${(x.rr[1]/100).toFixed(1)}" for most.`:`${pp}% chance${x.rr&&x.rr[1]>=10?`, around ${(x.rr[1]/100).toFixed(2)}"`:""}.`,heavy?4:2); }
    if((x.iceP||0)>=20) add("ice","frost",95+x.iceP/2,`${x.iceP}% chance of icing.`,6);
    else if((x.snowP||0)>=30) add("snow","frost",85+x.snowP/2,`${x.snowP}% chance of snow.`,6);
    if(x.lo!=null&&x.lo<=25) add("hard freeze","frost",45+(25-x.lo)*2,`Low near ${x.lo}°.`,3);
    { const fl=(H||[]).filter(h=>idxOf(h.t)===i&&h.feel!=null).map(h=>h.feel);
      if(fl.length&&Math.min(...fl)<=9&&!(x.lo!=null&&x.lo<=25)) add("bitter cold","frost",48+(9-Math.min(...fl))*2,`Wind chill near ${Math.min(...fl)}°.`,3);
      if(x.hi!=null&&x.hi>=95) add("heat","sun",50+(x.hi-95)*4,`High near ${x.hi}°.`,3);
      else if(fl.length&&Math.max(...fl)>=105) add("heat","sun",50+(Math.max(...fl)-105)*4,`Heat index near ${Math.max(...fl)}°.`,3); }
    if((x.gust||0)>=35&&!(x.storm||(x.thunder||0)>=30)) add("wind","wind",40+(x.gust-35),`Gusts to ${Math.ceil(x.gust/5)*5} mph.`,2);
    const prev=days[k-1]; if(prev&&prev.hi!=null&&x.hi!=null&&Math.abs(prev.hi-x.hi)>=15) add(prev.hi>x.hi?"much colder":"much warmer",prev.hi>x.hi?"wind":"sun",35+Math.abs(prev.hi-x.hi),`${prev.hi}° to ${x.hi}°.`,1);
  });
  // merge back-to-back days of the same kind into stretches
  ev.sort((a,b)=>a.i-b.i);
  { const sw=e=>/^much (colder|warmer)$/.test(e.type); const other=ev.some(e=>!sw(e)&&e.i<=6);
    for(let k=ev.length-1;k>=0;k--){ const e=ev[k]; if(!sw(e)) continue; const back=ev.find(f=>sw(f)&&f.i===e.i-1&&f.type!==e.type); const haz=ev.some(f=>!sw(f)&&Math.abs(f.i-e.i)<=1);
      if(other||back||haz) ev.splice(k,1); } }
  const merged=[]; ev.forEach(e=>{ const last=merged.find(m=>m.type===e.type&&m.end===e.i-1) || merged.find(m=>m.wet&&e.wet&&m.end===e.i-1);
    if(last){ last.end=e.i; last.endDate=e.date; if(e.score>last.score){ last.score=e.score; last.fact=e.fact; last.type=e.rank>last.rank?e.type:last.type; last.ico=e.rank>last.rank?e.ico:last.ico; last.rank=Math.max(e.rank,last.rank); } }
    else merged.push(Object.assign({end:e.i,endDate:e.date},e)); });
  const when=m=>{ if(m.end>m.i) return `${dns(m.date)}–${dns(m.endDate)}`;
    const hrs=(H||[]).filter(h=>idxOf(h.t)===m.i&&(h.pop||0)>=rainT); const mx=hrs.length?Math.max(...hrs.map(h=>h.pop||0)):0, core=hrs.find(h=>(h.pop||0)>=mx-15)||hrs[0]; return hrs.length&&m.wet&&m.i<=2 ? `${dn(m.date)} ${part(core.t)}`.replace("today evening","this evening").replace("today afternoon","this afternoon").replace("today morning","this morning").replace("today night","tonight") : dn(m.date); };
  const label=m=>({severe:"Severe storms",storms:"Storms",rain:"Rain","heavy rain":"Heavy rain",snow:"Snow",ice:"Ice","hard freeze":"Hard freeze",freeze:"Freeze",heat:"Heat",wind:"Windy","much colder":"Much colder","much warmer":"Much warmer","bitter cold":"Bitter cold"})[m.type];
  const phrase=m=>{ let w=when(m); if(/freeze|bitter/.test(m.type||"")&&/^today\b/i.test(w)) w=w.replace(/^today/i,"tonight"); return `${label(m)} ${w}`; };

  // ---------- 3. tell the story ----------
  const near=merged.filter(m=>m.i<=6), all=merged;
  if(!all.length){
    const lowPop=days.filter(x=>Math.max(x.pp||0,x.ppN||0)>=20);
    /* the page tries its week story here (first frost, big cooldown): a quiet-week headline, never a push */
    if(!lowPop.length) return {level:"clear",ico:"sun",h:`Dry for the next ${days.length||10} days`,p:"No weather concerns."};
    const f=lowPop[0]; return {level:"clear",ico:f.i<=1?"pc":"sun",h:f.i<=1?"Mostly dry":`Dry through ${dn(days[Math.max(0,f.i-1)].date)}`,p:`Only a small rain chance ${dn(f.date)} (${Math.max(f.pp||0,f.ppN||0)}%).`}; }
  const big=all.slice().sort((a,b)=>b.score-a.score)[0];
  const wetN=all.filter(m=>m.wet).length;
  const lvl=near.length?"headsup":"clear";
  const lead=(near.length?near:all);
  const quietTill=m=>m.i>=2?` Dry until then.`:"";
  // only far-range (days 8–10) events: green with a heads-up for later
  if(!near.length) return {level:"clear",ico:"sun",h:"Quiet this week",p:`Watching ${lf(phrase(big))}: ${big.fact.charAt(0).toLowerCase()+big.fact.slice(1)}`};
  { const farTop=all.find(m=>m.i>=7&&/^(snow|ice)$/.test(m.type)); const nearTop=near.find(m=>/^(snow|ice|severe|heavy rain)$/.test(m.type)); if(farTop&&!nearTop){ const n0=near.slice().sort((a,b)=>b.score-a.score)[0]; return {level:"headsup",ico:farTop.ico,h:cap(phrase(farTop)),p:`${farTop.fact} ${n0?cap(label(n0).toLowerCase()+" "+when(n0))+" first.":""}`.trim()}; } }
  if(wetN>=3) { const first=all.find(m=>m.wet); return {level:"headsup",ico:big.ico,h:"Unsettled stretch ahead",p:`${wetN} rain chances in 10 days, starting ${dn(first.date)}. Biggest: ${lf(phrase(big))}.`}; }
  const TOP=/^(snow|ice|severe|heavy rain)$/; const byScore=lead.slice().sort((a,b)=>b.score-a.score);
  if(TOP.test(byScore[0].type)&&!(byScore[1]&&TOP.test(byScore[1].type))){ const m=byScore[0]; return {level:lvl,ico:m.ico,h:cap(phrase(m)),p:m.fact+quietTill(m)}; }
  const top2=byScore.slice(0,2).sort((a,b)=>a.i-b.i);
  if(top2.length===1 || top2[1].score<top2[0].score*0.45 && top2[1]!==big){ const m=big.i<=6?big:top2[0];
    return {level:lvl,ico:m.ico,h:cap(phrase(m)),p:m.fact+quietTill(m)}; }
  const [a,b]=top2, same=a.wet&&b.wet;
  const h= same ? `${phrase(a)}, more ${b.type==="rain"?"rain":label(b).toLowerCase()} ${when(b)}` : `${phrase(a)}, ${label(b).toLowerCase()} ${when(b)}`;
  return {level:lvl,ico:big.ico,h:cap(h),p:`${cap(dn(big.date))}: ${big.fact.charAt(0).toLowerCase()+big.fact.slice(1)}`.replace(": level",": level")};
}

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
    const mine = A.mine;
    const _fut=a=>{ if(a&&a.properties&&SF(a.properties.event)) return false; const o=a&&a.properties&&(a.properties.onset||a.properties.effective); return !!o&&+new Date(o)>now+6*3600e3; }, _ud=d=>{ d=new Date(d); const n=Math.round(_dayN(d)-_dayN(now)); return hhmm(d)+(n<=0?"":n===1?" tomorrow":" "+_fmt(d,{weekday:"long"})); };
    const _wr=ev=>{ const L=["Tornado Warning","Extreme Wind Warning","Flash Flood Warning","Severe Thunderstorm Warning","Hurricane Warning","Storm Surge Warning","Ice Storm Warning","Blizzard Warning","Winter Storm Warning","High Wind Warning","Flood Warning","Excessive Heat Warning","Extreme Heat Warning"]; const i=L.indexOf(ev); return i<0?L.length:i; };
    const warn = mine.filter(a=>isWarn(a)&&!_fut(a)).sort((a,b)=>_wr(a.properties.event)-_wr(b.properties.event))[0]||mine.find(a=>a.properties.event==="Tornado Watch"&&!_fut(a)), watch = mine.find(a=>isWatch(a)&&!_fut(a)), later = mine.find(a=>isWarn(a)&&_fut(a))||mine.find(a=>isWatch(a)&&_fut(a)&&a.properties.event!=="Special Weather Statement");
    const _rq=a=>!!RIVQ(a,(nearestWarning([a])||{}).d,now), near = nearestWarning(A.near.filter(a=>isWarn(a)&&!_rq(a))), nearRiv = nearestWarning(A.near.filter(a=>isWarn(a)&&_rq(a)));   /* v465 */
    const summer = RULES.summerMonths.includes(_month(now)+1);
    const laPct = summer ? RULES.headsUpPrecipPctSummer : RULES.headsUpPrecipPct;
    const soon = hp.slice(0,RULES.nowWindowH).find(h=>(h.probabilityOfPrecipitation.value||0)>=RULES.nowPct);
    const nextWet = hp.find(h=>(h.probabilityOfPrecipitation.value||0)>=RULES.headsUpPrecipPct);
    let key, why, nh, np, ni;
    if (warn) {
      key="action"; why = `${warn.properties.event} until ${hhmm(new Date(warn.properties.ends||warn.properties.expires))}. ${warn.properties.event==="Tornado Watch"?"Tornadoes are possible. Know where you would shelter and be ready to move fast if a warning is issued.":WARNDO(warn.properties.event)||"Get crews and events under cover."}`;
      ni="ts"; nh = `All clear after ${hhmm(new Date(warn.properties.ends||warn.properties.expires))}`; np = "Hold until the warning ends.";
    } else if (watch || soon || (near && near.d<=watchMi) || (RN0&&!RN0.none&&!RN0.light&&RN0.d<=watchMi)) {
      key="headsup"; const RN=RN0&&!RN0.none&&!RN0.light&&RN0.d<=watchMi?RN0:null;
      why = watch ? `${watch.properties.event==="Special Weather Statement"?shortLine(watch):watch.properties.event}${(()=>{ const on=+new Date(watch.properties.onset||watch.properties.effective||0); return on>now+5*60e3?` starts ${_ud(watch.properties.onset)}, until ${_ud(watch.properties.ends||watch.properties.expires)}`:` until ${_ud(watch.properties.ends||watch.properties.expires)}`; })()}.` :
            RN ? (RN.d<3 ? `${cap(RN.kind)} at ${place.name} right now.` : RN.heavy ? `Storms within 30 miles: ${Math.round(RN.d)} miles to your ${RN.dir}, closing in. Have the plan ready.` : `Rain in the area: ${Math.round(RN.d)} miles ${RN.dir}${RN.light?", light":""}.`) :
            near && near.d<=watchMi ? `${near.a.properties.event} ${near.d.toFixed(0)} miles away (${(near.a.properties.areaDesc||"").split(";")[0]}).` :
            (()=>{ const t=+new Date(soon.startTime), w=String(soon.shortForecast||"Rain").replace(/\s*(likely|possible|chance)\s*$/i,"").replace(/^(slight )?chance (of )?/i,""), W=w.charAt(0).toUpperCase()+w.slice(1).toLowerCase(); return t<=now+5*60000?`${W} now or starting soon.`:`${W} likely by ${hhmm(new Date(t))}.`; })();
      ni = ico((soon||nextWet||{}).shortForecast||"storm"); nh = soon ? `${soon.shortForecast} ~${hhmm(new Date(soon.startTime))}` : "Watching the next 3 hours"; np = nextWet ? `${nextWet.shortForecast}, ${nextWet.probabilityOfPrecipitation.value}% at ${hhmm(new Date(nextWet.startTime))}.` : "We'll update you before anything gets inside 30 miles.";
    } else {
      key="clear";
      { const RN=RN0; why = RN&&!RN.none&&!RN.light ? `${cap(RN.kind)} ${Math.round(RN.d)} miles to your ${RN.dir}.` : nearRiv&&nearRiv.d<=watchMi&&(!near||nearRiv.d<=near.d) ? `${nearRiv.a.properties.event} ${nearRiv.d.toFixed(0)} miles away (${(nearRiv.a.properties.areaDesc||"").split(";")[0]}): river flooding, nothing here.` : near ? `Nearest warning ${near.d.toFixed(0)} miles away. Nothing here.` : "No watches or warnings nearby."; }
      if(nextWet){ ni = ico(nextWet.shortForecast); nh = `${nextWet.shortForecast} ~${hhmm(new Date(nextWet.startTime))}`; np = `${nextWet.probabilityOfPrecipitation.value}% chance. Quiet until then.`; }
      else { const d2 = days.find(x=>x.pp>=40); ni = d2 ? d2.ico : "sun"; nh = d2 ? `${d2.d==="TONIGHT"?"Tonight":d2.d}: ${d2.pp}% rain` : "Quiet through the week"; np = d2 ? "Dry until then." : "Nothing on the 7-day worth planning around."; }
    }
    if(key==="clear"&&later) why="No watches or warnings in effect right now.";
    let _heat=false; { const wb=O.wbgt; if(wb!=null&&key!=="action"&&!LH){ if(wb>=90){ key="action"; _heat=true; why=`Heat stress: WBGT ${wb}°. Stop or move strenuous outdoor work and activities indoors.`; } else if(wb>=87&&key==="clear"){ key="headsup"; _heat=true; why=`Heat stress: WBGT ${wb}°. Extra water and rest breaks for anyone working outside.`; } } }
  let cause = warn ? "warn" : watch ? "watch" : _heat ? "heat" : soon ? "soon" : (near && near.d<=watchMi) ? "nearwarn" : (RN0&&!RN0.none&&!RN0.light&&RN0.d<=watchMi) ? "radar" : "";
  // the page's other hands on the card, in the order they win: the lightning clock (TAKE ACTION, or HEADS UP inside 30 miles when the card is clear),
  // rain within 30 miles headed in (HEADS UP when clear), moderate or major river flooding within 40 miles (HEADS UP when clear)
  if (LH) { key = "action"; why = `Lightning ${LT.last.d.toFixed(0)} mi ${LT.last.b} at ${hhmm(new Date(LT.last.t))}. Get crews and events under cover.`; cause = "lightning"; }
  else if (LT.near && LT.near.d <= LTG_WATCH_MI && key === "clear") { key = "headsup"; why = `Lightning ${LT.near.d.toFixed(0)} mi ${LT.near.b}, ${Math.round((now-LT.near.t)/60000)} min ago. Watch the next 15 minutes.`; cause = "lightning-near"; }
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
    if (ta) { const why = `${ev} until ${hhmm(new Date(ends))}. ${ev === "Tornado Watch" ? "Tornadoes are possible. Know where you would shelter and be ready to move fast if a warning is issued." : WARNDO(ev) || "Get crews and events under cover."}`; [title, body, target] = CALLWORDS.action(place.name, why); }
    else { const X = parts(P.description); [title, body] = ALERTWORDS(ev, ends, X); if (future) body = `Starts ${whenTxt(onset)}. ` + body; target = "#sdrgo-ab"; }
    out.push({ key: "official:" + vtecKey(a), lvl: ta ? 2 : 1, event: ev, title, body, target, ends: ends ? +new Date(ends) : null, future, a }); }
  return out;
}
const dayName = (d, now) => { const n = Math.round(_dayN(d) - _dayN(now)); return n <= 0 ? "today" : n === 1 ? "tomorrow" : n < 7 ? _fmt(d, { weekday: "long" }) : _fmt(d, { weekday: "short", month: "short", day: "numeric" }); };
const localHM = (now) => _h(now) * 60 + _m(now);
export const words = { CALLWORDS, ALERTWORDS, WARNDO, RULES, slotOf, rankOf, wantOf, hhmm, whenTxt, cap, dayName, localHM, dayKey: _day };
