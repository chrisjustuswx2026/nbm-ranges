# DOT traffic cameras for the SDR dashboard maps (dots at zoom 9+, picture loads when tapped; live video where the state streams it, "vid").
# Built once a day from each state's public feed, cut into 1-degree squares: cameras/{lon}_{lat}.json + cameras/index.json.
# The page never sees any key; only each camera's public picture address.
#
# States and how they're reached:
#   KY  Kentucky Transportation Cabinet ArcGIS layer, no key.
#   NC, GA, LA  TravelIQ "511" sites (DriveNC, 511GA, 511LA): free developer key per site (register at <site>/my511/register,
#       then request a key on <site>/developers/doc). Put them in the repo's Settings > Secrets as
#       DRIVENC_KEY, GA511_KEY, LA511_KEY. A state with no key is skipped, never an error.
#   SC  SCDOT's 511 map data (sc.cdn.iteris-atis.com), open GeoJSON, no key.
#   FL  FL511 (TravelIQ, same as NC/GA): FL511_KEY. FL511's terms say personal use only unless FDOT gives written consent;
#       the key stays unset until Chris has that consent in writing.
#   TN  TDOT SmartWay camera list (www.tdot.tn.gov/opendata/api/public/RoadwayCameras) with the ApiKey the SmartWay
#       website itself uses (TDOT_KEY in Secrets; undocumented, no written reuse terms yet). Pictures are TDOT's public
#       snapshots on tnsnapshots.com. With no key, falls back to a cached copy of the list (Aug 2026) so TN still shows.
#   Not included yet: AL/MS (video streams only), VA (no documented feed).
#
# Water cameras (all free, no key), written to cameras/water.json (one small national list, shown from zoom 5):
#   NOAA buoy cameras (National Data Buoy Center BuoyCAMs, daylight only): list from www.ndbc.noaa.gov/buoycams.php,
#       picture is always the newest one: www.ndbc.noaa.gov/buoycam.php?station=ID
#   USGS river cameras (HIVIS / NIMS, about 1,300 at stream gages): list from api.waterdata.usgs.gov/nims/v0/cameras?enabled=true,
#       picture: usgs-nims-images.s3.amazonaws.com/720/<camId>/<camId>_newest.jpg
import json, math, os, shutil, sys, time, urllib.request

OUT = sys.argv[1] if len(sys.argv) > 1 else "public"
CACHE = "cameras-cache"
TODAY = time.strftime("%Y-%m-%d", time.gmtime())

def get(url, tries=3):
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "SDR-Weather-Intelligence/1.0", "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=60) as r: return json.loads(r.read().decode("utf-8", "replace"))
        except Exception as e:
            if k == tries - 1: raise
            time.sleep(3)

def kentucky():
    out = []
    url = ("https://kygisserver.ky.gov/arcgis/rest/services/WGS84WM_Services/Ky_WebCams_WGS84WM/MapServer/0/query"
           "?where=1%3D1&outFields=id,name,status,county,highway,milemarker,description,direction,latitude,longitude,snapshot&outSR=4326&f=geojson")
    j = get(url)
    for f in j.get("features", []):
        p = f.get("properties") or {}; g = f.get("geometry") or {}
        la = p.get("latitude"); lo = p.get("longitude")
        if (la is None or lo is None) and g.get("coordinates"): lo, la = g["coordinates"][:2]
        img = p.get("snapshot")
        if not img or la is None: continue
        name = p.get("name") or p.get("description") or "Camera"
        road = " ".join(x for x in [p.get("highway"), ("MM " + str(p["milemarker"])) if p.get("milemarker") else "", p.get("direction")] if x)
        out.append({"id": "KY-%s" % p.get("id"), "la": round(float(la), 5), "lo": round(float(lo), 5), "name": name, "road": road or (p.get("county") or ""),
                    "st": "KY", "img": img, "refresh": 120, "src": "kytc", "attr": "Camera: Kentucky Transportation Cabinet"})
    return out

def traveliq(st, host, key, attr):
    out = []
    if not key: print("cameras: no key for", st, "(skipped)"); return out
    j = get("https://%s/api/v2/get/cameras?key=%s&format=json" % (host, key))
    # v118f: the 511 sites run the same software but not the same field names; read keys case-insensitively and accept
    #        the common variants (Views/Url, views/url, ImageUrl, Latitude/latitude/lat ...). When nothing parses, print
    #        what the site sent so the Actions log says why.
    lk = lambda d, *names: next((d[k] for n in names for k in d if isinstance(d, dict) and k.lower() == n.lower()), None)
    rows = j if isinstance(j, list) else (lk(j, "Cameras", "cameras", "data", "results", "items") or [])
    if not isinstance(rows, list): rows = []
    for c in rows:
        if not isinstance(c, dict): continue
        views = lk(c, "Views", "views", "Images", "images") or []
        img = None
        for v in views:
            if isinstance(v, dict): img = lk(v, "Url", "url", "ImageUrl", "imageUrl", "Image", "image"); 
            elif isinstance(v, str): img = v
            if img: break
        if not img: img = lk(c, "ImageUrl", "imageUrl", "Image", "image", "Url", "url", "SnapshotUrl", "snapshot")
        la, lo = lk(c, "Latitude", "latitude", "lat", "Lat"), lk(c, "Longitude", "longitude", "lon", "lng", "Lon", "Lng")
        if not img or la is None or lo is None: continue
        try: la, lo = float(la), float(lo)
        except (TypeError, ValueError): continue
        name = lk(c, "Location", "location", "Name", "name", "Description", "description") or "Camera"
        road = " ".join(str(x) for x in [lk(c, "Roadway", "roadway", "Route", "route"), lk(c, "Direction", "direction")] if x)
        out.append({"id": "%s-%s" % (st, lk(c, "Id", "id", "ID") or len(out)), "la": round(la, 5), "lo": round(lo, 5), "name": name, "road": road,
                    "st": st, "img": img, "refresh": 60, "src": host.split(".")[0], "attr": attr})   # 511 streams sit behind logins (NC does); stills only
    if not out:
        sample = json.dumps(j)[:600] if not isinstance(j, str) else str(j)[:600]
        print("cameras: %s answered but nothing parsed. rows=%d first keys=%s sample=%s" % (st, len(rows), (list(rows[0].keys())[:15] if rows and isinstance(rows[0], dict) else "-"), sample), flush=True)
    return out

def south_carolina():
    out = []
    j = get("https://sc.cdn.iteris-atis.com/geojson/icons/metadata/icons.cameras.geojson")
    for f in j.get("features", []):
        p = f.get("properties") or {}; g = f.get("geometry") or {}
        co = g.get("coordinates") or []
        if len(co) < 2: continue
        lo, la = co[:2]
        img = p.get("image_url") or p.get("https_url") or p.get("snapshot")
        if not img or p.get("active") is False: continue
        name = p.get("description") or p.get("name") or "Camera"
        road = " ".join(x for x in [p.get("route"), p.get("direction")] if x)
        out.append({"id": "SC-%s" % (p.get("id") or p.get("guid")), "la": round(float(la), 5), "lo": round(float(lo), 5), "name": name, "road": road,
                    "st": "SC", "img": img, "refresh": 120, "src": "sc511", "attr": "Camera: SCDOT 511"})
    return out

def tennessee():
    out = []; key = os.environ.get("TDOT_KEY")
    if key:
        req = urllib.request.Request("https://www.tdot.tn.gov/opendata/api/public/RoadwayCameras",
                                     headers={"User-Agent": "SDR-Weather-Intelligence/1.0", "Accept": "application/json", "ApiKey": key})
        with urllib.request.urlopen(req, timeout=60) as r: j = json.loads(r.read().decode("utf-8", "replace"))
        src = "tdot"
    else:
        print("cameras: no TDOT_KEY, using cached Tennessee list")
        j = get("https://rawcdn.githack.com/stephenyeargin/trmnl-tdot-smartway/refs/heads/main/assets/cameras.json"); src = "tdot-cached"
    for c in (j if isinstance(j, list) else j.get("data", [])):
        img = c.get("thumbnailUrl"); la = c.get("lat"); lo = c.get("lng")
        if not img or la is None or lo is None or str(c.get("active", "true")).lower() == "false": continue
        road = " ".join(x for x in [c.get("route"), ("MM " + str(c["mileMarker"])) if c.get("mileMarker") else "", c.get("direction")] if x)
        out.append({"id": "TN-%s" % c.get("id"), "la": round(float(la), 5), "lo": round(float(lo), 5), "name": c.get("title") or "Camera", "road": road or (c.get("jurisdiction") or ""),
                    "st": "TN", "img": img, "refresh": 120, "src": src, "attr": "Camera: TDOT SmartWay", "vid": c.get("httpsVideoUrl") or None})
    return out

def _num(d, *keys):
    for k in keys:
        v = d.get(k)
        if v is None: continue
        try:
            v = float(v)
            if math.isfinite(v): return v
        except Exception: pass
    return None

def ndbc_buoys():
    out = []
    j = get("https://www.ndbc.noaa.gov/buoycams.php")
    for s in (j if isinstance(j, list) else (j.get("data") or j.get("stations") or [])):
        sid = str(s.get("id") or "").upper(); la = _num(s, "lat", "latitude"); lo = _num(s, "lng", "lon", "longitude")
        if not sid or la is None or lo is None: continue
        if lo >= 180 or lo <= -180: lo = -179.999
        out.append({"id": "BUOY-%s" % sid, "la": round(la, 4), "lo": round(lo, 4), "name": (s.get("name") or ("Buoy " + sid)).strip(), "road": "Buoy " + sid,
                    "st": "", "img": "https://www.ndbc.noaa.gov/buoycam.php?station=%s" % sid.lower(), "refresh": 600, "src": "ndbc", "kind": "buoy",
                    "attr": "NOAA buoy camera · daylight only"})
    return out

def usgs_rivers():
    out = []; key = os.environ.get("USGS_API_KEY")
    j = get("https://api.waterdata.usgs.gov/nims/v0/cameras?enabled=true" + ("&api_key=" + key if key else ""))
    rows = j if isinstance(j, list) else (j.get("data") or j.get("cameras") or j.get("features") or [])
    shown_keys = False
    for c in rows:
        if isinstance(c, dict) and "properties" in c and isinstance(c.get("properties"), dict):   # GeoJSON, just in case
            g = (c.get("geometry") or {}).get("coordinates") or []; c = dict(c["properties"])
            if len(g) >= 2: c.setdefault("lng", g[0]); c.setdefault("lat", g[1])
        if not isinstance(c, dict): continue
        if str(c.get("hideCam", "false")).lower() == "true" or str(c.get("enabled", "true")).lower() == "false": continue
        cid = c.get("camId"); la = _num(c, "lat", "latitude", "camLat", "lat_dd", "dec_lat_va"); lo = _num(c, "lng", "lon", "longitude", "camLon", "long", "lon_dd", "dec_long_va")
        if not cid or la is None or lo is None:
            if not shown_keys: print("cameras: USGS record fields:", sorted(c.keys())[:40], flush=True); shown_keys = True
            continue
        name = (c.get("camName") or c.get("camDescription") or cid.replace("_", " ")).strip()
        site = c.get("nwisId") or c.get("siteId") or c.get("siteNo") or ""
        out.append({"id": "USGS-%s" % cid, "la": round(la, 5), "lo": round(lo, 5), "name": name, "road": ("Gage " + str(site)) if site else "",
                    "st": c.get("state") or "", "img": "https://usgs-nims-images.s3.amazonaws.com/720/%s/%s_newest.jpg" % (cid, cid), "refresh": 900,
                    "src": "usgs", "kind": "river", "attr": "USGS river camera", "site": str(site)})
    return out

def water():
    """Buoy + river cameras -> cameras-cache/water/water.json (rebuilt once a day; kept if a source is down)."""
    d = os.path.join(CACHE, "water"); os.makedirs(d, exist_ok=True); f = os.path.join(d, "water.json"); stamp = os.path.join(d, "built.txt")   # inside cameras-cache, which the workflow keeps between runs
    if os.path.exists(stamp) and open(stamp).read().strip() == TODAY and os.path.exists(f): return f
    old = {}
    try: old = json.load(open(f))
    except Exception: pass
    cams = []; status = {}
    for nm, fn in [("buoys", ndbc_buoys), ("rivers", usgs_rivers)]:
        try: got = fn(); status[nm] = "ok %d" % len(got); print("cameras:", nm, len(got), flush=True)
        except Exception as e:
            got = [x for x in old.get("cams", []) if x.get("kind") == ("buoy" if nm == "buoys" else "river")]; status[nm] = "failed (%s), kept %d from last time" % (e, len(got)); print("cameras:", nm, "failed", e, flush=True)
        cams += got
    if cams:
        json.dump({"generatedAt": TODAY, "status": status, "cams": cams}, open(f, "w"), separators=(",", ":")); open(stamp, "w").write(TODAY)
    return f if os.path.exists(f) else None

def build():
    cams = []; status = {}
    for st, fn in [("KY", kentucky),
                   ("NC", lambda: traveliq("NC", "drivenc.gov", os.environ.get("DRIVENC_KEY"), "Camera: NCDOT DriveNC")),
                   ("SC", south_carolina),
                   ("GA", lambda: traveliq("GA", "511ga.org", os.environ.get("GA511_KEY"), "Camera: Georgia DOT 511GA")),
                   ("TN", tennessee),
                   ("FL", lambda: traveliq("FL", "fl511.com", os.environ.get("FL511_KEY"), "Camera: Florida DOT FL511")),
                   ("LA", lambda: traveliq("LA", "511la.org", os.environ.get("LA511_KEY"), "Camera: Louisiana DOTD 511LA"))]:
        try:
            keyvar = {"NC": "DRIVENC_KEY", "GA": "GA511_KEY", "FL": "FL511_KEY", "LA": "LA511_KEY"}.get(st)
            if keyvar and not os.environ.get(keyvar): status[st] = "no key (%s not set in GitHub Secrets)" % keyvar; print("cameras:", st, status[st], flush=True); continue
            got = fn(); cams += got; status[st] = ("ok %d" % len(got)) if got else "key seen but nothing parsed (see the Actions log)"; print("cameras:", st, len(got), flush=True)
        except Exception as e:
            status[st] = "failed: %s" % e; print("cameras:", st, "failed", e, flush=True)
    cells = {}
    for c in cams:
        if "vid" in c and not c["vid"]: del c["vid"]
        k = (int(math.floor(c["lo"])), int(math.floor(c["la"])))
        cells.setdefault(k, []).append(c)
    return cams, cells, status

def main():
    os.makedirs(OUT, exist_ok=True); c = os.path.join(CACHE, "cameras")
    stamp = os.path.join(c, "built.txt")
    fresh = os.path.exists(stamp) and open(stamp).read().strip() == TODAY
    if not fresh:
        cams, cells, status = build()
        if cams:
            if os.path.exists(c): shutil.rmtree(c)
            os.makedirs(c, exist_ok=True)
            for (cx, cy), lst in cells.items():
                json.dump({"cams": lst}, open(os.path.join(c, "%d_%d.json" % (cx, cy)), "w"), separators=(",", ":"))
            json.dump(sorted("%d_%d" % k for k in cells), open(os.path.join(c, "index.json"), "w"))
            json.dump({"generatedAt": TODAY, "count": len(cams), "states": status}, open(os.path.join(c, "status.json"), "w"))
            open(stamp, "w").write(TODAY)
            print("cameras: %d cameras in %d squares" % (len(cams), len(cells)), flush=True)
        elif not os.path.exists(os.path.join(c, "index.json")):
            print("cameras: nothing built"); return
    shutil.copytree(c, os.path.join(OUT, "cameras"), dirs_exist_ok=True); print("cameras copied to", OUT)

def main_all():
    try: main()
    except BaseException as e: print("DOT cameras skipped:", e)
    try:
        f = water()
        if f:
            os.makedirs(os.path.join(OUT, "cameras"), exist_ok=True); shutil.copy(f, os.path.join(OUT, "cameras", "water.json")); print("water cameras copied to", OUT)
    except BaseException as e: print("water cameras skipped:", e)

if __name__ == "__main__":
    try: main_all()
    except BaseException as e: print("cameras skipped:", e)   # never block the forecast publish
