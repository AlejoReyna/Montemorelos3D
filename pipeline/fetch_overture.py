"""Descarga un tipo de Overture para un bbox sin depender del catálogo STAC.
Uso: python3 fetch_overture.py TYPE RELEASE W,S,E,N salida.geojson"""
import json, sys
import pyarrow as pa
import shapely
from overturemaps import core

typ, release, bbox, out = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
w, s, e, n = map(float, bbox.split(","))
reader = core.record_batch_reader(typ, (w, s, e, n), release=release, stac=False)
table = reader.read_all()
print(typ, "filas", table.num_rows, file=sys.stderr)
geoms = shapely.from_wkb(table.column("geometry").to_pylist())
cols = [c for c in table.column_names if c not in ("geometry", "bbox")]
rows = table.select(cols).to_pylist()
with open(out, "w") as f:
    f.write('{"type":"FeatureCollection","features":[\n')
    for i, (g, p) in enumerate(zip(geoms, rows)):
        if i: f.write(",\n")
        f.write(json.dumps({"type": "Feature", "geometry": shapely.geometry.mapping(g), "properties": p}, default=str, ensure_ascii=False))
    f.write("\n]}\n")
