# Montemorelos 3D

Mapa 3D abierto de Montemorelos, Nuevo León: edificios extruidos, calles, ríos, parques y relieve, en un visor estático que funciona en celular y computadora. Forma parte del atlas comunitario [México 3D](https://github.com/CoyStan/mexico-3d).

![Centro de Montemorelos en el visor](capturas/escritorio-centro.png)

## Qué incluye

- Edificios de Overture Maps 2026-12-16.0 con `fill-extrusion`. Casi ninguno trae altura, así que se dibujan a 3 m (un piso supuesto) y la leyenda lo indica.
- Calles, vía del tren, parques y agua de OpenStreetMap, vía Overture Maps.
- Relieve Copernicus GLO-30 como terreno 3D (Terrarium) y sombreado.
- Siete lugares del centro marcados con datos de Overture Places.
- Controles de zoom, giro, inclinación, ubicación, capas y vistas rápidas. Toca un edificio o una calle para ver sus datos.
- Sin servidor ni claves: todo son archivos estáticos (`.pmtiles`) servidos con solicitudes por rango.

Fuentes, versiones, conteos y limitaciones: [docs/FUENTES.md](docs/FUENTES.md). Monumentos 3D: [landmarks/README.md](landmarks/README.md) (fase pendiente).

## Estructura

```
Montemorelos3D/
├── web/                      Visor Vite + TypeScript + MapLibre GL JS + PMTiles
│   ├── index.html
│   ├── src/main.ts           Estilo, capas, controles y ventanas emergentes
│   ├── src/style.css
│   └── public/data/          Teselas listas (6.4 MB en total)
│       ├── montemorelos.pmtiles   Edificios (capa buildings)
│       ├── calles.pmtiles         Capas calles, espacios y agua
│       ├── terreno.pmtiles        Relieve Terrarium z8 a z13
│       └── lugares.json
├── pipeline/                 Scripts para regenerar los datos desde cero
├── cities/montemorelos.json  Ficha para el registro de México 3D
├── landmarks/                Monumentos (pendiente)
├── docs/                     Fuentes y conteos
├── capturas/                 Capturas de teléfono y escritorio
└── .github/workflows/pages.yml
```

## Ver el visor en tu computadora

Necesitas Node.js 22 o posterior.

```sh
cd web
npm ci
npm run dev        # o: npm run build && npm run preview
```

## Regenerar los datos desde cero

Necesitas Python 3.11 o posterior y [tippecanoe](https://github.com/felt/tippecanoe) 2.x.

```sh
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install -r pipeline/requirements.txt
sh pipeline/build_all.sh
```

El script descarga Overture Maps directo de su bucket público en S3, genera las teselas con tippecanoe, baja la carta N25 W100 de Copernicus GLO-30 y la convierte a Terrarium. Tarda unos dos minutos. Los archivos intermedios quedan en `work/`, que no se sube al repositorio. Para cambiar a INEGI CEM 3.0 o a calles directas de Geofabrik, sigue `pipeline/fuentes_alternativas.sh`.

## Publicar en GitHub Pages

1. El repositorio vive en https://github.com/AlejoReyna/Montemorelos3D.
2. En Settings > Pages, elige "GitHub Actions" como fuente.
3. Cada push a `main` ejecuta `.github/workflows/pages.yml` y publica `web/dist` en https://alejoreyna.github.io/Montemorelos3D/.

GitHub Pages admite solicitudes por rango, que es lo que necesita PMTiles.

## Licencia

Código bajo [MIT](LICENSE). Los datos conservan sus licencias: ODbL 1.0 para OpenStreetMap y Overture (edificios, transporte, uso de suelo y agua), CDLA Permissive 2.0 para Overture Places y la licencia de Copernicus DEM. Los créditos completos están en el visor (botón Créditos).
