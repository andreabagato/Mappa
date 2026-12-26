# Scarica da OpenStreetMap porti, fari, boe, nomi costieri e aree protette in Italia e scrive tiles-data/segnali.json (ODbL).
import json, sys, time, urllib.parse, urllib.request

SERVER = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter",
          "https://overpass.openstreetmap.fr/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
DIVIETI = {"no_entry": "vietato l’accesso", "no_fishing": "vietata la pesca", "no_anchoring": "vietato ancorare",
           "no_diving": "vietate le immersioni", "no_trawling": "vietato lo strascico"}
COLORI = {"white": "bianca", "red": "rossa", "green": "verde", "yellow": "gialla"}


def query(b):
    return ("[out:json][timeout:300];(nwr[\"seamark:type\"~\"^(harbour|light|buoy|beacon|wreck|rock|obstruction)\"]%s;"
            "nwr[\"man_made\"=\"lighthouse\"]%s;nwr[\"leisure\"=\"marina\"]%s;nwr[\"waterway\"=\"fuel\"]%s;);out tags center;"
            "way[\"natural\"=\"coastline\"]%s->.c;node(around.c:2500)[\"place\"~\"^(city|town|village|island)$\"];out;"
            "node[\"natural\"=\"cape\"]%s;out;"
            "(wr[\"boundary\"=\"protected_area\"][\"name\"~\"marin|sommers|^zona \",i]%s;"
            "wr[\"seamark:type\"=\"restricted_area\"]%s;);out geom;") % ((b,) * 8)


def scarica(b):
    dati = urllib.parse.urlencode({"data": query(b)}).encode()
    for giro in range(3):
        for url in SERVER:
            try:
                req = urllib.request.Request(url, dati, {"User-Agent": "SEAQUEST-segnali/1.0"})
                with urllib.request.urlopen(req, timeout=320) as r:
                    j = json.load(r)
                if "error" in j.get("remark", ""):
                    raise RuntimeError(j["remark"])
                return j["elements"]
            except Exception as e:
                print("  %s: %s" % (url.split("/")[2], e), flush=True)
        time.sleep(90)
    sys.exit("ERRORE: riquadro %s non scaricato. Riprova più tardi." % b)


def punto(t, p):
    """Ritorna [categoria, lat, lon, nome, dettagli, zoom minimo] oppure None."""
    s, nome = t.get("seamark:type", ""), t.get("name") or t.get("seamark:name") or ""
    info, c = [], None
    if t.get("leisure") == "marina" or s == "harbour":
        c, z, nome = "P", 9, nome or "Porto"
        if t.get("seamark:harbour:channel") or t.get("vhf"):
            info.append("VHF " + (t.get("seamark:harbour:channel") or t["vhf"]))
    elif t.get("man_made") == "lighthouse" or s.startswith("light"):
        c, z = "F", 9 if (s == "light_major" or t.get("man_made") == "lighthouse") else 13
        nome = nome or "Fanale"
        col = t.get("seamark:light:colour") or t.get("seamark:light:1:colour")
        if col:
            info.append("luce " + COLORI.get(col, col))
        car = t.get("seamark:light:character")
        if car:
            g, per = t.get("seamark:light:group"), t.get("seamark:light:period")
            info.append("ritmo " + car + ("(%s)" % g if g else "") + (" %ss" % per if per else ""))
    elif s.startswith(("buoy_", "beacon_")):
        c, z = "B", 12
        nome = nome or ("Boa" if s.startswith("buoy") else "Meda") + (" speciale" if "special" in s else "")
        col = t.get("seamark:%s:colour" % s)
        if col:
            info.append("colore " + " e ".join(COLORI.get(x, x) for x in col.split(";")))
    elif s in ("wreck", "rock", "obstruction"):
        c, z, nome = "D", 13, nome or {"wreck": "Relitto", "rock": "Scoglio", "obstruction": "Ostacolo"}[s]
    elif t.get("waterway") == "fuel":
        c, z, nome = "D", 13, nome or "Carburante per barche"
    elif t.get("natural") == "cape" or "place" in t:
        c = "n"
        z = {"city": 7, "island": 8, "town": 10}.get(t.get("place"), 11)
    if not c or not nome:
        return None
    return [c, round(p["lat"], 5), round(p["lon"], 5), nome, " · ".join(info), z]


def area(e):
    t = e.get("tags", {})
    parti = [e["geometry"]] if "geometry" in e else [m["geometry"] for m in e.get("members", []) if m.get("geometry")]
    linee = []
    for g in parti:
        l = []
        for i, q in enumerate(g):
            if q and (not l or i == len(g) - 1 or abs(q["lat"] - l[-1][0]) + abs(q["lon"] - l[-1][1]) > 0.0004):
                l.append([round(q["lat"], 5), round(q["lon"], 5)])
        if len(l) > 1:
            linee.append(l)
    if not linee:
        return None
    chiavi = " ".join(v for k, v in t.items() if k.endswith(":restriction"))
    info = ", ".join(v for k, v in DIVIETI.items() if k in chiavi)
    return [t.get("name") or "Zona con divieto", info, linee]


def converti(elementi):
    punti, aree, visti = [], [], set()
    for e in elementi:
        t = e.get("tags", {})
        if "geometry" in e or "members" in e:
            a = area(e)
            if a:
                aree.append(a)
            continue
        p = e.get("center", e)
        v = punto(t, p) if "lat" in p else None
        if v:
            k = (v[0], v[3], round(v[1], 3), round(v[2], 3))
            if k not in visti:
                visti.add(k)
                punti.append(v)
    return {"p": punti, "a": aree}


if __name__ == "__main__":
    tutti = {}
    for lat in range(35, 47, 2):
        for lon in range(6, 20, 2):
            print("riquadro %d %d" % (lat, lon), flush=True)
            for e in scarica("(%d,%d,%d,%d)" % (lat, lon, lat + 2, lon + 2)):
                tutti[(e["type"], e["id"], "geometry" in e or "members" in e)] = e
            time.sleep(8)
    d = converti(tutti.values())
    if len(d["p"]) < 1000:
        sys.exit("ERRORE: troppo pochi punti (%d), non salvo." % len(d["p"]))
    with open("tiles-data/segnali.json", "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, separators=(",", ":"))
    print("Salvati %d punti e %d aree" % (len(d["p"]), len(d["a"])))
