# Fuentes, versiones y limitaciones

Datos descargados el 22 de diciembre de 2026 para el rectángulo `-99.90,25.12,-99.78,25.25` (oeste, sur, este, norte).

## Fuentes usadas

| Capa | Fuente | Versión | Licencia |
| --- | --- | --- | --- |
| Alturas de edificios | Google Open Buildings 2.5D Temporal (`GOOGLE/Research/open-buildings-temporal/v1` en Earth Engine), año 2023, 4 m de resolución efectiva | v1 | CC BY 4.0 |
| Edificios | Overture Maps, tema buildings (Microsoft ML Buildings 2026-12-04, Google Open Buildings 2024-04-16, OpenStreetMap 2026-11-29) | release 2026-12-16.0 | ODbL 1.0 |
| Calles y vías de tren | Overture Maps, tema transportation (datos de OpenStreetMap y 66 tramos de TomTom) | release 2026-12-16.0 | ODbL 1.0 |
| Parques y espacios públicos | Overture Maps, tema base/land_use (OpenStreetMap) | release 2026-12-16.0 | ODbL 1.0 |
| Ríos y cuerpos de agua | Overture Maps, tema base/water (OpenStreetMap) | release 2026-12-16.0 | ODbL 1.0 |
| Lugares y Ciudad viva | Overture Maps, tema places (Overture y Meta) | release 2026-12-16.0 | CDLA Permissive 2.0 |
| Cobertura de suelo | Overture Maps, tema base/land_cover (derivado de ESA WorldCover) | release 2026-12-16.0 | CC BY 4.0 (ESA WorldCover) vía Overture |
| Relieve | Copernicus DEM GLO-30, carta N25 W100, bucket público `copernicus-dem-30m` de AWS Open Data | GLO-30 | Licencia Copernicus DEM |
| Relieve de la sierra (50 km alrededor) | Copernicus DEM GLO-90, bucket público `copernicus-dem-90m` de AWS Open Data | GLO-90 | Licencia Copernicus DEM |
| Color del suelo | Sentinel-2 L2A, color real a 10 m, bucket público `sentinel-cogs` de AWS Open Data | escena `S2B_14RMN_20260826_0_L2A` | Datos Copernicus Sentinel, uso libre con crédito |
| Color de la sierra | Sentinel-2 L2A | escenas `S2B_14RLN`, `S2B_14RLP` y `S2B_14RMN` del 4 de diciembre de 2026 y `S2B_14RMP` del 14 de diciembre de 2026 | Datos Copernicus Sentinel, uso libre con crédito |
| Texturas de estuco, asfalto, cantera, azulejo y teja | Poly Haven | | CC0 |
| Tipografías Shrikhand y Gabarito | Fontsource | 6.x | SIL OFL 1.1 |

Créditos del relieve: © DLR e.V. 2010-2014 y © Airbus Defence and Space GmbH 2014-2018, provisto bajo COPERNICUS por la Unión Europea y la ESA.

Créditos de las imágenes: contiene datos modificados de Copernicus Sentinel 2026.

## Conteos

- 33,987 huellas de edificios que tocan el rectángulo (33,970 con su centro dentro). 24,439 de Microsoft, 9,436 de Google y 112 de OpenStreetMap.
- 5,270 tramos de calle y 2 de vía férrea. 659 km de vialidades (sin andadores, senderos ni terracerías), 703 km en total.
- Elevación en el rectángulo: de 356 a 562 m, promedio 431 m (modelo de superficie, geoide EGM2008).
- 29,345 edificios con altura de Google Open Buildings 2.5D: mediana 4.0 m, percentil 90 5.6 m, máximo 32.1 m. Cada edificio toma el percentil 80 de los píxeles de su huella con presencia de 0.3 o más.
- Ciudad viva: 1,723 de los 2,393 lugares de Overture Places (los que tienen nombre, categoría y confianza de 0.5 o más).
- Detalle por capa en `conteos.json`.

## Limitaciones de cobertura

- **Alturas:** Overture solo trae altura para 2 edificios. Las alturas del visor son estimaciones de Google desde imágenes Sentinel-2 de 2023, no mediciones. Con píxeles de 4 m, un edificio pequeño pegado a otro más alto puede tomar parte de su altura. Los 4,622 edificios sin dato se dibujan a 3 m.
- **Huellas:** casi todas vienen de modelos de aprendizaje automático (Microsoft y Google). Puede haber huellas faltantes, casas unidas en un solo bloque o techos de lámina tomados como edificio. Revisa unas cuadras que conozcas.
- **Relieve:** Copernicus GLO-30 es un modelo de superficie con celdas de unos 30 m. Incluye árboles y construcciones, y no sirve para ver el detalle de una calle.
- **Loma de la Cruz (mirador del Monumento a Morelos):** en un cuadro de 210 m el visor usa Copernicus GLO-30 sin suavizar, interpolado a 1.5 m, y encima labra la plaza, la escalinata, la terraza y la calle (`web/src/loma.ts`). El acomodo se midió sobre una fotografía aérea ajustada contra Avenida Monumento y las huellas de los edificios, con un error probable de unos metros. Una curva de la avenida se movió hasta unos 5 m para seguir la foto. La figura mide 12 m y el conjunto 15 m, según publicaciones locales; las demás medidas, la capilla, la cruz y los colores son estimaciones, y las matas, los autos y el lugar exacto de cada palmera son ilustrativos.
- **Lugares:** la confianza de Overture Places varía. Los siete lugares con etiqueta tienen 0.8 o más; Ciudad viva usa 0.5 o más. Puede haber negocios cerrados, repetidos con otro nombre o faltantes.
- **Detalles ilustrativos:** la posición de cada árbol, las ventanas, puertas, pretiles y tinacos, los colores de fachada y techo y los árboles de banqueta no vienen de datos. En la zona urbana, la imagen de 10 m se mezcla con una textura de tierra y pasto.
- **Monumentos:** la fuente de la Plaza Zaragoza se modeló a partir de una fotografía y la parroquia es aproximada. Ninguna tiene medidas publicadas.
- **Cinépolis y Bodega Aurrera:** la huella y la altura son de los datos. Qué nave es cada negocio se dedujo de su punto en Overture y del tamaño, sin confirmarlo en el lugar. Colores, letreros, accesos y carteles son ilustrativos; los símbolos son dibujos simplificados, no los logotipos oficiales, y no hay texturas sacadas de fotografías. Para el aspecto general se consultaron una foto del Cinépolis en Google Maps y fotos de otras sucursales de Bodega Aurrera en Wikimedia Commons. Los nombres son marcas de sus dueños y el proyecto no tiene relación con ellos.
- **Rectángulo:** fuera del rectángulo solo hay relieve y color de satélite, sin calles ni edificios; el municipio es mucho más grande que el área cubierta.

## Problemas con las fuentes abiertas

- Desde el entorno donde se generó esta versión no se pudo abrir el sitio del INEGI ni las descargas de OpenStreetMap (Geofabrik y Overpass), ni el catálogo STAC de Overture. Por eso el relieve viene de Copernicus y las calles de Overture, que redistribuye OpenStreetMap con la misma licencia. `pipeline/fuentes_alternativas.sh` trae los pasos para cambiar a INEGI CEM 3.0 y Geofabrik.
- El cliente `overturemaps` 2.2.0 valida la versión contra el catálogo STAC aunque se use `--no-stac`. `pipeline/fetch_overture.py` llama a la biblioteca directamente para evitarlo.
- Los ríos de Overture (por ejemplo el Río Ramos) son líneas de cientos de kilómetros. `make_scene.py` las recorta al rectángulo.
- Overture Places trae nombres duplicados o dudosos, por ejemplo "Catedral de Montemorelos", aunque la parroquia del centro es San Mateo. No se usaron.
