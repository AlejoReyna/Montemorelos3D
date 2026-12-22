#!/bin/sh
# Rutas preferidas por la guía de México 3D que no se pudieron usar en la primera versión.
# Córrelas en tu computadora y reemplaza las capas correspondientes.
set -eu
cd "$(dirname "$0")"
mkdir -p ../work/alt && cd ../work/alt

# A. Calles y parques directo de OpenStreetMap (Geofabrik + Osmium), como indica starter/README.md
curl -LO https://download.geofabrik.de/north-america/mexico-latest.osm.pbf
osmium extract -b -99.90,25.12,-99.78,25.25 mexico-latest.osm.pbf -o zona.osm.pbf
osmium tags-filter zona.osm.pbf w/highway -o calles.osm.pbf
osmium export calles.osm.pbf -o calles.geojson
osmium tags-filter zona.osm.pbf wr/leisure=park -o parques.osm.pbf
osmium export parques.osm.pbf -o parques.geojson
# Nota: estos GeoJSON traen las etiquetas de OSM (highway, name). El visor espera
# las propiedades tipo, clase y nombre; adapta prepare_layers.py antes de empaquetar.

# B. Relieve INEGI CEM 3.0
# 1) En https://www.inegi.org.mx/app/geo2/elevacionesmex/ descarga las cartas que cubren
#    -99.97,25.07,-99.71,25.30 (Nuevo León) en GeoTIFF y guárdalas en cartas/.
# 2) Une, recorta y genera las teselas:
#    gdalbuildvrt terreno.vrt cartas/*.tif
#    gdalwarp -t_srs EPSG:4326 -te -99.97 25.07 -99.71 25.30 terreno.vrt cem3.tif
#    python3 ../../pipeline/make_terrain.py cem3.tif -99.97,25.07,-99.71,25.30 8 13 ../../web/public/data/terreno.pmtiles
#    (Cambia la atribución dentro de make_terrain.py y los créditos del visor a INEGI.)
