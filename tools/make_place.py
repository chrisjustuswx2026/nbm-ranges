"""SDR Weather Intelligence: builds site/place/, one dashboard for any location, from site/greenville/.

The place dashboard is the Greenville page with only one thing changed: where its home location comes from.
  ?lat=34.50&lon=-82.65&name=Anderson&st=SC   that spot is home (the app passes the person's choice this way)
  no lat/lon                                  Greenville, SC
  ?place=lat,lon,Name,ST                      still views another spot on top of home, as on every dashboard
Every forecast, map, alert and number already follows the location the same way ?place= does; nothing about the
weather logic, thresholds or wording is touched. A few Greenville-only bits are made neutral: the nearby-towns list
only keeps towns near the home location, and the sample schedule line no longer names Falls Park.

Run after changing site/greenville/ (stdlib only):  python tools/make_place.py
It stops with a message if the Greenville page moved and a replacement no longer matches, so nothing half-done is written.
"""
import json
import os
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "site", "greenville")
OUT = os.path.join(ROOT, "site", "place")

# The home location, read before anything else on the page. Greenville, SC unless ?lat=&lon= say otherwise.
PLACE_JS = (
    "// place dashboard (built from greenville by tools/make_place.py): home is ?lat=&lon=&name=&st= when given, else Greenville, SC\n"
    "(function(){ var P={la:34.8526,lo:-82.3940,name:\"Greenville\",st:\"SC\"}; try{ var q=new URLSearchParams(location.search), la=parseFloat(q.get(\"lat\")), lo=parseFloat(q.get(\"lon\"));\n"
    "  if(isFinite(la)&&isFinite(lo)&&Math.abs(la)<=90&&Math.abs(lo)<=180) P={la:+la.toFixed(4),lo:+lo.toFixed(4),name:String(q.get(\"name\")||\"\").replace(/[<>\"'`\\\\&]/g,\"\").trim().slice(0,60)||\"Your location\",st:String(q.get(\"st\")||\"\").replace(/[^A-Za-z]/g,\"\").slice(0,2).toUpperCase()}; }catch(e){}\n"
    "  P.label=P.name+(P.st?\", \"+P.st:\"\"); P.up=P.label.toUpperCase(); window.SDR_PLACE=P; })();\n"
)

# The fixed labels in the page's markup, filled in before the dashboard's own scripts read them.
FILL_JS = (
    "<script>\n"
    "(function(){ var P=window.SDR_PLACE, e=function(id){ return document.getElementById(id); };\n"
    "  if(e(\"sdrplace-h\")) e(\"sdrplace-h\").textContent=P.label; if(e(\"st-k\")) e(\"st-k\").textContent=P.up+\" · RIGHT NOW\"; if(e(\"br-client\")) e(\"br-client\").textContent=P.up;\n"
    "  var k=e(\"days-k\"); if(k){ var N=P.name.toUpperCase(); k.dataset.base=\"{n}-DAY · \"+N; k.textContent=\"10-DAY · \"+N; } })();\n"
    "</script>\n"
)

NEAR = ".filter(function(c){ return Math.abs(c[1]-SDR_PLACE.la)<1&&Math.abs(c[2]-SDR_PLACE.lo)<1.2; })"

# (find, replace, how many times it must appear in the Greenville page)
# His ?place= parser must be the clean one (the name loses < > " ' ` \\ &, the state keeps letters), as on every
# dashboard: checked, not changed.
CLEAN_PLACE = "n=String(n).replace(/[<>\"'`\\\\&]/g,\"\").trim().slice(0,60)"

EDITS = [
    (CLEAN_PLACE, CLEAN_PLACE, 1),
    ("// v54 location switch", PLACE_JS + "// v54 location switch", 1),
    ("<title>Greenville County · SDR Weather Intelligence</title>", "<title>Any location · SDR Weather Intelligence</title>", 1),
    ('<span class="dot"></span><span>Greenville County, SC</span>', '<span class="dot"></span><span id="sdrplace-h">Greenville, SC</span>', 1),
    ('<div class="k" id="st-k">GREENVILLE COUNTY · RIGHT NOW</div>', '<div class="k" id="st-k">GREENVILLE, SC · RIGHT NOW</div>', 1),
    ('<span id="br-client">GREENVILLE COUNTY</span>', '<span id="br-client">GREENVILLE, SC</span>', 1),
    ("</nav>\n\n<script>\n(function(){", "</nav>\n\n" + FILL_JS + "<script>\n(function(){", 1),
    ('k:"GREENVILLE COUNTY · RIGHT NOW"', 'k:SDR_PLACE.up+" · RIGHT NOW"', 3),
    ("covers Greenville until", 'covers "+SDR_PLACE.name+" until', 1),
    ("Core over Greenville ·", 'Core over "+SDR_PLACE.name+" ·', 1),
    ('stadium: { name:"Greenville County, SC", client:"GREENVILLE COUNTY", st:"SC", la:34.8526, lo:-82.3940, sub:"Greenville · jobs and events",',
     'stadium: { name:SDR_PLACE.label, client:SDR_PLACE.up, st:SDR_PLACE.st, la:SDR_PLACE.la, lo:SDR_PLACE.lo, sub:SDR_PLACE.name+" · jobs and events",', 1),
    ('where:"Greenville, SC"', "where:SDR_PLACE.label", 1),
    ('"Event setup · Falls Park"', '"Event setup"', 2),
    ('["Toccoa", 34.5773, -83.3324]]\n  };', '["Toccoa", 34.5773, -83.3324]]' + NEAR + "\n  };", 1),
    ('{ name:"Greenville County", lat:34.8526, lon:-82.3940, watchMi:30 }', "{ name:SDR_PLACE.name, lat:SDR_PLACE.la, lon:SDR_PLACE.lo, watchMi:30 }", 1),
    ('__LOC.name.toUpperCase():"GREENVILLE COUNTY"', "__LOC.name.toUpperCase():SDR_PLACE.up", 3),
    (":[34.8526,-82.3940];", ":[SDR_PLACE.la,SDR_PLACE.lo];", 1),
    ("{ lat:34.8526, lon:-82.3940 }", "{ lat:SDR_PLACE.la, lon:SDR_PLACE.lo }", 2),
    ('{la:34.8526,lo:-82.394,name:"Greenville"}', "{la:SDR_PLACE.la,lo:SDR_PLACE.lo,name:SDR_PLACE.name}", 1),
    ("{la:34.85,lo:-82.39}", "{la:SDR_PLACE.la,lo:SDR_PLACE.lo}", 1),
    ("||34.85", "||SDR_PLACE.la", 4),
    ("||-82.39", "||SDR_PLACE.lo", 4),
    ('{la:34.68,lo:-82.84,st:"SC"}', "{la:SDR_PLACE.la,lo:SDR_PLACE.lo,st:SDR_PLACE.st}", 1),
    ('{la:34.68,lo:-82.84,name:"Site"}', '{la:SDR_PLACE.la,lo:SDR_PLACE.lo,name:"Site"}', 2),
    ("||{la:34.68,lo:-82.84};", "||{la:SDR_PLACE.la,lo:SDR_PLACE.lo};", 1),
    ('document.title=__LOC.name+" · SDR Weather Intelligence"; }', 'document.title=__LOC.name+" · SDR Weather Intelligence"; } else document.title=SDR_PLACE.label+" · SDR Weather Intelligence";', 1),
]

# Files copied as they are (identical on every dashboard). index.html and the manifest are written below.
SAME = ["chat.html", "sw.js", "terms.html", "icons"]


def main():
    with open(os.path.join(SRC, "index.html"), encoding="utf-8") as f:
        html = f.read()
    for find, repl, n in EDITS:
        got = html.count(find)
        if got != n:
            sys.exit(f"make_place: expected {n} of {find[:70]!r} in greenville/index.html, found {got}; nothing written")
        html = html.replace(find, repl)
    with open(os.path.join(SRC, "manifest.webmanifest"), encoding="utf-8") as f:
        man = json.load(f)
    man["name"], man["short_name"] = "SDR Weather Intelligence", "SDR Weather"

    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT)
    for name in SAME:
        src = os.path.join(SRC, name)
        (shutil.copytree if os.path.isdir(src) else shutil.copy2)(src, os.path.join(OUT, name))
    with open(os.path.join(OUT, "index.html"), "w", encoding="utf-8") as f:
        f.write(html)
    with open(os.path.join(OUT, "manifest.webmanifest"), "w", encoding="utf-8") as f:
        json.dump(man, f, indent=1)
        f.write("\n")
    print(f"make_place: wrote {os.path.relpath(OUT, ROOT)}/ from greenville ({len(EDITS)} edits)")


if __name__ == "__main__":
    main()
