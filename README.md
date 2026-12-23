# Montemorelos 3D

Mapa 3D abierto de Montemorelos, Nuevo León, hecho con Three.js: edificios con alturas estimadas por satélite, calles con nombre, árboles, relieve, los negocios de la ciudad y una barra para mover la hora del sol. Funciona en celular y computadora sin servidor ni claves. Forma parte del atlas comunitario [México 3D](https://github.com/CoyStan/mexico-3d).

Visor: https://alejoreyna.github.io/Montemorelos3D/

![Centro de Montemorelos con la capa Ciudad viva](capturas/escritorio-ciudad-viva.jpg)

## Qué incluye

- **Edificios:** 33,970 huellas de Overture Maps 2026-12-16.0. 29,345 tienen altura de Google Open Buildings 2.5D (2023); los otros 4,622 se dibujan a 3 m. Al tocar uno ves de dónde sale su altura.
- **Calles:** red de OpenStreetMap vía Overture, con nombres que siguen la calle, banquetas y línea al centro en avenidas.
- **Relieve y suelo:** Copernicus GLO-30 y la cobertura de suelo de Overture (bosque, huertas, pasto, agua).
- **Hora del sol:** la barra pone el sol donde está en Montemorelos a esa hora del día de hoy. De noche se prenden las ventanas y las calles.
- **Ciudad viva:** 1,723 negocios y lugares de Overture Places en 9 grupos (comida, tiendas, salud, escuelas, servicios, hospedaje, templos y cultura, deporte y gobierno), con filtros y ficha al tocarlos.
- **Navegación:** buscador de calles y lugares, recorridos por el centro, parques y museos, y monumentos, modo calle a la altura de los ojos y enlace para compartir la vista (`?v=`, `?hora=`, `?calle=`, `?recorrido=`).
- **Monumentos:** el kiosco de la Plaza Zaragoza y la Parroquia de San Mateo son modelos aproximados sin medidas publicadas.

Los árboles individuales, los tinacos, los colores de fachada y los árboles de banqueta son detalles ilustrativos, no datos. Fuentes, versiones, conteos y limitaciones: [docs/FUENTES.md](docs/FUENTES.md).

| De noche | Modo calle | Teléfono |
| --- | --- | --- |
| ![Vista de noche](capturas/escritorio-noche.jpg) | ![Modo calle](capturas/modo-calle.jpg) | ![Teléfono](capturas/telefono-centro.jpg) |

## Estructura

```
Montemorelos3D/
├── web/                      Visor Vite + TypeScript + Three.js
│   ├── index.html
│   ├── src/main.ts           Escena, luz, capas, navegación y fichas
│   ├── src/style.css
│   └── public/escena/        Datos binarios listos (2.6 MB en total)
├── pipeline/                 Scripts para regenerar la escena desde cero
│   ├── build_all.sh
│   ├── make_scene.py         Terreno, suelo, edificios, calles y árboles
│   ├── make_ciudad_viva.py   Capa Ciudad viva
│   ├── earth_engine_alturas.js   Exporta las alturas de Google Open Buildings 2.5D
│   └── datos/alturas_open_buildings_2023.tif
├── cities/montemorelos.json  Ficha para el registro de México 3D
├── landmarks/                Monumentos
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

Necesitas Python 3.11 o posterior.

```sh
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install -r pipeline/requirements.txt
sh pipeline/build_all.sh
```

El script descarga Overture Maps directo de su bucket público en S3, baja la carta N25 W100 de Copernicus GLO-30 y genera los archivos de `web/public/escena/`. Los archivos intermedios quedan en `work/`, que no se sube al repositorio.

Las alturas vienen en `pipeline/datos/alturas_open_buildings_2023.tif`. Para regenerarlas, corre `pipeline/earth_engine_alturas.js` en el editor de Google Earth Engine, exporta el GeoTIFF y pásalo con `ALTURAS_TIF=ruta.tif sh pipeline/build_all.sh`. Para cambiar a INEGI CEM 3.0 o a calles directas de Geofabrik, sigue `pipeline/fuentes_alternativas.sh`.

## Publicar en GitHub Pages

1. El repositorio vive en https://github.com/AlejoReyna/Montemorelos3D.
2. En Settings > Pages, elige "GitHub Actions" como fuente.
3. Cada push a `main` ejecuta `.github/workflows/pages.yml` y publica `web/dist` en https://alejoreyna.github.io/Montemorelos3D/.

## Licencia

Código bajo [MIT](LICENSE). Los datos conservan sus licencias: ODbL 1.0 para OpenStreetMap y Overture (edificios, transporte, uso y cobertura de suelo, agua), CDLA Permissive 2.0 para Overture Places, CC BY 4.0 para Google Open Buildings 2.5D y la licencia de Copernicus DEM. Los créditos completos están en el visor (botón Créditos).
