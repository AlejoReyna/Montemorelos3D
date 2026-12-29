# Monumentos 3D: fase pendiente

Esta primera versión no incluye modelos `.glb`. El [estándar de México 3D](https://github.com/CoyStan/mexico-3d/blob/main/spec/LANDMARK_SPEC.md) pide la altura real de cada monumento (`height_m`) con una fuente publicada (`height_source`), y no encontramos mediciones abiertas para los lugares de Montemorelos. Un modelo con alturas inventadas no cumpliría el estándar.

La parroquia, la fuente de la plaza, el museo Valle del Pilón, el Ecoparque y el campus de la Universidad de Montemorelos se dibujan en el visor como modelos aproximados (`web/src/`), que no pretenden cumplir ese estándar. Por ahora el visor marca estos lugares como puntos, con la ubicación de Overture Places 2026-12-16.0 (confianza de 0.8 o más). Los dos museos van en el centro de su edificio en OpenStreetMap:

| Lugar | Longitud | Latitud | Confianza |
| --- | --- | --- | --- |
| Plaza Zaragoza | -99.829408 | 25.188579 | 0.94 |
| Presidencia Municipal de Montemorelos | -99.826926 | 25.189249 | 0.93 |
| Parroquia San Mateo del Pilón | -99.824105 | 25.187936 | 0.97 |
| Cristo Gigante (museo) | -99.838083 | 25.194609 | 0.84 |
| Museo Valle del Pilón | -99.818968 | 25.193533 | 0.92 |
| Mirador Monumento a Morelos | -99.813359 | 25.188642 | 0.83 |
| Ecoparque El Pilón | -99.822671 | 25.195196 | 0.85 |

## Qué hace falta para modelarlos

1. Altura verificada de cada uno. Opciones: fotogrametría del INEGI de 1.5 m (identifica el producto), un levantamiento propio con medición documentada o una publicación oficial del municipio.
2. Fotos propias o con licencia libre para la silueta y los materiales.
3. Por monumento, una carpeta `landmarks/<id>/` con `manifest.json` (esquema `landmark.schema.json`), `lod0.glb` de menos de 300 000 bytes y `lod1.glb`. Metros, +Y arriba, -Z al norte, base en y=0, atributos `NORMAL` y `_PANEL`, compresión Meshopt con `gltfpack`.

Buenos candidatos para empezar: el kiosco de Plaza Zaragoza, la Parroquia San Mateo y el Cristo Gigante.
