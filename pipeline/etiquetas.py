"""Correcciones de posición para las etiquetas de Overture Places. Las usan pick_places.py y make_ciudad_viva.py."""
import json, math, re, unicodedata
import numpy as np, shapely
from shapely.geometry import Point, shape

KX, KY = 111320.0 * math.cos(math.radians(25.1886)), 110574.0   # metros por grado, igual que make_scene.py
MAX_M = 100.0                       # más lejos ya puede ser otra sucursal o un homónimo
GENERICA = (-99.8167, 25.2)         # centro genérico del municipio: ahí caen lugares sin ubicación propia
VACIAS = {"de", "del", "la", "el", "los", "las", "y", "montemorelos"}

def palabras(s):
    s = unicodedata.normalize("NFD", s.lower()).encode("ascii", "ignore").decode()
    return set(re.sub(r"[^a-z0-9 ]", " ", s).split()) - VACIAS

def sin_ubicacion(lng, lat):
    return abs(lng - GENERICA[0]) < 1e-6 and abs(lat - GENERICA[1]) < 1e-6

class Edificios:
    """Edificios con nombre en OpenStreetMap, para llevar cada etiqueta a su propio edificio."""
    def __init__(self, ruta):
        self.lista = []
        for f in json.load(open(ruta))["features"]:
            n = (f["properties"].get("names") or {}).get("primary")
            if n and palabras(n):
                g = shapely.transform(shape(f["geometry"]), lambda c: np.column_stack((c[:, 0] * KX, c[:, 1] * KY)))
                self.lista.append((palabras(n), g))

    def ubicar(self, nombre, lng, lat):
        """Punto dentro del edificio del mismo nombre a MAX_M o menos; si no hay, la posición original."""
        a, p, mejor = palabras(nombre), Point(lng * KX, lat * KY), None
        for b, g in self.lista:
            if a == b or (min(len(a), len(b)) >= 2 and (a <= b or b <= a)):
                d = g.distance(p)
                if d <= MAX_M and (mejor is None or d < mejor[0]): mejor = (d, g)
        if mejor is None or mejor[0] == 0: return lng, lat
        c = mejor[1].centroid if mejor[1].contains(mejor[1].centroid) else mejor[1].representative_point()
        return c.x / KX, c.y / KY
