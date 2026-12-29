"""Uso de cada edificio, para que el visor elija su aspecto. No describe la fachada real.
Uso: python3 make_usos.py DIR_RAW DIR_ESCENA   (después de make_scene.py)

usos.bin: un Uint8 por edificio, en el orden de edificios.bin:
0 sin dato, 1 tienda grande, 2 escuela, 3 salud, 4 templo con cruz, 5 templo sin cruz, 6 gobierno o cultura.

Fuentes, de más a menos segura: clase del edificio en OpenStreetMap; nombre del edificio; terreno de escuela u hospital
en OpenStreetMap; y lugares de Overture Places, que se asignan al edificio que los contiene o al más próximo a CERCA_M."""
import collections, json, re, sys, unicodedata
from pathlib import Path
import numpy as np, shapely
from shapely.geometry import Point, box, shape
from etiquetas import KX, KY, sin_ubicacion

raw, out = Path(sys.argv[1]), Path(sys.argv[2])
CERCA_M, MIN_CONF = 12.0, 0.7
TIENDA, ESCUELA, SALUD, CRUZ, TEMPLO, GOBIERNO = 1, 2, 3, 4, 5, 6
MIN_AREA = {TIENDA: 400, ESCUELA: 80, SALUD: 120, CRUZ: 70, TEMPLO: 70, GOBIERNO: 120}   # m²; abajo de esto es una casa o un local
W, S, E, N = -99.90, 25.12, -99.78, 25.25
m = lambda g: shapely.transform(g, lambda c: np.column_stack((c[:, 0] * KX, c[:, 1] * KY)))
capa = lambda n: json.load(open(raw / n))["features"]
plano = lambda s: unicodedata.normalize("NFD", (s or "").lower()).encode("ascii", "ignore").decode()
nombre = lambda f: plano((f["properties"].get("names") or {}).get("primary"))
# denominaciones que no suelen poner una cruz al frente
SIN_CRUZ = re.compile(r"adventista|testigos|salon del reino|santos de los ultimos|mormon|universitaria")
templo = lambda n: TEMPLO if SIN_CRUZ.search(n) else CRUZ

# mismo filtro y orden que make_scene.py
BOX = box(W, S, E, N); feats = []
for f in capa("buildings.geojson"):
    if f["properties"].get("is_underground"): continue
    g = shape(f["geometry"])
    if BOX.contains(g.centroid) and 3 <= len(g.exterior.coords) - 1 <= 65000: feats.append((f, g))
n = json.load(open(out / "meta.json"))["edificios"]["n"]
if len(feats) != n: sys.exit(f"{len(feats)} edificios, pero la escena tiene {n}: corre antes make_scene.py")
geo = m(np.array([g for _, g in feats])); area = shapely.area(geo); arbol = shapely.STRtree(geo); centro = shapely.centroid(geo)
uso = np.zeros(n, "uint8"); origen = collections.Counter()
def poner(b, u, de):
    if not uso[b] and area[b] >= MIN_AREA[u]: uso[b] = u; origen[(u, de)] += 1

SUB = {"education": ESCUELA, "medical": SALUD, "civic": GOBIERNO}
NOMBRE = [(r"^museo|^palacio|biblioteca", GOBIERNO), (r"^iglesia|^parroquia|^templo|^capilla|auxiliadora|salon del reino", CRUZ),
          (r"escuela|preparatoria|secundaria|primaria|facultad|instituto|guarderia|salones|laboratorio de|rectoria|issar", ESCUELA),
          (r"hospital|clinica", SALUD), (r"aurrera|soriana|merco$|coppel|famsa|umart|^mercado|^plaza bonita", TIENDA)]
for b, (f, _) in enumerate(feats):
    p, nom = f["properties"], nombre(f)
    if p.get("subtype") == "religious": poner(b, templo(nom), "clase en OSM")
    elif p.get("class") != "shelter" and p.get("subtype") in SUB: poner(b, SUB[p["subtype"]], "clase en OSM")
    for patron, u in NOMBRE:
        if nom and re.search(patron, nom): poner(b, templo(nom) if u == CRUZ else u, "nombre en OSM"); break

# lugares: antes que los terrenos, para que una capilla o biblioteca dentro de un campus conserve su uso
CAT = {"christian_place_of_worship": CRUZ, "elementary_school": ESCUELA, "preschool": ESCUELA, "high_school": ESCUELA, "college_university": ESCUELA, "campus_building": ESCUELA,
       "hospital": SALUD, "outpatient_care_facility": SALUD, "primary_care_or_general_clinic": SALUD,
       "government_office": GOBIERNO, "police_station": GOBIERNO, "courthouse": GOBIERNO, "library": GOBIERNO, "museum": GOBIERNO,
       "department_store": TIENDA, "food_and_beverage_store": TIENDA, "hardware_home_and_garden_store": TIENDA}
for f in capa("ov_place.geojson"):
    p = f["properties"]; u = CAT.get(p.get("basic_category")); lng, lat = f["geometry"]["coordinates"][:2]
    if not u or (p.get("confidence") or 0) < MIN_CONF or sin_ubicacion(lng, lat): continue
    if u == CRUZ: u = templo(nombre(f))
    q = Point(lng * KX, lat * KY)
    cand = [(geo[b].distance(q), -area[b], b) for b in arbol.query(q.buffer(CERCA_M)) if area[b] >= MIN_AREA[u]]
    if cand and min(cand)[0] <= CERCA_M: poner(min(cand)[2], u, "lugar de Overture")

for f in capa("ov_land_use.geojson"):
    u = {"school": ESCUELA, "university": ESCUELA, "college": ESCUELA, "hospital": SALUD, "retail": TIENDA}.get(f["properties"].get("class"))
    if u and "Polygon" in f["geometry"]["type"]:
        for b in arbol.query(shapely.make_valid(m(shape(f["geometry"]))), predicate="contains"): poner(b, u, "terreno en OSM")

uso.tofile(out / "usos.bin")
NOM = ["", "tienda grande", "escuela", "salud", "templo con cruz", "templo sin cruz", "gobierno o cultura"]
print("Usos:", ", ".join(f"{NOM[u]} {int((uso == u).sum())}" for u in range(1, 7)))
for (u, de), k in sorted(origen.items()): print(f"  {NOM[u]}: {k} por {de}")
