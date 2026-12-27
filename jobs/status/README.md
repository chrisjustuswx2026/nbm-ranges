# Status and push engine

The dashboard decides ALL CLEAR / HEADS UP / TAKE ACTION in the page, where only an open app can see it. This folder is
the same code as a module the server can run for any place, plus the one-push rule that decides what a person is told
and how the server knows it already said it. A push is literally "the page would turn HEADS UP here".

```bash
node jobs/status/test.mjs      # rebuilds engine.mjs from the page, fails on drift, then checks the card, the words and the rule
```

- `build.mjs` pulls the rules out of `site/greenville/index.html` (the three dashboards share this code) and writes
  `engine.mjs`. Every piece is checked against the page's exact text, so a change to a threshold or a sentence on the
  page either comes through or fails the build. Edit the page, never `engine.mjs`.
- `engine.mjs` (generated): the top card, the day calls, the What's Next story, the lightning clock, rain within 30
  miles, the alert words, all with the phone's clock replaced by the place's time zone.
- `push.mjs` (hand-written): `stories()` turns those into stories with keys; `decide()` is the one-push rule against a
  ledger.
- `test.mjs`: the checks. Run it under any `TZ`; the words come out in the place's zone.

## Use

```js
import { stories, decide } from "./push.mjs";

const place = { name: "Greenville", la: 34.85, lo: -82.39, tz: "America/New_York" };     // kind: "person" when it is where someone is, not a site
const S = stories(place, data, Date.now());          // everything the page would show at HEADS UP or TAKE ACTION right now
const r = decide(S, ledger, Date.now(), send, { place, on: (setting) => prefs[setting] !== false });
// send(title, body, tag, target, {keys, kind}) delivers one push; tag is the phone's updating line, target is what the tap opens
// r = { sent: [...], folded: [{key, why: "budget"|"off"}], cleared: [keys that got an ALL CLEAR] }
```

Run it on every check for every place a person follows: every minute while lightning or a warning is near, every 5 to
10 minutes otherwise. `ledger` is one object per person and place, kept between checks, `{}` the first time. Never reset
it on a forecast change; it is the memory of what was said.

`S.card` is the page's top card for the place (`{key, word, why, nh, np, cause}`), the same thing `status()` in
`engine.mjs` returns, for a status endpoint or the desk.

## The data a place needs (`data`)

The same things the page reads, in the page's shapes. Times are ms or ISO.

| Field | Shape | Where the page gets it |
|---|---|---|
| `hours` | `[{t, temp, feel, pop, thunder, short, gust, vis, qpf, snow, ice}]` from now on | the hourly point forecast; the Blend tiles near a dashboard |
| `days` | `[{date, d, hi, lo, pp, ppN, thunder, snowP, iceP, gust, rr:[low, likely, high] in hundredths of an inch, short, storm}]` | the 7-day forecast plus the Blend ranges |
| `alerts` | GeoJSON features from `alerts/active`, everything within about 100 miles (`properties.event, headline, description, onset, effective, ends, expires, sent, status, messageType, parameters.VTEC`). A zone alert with no shape counts as covering the place unless you set `_mine: false`. | the alert feeds |
| `spc` | `[day1, day2, day3]` severe risk level 0 to 5 at the place | the outlook shapes |
| `radar` | `{none: true}` or `{d, dir, kind: "storms" \| "heavy rain" \| "rain" \| "light returns", heavy, light}`: the nearest echo within 45 miles | the radar mosaic (Baron's `near` on the server) |
| `rain30` | `{cls: "dry" \| "light" \| "wet" \| "near", txt, d, move: {toward, away, sp, to}, more: {dist, dir, heavy, coming}}`: rain within 30 miles and where it is headed. `txt` is the sentence the card shows. | the 30-mile radar read |
| `strikes` | `[{lat, lon, t}]`: the last 30 minutes within 50 miles | the lightning feed |
| `obs` | `{cond, vis (miles), wbgt, temp}`: the latest observation at the place | the nearest station |
| `wet` | `{wet, hits: [{mi, txt}], at}`: stations nearby reporting precipitation (optional) | the station check |
| `rivers` | `[{name, level 0 none … 3 moderate, 4 major, now, crest: [t, ft]}]` within 40 miles (optional) | the river gauges |

Missing fields are fine: a place with only `hours`, `days` and `alerts` gets the forecast and alert stories.

## What it pushes, in the page's words

| Story | Key | Level | Title / body | Once |
|---|---|---|---|---|
| Official event covering the place | `official:<office.phenomenon.significance.number>` (the VTEC event; statements by their first line) | the card's: a listed warning or a Tornado Watch is TAKE ACTION, every other warning, watch, advisory or statement is HEADS UP | TA: `🔴 TAKE ACTION · Greenville` / `Tornado Warning until 4:45 PM. Take shelter now in an interior room on the lowest floor. Tap for radar.` HU: `Wind Advisory until 7 PM today` / the WHAT line, `Tap for the briefing.` | per event; a continuation, extension or rewording is the same key. TA ending: one `🟢 ALL CLEAR` with the page's "The warning has ended." |
| Lightning inside 10 miles | `ltg:inside` | TA | `⚡ TAKE ACTION · Greenville` / `Lightning detected 4 miles from Greenville. Clock restarted: 30 minutes.` ("Clock started" on the first; "from your location" for a person's place) | every strike that restarts the clock, at most once a minute, on one updating line (`tag: ltg`). The clock running out is one ALL CLEAR. |
| Lightning 10 to 30 miles | `ltg:near` | HU | `🟡 HEADS UP · Greenville` / `Lightning detected 18 miles from Greenville. Start heading in.` | once per episode (30 minutes quiet ends it) |
| Rain within 30 miles headed in, storms on radar inside 30 miles, rain in the next 3 hours, a warning polygon within 30 miles, heat stress (WBGT 87 / 90), moderate or major river flooding within 40 miles | `now:<cause>` | the card's | `🟡 HEADS UP · Greenville` / the card's sentence (`Storms within 30 miles: 18 miles to your W, closing in. Have the plan ready.`) | once per episode (3 dry hours for rain and radar, 6 for heat, 12 for rivers) |
| Fog under a mile, wintry precipitation falling | `now:fog`, `now:wintry` | HU; freezing rain or sleet at 32° or below is TA | `Dense fog: visibility under a quarter mile at Greenville. Slow down and allow extra time.` / `Freezing rain or sleet is falling at Greenville with the temperature at 30°. Roads are icing.` | once per episode (2 clear hours) |
| The days ahead (today through day 6), as the call under each strip | `next:<kind>:<day>` | the day call's | `🟡 HEADS UP · Greenville` / `Sunday: Rain 50%.`; `🔴 TAKE ACTION · Greenville` / `Tomorrow: Storms 70% · Gusts 35.` | once per day and kind; again on a rise, or a material change (chance 20 points, an amount or gust band, 8°); never on a fall or a wiggle; nothing past day 6 |
| Twice a day | `daily:<day>:<am\|pm>` | the What's Next headline | `Storms tomorrow morning` / `Greenville · 70% chance. Lightning is the main concern.` | once per window (8:20 to 9 AM, 4:20 to 5 PM), only when the card is not clear |

Holds: a forecast story waits 40 minutes and must still be there before it goes (no flip-flops). TAKE ACTION, today's
stories, anything happening now and official events go at once. Stories that fire in the same check go as one push: the
most serious leads, the rest follow as "Also: Hard freeze Tuesday." Lightning keeps its own line.

No daily cap on weather (Chris, Dec 26: "some days need more"). What limits pushes is the one-push-per-story rule, the rearm
windows and the 40-minute hold. The only number is a safety net against a runaway, such as a key that changes every check:
30 routine pushes a day, counted per push (a bundle of three HEADS UPs is one), never TAKE ACTION, official events or
lightning; past it a story is marked told and comes back in `folded` for the next briefing, so it never fires on its own
later. A story a person has switched off (`on(setting)` false) is also written to the ledger, so turning the switch on
does not replay the day. The settings are the page's names (`channel.json`): `action` (TAKE ACTION and ALL CLEAR),
`headsup`, `adv` (statements and advisories), `daily`.

The page stops making its own pushes for the kinds the server sends (`serverPush` in `channel.json`, v477/v484), so a
phone gets each alert once, open or closed.

## What is the page's and what is new here

From the page, word for word: the card and its sentences, the day calls, the What's Next story, the lightning clock
(10 miles, 30 minutes, 30-mile ring), the rain-within-30-miles rule, the alert levels and push words, the heat-stress
rule, the twice-a-day windows. New here, agreed with Chris on Dec 26: the lightning push words and the once-a-minute
cadence; fog under a mile and wintry precipitation as pushes (the page only labels the card); the ledger, the holds,
the bundle and the budget. Simplified: the river warning quiet rule (v465) has no memory of a rise here; the river
story reads `data.rivers` instead of the page's gauge code; the page's week story (first frost, big cooldown) is not
rebuilt, it never pushed.

Not here: briefings, storm reports, records and Schedule Watch (`jobs/schedule-watch/`) have their own pushes.
