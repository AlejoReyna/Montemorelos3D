#!/bin/sh
# Reconstruye la escena del visor desde cero.
# Requisitos: Python 3.11+ y las dependencias de pipeline/requirements.txt.
set -eu
cd "$(dirname "$0")"
RELEASE="${OVERTURE_RELEASE:-2026-12-16.0}"
BBOX="-99.90,25.12,-99.78,25.25"          # oeste,sur,este,norte (WGS84)
mkdir -p ../work/raw ../web/public/escena

# 1. Overture Maps (edificios, calles, uso y cobertura de suelo, agua y lugares). Lee GeoParquet directo de S3.
for t in building segment land_use land_cover water place; do
  out=../work/raw/$t.geojson
  [ -f "$out" ] || python3 fetch_overture.py "$t" "$RELEASE" "$BBOX" "$out"
done
# 1b. Construcciones que Overture no trae: Google Open Buildings v3, celda S2 867d (CC BY 4.0 u ODbL 1.0).
ALTURAS="${ALTURAS_TIF:-datos/alturas_open_buildings_2023.tif}"
GOB=../work/raw/open_buildings_v3_867d.csv.gz
[ -f "$GOB" ] || curl -fsSL -o "$GOB" https://storage.googleapis.com/open-buildings-data/v3/polygons_s2_level_6_gzip_no_header/867d_buildings.csv.gz
python3 agregar_google.py ../work/raw/building.geojson "$GOB" "$ALTURAS" ../work/raw/segment.geojson "$BBOX" ../work/raw/buildings.geojson
for t in segment land_use land_cover water place; do cp ../work/raw/$t.geojson ../work/raw/ov_$t.geojson; done

# 2. Relieve: Copernicus GLO-30 (carta N25 W100) desde el bucket público de AWS Open Data.
DEM=../work/raw/cop30_N25_W100.tif
[ -f "$DEM" ] || python3 - "$DEM" <<'PY'
import sys, pyarrow.fs as fs
s3 = fs.S3FileSystem(anonymous=True, region="eu-central-1")
key = "copernicus-dem-30m/Copernicus_DSM_COG_10_N25_00_W100_00_DEM/Copernicus_DSM_COG_10_N25_00_W100_00_DEM.tif"
with s3.open_input_stream(key) as src, open(sys.argv[1], "wb") as dst:
    dst.write(src.read())
PY

# 3. Escena Three.js: terreno, suelo, edificios, calles y árboles.
#    Las alturas salen del GeoTIFF que exporta earth_engine_alturas.js (Google Open Buildings 2.5D, 2023).
python3 make_scene.py ../work/raw "$DEM" ../web/public/escena "$ALTURAS"
# 3b. Árboles medidos (mapa de copas de Meta y WRI, lee por ventanas de S3) y uso de cada edificio.
python3 make_arboles.py ../work/raw ../web/public/escena
python3 make_usos.py ../work/raw ../web/public/escena

# 4. Lugares marcados y capa Ciudad viva (Overture Places)
python3 pick_places.py ../work/raw/ov_place.geojson ../work/raw/building.geojson ../web/public/escena/lugares.json
python3 make_ciudad_viva.py ../work/raw/ov_place.geojson ../work/raw/building.geojson ../web/public/escena/ciudad_viva.json

# 5. Color real del suelo (Sentinel-2) y la sierra en el horizonte (Copernicus GLO-90). Lee por ventanas de AWS Open Data.
python3 make_entorno.py ../web/public/escena
ls -la ../web/public/escena
