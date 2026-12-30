# Fuentes, versiones y limitaciones

Datos descargados el 22 de diciembre de 2026 para el rectángulo `-99.90,25.12,-99.78,25.25` (oeste, sur, este, norte).

## Fuentes usadas

| Capa | Fuente | Versión | Licencia |
| --- | --- | --- | --- |
| Alturas de edificios | Google Open Buildings 2.5D Temporal (`GOOGLE/Research/open-buildings-temporal/v1` en Earth Engine), año 2023, 4 m de resolución efectiva | v1 | CC BY 4.0 |
| Edificios | Overture Maps, tema buildings (Microsoft ML Buildings 2026-12-04, Google Open Buildings 2024-04-16, OpenStreetMap 2026-11-29) | release 2026-12-16.0 | ODbL 1.0 |
| Edificios que Overture no trae | Google Open Buildings v3, celda S2 867d (`open-buildings-data` en Google Cloud Storage), inferencia de mayo de 2023 | v3 | CC BY 4.0 u ODbL 1.0 |
| Calles y vías de tren | Overture Maps, tema transportation (datos de OpenStreetMap y 66 tramos de TomTom) | release 2026-12-16.0 | ODbL 1.0 |
| Parques y espacios públicos | Overture Maps, tema base/land_use (OpenStreetMap) | release 2026-12-16.0 | ODbL 1.0 |
| Ríos y cuerpos de agua | Overture Maps, tema base/water (OpenStreetMap) | release 2026-12-16.0 | ODbL 1.0 |
| Lugares y Ciudad viva | Overture Maps, tema places (Overture y Meta) | release 2026-12-16.0 | CDLA Permissive 2.0 |
| Cobertura de suelo | Overture Maps, tema base/land_cover (derivado de ESA WorldCover) | release 2026-12-16.0 | CC BY 4.0 (ESA WorldCover) vía Overture |
| Árboles | Mapa de altura de copas de Meta y World Resources Institute (CHMv2), cerca de 1 m, bucket público `dataforgood-fb-data` | v2 | CC BY 4.0 |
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
- 1,711 construcciones más de Google Open Buildings v3, para un total de 35,681 en el visor (`pipeline/agregar_google.py`). Entra la detección que se encima 10 % o menos con lo que ya hay, mide 15 m² o más, no la cruza una calle y tiene confianza de 0.765 o más (umbral que Google publica para 80 % de precisión en esta zona). Con confianza de 0.65 a 0.765 entra solo si el mapa de alturas 2.5D también ve construcción en 75 % o más de su huella. Quedaron fuera 857 por dudosas, 408 por estar sobre una calle, 1,344 por chicas y 13 repetidas.
- 5,270 tramos de calle y 2 de vía férrea. 659 km de vialidades (sin andadores, senderos ni terracerías), 703 km en total.
- Elevación en el rectángulo: de 356 a 562 m, promedio 431 m (modelo de superficie, geoide EGM2008).
- 30,980 edificios con altura de Google Open Buildings 2.5D: mediana 4.0 m, percentil 90 5.6 m, máximo 32.1 m. Cada edificio toma el percentil 80 de los píxeles de su huella con presencia de 0.3 o más.
- Ciudad viva: 1,718 de los 2,393 lugares de Overture Places (los que tienen nombre, categoría y confianza de 0.5 o más). Se quitaron 5 que solo traían el centro genérico del municipio como ubicación, y 16 se movieron al edificio de OpenStreetMap con su mismo nombre, a 100 m o menos (`pipeline/etiquetas.py`).
- 148,379 árboles medidos: cada uno es una cima del mapa de copas de 3 m o más (mediana 5 m). En zonas pobladas y parques entran todas; en monte abierto, 1 de cada 10 para que el visor siga ligero (`pipeline/make_arboles.py`). Otros 32,850 son hileras ilustrativas dentro de las huertas.
- Uso conocido de edificios: 36 tiendas grandes, 170 de escuela, 28 de salud, 41 templos y 16 de gobierno o cultura (`pipeline/make_usos.py`, con OpenStreetMap y Overture Places).
- Detalle por capa en `conteos.json`.

## Limitaciones de cobertura

- **Alturas:** Overture solo trae altura para 2 edificios. Las alturas del visor son estimaciones de Google desde imágenes Sentinel-2 de 2023, no mediciones. Con píxeles de 4 m, un edificio pequeño pegado a otro más alto puede tomar parte de su altura. Los 4,698 edificios sin dato se dibujan a 3 m.
- **Huellas:** casi todas vienen de modelos de aprendizaje automático (Microsoft y Google). Puede haber huellas faltantes (sobre todo construcciones posteriores a 2023), casas unidas en un solo bloque o techos de lámina tomados como edificio. Revisa unas cuadras que conozcas.
- **Relieve:** Copernicus GLO-30 es un modelo de superficie con celdas de unos 30 m. Incluye árboles y construcciones, y no sirve para ver el detalle de una calle.
- **Loma de la Cruz (mirador del Monumento a Morelos):** en un cuadro de 210 m el visor usa Copernicus GLO-30 sin suavizar, interpolado a 1.5 m, y encima labra la plaza, la escalinata, la terraza y la calle (`web/src/loma.ts`). El acomodo se midió sobre una fotografía aérea ajustada contra Avenida Monumento y las huellas de los edificios, con un error probable de unos metros. Una curva de la avenida se movió hasta unos 5 m para seguir la foto. La figura mide 12 m y el conjunto 15 m, según publicaciones locales; las demás medidas, la capilla, la cruz y los colores son estimaciones, y las matas, los autos y el lugar exacto de cada palmera son ilustrativos.
- **Lugares:** la confianza de Overture Places varía. Los siete lugares con etiqueta tienen 0.8 o más; Ciudad viva usa 0.5 o más. Puede haber negocios cerrados, repetidos con otro nombre o faltantes.
- **Detalles ilustrativos:** las hileras de las huertas, las ventanas, puertas, pretiles y tinacos y los colores de fachada y techo no vienen de datos. El uso de un edificio sí puede venir de datos, pero el dibujo de su fachada es ilustrativo. En la zona urbana, la imagen de 10 m se mezcla con una textura de tierra y pasto.
- **Monumentos:** la fuente de la Plaza Zaragoza se modeló a partir de una fotografía y la parroquia es aproximada. Ninguna tiene medidas publicadas.
- **Museo Valle del Pilón:** la planta sale de la huella de OpenStreetMap y del mapa de alturas; las alturas parciales, ventanas, arcos y escalinata se estimaron con fotografías que dio Alexis Reyna.
- **Ecoparque El Pilón:** andador, canchas, plazas y explanada se midieron sobre fotografías aéreas llevadas al plano, con un error probable de unos metros. Quince huellas que venían como edificios eran canchas, plazas, gradas o techos y se quitaron de la vista. Son estimados el paseo entre la entrada y el andador, el extremo noreste y los juegos infantiles. Las fotografías se usaron solo como referencia y no están en el repositorio.
- **Plaza Paseo Fundadores:** plantas de los edificios y pasillos del estacionamiento vienen de OpenStreetMap. Colores, fachadas y letreros se tomaron de fotografías que mandó Alexis Reyna, usadas solo como referencia. Las alturas, el pasillo techado, los camellones de palmas y el anuncio se midieron en la fotografía aérea, después de calcular la posición de la cámara con las esquinas de los edificios; el ajuste deja errores de unos 2 a 3 metros. Son ilustrativos los coches, los árboles chicos, varios postes, los cajones que la foto no cubre, la parte trasera de los edificios y la correspondencia de Parisina con su huella. Dos fotografías de Little Caesars parecen de otras sucursales y solo sirvieron para el estilo. Los nombres comerciales pertenecen a sus dueños.
- **Puente Negro y antigua estación del ferrocarril:** el trazo de la vía y la planta de la estación vienen de OpenStreetMap. Que esa huella sea la estación se dedujo: es paralela a la vía, tiene la proporción de las fotografías y a su norte hay otra huella donde va el arco. Formas y colores se tomaron de fotografías que mandó Alexis Reyna, algunas firmadas por Juan Ignacio Cantú de Ochoa y @alairenoticias, usadas solo como referencia. Son estimados el largo del puente (cuatro tramos, unos 186 m), las alturas, las pilas, los terraplenes y la vía del andén. El lado poniente de la estación no sale en las fotografías y es ilustrativo. Sus texturas se dibujan por código, no salen de las fotografías, y las manchas, grietas y óxido son ilustrativos.
- **Universidad de Montemorelos:** plantas, nombres, pista y canchas vienen de OpenStreetMap. Colores, ventanas, pórticos, entrada y monumento Ad Missionem se tomaron de cuadros del recorrido virtual de la universidad, usados solo como referencia. La entrada se ubicó con la vista aérea del recorrido, usando el techo de Rectoría como referencia, con un error probable de unos metros. Las alturas se estimaron por pisos. Qué huella corresponde a cada dormitorio, el lugar de las astas y los colores de las canchas son deducidos o ilustrativos.
- **Árboles:** el mapa de copas no es un censo: dos árboles pegados pueden salir como uno y no distingue especies.
- **Rectángulo:** fuera del rectángulo solo hay relieve y color de satélite, sin calles ni edificios; el municipio es mucho más grande que el área cubierta.

## Problemas con las fuentes abiertas

- Desde el entorno donde se generó esta versión no se pudo abrir el sitio del INEGI ni las descargas de OpenStreetMap (Geofabrik y Overpass), ni el catálogo STAC de Overture. Por eso el relieve viene de Copernicus y las calles de Overture, que redistribuye OpenStreetMap con la misma licencia. `pipeline/fuentes_alternativas.sh` trae los pasos para cambiar a INEGI CEM 3.0 y Geofabrik.
- El cliente `overturemaps` 2.2.0 valida la versión contra el catálogo STAC aunque se use `--no-stac`. `pipeline/fetch_overture.py` llama a la biblioteca directamente para evitarlo.
- Los ríos de Overture (por ejemplo el Río Ramos) son líneas de cientos de kilómetros. `make_scene.py` las recorta al rectángulo.
- Overture Places trae nombres duplicados o dudosos, por ejemplo "Catedral de Montemorelos", aunque la parroquia del centro es San Mateo. No se usaron.
