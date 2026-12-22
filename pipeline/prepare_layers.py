"""Reduce los GeoJSON de Overture a las propiedades que usa el visor.
Uso: python3 prepare_layers.py DIR_ENTRADA DIR_SALIDA"""
import json, sys, collections
from pathlib import Path
inp, out = Path(sys.argv[1]), Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
def load(p): return json.load(open(inp / p))["features"]
def name(p): return ((p.get("names") or {}).get("primary")) or None
def dump(fs, p):
    with open(out / p, "w") as f:
        for ft in fs: f.write(json.dumps(ft, ensure_ascii=False) + "\n")
SHORT = {"Microsoft ML Buildings": "microsoft", "Google Open Buildings": "google", "OpenStreetMap": "osm"}
stats = collections.Counter()
b = []
for ft in load("buildings.geojson"):
    p = ft["properties"]
    if p.get("is_underground"): continue
    src = [s.get("dataset") for s in (p.get("sources") or [])]
    if p.get("height"): h, est = float(p["height"]), 0; stats["altura_medida"] += 1
    elif p.get("num_floors"): h, est = 3.0 * p["num_floors"], 1; stats["altura_por_pisos"] += 1
    else: h, est = 3.0, 2; stats["altura_supuesta_1_piso"] += 1
    stats["fuente_" + SHORT.get(src[0], src[0] or "?")] += 1
    q = {"h": round(h, 1), "est": est, "fuente": SHORT.get(src[0], src[0])}
    if p.get("min_height"): q["min_h"] = p["min_height"]
    if p.get("class"): q["clase"] = p["class"]
    if name(p): q["nombre"] = name(p)
    b.append({"type": "Feature", "geometry": ft["geometry"], "properties": q})
dump(b, "edificios.geojsonseq")
c = []
for ft in load("ov_segment.geojson"):
    p = ft["properties"]
    q = {"tipo": p["subtype"], "clase": p["class"]}
    if name(p): q["nombre"] = name(p)
    c.append({"type": "Feature", "geometry": ft["geometry"], "properties": q})
    stats["calles_" + p["subtype"]] += 1
dump(c, "calles.geojsonseq")
KEEP = {"park", "recreation", "cemetery", "managed", "protected", "education", "medical", "religious"}
pq = []
for ft in load("ov_land_use.geojson"):
    p = ft["properties"]
    if p["subtype"] not in KEEP or ft["geometry"]["type"] not in ("Polygon", "MultiPolygon"): continue
    q = {"tipo": p["subtype"], "clase": p["class"]}
    if name(p): q["nombre"] = name(p)
    pq.append({"type": "Feature", "geometry": ft["geometry"], "properties": q}); stats["uso_" + p["subtype"]] += 1
dump(pq, "espacios.geojsonseq")
ag = []
for ft in load("ov_water.geojson"):
    p = ft["properties"]; q = {"tipo": p["subtype"], "clase": p["class"]}
    if name(p): q["nombre"] = name(p)
    ag.append({"type": "Feature", "geometry": ft["geometry"], "properties": q})
dump(ag, "agua.geojsonseq")
json.dump(dict(stats), open(out / "conteos.json", "w"), indent=2, ensure_ascii=False)
print(json.dumps(dict(stats), indent=1, ensure_ascii=False))
