"""Suelo y horizonte del visor a partir de datos abiertos leídos por ventanas (sin bajar mosaicos completos).

Uso: python3 make_entorno.py DIR_SALIDA

Escribe en DIR_SALIDA:
  suelo_s2.webp    Color real del municipio, Sentinel-2 L2A a 10 m, misma extensión que meta.json
  parques.png      Máscara de parques y áreas verdes, a partir de los colores de suelo.jpg (uso de suelo de Overture)
  sierra.bin       Relieve del entorno (Copernicus GLO-90), rejilla uint16 en metros
  sierra.webp      Color del entorno, Sentinel-2 L2A a ~160 m
  entorno.json     Extensión, tamaño de rejilla y escenas usadas
"""
import json, math, sys
from pathlib import Path
import numpy as np, rasterio
from rasterio.crs import CRS
from rasterio.enums import Resampling
from rasterio.transform import from_bounds
from rasterio.warp import reproject
from PIL import Image, ImageFilter

out = Path(sys.argv[1])
meta = json.load(open(out / "meta.json"))
LON0, LAT0 = meta["origen"]; KX, KY = meta["kx"], meta["ky"]
S2 = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/14/R/{t}/{y}/{m}/{id}/TCI.tif"
# Escenas sin nubes sobre la zona (nubosidad de la escena menor a 0.3 %)
ESCENA_SUELO = "S2B_14RMN_20260826_0_L2A"
ESCENAS_SIERRA = ["S2B_14RLN_20261204_0_L2A", "S2B_14RLP_20261204_0_L2A", "S2B_14RMN_20261204_0_L2A", "S2B_14RMP_20261214_0_L2A"]
if len(sys.argv) > 2: ESCENA_SUELO = sys.argv[2]
WGS = CRS.from_epsg(4326)
ENV = dict(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif", AWS_NO_SIGN_REQUEST="YES", GDAL_HTTP_MULTIRANGE="YES")

def url_s2(i):
    f = i.split("_")[2]
    return S2.format(t=i.split("_")[1][3:], y=f[:4], m=int(f[4:6]), id=i)

def lnglat(b):  # metros locales (x0, z0, x1, z1) a grados (oeste, sur, este, norte)
    x0, z0, x1, z1 = b
    return LON0 + x0 / KX, LAT0 - z1 / KY, LON0 + x1 / KX, LAT0 - z0 / KY

def leer(urls, limites, w, h, bandas, dtype, resampling):
    """Mosaico remuestreado a la rejilla local (lineal en lon/lat, igual que el visor)."""
    destino = np.zeros((bandas, h, w), dtype)
    tr = from_bounds(*lnglat(limites), w, h)
    for u in urls:
        with rasterio.open(u) as src:
            paso = np.zeros_like(destino)
            res_m = (limites[2] - limites[0]) / w
            nativa = abs(src.transform.a) * (KX if src.crs.is_geographic else 1)
            niveles = src.overviews(1)
            nivel = max([i for i, o in enumerate(niveles) if o * nativa <= res_m * 1.05], default=None)
            with rasterio.open(u, **({"overview_level": nivel} if nivel is not None else {})) as s:
                for b in range(bandas):
                    reproject(rasterio.band(s, b + 1), paso[b], dst_transform=tr, dst_crs=WGS, resampling=resampling)
            hueco = destino.max(0) == 0
            destino[:, hueco] = paso[:, hueco]
        print("leído", u.rsplit("/", 2)[-2 if "TCI" in u else -1])
    return destino

def realzar(rgb, gamma, sat):
    """Quita el velo oscuro de TCI: recorte por percentiles, gamma y saturación."""
    a = rgb.astype("float32") / 255
    lo, hi = np.percentile(a, 0.5), np.percentile(a, 99.6)
    a = np.clip((a - lo) / (hi - lo), 0, 1) ** gamma
    gris = a @ np.array([0.3, 0.59, 0.11], "float32")
    return (np.clip(gris[..., None] + (a - gris[..., None]) * sat, 0, 1) * 255).astype("uint8")

# Parques: los tonos que make_scene.py pinta para park, recreation y managed
clases = np.asarray(Image.open(out / "suelo.jpg").convert("RGB")).astype("int16")
mascara = np.zeros(clases.shape[:2], bool)
for tono in ((146, 182, 108), (156, 186, 116), (160, 186, 120)):
    mascara |= np.abs(clases - np.array(tono)).max(-1) <= 9
Image.fromarray((mascara * 255).astype("uint8")).filter(ImageFilter.MedianFilter(5)).resize((2048, 2048), Image.BOX).quantize(16).save(out / "parques.png", optimize=True)

with rasterio.Env(**ENV):
    X0, Z0, X1, Z1 = meta["extension"]
    w, h = round((X1 - X0) / 6), round((Z1 - Z0) / 6)
    suelo = leer([url_s2(ESCENA_SUELO)], (X0, Z0, X1, Z1), w, h, 3, "uint8", Resampling.cubic)
    im = Image.fromarray(realzar(np.moveaxis(suelo, 0, -1), 0.72, 1.12))
    im.save(out / "suelo_s2.webp", quality=86, method=6)

    # Entorno: 100 x 100 km alrededor de la plaza
    R = 50000; N = 334
    lim = (-R, -R, R, R)
    dem = ["https://copernicus-dem-90m.s3.eu-central-1.amazonaws.com/Copernicus_DSM_COG_30_N{0}_00_W{1}_00_DEM/Copernicus_DSM_COG_30_N{0}_00_W{1}_00_DEM.tif".format(a, f"{b:03d}")
           for a in (24, 25) for b in (99, 100, 101)]
    alt = leer(dem, lim, N, N, 1, "float32", Resampling.average)[0]
    alt.clip(0).round().astype("<u2").tofile(out / "sierra.bin")
    col = leer([url_s2(i) for i in ESCENAS_SIERRA], lim, 1024, 1024, 3, "uint8", Resampling.average)
    Image.fromarray(realzar(np.moveaxis(col, 0, -1), 0.72, 1.1)).save(out / "sierra.webp", quality=82, method=6)

json.dump({"sierra": {"radio": R, "n": N, "min": float(alt.min()), "max": float(alt.max())},
           "escena_suelo": ESCENA_SUELO, "escenas_sierra": ESCENAS_SIERRA}, open(out / "entorno.json", "w"), indent=1)
print("sierra", alt.min(), alt.max())
for f in ("parques.png", "suelo_s2.webp", "sierra.bin", "sierra.webp"): print(f, (out / f).stat().st_size)
