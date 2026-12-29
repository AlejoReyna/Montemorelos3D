"""Árboles medidos: cimas de copa del mapa de altura de copas de Meta y WRI (CHMv2, cerca de 1 m, CC BY 4.0).
Uso: python3 make_arboles.py DIR_RAW DIR_ESCENA

Reescribe arboles.bin y el conteo de meta.json; se corre después de make_scene.py. Cada punto es un máximo local del
dosel, no un censo: dos árboles pegados pueden salir como uno. La idea de buscar cimas con ventana según la altura
viene de Irapuato 3D (MIT, github.com/Jair0305/irapuato-3d).

arboles.bin: Uint32 bosque, Uint32 huerta, Int16 x,z de cada árbol (0.25 m) y Uint8 altura de cada árbol del bosque (0.2 m).
Las huertas siguen como hileras ilustrativas dentro de los polígonos de huerta de OpenStreetMap."""
import json, math, sys, time
from pathlib import Path
import numpy as np, rasterio, shapely
from concurrent.futures import ThreadPoolExecutor
from rasterio.features import rasterize
from rasterio.windows import Window, from_bounds
from scipy import ndimage as nd
from shapely.geometry import shape

raw, out = Path(sys.argv[1]), Path(sys.argv[2])
BASE = "/vsicurl/https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3/chm/"
W, S, E, N = -99.90, 25.12, -99.78, 25.25
MIN_M, CERCA_M, GRUPO = 3.0, 90.0, 5   # altura mínima; zona poblada: GRUPO edificios o más en un cuadro de unos 2 x CERCA_M
LEJOS_CADA = 10                       # monte abierto: 1 de cada 10 cimas, para que el visor siga ligero
R = 6378137.0
mx, my = lambda lo: np.radians(lo) * R, lambda la: R * np.arcsinh(np.tan(np.radians(la)))
merc = lambda g: shapely.transform(g, lambda c: np.column_stack((mx(c[:, 0]), my(c[:, 1]))))
K = 1 / math.cos(math.radians((S + N) / 2))       # metros Mercator por metro real
meta = json.load(open(out / "meta.json")); (LON0, LAT0), KX, KY = meta["origen"], meta["kx"], meta["ky"]
X0, Y0, X1, Y1 = mx(W), my(S), mx(E), my(N)

def cuadrantes(z=10):
    n = 2 ** z; q = set()
    for lo in np.linspace(W, E, 5):
        for la in np.linspace(S, N, 5):
            x, y = int((lo + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * n)
            q.add("".join(str((x >> i & 1) + 2 * (y >> i & 1)) for i in range(z - 1, -1, -1)))
    return sorted(q)

# 1. Copas de todo el rectángulo
def leer(args):
    q, w, r0, c0 = args
    for intento in range(4):
        try:
            with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_TIMEOUT="40"), rasterio.open(BASE + q + ".tif") as src:
                return r0, c0, src.read(1, window=w)
        except rasterio.errors.RasterioError:
            if intento == 3: raise
            time.sleep(2 ** intento)
tareas, tr = [], None
for q in cuadrantes():
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"), rasterio.open(BASE + q + ".tif") as src:
        if tr is None:
            res = src.res[0]; ancho, alto = math.ceil((X1 - X0) / res), math.ceil((Y1 - Y0) / res)
            tr = rasterio.transform.from_origin(X0, Y1, res, res); copa = np.zeros((alto, ancho), "uint8")
        b = src.bounds; x0, y0, x1, y1 = max(X0, b.left), max(Y0, b.bottom), min(X1, b.right), min(Y1, b.top)
        if x1 <= x0 or y1 <= y0: continue
        w = from_bounds(x0, y0, x1, y1, src.transform).round_offsets().round_lengths()
        fila, col = round((Y1 - y1) / res), round((x0 - X0) / res)
        for r in range(0, int(w.height), 2048):
            for c in range(0, int(w.width), 2048):
                tareas.append((q, Window(w.col_off + c, w.row_off + r, min(2048, w.width - c), min(2048, w.height - r)), fila + r, col + c))
with ThreadPoolExecutor(8) as t:
    for r, c, a in t.map(leer, tareas):
        a = a[: copa.shape[0] - r, : copa.shape[1] - c]; copa[r:r + a.shape[0], c:c + a.shape[1]] = a
copa[copa > 45] = 0                   # 255 es "sin dato"

# 2. Dónde no va un árbol: edificios, asfalto, agua y huertas (esas llevan sus hileras)
capa = lambda n: json.load(open(raw / n))["features"]
def pintar(geoms, todo=False):
    geoms = [g for g in geoms if not g.is_empty]
    return rasterize(geoms, copa.shape, transform=tr, all_touched=todo, dtype="uint8").astype(bool) if geoms else np.zeros(copa.shape, bool)
edif = merc(np.array([shape(f["geometry"]) for f in capa("buildings.geojson")]))
MEDIO = {"trunk": 7, "primary": 6, "secondary": 5, "tertiary": 4, "residential": 3, "living_street": 2.8, "unclassified": 3, "service": 2, "unknown": 2}
vias = [merc(shape(f["geometry"])).buffer(MEDIO[f["properties"]["class"]] * K) for f in capa("ov_segment.geojson") if f["properties"].get("class") in MEDIO]
agua = [merc(shape(f["geometry"])) for f in capa("ov_water.geojson") if "Polygon" in f["geometry"]["type"]]
usos = [(f["properties"]["class"], merc(shapely.make_valid(shape(f["geometry"])))) for f in capa("ov_land_use.geojson") if "Polygon" in f["geometry"]["type"]]
huertas = pintar([g for c, g in usos if c == "orchard"])
veto = pintar(edif, True) | pintar(vias) | pintar(agua) | huertas

# 3. Cimas: la copa más alta en un radio que crece con la altura
s = nd.gaussian_filter(copa.astype("float32"), 1.0)
s += np.random.default_rng(7).random(s.shape, "float32") * 1e-3      # desempata mesetas
cima = np.zeros(copa.shape, bool)
for lo, hi, v in ((2.2, 6, 5), (6, 10, 9), (10, 99, 13)):
    cima |= (s >= lo) & (s < hi) & (nd.maximum_filter(s, v) == s)
cima &= ~veto & (copa >= MIN_M)

# 4. Cerca de casas y dentro de parques van todas; en el monte abierto, una parte
c = shapely.centroid(edif); f = 32
h, _, _ = np.histogram2d((Y1 - shapely.get_y(c)) / res / f, (shapely.get_x(c) - X0) / res / f,
                         bins=(copa.shape[0] // f + 1, copa.shape[1] // f + 1), range=((0, copa.shape[0] // f + 1), (0, copa.shape[1] // f + 1)))
lado = 2 * round(CERCA_M * K / res / f) + 1
poblado = nd.uniform_filter(h.astype("float32"), lado) * lado ** 2 >= GRUPO - 0.5
parques = pintar([g for k, g in usos if k in ("park", "playground", "cemetery", "garden", "university", "school")])
yy, xx = np.nonzero(cima)
dentro = poblado[yy // f, xx // f] | parques[yy, xx]; en_ciudad = int(dentro.sum())
dentro |= np.random.default_rng(11).random(len(yy)) < 1 / LEJOS_CADA
yy, xx = yy[dentro], xx[dentro]
alto_m = nd.maximum_filter(copa, 3)[yy, xx].astype(float)
lon = np.degrees((X0 + (xx + 0.5) * res) / R); lat = np.degrees(np.arctan(np.sinh((Y1 - (yy + 0.5) * res) / R)))
bosque = np.column_stack(((lon - LON0) * KX, (LAT0 - lat) * KY))

# 5. Guardar, conservando las hileras de naranjos de make_scene.py
b = open(out / "arboles.bin", "rb").read(); nb, nh = np.frombuffer(b, "<u4", 2)
huerta = np.frombuffer(b, "<i2", int(nh) * 2, 8 + int(nb) * 4)
with open(out / "arboles.bin", "wb") as fh:
    np.array([len(bosque), nh], "<u4").tofile(fh)
    (bosque * 4).round().astype("<i2").tofile(fh); huerta.tofile(fh)
    np.clip(alto_m * 5, 0, 255).round().astype("u1").tofile(fh)
meta["arboles"] = {"bosque": len(bosque), "huerta": int(nh)}
json.dump(meta, open(out / "meta.json", "w"), indent=1)
print(f"{len(bosque)} árboles medidos ({en_ciudad} en zona poblada o parques), altura mediana {np.median(alto_m):.0f} m, p95 {np.percentile(alto_m, 95):.0f} m; cimas en total {int(cima.sum())}; {nh} naranjos en hileras")
