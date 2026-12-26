# Schedule Watch engine

The rules and the words of the dashboard's Schedule Watch, as a module the server can run against a person's saved
schedule, so the pushes reach a closed phone. `engine.mjs` is generated from `site/greenville/index.html` by
`build.mjs`; `test.mjs` fails when the page and the engine drift, and checks the words.

```bash
node jobs/schedule-watch/test.mjs      # rebuilds engine.mjs from the page and runs the checks
```

## Use

```js
import { rate, decide, setZone } from "./engine.mjs";
setZone("America/New_York");                      // the event's zone: every hour, day and weekday in the words
const R = rate(event, hours, now);                // {lv 0|1|2, pop, th, gust, hi, lo, reason, far, wt} or null
decide(event, R, memory, now, mode, (title, body, tag) => push(title, body, tag));
```

- **event:** `{id, name, start (ISO), end (ISO or null), steps?}`; `steps` is the subset of `[16,10,7,4,1]` the person kept on.
- **hours:** `[{t: ms, pop: %, code: WMO weather code, gust: mph, temp: °F}]` for the event's place, from 3 hours before
  the start to 2 hours after the end. The page uses the Blend tiles near a dashboard, else the hourly point forecast.
- **memory:** one object per event, kept between runs, `{}` the first time. It holds what the person was last told, the
  40-minute hold against flip-flops, and which check-ins went out. Never reset it on a forecast change.
- **mode:** `"changes"` (the page's "On": every change, plus the check-ins the event is signed up for) or `"off"`. There is no separate "every check-in" mode: the check-ins at 16, 10, 7, 4 and 1 day out go out whether or not anything changed, each one switchable per event, and a "Today" note goes the morning of.
- **send(title, body, tag):** called when the person should hear something. `tag` is `sw-<event id>`; the page uses push
  kind `sched` and the tap opens the Schedule Watch tab (`#schedhero`). Bodies under 150 characters get
  " Tap for the full forecast." on the page.
- Events more than 16 days out are not rated here (the page gives them a long-range lean); run `decide` on each check,
  every hour or two and the morning of.

## What it says

Storms now in the forecast / storms dropped from the forecast; rain chance up / looking drier (20 points, either side at
30% or more); looking colder / warmer (the high moves 8°); windier / less windy; take action; the check-ins at 16, 10,
7, 4 and 1 days out and the morning of. When several change at once the strongest leads and the rest follow as
"Also …". The first look at an event only remembers; a change holds for 40 minutes before anyone is buzzed, except
storms turning likely, or TAKE ACTION within 6 hours of the event.
