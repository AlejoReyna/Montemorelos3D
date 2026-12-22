# Fuentes, versiones y limitaciones

Datos descargados el 22 de diciembre de 2026 para el rectángulo `-99.90,25.12,-99.78,25.25` (oeste, sur, este, norte).

## Fuentes usadas

| Capa | Fuente | Versión | Licencia |
| --- | --- | --- | --- |
| Edificios | Overture Maps, tema buildings (Microsoft ML Buildings 2026-12-04, Google Open Buildings 2024-04-16, OpenStreetMap 2026-11-29) | release 2026-12-16.0 | ODbL 1.0 |
| Calles y vías de tren | Overture Maps, tema transportation (datos de OpenStreetMap y 66 tramos de TomTom) | release 2026-12-16.0 | ODbL 1.0 |
| Parques y espacios públicos | Overture Maps, tema base/land_use (OpenStreetMap) | release 2026-12-16.0 | ODbL 1.0 |
| Ríos y cuerpos de agua | Overture Maps, tema base/water (OpenStreetMap) | release 2026-12-16.0 | ODbL 1.0 |
| Lugares | Overture Maps, tema places (Overture y Meta) | release 2026-12-16.0 | CDLA Permissive 2.0 |
| Relieve | Copernicus DEM GLO-30, carta N25 W100, bucket público `copernicus-dem-30m` de AWS Open Data | GLO-30 | Licencia Copernicus DEM |

Créditos del relieve: © DLR e.V. 2010-2014 y © Airbus Defence and Space GmbH 2014-2018, provisto bajo COPERNICUS por la Unión Europea y la ESA.

## Conteos

- 33,987 huellas de edificios que tocan el rectángulo (33,970 con su centro dentro). 24,439 de Microsoft, 9,436 de Google y 112 de OpenStreetMap.
- 5,270 tramos de calle y 2 de vía férrea. 659 km de vialidades (sin andadores, senderos ni terracerías), 703 km en total.
- Elevación en el rectángulo: de 356 a 562 m, promedio 431 m (modelo de superficie, geoide EGM2008).
- Detalle por capa en `conteos.json`.

## Limitaciones de cobertura

- **Alturas:** solo 2 edificios traen altura y 1 trae número de pisos. Los otros 33,984 se dibujan a 3 m, un piso supuesto. El visor los pinta en otro color y lo dice en la leyenda.
- **Huellas:** casi todas vienen de modelos de aprendizaje automático (Microsoft y Google). Puede haber huellas faltantes, casas unidas en un solo bloque o techos de lámina tomados como edificio. Revisa unas cuadras que conozcas.
- **Relieve:** Copernicus GLO-30 es un modelo de superficie con celdas de unos 30 m. Incluye árboles y construcciones, y no sirve para ver el detalle de una calle.
- **Lugares:** la confianza de Overture Places varía. Solo se marcan lugares con 0.8 o más.
- **Rectángulo:** el límite se dibuja recto; el municipio es mucho más grande que el área cubierta.

## Problemas con las fuentes abiertas

- Desde el entorno donde se generó esta versión no se pudo abrir el sitio del INEGI ni las descargas de OpenStreetMap (Geofabrik y Overpass), ni el catálogo STAC de Overture. Por eso el relieve viene de Copernicus y las calles de Overture, que redistribuye OpenStreetMap con la misma licencia. `pipeline/fuentes_alternativas.sh` trae los pasos para cambiar a INEGI CEM 3.0 y Geofabrik.
- El cliente `overturemaps` 2.2.0 valida la versión contra el catálogo STAC aunque se use `--no-stac`. `pipeline/fetch_overture.py` llama a la biblioteca directamente para evitarlo.
- Los ríos de Overture (por ejemplo el Río Ramos) son líneas de cientos de kilómetros. Sin `--clip-bounding-box`, tippecanoe genera teselas enormes (más de 140 MB). El pipeline recorta al rectángulo.
- Overture Places trae nombres duplicados o dudosos, por ejemplo "Catedral de Montemorelos", aunque la parroquia del centro es San Mateo. No se usaron.
