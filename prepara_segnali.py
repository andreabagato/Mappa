# Scarica da OpenStreetMap porti, fari, boe, nomi costieri e aree protette in Italia e scrive tiles-data/segnali.json (ODbL).
import json, os, re, sys, time, urllib.parse, urllib.request

# Aree marine protette e parchi sommersi italiani (elenco del Ministero): nome, parola per riconoscerla, posizione approssimativa.
AMP = [(n, k, float(a), float(o)) for n, k, a, o in (r.split(";") for r in """Capo Caccia - Isola Piana;caccia;40.57;8.16
Capo Carbonara;carbonara;39.10;9.52
Capo Gallo - Isola delle Femmine;capo gallo|delle femmine;38.22;13.31
Capo Milazzo;milazzo;38.26;15.23
Capo Rizzuto;rizzuto;38.90;17.09
Capo Spartivento;spartivento;38.88;8.86
Capo Testa - Punta Falcone;capo testa;41.24;9.14
Cinque Terre;cinque terre;44.12;9.70
Costa degli Infreschi e della Masseta;infreschi|masseta;40.00;15.43
Isole Egadi;egadi;37.96;12.20
Asinara;asinara;41.07;8.27
Isola di Bergeggi;bergeggi;44.24;8.45
Isola di Ustica;ustica;38.71;13.18
Ventotene e Santo Stefano;ventotene;40.79;13.43
Isole Ciclopi;ciclopi;37.56;15.17
Isole Pelagie;pelagie;35.51;12.60
Isole Tremiti;tremiti;42.12;15.50
Miramare;miramare;45.70;13.71
Penisola del Sinis - Mal di Ventre;sinis|mal di ventre;39.90;8.38
Plemmirio;plemmirio;37.00;15.31
Porto Cesareo;porto cesareo;40.25;17.89
Portofino;portofino;44.31;9.19
Punta Campanella;campanella;40.59;14.33
Regno di Nettuno;nettuno;40.73;13.90
Santa Maria di Castellabate;castellabate;40.27;14.93
Secche della Meloria;meloria;43.55;10.22
Secche di Tor Paterno;tor paterno;41.60;12.34
Tavolara - Punta Coda Cavallo;tavolara|coda cavallo;40.89;9.72
Torre del Cerrano;cerrano;42.58;14.09
Torre Guaceto;guaceto;40.72;17.80
Parco sommerso di Baia;sommerso di baia;40.82;14.09
Parco sommerso di Gaiola;gaiola;40.79;14.19""".split("\n"))]
PAROLE = "|".join(k for _, k, _, _ in AMP)
ESTRANEE = re.compile(r"carsica|gesso|conservazione|strand|kopali|plage|strandbad|ski|wake|natura 2000", re.I)
ZONA = re.compile(r"zona\s+[abc]\b", re.I)


def quale_amp(nome, linee):
    """Nome ufficiale dell'area marina a cui appartiene un confine, oppure ''."""
    q = [p for l in linee for p in l]
    lat, lon = sum(p[0] for p in q) / len(q), sum(p[1] for p in q) / len(q)
    vicine = sorted((abs(a - lat) + abs(o - lon), n, k) for n, k, a, o in AMP)
    for d, n, k in vicine:
        if d < 0.8 and re.search(k, nome, re.I):
            return n
    d, n, _ = vicine[0]
    return n if d < 0.25 and (ZONA.search(nome) or re.search("marin|sommers", nome, re.I)) else ""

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
            "wr[\"seamark:type\"=\"restricted_area\"]%s;"
            "wr[\"boundary\"~\"protected_area|national_park\"][\"name\"~\"" + PAROLE + "\",i]%s;"
            "wr[\"leisure\"=\"nature_reserve\"][\"name\"~\"" + PAROLE + "\",i]%s;);out geom;") % ((b,) * 10)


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


# aree di OpenStreetMap controllate e risultate sbagliate: (scritta, latitudine massima, longitudine massima)
SBAGLIATE = [("vietato ancorare", 40.7204, 14.4894),
             ("vietato ancorare, vietate le immersioni", 40.7019, 14.4304)]  # Castellammare: cerchio al largo, non esiste  # Castellammare: copia spostata verso terra


def sbagliata(a):
    p = [q for linea in a[2] for q in linea]
    return any(a[1] == t and abs(max(q[0] for q in p) - la) < 0.0005 and abs(max(q[1] for q in p) - lo) < 0.0005
               for t, la, lo in SBAGLIATE)


def converti(elementi):
    punti, aree, visti = [], [], set()
    for e in elementi:
        t = e.get("tags", {})
        if "geometry" in e or "members" in e:
            a = area(e)
            if a and not ESTRANEE.search(a[0]):
                amp = quale_amp(a[0], a[2])
                if amp or a[1]:  # solo aree marine dell'elenco, o zone con un divieto indicato
                    aree.append(a + [amp])
            continue
        p = e.get("center", e)
        v = punto(t, p) if "lat" in p else None
        if v:
            k = (v[0], v[3], round(v[1], 3), round(v[2], 3))
            if k not in visti:
                visti.add(k)
                punti.append(v)
    elenco = []
    for n, _, lat, lon in AMP:
        sue = [a for a in aree if a[3] == n]
        zone = sorted({m.group()[-1].upper() for a in sue for m in [ZONA.search(a[0])] if m})
        elenco.append([n, lat, lon, 1 if sue else 0, "".join(zone)])
    return {"p": punti, "a": [a for a in aree if not sbagliata(a)], "m": elenco}


def resoconto(d):
    righe = ["| Area marina | Confine | Zone |", "|---|---|---|"]
    righe += ["| %s | %s | %s |" % (n, "sì" if c else "**MANCA**", z or "**mancano**") for n, _, _, c, z in d["m"]]
    return "\n".join(righe)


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
    print(resoconto(d))
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write(resoconto(d) + "\n")
    print("Salvati %d punti e %d aree" % (len(d["p"]), len(d["a"])))
