#!/usr/bin/env python3
"""Verifica dei dati in tiles-data (sola lettura, non modifica nulla).

Controlla:
  1. indice tiles.json e file presenti sul disco
  2. integrita' di ogni tassello C, M, F (decompressione e dimensione)
  3. coste: quadrati di 1 grado che servono (terra e solo mare) e file mancanti o rovinati
  4. tasselli fini: quelli richiesti dallo stato dei lotti e quelli che servirebbero per
     avere i fondali fino a DEPTH metri (stima di peso e di tempo)
  5. bordi aperti: tasselli fini che continuano in un vicino che non c'e'
  6. blocchi C mancanti nel riquadro

Variabili: OUT (cartella, default tiles-data), DEPTH (metri, default 300), MAXLIST (righe per elenco).
"""
import array
import gzip
import json
import math
import os
import sys
from collections import Counter, defaultdict

OUT = os.environ.get("OUT", "tiles-data")
DEPTH = float(os.environ.get("DEPTH", "300"))
MAXLIST = int(os.environ.get("MAXLIST", "25"))
SP, CELLS, SCALE, NODATA = 960, 240, 4, -32768
STRIDE = {"C": 16, "M": 4, "F": 1}
N = CELLS + 1
NSAMP = N * N
BASE_DEPTH = 125.0          # profondita' usata finora da build_tiles.py


def parse_key(name):
    a, b = name.split("_")
    return int(a), int(b)


def listing(sub, ext):
    d = os.path.join(OUT, sub)
    if not os.path.isdir(d):
        return []
    return sorted(n[:-len(ext)] for n in os.listdir(d) if n.endswith(ext))


def load_tile(level, key):
    with open(os.path.join(OUT, level, key + ".bin.gz"), "rb") as f:
        data = gzip.decompress(f.read())
    if len(data) != NSAMP * 2:
        raise ValueError(f"dimensione {len(data)} byte invece di {NSAMP * 2}")
    a = array.array("h")
    a.frombytes(data)
    if sys.byteorder == "big":
        a.byteswap()
    return a


def has_depth(seq, lo):
    """True se nella sequenza c'e' almeno una cella sott'acqua meno profonda di lo (quarti di metro, negativo)."""
    for v in seq:
        if lo <= v < 0:
            return True
    return False


def needed_fine_from_m(arr, ti, tj, depth):
    """Tasselli fini (0,25 gradi) che servono dentro un tassello medio per avere i fondali fino a depth metri.
    Stessa geometria di build_tiles.py: 4x4 finestre da 61 celle, righe da sud a nord."""
    lo = -int(depth * SCALE)
    rows = [arr[r * N:(r + 1) * N] for r in range(N)][::-1]
    out = set()
    for a in range(4):
        for c in range(4):
            found = False
            for r in range(a * 60, a * 60 + 61):
                if has_depth(rows[r][c * 60:c * 60 + 61], lo):
                    found = True
                    break
            if found:
                out.add((ti * 4 + a, tj * 4 + c))
    return out


def tile_range(level, lo, hi, a0):
    st = CELLS * STRIDE[level] / SP
    return range(math.floor((lo - a0) / st), math.floor((hi - a0) / st) + 1)


def analyze():
    rep = {"depth": DEPTH, "errors": []}
    try:
        with open(os.path.join(OUT, "tiles.json"), encoding="utf-8") as f:
            idx = json.load(f)
    except Exception as e:  # noqa: BLE001
        rep["errors"].append(f"tiles.json non leggibile: {e}")
        return rep
    L0, M0 = idx.get("lat0", 34.00052083331776), idx.get("lon0", 5.000520833320932)
    bbox = idx.get("bbox") or {}
    rep["built"] = idx.get("built_utc")
    rep["bbox"] = bbox
    rep["index_failed"], rep["index_notes"] = idx.get("failed", []), idx.get("notes", [])

    disk = {lv: listing(lv, ".bin.gz") for lv in ("C", "M", "F")}
    coast_disk = listing("coast", ".json")
    rep["counts"] = {lv: len(disk[lv]) for lv in disk}
    rep["counts"]["coast"] = len(coast_disk)
    listed = {lv: set(idx.get("levels", {}).get(lv, [])) for lv in ("C", "M", "F")}
    listed_coast = set(idx.get("coast", []))
    rep["listed_not_on_disk"] = sorted({f"{lv} {k}" for lv in listed for k in listed[lv] - set(disk[lv])} |
                                       {f"costa {k}" for k in listed_coast - set(coast_disk)})
    rep["disk_not_listed"] = sorted({f"{lv} {k}" for lv in listed for k in set(disk[lv]) - listed[lv]} |
                                    {f"costa {k}" for k in set(coast_disk) - listed_coast})
    rep["part_files"] = sorted(os.path.join(root, n) for root, _, files in os.walk(OUT)
                               for n in files if n.endswith(".part"))

    # ---- integrita' e raccolta dati dei tasselli ----
    bad, all_nodata = [], defaultdict(list)
    lo_d = -int(DEPTH * SCALE)
    lo_b = -int(BASE_DEPTH * SCALE)
    f_has_land, f_edges_d, f_edges_b, f_sizes = {}, {}, {}, []
    needed_d, m_without_cells = set(), 0
    for lv in ("C", "M", "F"):
        for key in disk[lv]:
            try:
                arr = load_tile(lv, key)
            except Exception as e:  # noqa: BLE001
                bad.append(f"{lv} {key}: {e}")
                continue
            if all(v == NODATA for v in arr[::97]) and all(v == NODATA for v in arr):
                all_nodata[lv].append(key)
            ti, tj = parse_key(key)
            if lv == "F":
                f_has_land[(ti, tj)] = NODATA in arr
                sides = (arr[0:N], arr[(N - 1) * N:], arr[0::N], arr[N - 1::N])   # nord, sud, ovest, est
                f_edges_d[(ti, tj)] = tuple(has_depth(s, lo_d) for s in sides)
                f_edges_b[(ti, tj)] = tuple(has_depth(s, lo_b) for s in sides)
                f_sizes.append(os.path.getsize(os.path.join(OUT, "F", key + ".bin.gz")))
            elif lv == "M":
                needed_d |= needed_fine_from_m(arr, ti, tj, DEPTH)
    rep["bad_files"] = bad
    rep["all_nodata"] = {lv: sorted(v) for lv, v in all_nodata.items()}
    present_f = set(f_has_land)

    # ---- tasselli fini ----
    state = {}
    try:
        with open(os.path.join(OUT, "state.json"), encoding="utf-8") as f:
            state = json.load(f)
    except Exception:  # noqa: BLE001
        rep["errors"].append("state.json non leggibile: salto il controllo dei tasselli richiesti dallo stato")
    needed_state = set()
    for k, lst in (state.get("m_done") or {}).items():
        for s in lst:
            a, b = parse_key(s)
            needed_state.add((a, b))
    rep["state_m_tiles"] = len(state.get("m_done") or {})
    rep["fine_state_missing"] = sorted(needed_state - present_f)
    extra = sorted(needed_d - present_f)
    rep["fine_depth_missing"] = extra
    rep["fine_new_beyond_base"] = sorted(set(extra) - set(rep["fine_state_missing"]))
    rep["fine_present"] = len(present_f)
    avg = (sum(f_sizes) / len(f_sizes)) if f_sizes else 0
    rep["avg_f_bytes"] = avg
    rep["extra_mb"] = len(extra) * avg / 1e6
    per_square = Counter((a // 4, b // 4) for a, b in extra)
    rep["extra_top_squares"] = per_square.most_common(MAXLIST)
    rep["depth_needed_total"] = len(needed_d | needed_state)

    # ---- costa ----
    land_sq, sea_sq = set(), set()
    for (ti, tj), land in f_has_land.items():
        (land_sq if land else sea_sq).add((ti // 4, tj // 4))
    sea_sq -= land_sq
    coast_set = set(coast_disk)
    rep["coast_land_wanted"] = len(land_sq)
    rep["coast_sea_wanted"] = len(sea_sq)
    rep["coast_missing_land"] = sorted(f"{a}_{b}" for a, b in land_sq if f"{a}_{b}" not in coast_set)
    rep["coast_missing_sea"] = sorted(f"{a}_{b}" for a, b in sea_sq if f"{a}_{b}" not in coast_set)
    bad_coast, empty_land = [], []
    for key in coast_disk:
        try:
            with open(os.path.join(OUT, "coast", key + ".json"), encoding="utf-8") as f:
                c = json.load(f)
            if not isinstance(c.get("ways"), list) or not isinstance(c.get("points"), list):
                raise ValueError("mancano ways o points")
            a, b = parse_key(key)
            if (a, b) in land_sq and not c["ways"]:
                empty_land.append(key)
        except Exception as e:  # noqa: BLE001
            bad_coast.append(f"{key}: {e}")
    rep["coast_bad"] = bad_coast
    rep["coast_empty_land"] = empty_land
    rep["coast_unneeded"] = sorted(k for k in coast_set if parse_key(k) not in land_sq and parse_key(k) not in sea_sq)

    # ---- bordi aperti ----
    def inside(ni, nj):
        if not bbox:
            return True
        s, w = L0 + ni * 0.25, M0 + nj * 0.25
        return (bbox["lat_min"] - 0.25 <= s < bbox["lat_max"]) and (bbox["lon_min"] - 0.25 <= w < bbox["lon_max"])
    deltas = ((1, 0), (-1, 0), (0, -1), (0, 1))
    for tag, edges in (("base", f_edges_b), ("depth", f_edges_d)):
        inner, outer = set(), set()
        for (ti, tj), sides in edges.items():
            for k, shallow in enumerate(sides):
                if not shallow:
                    continue
                di, dj = deltas[k]
                nb = (ti + di, tj + dj)
                if nb in present_f:
                    continue
                (inner if inside(*nb) else outer).add(nb)
        rep[f"open_{tag}_inner"] = sorted(inner)
        rep[f"open_{tag}_outer"] = sorted(outer)

    # ---- blocchi C ----
    if bbox:
        want_c = {(ti, tj) for ti in tile_range("C", bbox["lat_min"], bbox["lat_max"], L0)
                  for tj in tile_range("C", bbox["lon_min"], bbox["lon_max"], M0)}
        have_c = {parse_key(k) for k in disk["C"]}
        rep["c_missing"] = sorted(f"{a}_{b}" for a, b in want_c - have_c)
    else:
        rep["c_missing"] = []
    rep["L0"], rep["M0"] = L0, M0
    return rep


def where(L0, M0, ti, tj, st=0.25):
    return f"{L0 + ti * st:.2f}N {M0 + tj * st:.2f}E"


def lst(items, fmt=str):
    items = list(items)
    s = ", ".join(fmt(x) for x in items[:MAXLIST])
    return s + (f" … (+{len(items) - MAXLIST})" if len(items) > MAXLIST else "")


def render(rep):
    L = []
    w = L.append
    if rep.get("errors") and "counts" not in rep:
        return "# Verifica dati\n\n" + "\n".join(f"- ERRORE: {e}" for e in rep["errors"])
    L0, M0 = rep["L0"], rep["M0"]
    ok = lambda b: "OK" if b else "DA CONTROLLARE"   # noqa: E731
    w("# Verifica dati")
    w("")
    w(f"Indice del {rep['built']}. Riquadro dichiarato: {rep['bbox']}.")
    c = rep["counts"]
    w(f"Sul disco: **{c['C']} C, {c['M']} M, {c['F']} F, {c['coast']} coste**.")
    for e in rep["errors"]:
        w(f"- Avviso: {e}")
    w("")
    w("## 1. File e indice")
    w(f"- File nell'indice ma non sul disco: **{len(rep['listed_not_on_disk'])}** {lst(rep['listed_not_on_disk'])}")
    w(f"- File sul disco ma non nell'indice: **{len(rep['disk_not_listed'])}** {lst(rep['disk_not_listed'])}")
    w(f"- File temporanei .part rimasti: **{len(rep['part_files'])}** {lst(rep['part_files'])}")
    w(f"- Errori nell'ultimo lancio: {len(rep['index_failed'])}. Note: {rep['index_notes'] or 'nessuna'}")
    w("  (l'indice riporta solo l'ultimo lancio: questo controllo guarda tutto il disco)")
    w("")
    w("## 2. Integrità dei tasselli")
    w(f"- Illeggibili o di dimensione sbagliata: **{len(rep['bad_files'])}** {lst(rep['bad_files'])}")
    w(f"- Tasselli senza nessun dato: {({k: len(v) for k, v in rep['all_nodata'].items()} or 'nessuno')}")
    w("")
    w("## 3. Coste")
    w(f"- Quadrati di 1° che servono: {rep['coast_land_wanted']} con terra, {rep['coast_sea_wanted']} solo mare")
    w(f"- **Con terra e senza file di costa: {len(rep['coast_missing_land'])}** {lst(rep['coast_missing_land'])}")
    w(f"- Solo mare senza file (servono per scogli e relitti): {len(rep['coast_missing_sea'])} {lst(rep['coast_missing_sea'])}")
    w(f"- File di costa illeggibili: {len(rep['coast_bad'])} {lst(rep['coast_bad'])}")
    w(f"- Quadrati con terra ma file di costa senza linee: {len(rep['coast_empty_land'])} {lst(rep['coast_empty_land'])}")
    w(f"- File di costa non più necessari: {len(rep['coast_unneeded'])}")
    w("")
    w("## 4. Tasselli fini")
    w(f"- Presenti: {rep['fine_present']}. Peso medio: {rep['avg_f_bytes'] / 1024:.0f} KB")
    w(f"- Richiesti dallo stato dei lotti ma mancanti (scarichi falliti): **{len(rep['fine_state_missing'])}** "
      f"{lst(rep['fine_state_missing'], lambda t: where(L0, M0, *t))}")
    n = len(rep["fine_depth_missing"])
    nb = len(rep["fine_new_beyond_base"])
    w(f"- **Per avere tasselli fini fino a {rep['depth']:.0f} m mancano {n} tasselli** "
      f"({nb} nuovi oltre la regola attuale, {n - nb} già richiesti ma non scaricati). "
      f"Peso stimato: circa {rep['extra_mb']:.0f} MB in più, sui {rep['fine_present']} tasselli attuali. "
      f"Solo le pause di 3 secondi tra una richiesta e l'altra fanno almeno {n * 3 / 60:.0f} minuti, più il tempo delle richieste.")
    if rep["extra_top_squares"]:
        w("  Quadrati con più tasselli mancanti: " + lst(rep["extra_top_squares"],
          lambda t: f"{where(L0, M0, t[0][0], t[0][1], 1)}: {t[1]}"))
    w(f"- Con il limite di {os.environ.get('MAX_FINE', '3000')} tasselli per lancio servirebbero "
      f"almeno {math.ceil(rep['depth_needed_total'] / int(os.environ.get('MAX_FINE', '3000')))} lanci con l'area intera.")
    w("")
    w("## 5. Bordi aperti (un tassello fine continua in un vicino che non c'è)")
    w(f"- Con la regola attuale ({BASE_DEPTH:.0f} m), dentro il riquadro: **{len(rep['open_base_inner'])}** "
      f"{lst(rep['open_base_inner'], lambda t: where(L0, M0, *t))}")
    w(f"- Con la regola attuale, sul bordo del riquadro (atteso): {len(rep['open_base_outer'])}")
    w(f"- Con {rep['depth']:.0f} m, dentro il riquadro: {len(rep['open_depth_inner'])}")
    w("")
    w("## 6. Blocchi C (4°) mancanti nel riquadro")
    w(f"- {len(rep['c_missing'])} {lst(rep['c_missing'])}")
    w("")
    w("## Esito")
    problems = (len(rep["bad_files"]) + len(rep["listed_not_on_disk"]) + len(rep["coast_missing_land"]) +
                len(rep["coast_bad"]) + len(rep["fine_state_missing"]) + len(rep["open_base_inner"]) +
                len(rep["c_missing"]) + len(rep["part_files"]))
    w(f"- Problemi da sistemare con la regola attuale: **{problems}** → {ok(problems == 0)}")
    w(f"- Tasselli in più per arrivare a {rep['depth']:.0f} m: {n}")
    return "\n".join(L)


def main():
    rep = analyze()
    text = render(rep)
    print(text)
    summ = os.environ.get("GITHUB_STEP_SUMMARY")
    if summ:
        with open(summ, "a", encoding="utf-8") as f:
            f.write(text + "\n")
    with open("verifica-report.json", "w", encoding="utf-8") as f:
        json.dump({k: v for k, v in rep.items() if k not in ("fine_depth_missing",)}, f, ensure_ascii=False)
    return 0


if __name__ == "__main__":
    sys.exit(main())
