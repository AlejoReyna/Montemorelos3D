"""Capa Ciudad viva: negocios y lugares de Overture Places con confianza >= 0.5, agrupados por su categoría,
más bancos verificados desde datos/bancos.json (reemplazando los registros duplicados o cerrados de Overture).
Uso: python3 make_ciudad_viva.py ov_place.geojson salida.json"""
import json, pathlib, sys

MIN_CONF = 0.5
GRUPOS = [  # (clave, nombre, color, categorías de primer nivel de la taxonomía de Overture)
    ("comida", "Comida", "#e0662c", ["food_and_drink"]),
    ("tiendas", "Tiendas", "#d4a017", ["shopping"]),
    ("salud", "Salud", "#d43c4f", ["health_care"]),
    ("educacion", "Escuelas", "#3c7fd4", ["education"]),
    ("servicios", "Servicios", "#7a5cc7", ["services_and_business", "lifestyle_services", "travel_and_transportation"]),
    ("hospedaje", "Hospedaje", "#c2559c", ["lodging"]),
    ("cultura", "Templos y cultura", "#8a5a33", ["cultural_and_historic", "arts_and_entertainment"]),
    ("deporte", "Deporte y parques", "#2f9a55", ["sports_and_recreation"]),
    ("gobierno", "Gobierno", "#425466", ["community_and_government"]),
    ("bancos", "Bancos", "#0d7a66", []),
]
CAT = {
    "restaurant": "Restaurante", "casual_eatery": "Comida casual", "bar": "Bar", "food_truck_stand": "Puesto de comida",
    "cafe": "Café", "fast_food_restaurant": "Comida rápida", "alcoholic_beverage_venue": "Venta de bebidas",
    "food_and_beverage_store": "Tienda de alimentos", "fashion_and_apparel_store": "Ropa y moda",
    "hardware_home_and_garden_store": "Ferretería, hogar y jardín", "convenience_store": "Tienda de conveniencia",
    "pharmacy_and_drug_store": "Farmacia", "flowers_and_gifts_store": "Flores y regalos", "electronics_store": "Electrónica",
    "vehicle_parts_store": "Refacciones", "dental_clinic": "Dentista", "diagnostics_imaging_or_lab_service": "Laboratorio o diagnóstico",
    "hospital": "Hospital", "outpatient_care_facility": "Clínica", "medical_service": "Servicio médico",
    "place_of_learning": "Centro de estudios", "college_university": "Universidad", "elementary_school": "Primaria",
    "preschool": "Preescolar", "high_school": "Preparatoria", "campus_building": "Edificio de campus", "specialty_school": "Escuela especializada",
    "event_or_party_service": "Eventos y fiestas", "financial_service": "Servicio financiero", "professional_service": "Servicio profesional",
    "corporate_or_business_office": "Oficina", "home_service": "Servicio para el hogar", "printing_service": "Imprenta",
    "real_estate_service": "Bienes raíces", "bank_or_credit_union": "Banco", "personal_or_beauty_service": "Belleza y cuidado personal",
    "wellness_service": "Bienestar", "animal_or_pet_service": "Mascotas", "automotive_service": "Taller o servicio automotriz",
    "gas_station": "Gasolinera", "lodging": "Hospedaje", "hotel": "Hotel", "campground": "Campamento",
    "christian_place_of_worship": "Templo", "historic_site": "Sitio histórico", "religious_organization": "Organización religiosa",
    "monument": "Monumento", "music_venue": "Música en vivo", "museum": "Museo", "event_venue": "Salón de eventos",
    "movie_theater": "Cine", "gym": "Gimnasio", "sport_or_fitness_facility": "Instalación deportiva", "park": "Parque",
    "sport_league": "Liga deportiva", "swimming_pool": "Alberca", "government_office": "Oficina de gobierno",
    "police_station": "Policía", "courthouse": "Juzgado", "public_plaza": "Plaza", "public_fountain": "Fuente",
    "social_or_community_service": "Servicio comunitario",
}
grupo_de = {top: i for i, g in enumerate(GRUPOS) for top in g[3]}
GRUPO_BANCOS = next(i for i, g in enumerate(GRUPOS) if g[0] == "bancos")
BANCOS_JSON = pathlib.Path(__file__).resolve().parent / "datos" / "bancos.json"

def cargar_bancos():
    if not BANCOS_JSON.exists():
        return []
    datos = json.load(open(BANCOS_JSON, encoding="utf-8"))
    return [
        [b["nombre"], GRUPO_BANCOS, b["categoria"], round(b["lng"], 6), round(b["lat"], 6), 1.0, b.get("direccion", ""), b.get("fuente", "")]
        for b in datos.get("bancos", [])
    ]

lugares, vistos = [], set()
for f in json.load(open(sys.argv[1]))["features"]:
    p = f["properties"]
    if p.get("basic_category") == "bank_or_credit_union":
        continue
    nombre = ((p.get("names") or {}).get("primary") or "").strip()
    conf = p.get("confidence") or 0
    jer = (p.get("taxonomy") or {}).get("hierarchy") or []
    if not nombre or conf < MIN_CONF or not jer or jer[0] not in grupo_de: continue
    lng, lat = f["geometry"]["coordinates"][:2]
    clave = (nombre.lower(), round(lng, 4), round(lat, 4))
    if clave in vistos: continue
    vistos.add(clave)
    g = grupo_de[jer[0]]
    cat = CAT.get(p.get("basic_category") or "", GRUPOS[g][1])
    dirs = [a.get("freeform") for a in (p.get("addresses") or []) if a.get("freeform")]
    lugares.append([nombre, g, cat, round(lng, 6), round(lat, 6), round(conf, 2), dirs[0] if dirs else ""])
lugares.extend(cargar_bancos())
salida = {"fuente": "Overture Maps Places 2026-12-16.0 (CDLA Permissive 2.0) y sucursales bancarias verificadas", "confianza_minima": MIN_CONF,
          "grupos": [{"clave": g[0], "nombre": g[1], "color": g[2]} for g in GRUPOS], "lugares": lugares}
json.dump(salida, open(sys.argv[2], "w"), ensure_ascii=False, separators=(",", ":"))
print(len(lugares), "lugares en Ciudad viva")
