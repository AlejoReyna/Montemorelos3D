"""Agrega las construcciones de Google Open Buildings v3 que Overture no incluye.
Uso: python3 agregar_google.py buildings.geojson google_v3.csv.gz alturas.tif calles.geojson W,S,E,N salida.geojson

Una detección entra solo si no está ya en el mapa (se encima 10 % o menos con las huellas existentes), mide
MIN_AREA o más, no la cruza una calle y pasa uno de estos filtros:
  - confianza de CONF_ALTA o más: el umbral que Google publica para 80 % de precisión en esta zona
    (celda S2 867 de score_thresholds_s2_level_4.csv), o
  - confianza de 0.65 a CONF_ALTA y el mapa de alturas 2.5D de 2023 también ve construcción
    en al menos COBERTURA de su huella."""
import csv, gzip, json, sys
import numpy as np, rasterio, shapely
from pyproj import Transformer
from rasterio.features import geometry_mask
from shapely.geometry import mapping, shape

CONF_ALTA, COBERTURA, MIN_AREA, ENCIMA = 0.765, 0.75, 15.0, 0.10
edif, google, alturas, calles, bbox, salida = sys.argv[1:7]
W, S, E, N = map(float, bbox.split(","))
fc = json.load(open(edif))
if any(f["properties"].get("agregado_google") for f in fc["features"]): sys.exit(f"{edif} ya trae las huellas agregadas")

with rasterio.open(alturas) as src:
    banda, tr, crs = src.read(1), src.transform, src.crs
a_utm = Transformer.from_crs("EPSG:4326", crs, always_xy=True).transform
utm = lambda g: shapely.transform(g, lambda c: np.column_stack(a_utm(c[:, 0], c[:, 1])))

csv.field_size_limit(10**7)
filas = []
with gzip.open(google, "rt", newline="") as fh:
    for r in csv.reader(fh):                      # latitud, longitud, área, confianza, WKT, plus code
        if S < float(r[0]) < N and W < float(r[1]) < E: filas.append((float(r[3]), r[4]))
filas.sort(key=lambda f: -f[0])                   # primero las más seguras, para quitar repetidas
wgs = shapely.from_wkt([w for _, w in filas]); geo = utm(wgs)

hay = shapely.make_valid(utm(np.array([shape(f["geometry"]) for f in fc["features"]])))
arbol = shapely.STRtree(hay)
# solo calles donde circulan autos: los andadores pueden pasar bajo techos y patios
ejes = np.array([utm(shape(f["geometry"])) for f in json.load(open(calles))["features"]
                 if f["properties"]["subtype"] == "road" and f["properties"].get("class") not in ("footway", "path", "steps", "track", "service")])
arbol_calles = shapely.STRtree(ejes)

def cobertura(g):
    """Fracción de píxeles de 4 m de la huella donde el mapa 2.5D ve 2 m o más de altura."""
    x0, y0, x1, y1 = g.bounds
    c0, r0 = (int(v) for v in ~tr * (x0, y1)); c1, r1 = (int(v) + 1 for v in ~tr * (x1, y0))
    if r0 < 0 or c0 < 0 or r1 > banda.shape[0] or c1 > banda.shape[1]: return 0.0
    dentro = ~geometry_mask([g], (r1 - r0, c1 - c0), tr * rasterio.Affine.translation(c0, r0), all_touched=True)
    return float((banda[r0:r1, c0:c1][dentro] >= 20).mean()) if dentro.any() else 0.0

cuenta = dict.fromkeys(("ya_estaban", "chicas", "en_calle", "dudosas", "repetidas", "agregadas"), 0)
nuevas = []
for (conf, _), g, w in zip(filas, geo, wgs):
    if w.geom_type != "Polygon": continue
    g = shapely.make_valid(g)
    if shapely.area(shapely.intersection(g, shapely.union_all(hay[arbol.query(g, predicate="intersects")]))) > ENCIMA * g.area:
        cuenta["ya_estaban"] += 1; continue
    if g.area < MIN_AREA: cuenta["chicas"] += 1; continue
    if len(arbol_calles.query(g, predicate="intersects")): cuenta["en_calle"] += 1; continue
    if conf < CONF_ALTA and cobertura(g) < COBERTURA: cuenta["dudosas"] += 1; continue
    if any(shapely.intersection(g, o).area > ENCIMA * min(g.area, o.area) for o, *_ in nuevas if shapely.intersects(g, o)): cuenta["repetidas"] += 1; continue
    nuevas.append((g, w, conf)); cuenta["agregadas"] += 1

for _, w, conf in nuevas:
    fc["features"].append({"type": "Feature", "geometry": mapping(w), "properties": {
        "agregado_google": True, "sources": [{"dataset": "Google Open Buildings", "confidence": conf}]}})
json.dump(fc, open(salida, "w"), ensure_ascii=False)
print("Google Open Buildings v3:", ", ".join(f"{k} {v}" for k, v in cuenta.items()))
