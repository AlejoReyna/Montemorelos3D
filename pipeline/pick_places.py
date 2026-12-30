"""Toma de Overture Places los lugares que el visor marca, por nombre exacto y confianza >= 0.8.
Uso: python3 pick_places.py ov_place.geojson buildings.geojson salida.json"""
import json, sys
from etiquetas import Edificios
edificios = Edificios(sys.argv[2])
WANT = ["Plaza Zaragoza", "Presidencia Municipal de Montemorelos", "Parroquia San Mateo del Pilon",
        "Museo Del Cristo Gigante", "Museo Valle del Pilón", "Mirador Monumento a Morelos",
        "Ecoparque el Pilón"]
CORTO = {"Presidencia Municipal de Montemorelos": "Presidencia Municipal",
         "Parroquia San Mateo del Pilon": "Parroquia San Mateo",
         "Museo Del Cristo Gigante": "Cristo Gigante",
         "Mirador Monumento a Morelos": "Monumento a Morelos"}
out = []
for f in json.load(open(sys.argv[1]))["features"]:
    p = f["properties"]; n = (p.get("names") or {}).get("primary")
    if n in WANT and (p.get("confidence") or 0) >= 0.8 and n not in [o["nombre"] for o in out]:
        lng, lat = edificios.ubicar(n, *f["geometry"]["coordinates"][:2])
        out.append({"nombre": n, "corto": CORTO.get(n, n),
                    "lng": round(lng, 6), "lat": round(lat, 6),
                    "confianza": round(p["confidence"], 2),
                    "fuente": "Overture Places (" + ", ".join(sorted({s["dataset"] for s in p["sources"]})) + ")"})
out.sort(key=lambda o: WANT.index(o["nombre"]))
json.dump(out, open(sys.argv[3], "w"), ensure_ascii=False, indent=1)
print(len(out), "lugares")
