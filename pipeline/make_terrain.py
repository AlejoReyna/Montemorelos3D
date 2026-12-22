"""Convierte un GeoTIFF de elevación (metros) en teselas Terrarium PNG dentro de un PMTiles.
Uso: python3 make_terrain.py dem.tif W,S,E,N minzoom maxzoom salida.pmtiles"""
import io, sys, math
import numpy as np, mercantile, rasterio
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_bounds
from PIL import Image
from pmtiles.writer import Writer
from pmtiles.tile import zxy_to_tileid, TileType, Compression

src_path, bbox, zmin, zmax, out = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
w, s, e, n = map(float, bbox.split(","))
SIZE = 256
tiles = []
with rasterio.open(src_path) as src:
    nodata = src.nodata
    for z in range(zmin, zmax + 1):
        for t in mercantile.tiles(w, s, e, n, z):
            b = mercantile.xy_bounds(t)
            dst = np.full((SIZE, SIZE), np.nan, dtype="float32")
            reproject(rasterio.band(src, 1), dst, dst_transform=from_bounds(b.left, b.bottom, b.right, b.top, SIZE, SIZE),
                      dst_crs="EPSG:3857", resampling=Resampling.bilinear, src_nodata=nodata, dst_nodata=np.nan)
            dst = np.where(np.isfinite(dst), dst, 0.0)  # sin datos fuera de la carta: nivel 0
            v = np.round(dst * 4) / 4 + 32768.0  # Terrarium, redondeo a 0.25 m
            r = np.floor(v / 256); g = np.floor(v % 256); bl = np.floor((v - np.floor(v)) * 256)
            img = Image.fromarray(np.dstack([r, g, bl]).astype("uint8"), "RGB")
            buf = io.BytesIO(); img.save(buf, "PNG", optimize=True)
            tiles.append((zxy_to_tileid(z, t.x, t.y), buf.getvalue()))
tiles.sort()
with open(out, "wb") as f:
    wr = Writer(f)
    for tid, data in tiles:
        wr.write_tile(tid, data)
    wr.finalize({"tile_type": TileType.PNG, "tile_compression": Compression.NONE,
                 "min_zoom": zmin, "max_zoom": zmax,
                 "min_lon_e7": int(w * 1e7), "min_lat_e7": int(s * 1e7), "max_lon_e7": int(e * 1e7), "max_lat_e7": int(n * 1e7),
                 "center_zoom": zmax - 1, "center_lon_e7": int((w + e) / 2 * 1e7), "center_lat_e7": int((s + n) / 2 * 1e7)},
                {"name": "Relieve Montemorelos", "encoding": "terrarium",
                 "attribution": "Copernicus DEM GLO-30 (c) DLR e.V. 2010-2014 y (c) Airbus Defence and Space GmbH 2014-2018, provisto bajo COPERNICUS por la Unión Europea y la ESA"})
print(len(tiles), "teselas")
