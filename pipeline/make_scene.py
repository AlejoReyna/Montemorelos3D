"""Genera los datos de la escena Three.js (metros locales alrededor de Plaza Zaragoza).
Uso: python3 make_scene.py DIR_RAW DEM.tif DIR_SALIDA
DIR_RAW debe tener buildings.geojson y ov_{segment,land_use,land_cover,water}.geojson de Overture."""
import json, math, sys, random
from pathlib import Path
import numpy as np, rasterio
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_bounds
from PIL import Image, ImageDraw
import shapely
from shapely.geometry import shape, box, Point

raw, dem_path, out = Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3])
ALTURAS = sys.argv[4] if len(sys.argv) > 4 else None   # GeoTIFF de earth_engine_alturas.js (opcional)
out.mkdir(parents=True, exist_ok=True)
W, S, E, N = -99.90, 25.12, -99.78, 25.25
LON0, LAT0 = -99.8294, 25.1886                 # Plaza Zaragoza
KX = 111320.0 * math.cos(math.radians(LAT0))   # m por grado de longitud
KY = 110574.0                                   # m por grado de latitud
def xy(lon, lat): return ((lon - LON0) * KX, (LAT0 - lat) * KY)  # x al este, z al sur (-Z = norte)
X0, Z1 = xy(W, S); X1, Z0 = xy(E, N)          # extensión en metros
BOX = box(W, S, E, N)
load = lambda n: json.load(open(raw / n))["features"]
meta = {"origen": [LON0, LAT0], "kx": KX, "ky": KY, "extension": [X0, Z0, X1, Z1]}

# 1. Terreno: rejilla regular en metros locales, 30 m por celda
CELL = 30.0
nx, nz = int((X1 - X0) / CELL) + 1, int((Z1 - Z0) / CELL) + 1
grid = np.zeros((nz, nx), dtype="float32")
with rasterio.open(dem_path) as src:
    band = src.read(1)
    for j in range(nz):
        lat = LAT0 - (Z0 + j * CELL) / KY
        lons = LON0 + (X0 + np.arange(nx) * CELL) / KX
        r, c = rasterio.transform.rowcol(src.transform, lons, np.full(nx, lat))
        grid[j] = band[np.clip(r, 0, band.shape[0] - 1), np.clip(c, 0, band.shape[1] - 1)]
grid = grid.astype("float32")
# suavizado leve: Copernicus es un modelo de superficie y trae ruido de árboles y techos
from scipy.ndimage import gaussian_filter
grid = gaussian_filter(grid, 1.0)
base_elev = float(grid.min())
meta["terreno"] = {"nx": nx, "nz": nz, "celda": CELL, "min": base_elev, "max": float(grid.max())}
((grid - base_elev) * 10).round().astype("<u2").tofile(out / "terreno.bin")  # decímetros sobre el mínimo

# 2. Textura del suelo
TEX = 4096
sx, sz = TEX / (X1 - X0), TEX / (Z1 - Z0)
img = Image.new("RGB", (TEX, TEX), (190, 186, 150))
dr = ImageDraw.Draw(img)
def poly_px(g):
    for p in (g.geoms if g.geom_type == "MultiPolygon" else [g]):
        ext = [((x - X0) * sx, (z - Z0) * sz) for x, z in (xy(*c) for c in p.exterior.coords)]
        holes = [[((x - X0) * sx, (z - Z0) * sz) for x, z in (xy(*c) for c in h.coords)] for h in p.interiors]
        yield ext, holes
def fill(features, color_of):
    for f in features:
        col = color_of(f["properties"])
        if not col: continue
        g = shape(f["geometry"]).intersection(BOX)
        if g.is_empty or g.geom_type not in ("Polygon", "MultiPolygon"): continue
        for ext, holes in poly_px(g):
            dr.polygon(ext, fill=col)
            for h in holes: dr.polygon(h, fill=(201, 196, 165))
LC = {"forest": (108, 134, 84), "shrub": (156, 160, 112), "grass": (176, 186, 128), "crop": (190, 186, 120),
      "barren": (214, 200, 168), "urban": (184, 180, 160)}
fill(load("ov_land_cover.geojson"), lambda p: LC.get(p["subtype"]))
LU = {"park": (146, 182, 108), "recreation": (156, 186, 116), "cemetery": (170, 180, 150), "managed": (160, 186, 120),
      "horticulture": (122, 154, 86), "education": (214, 206, 190), "medical": (214, 206, 190), "religious": (214, 206, 190)}
fill(load("ov_land_use.geojson"), lambda p: LU.get(p["subtype"]))
fill(load("ov_water.geojson"), lambda p: (110, 160, 196))
img.save(out / "suelo.jpg", quality=86, optimize=True)

# 3. Edificios: anillo exterior en metros (Int16, 0.25 m), altura en dm
alturas_ob = None
if ALTURAS:
    # Google Open Buildings 2.5D Temporal: percentil 80 de los píxeles dentro de la huella
    from rasterio.features import geometry_mask
    from pyproj import Transformer
    from shapely.ops import transform as shp_transform
    ob = rasterio.open(ALTURAS)
    alt_band = ob.read(1)
    pres_band = ob.read(2) if ob.count > 1 else np.where(alt_band > 0, 100, 0)  # una banda: ya viene enmascarada por presencia
    to_utm = Transformer.from_crs("EPSG:4326", ob.crs, always_xy=True).transform
    def altura_ob(g):
        gu = shapely.transform(g, lambda c: np.column_stack(to_utm(c[:, 0], c[:, 1])))
        win = rasterio.windows.from_bounds(*gu.buffer(4).bounds, transform=ob.transform).round_offsets().round_lengths()
        r0, c0 = max(0, win.row_off), max(0, win.col_off)
        r1, c1 = min(alt_band.shape[0], r0 + win.height), min(alt_band.shape[1], c0 + win.width)
        if r1 <= r0 or c1 <= c0: return None
        tr = rasterio.windows.transform(rasterio.windows.Window(c0, r0, c1 - c0, r1 - r0), ob.transform)
        inside = ~geometry_mask([gu.buffer(1.0)], out_shape=(r1 - r0, c1 - c0), transform=tr, all_touched=True)
        a = alt_band[r0:r1, c0:c1][inside & (pres_band[r0:r1, c0:c1] >= 30)]
        if a.size == 0: return None
        return float(np.percentile(a, 80)) / 10
    alturas_ob = altura_ob
stats_ob = {"con_altura_ob": 0, "sin_altura_ob": 0}
counts, coords, alt, est, fuentes = [], [], [], [], []
SHORT = {"Microsoft ML Buildings": 0, "Google Open Buildings": 1, "OpenStreetMap": 2}
for f in load("buildings.geojson"):
    p = f["properties"]
    if p.get("is_underground"): continue
    g = shape(f["geometry"])
    if not BOX.contains(g.centroid): continue
    ring = list(g.exterior.coords)[:-1]
    if len(ring) < 3 or len(ring) > 65000: continue
    pts = [xy(*c) for c in ring]
    # orientación antihoraria en el plano x,z para que las normales de los muros apunten hacia afuera
    area = sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
    if area > 0: pts.reverse()
    hob = alturas_ob(g) if alturas_ob else None
    if p.get("height"): h, e = float(p["height"]), 0
    elif p.get("num_floors"): h, e = 3.0 * p["num_floors"], 1
    elif hob is not None and hob >= 2.0: h, e = min(hob, 80.0), 3; stats_ob["con_altura_ob"] += 1
    else: h, e = 3.0, 2
    if alturas_ob and e == 2: stats_ob["sin_altura_ob"] += 1
    counts.append(len(pts)); alt.append(round(h * 10)); est.append(e)
    src = (p.get("sources") or [{}])[0].get("dataset")
    fuentes.append(SHORT.get(src, 0))
    for x, z in pts: coords += [round(x * 4), round(z * 4)]
n = len(counts)
with open(out / "edificios.bin", "wb") as fh:
    np.array([n], "<u4").tofile(fh)
    np.array(counts, "<u2").tofile(fh)
    np.array(alt, "<u2").tofile(fh)
    np.array(est, "u1").tofile(fh)
    np.array(fuentes, "u1").tofile(fh)
    if (2 * n) % 4: fh.write(b"\0" * (4 - (2 * n) % 4))  # alinear
    np.array(coords, "<i2").tofile(fh)
meta["edificios"] = {"n": n, "vertices": len(coords) // 2, **(stats_ob if ALTURAS else {})}

# 4. Calles y ríos como polilíneas
CLASE = {"trunk": 1, "primary": 1, "secondary": 2, "tertiary": 2, "residential": 3, "living_street": 3,
         "unclassified": 3, "service": 4, "unknown": 4, "track": 5, "path": 6, "footway": 6}
lines, kinds, names = [], [], []
for f in load("ov_segment.geojson"):
    p = f["properties"]
    g = shape(f["geometry"]).intersection(BOX)
    k = 7 if p["subtype"] == "rail" else CLASE.get(p["class"], 4)
    for part in (g.geoms if g.geom_type == "MultiLineString" else [g] if g.geom_type == "LineString" else []):
        lines.append([xy(*c) for c in part.coords]); kinds.append(k)
        names.append(((p.get("names") or {}).get("primary")) or "")
for f in load("ov_water.geojson"):
    p = f["properties"]
    if f["geometry"]["type"] != "LineString": continue
    g = shape(f["geometry"]).intersection(BOX)
    for part in (g.geoms if g.geom_type == "MultiLineString" else [g] if g.geom_type == "LineString" else []):
        lines.append([xy(*c) for c in part.coords]); kinds.append(8 if p["subtype"] == "river" else 9)
        names.append(((p.get("names") or {}).get("primary")) or "")
with open(out / "lineas.bin", "wb") as fh:
    np.array([len(lines)], "<u4").tofile(fh)
    np.array([len(l) for l in lines], "<u2").tofile(fh)
    np.array(kinds, "u1").tofile(fh)
    pad = (4 + 2 * len(lines) + len(lines)) % 2
    if pad: fh.write(b"\0")
    np.array([round(v * 4) for l in lines for pt in l for v in pt], "<i2").tofile(fh)
json.dump(names, open(out / "nombres_lineas.json", "w"), ensure_ascii=False)
meta["lineas"] = len(lines)

# 5. Árboles: bosque de la cobertura del suelo y huertas (naranjos) del uso de suelo
rng = random.Random(7)
def scatter(g, step, jitter, limit):
    pts = []
    minx, miny, maxx, maxy = g.bounds
    dlon, dlat = step / KX, step / KY
    lat = miny
    while lat < maxy and len(pts) < limit:
        lon = minx
        while lon < maxx and len(pts) < limit:
            q = (lon + rng.uniform(-jitter, jitter) * dlon, lat + rng.uniform(-jitter, jitter) * dlat)
            if g.contains(Point(q)): pts.append(xy(*q))
            lon += dlon
        lat += dlat
    return pts
bosque, huerta = [], []
city = box(LON0 - 0.035, LAT0 - 0.03, LON0 + 0.035, LAT0 + 0.025)  # árboles densos solo cerca del pueblo
for f in load("ov_land_cover.geojson"):
    if f["properties"]["subtype"] != "forest": continue
    g = shape(f["geometry"]).intersection(city)
    if not g.is_empty: bosque += scatter(g, 14, 0.45, 60000 - len(bosque))
for f in load("ov_land_use.geojson"):
    p = f["properties"]
    if p["class"] not in ("orchard", "park"): continue
    g = shape(f["geometry"]).intersection(BOX)
    if g.is_empty: continue
    if p["class"] == "orchard": huerta += scatter(g, 7, 0.05, 80000 - len(huerta))
    else: bosque += scatter(g, 12, 0.5, 70000 - len(bosque))
with open(out / "arboles.bin", "wb") as fh:
    np.array([len(bosque), len(huerta)], "<u4").tofile(fh)
    np.array([round(v * 4) for p in bosque + huerta for v in p], "<i2").tofile(fh)
meta["arboles"] = {"bosque": len(bosque), "huerta": len(huerta)}

json.dump(meta, open(out / "meta.json", "w"), indent=1)
print(json.dumps(meta, indent=1))
