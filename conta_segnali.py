# Conta porti, segnali e divieti presenti in OpenStreetMap in una zona (sola lettura). Solo libreria standard.
# Stampa un riepilogo e salva i dati in segnali.json (© OpenStreetMap contributors, licenza ODbL).
import json, os, sys, time, urllib.parse, urllib.request

SERVER = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter",
          "https://overpass.openstreetmap.fr/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
PORTO_NAPOLI = (40.820, 14.245, 40.852, 14.300)
FILTRI = ['["seamark:type"]', '["man_made"~"^(lighthouse|breakwater|pier)$"]', '["leisure"~"^(marina|nature_reserve)$"]',
          '["harbour"]', '["boundary"="protected_area"]', '["waterway"="fuel"]', '["historic"="wreck"]',
          '["natural"~"^(cape|reef|rock)$"]', '["place"~"^(city|town|village|island|islet)$"]']


def query(area):
    b = ",".join("%.3f" % v for v in area)
    return "[out:json][timeout:180];(" + "".join("nwr%s(%s);" % (f, b) for f in FILTRI) + ");out tags center;"


def scarica(area):
    dati = urllib.parse.urlencode({"data": query(area)}).encode()
    for giro in range(3):
        for url in SERVER:
            try:
                req = urllib.request.Request(url, dati, {"User-Agent": "SEAQUEST-conta-segnali/1.0"})
                with urllib.request.urlopen(req, timeout=200) as r:
                    j = json.load(r)
                if "remark" in j and "error" in j["remark"]:
                    raise RuntimeError(j["remark"])
                return j["elements"]
            except Exception as e:
                print("  %s non risponde: %s" % (url.split("/")[2], e))
        time.sleep(60)
    sys.exit("ERRORE: nessun server ha risposto. Riprova più tardi.")


def divieto(t):
    testo = " ".join(v for k, v in t.items() if k.endswith(":restriction") or k.endswith(":category"))
    return any(p in testo for p in ("no_", "restricted", "prohibit"))


def voci(t):
    s = t.get("seamark:type", "")
    out = []
    if t.get("leisure") == "marina" or s in ("harbour", "small_craft_facility") or "harbour" in t:
        out.append("Porti e approdi")
    if t.get("man_made") == "lighthouse" or s in ("light_major", "light_minor", "light"):
        out.append("Fari e fanali")
    if s.startswith("buoy_") or s.startswith("beacon_"):
        out.append("Boe e mede (tutte)")
        if s.endswith("special_purpose") or divieto(t):
            out.append("  di cui: boe speciali o di divieto")
    if s == "restricted_area" or divieto(t):
        out.append("Divieti (transito, pesca, ancoraggio)")
    if t.get("boundary") == "protected_area" or t.get("leisure") == "nature_reserve":
        out.append("Aree protette (anche a terra)")
    if t.get("waterway") == "fuel" or "fuel_station" in t.get("seamark:small_craft_facility:category", ""):
        out.append("Carburante per barche")
    if s in ("wreck", "rock", "obstruction") or t.get("historic") == "wreck" or t.get("natural") in ("reef", "rock"):
        out.append("Scogli, relitti, ostacoli")
    if t.get("man_made") in ("breakwater", "pier"):
        out.append("Moli e dighe")
    if t.get("natural") == "cape" or "place" in t:
        out.append("Nomi (città, isole, capi)")
    return out


def dentro(e, a):
    c = e.get("center", e)
    return a[0] <= c.get("lat", 999) <= a[2] and a[1] <= c.get("lon", 999) <= a[3]


ORDINE = ["Porti e approdi", "Fari e fanali", "Boe e mede (tutte)", "  di cui: boe speciali o di divieto",
          "Divieti (transito, pesca, ancoraggio)", "Aree protette (anche a terra)", "Carburante per barche",
          "Scogli, relitti, ostacoli", "Moli e dighe", "Nomi (città, isole, capi)"]


def riepilogo(elementi):
    righe = ["| Cosa | Zona | Porto di Napoli |", "|---|---|---|"]
    conti = {k: [0, 0] for k in ORDINE}
    elenchi = {"Porti e approdi": set(), "Fari e fanali": set(), "Divieti (transito, pesca, ancoraggio)": set()}
    for e in elementi:
        t = e.get("tags", {})
        for v in voci(t):
            conti[v][0] += 1
            conti[v][1] += dentro(e, PORTO_NAPOLI)
            nome = t.get("name") or t.get("seamark:name")
            if v in elenchi and nome:
                elenchi[v].add(nome)
    righe += ["| %s | %d | %d |" % (k.replace("  ", "↳ "), conti[k][0], conti[k][1]) for k in ORDINE]
    for k, n in elenchi.items():
        righe += ["", "**%s con un nome:** %s" % (k, ", ".join(sorted(n)) or "nessuno")]
    return "\n".join(righe)


if __name__ == "__main__":
    area = tuple(float(x) for x in (os.environ.get("AREA") or "40.45,13.75,40.92,14.55").split(","))
    elementi = scarica(area)
    with open("segnali.json", "w", encoding="utf-8") as f:
        json.dump(elementi, f, ensure_ascii=False)
    testo = "Zona: %s\n\n%s\n" % (area, riepilogo(elementi))
    print(testo)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write(testo)
