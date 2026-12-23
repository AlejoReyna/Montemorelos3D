#!/bin/sh
# Reconstruye todas las teselas del visor desde cero.
# Requisitos: Python 3.11+, tippecanoe 2.x (Felt) y las dependencias de pipeline/requirements.txt.
set -eu
cd "$(dirname "$0")"
RELEASE="${OVERTURE_RELEASE:-2026-12-16.0}"
BBOX="-99.90,25.12,-99.78,25.25"          # oeste,sur,este,norte (WGS84)
DEM_BBOX="-99.97,25.07,-99.71,25.30"      # un poco más amplio para que el relieve no se corte en las orillas
mkdir -p ../work/raw ../work/layers ../web/public/data

# 1. Overture Maps (edificios, calles, uso de suelo, agua y lugares). Lee GeoParquet directo de S3.
for t in building segment land_use water place; do
  out=../work/raw/$t.geojson
  [ -f "$out" ] || python3 fetch_overture.py "$t" "$RELEASE" "$BBOX" "$out"
done
# prepare_layers.py espera estos nombres de archivo
cp ../work/raw/building.geojson ../work/raw/buildings.geojson
for t in segment land_use water place; do cp ../work/raw/$t.geojson ../work/raw/ov_$t.geojson; done
python3 prepare_layers.py ../work/raw ../work/layers

# 2. Teselas vectoriales
tippecanoe -f -q -o ../web/public/data/montemorelos.pmtiles -l buildings -n "Edificios Montemorelos" \
  -A "Overture Maps Foundation" -Z12 -z16 --clip-bounding-box="$BBOX" \
  --drop-densest-as-needed --extend-zooms-if-still-dropping ../work/layers/edificios.geojsonseq
tippecanoe -f -q -o ../web/public/data/calles.pmtiles -n "Calles Montemorelos" \
  -A "OpenStreetMap contributors via Overture Maps" -Z10 -z16 --clip-bounding-box="$BBOX" \
  -L calles:../work/layers/calles.geojsonseq -L espacios:../work/layers/espacios.geojsonseq -L agua:../work/layers/agua.geojsonseq

# 3. Relieve: Copernicus GLO-30 (carta N25 W100) desde el bucket público de AWS Open Data.
DEM=../work/raw/cop30_N25_W100.tif
[ -f "$DEM" ] || python3 - "$DEM" <<'PY'
import sys, pyarrow.fs as fs
s3 = fs.S3FileSystem(anonymous=True, region="eu-central-1")
key = "copernicus-dem-30m/Copernicus_DSM_COG_10_N25_00_W100_00_DEM/Copernicus_DSM_COG_10_N25_00_W100_00_DEM.tif"
with s3.open_input_stream(key) as src, open(sys.argv[1], "wb") as dst:
    dst.write(src.read())
PY
python3 make_terrain.py "$DEM" "$DEM_BBOX" 8 13 ../web/public/data/terreno.pmtiles

# 4. Lugares marcados en el visor
python3 pick_places.py ../work/raw/ov_place.geojson ../web/public/data/lugares.json
ls -la ../web/public/data

# 5. Escena Three.js (terreno, edificios, calles, árboles). Si tienes el GeoTIFF de earth_engine_alturas.js,
#    pásalo como cuarto argumento para usar alturas de Google Open Buildings 2.5D.
cp ../work/raw/land_cover.geojson ../work/raw/ov_land_cover.geojson 2>/dev/null || python3 fetch_overture.py land_cover "$RELEASE" "$BBOX" ../work/raw/ov_land_cover.geojson
python3 make_scene.py ../work/raw "$DEM" ../web/public/escena "${ALTURAS_TIF:-datos/alturas_open_buildings_2023.tif}"
cp ../web/public/data/lugares.json ../web/public/escena/lugares.json 2>/dev/null || python3 pick_places.py ../work/raw/ov_place.geojson ../web/public/escena/lugares.json
python3 make_ciudad_viva.py ../work/raw/ov_place.geojson ../web/public/escena/ciudad_viva.json
