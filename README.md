# Montemorelos 3D

Mapa 3D abierto de Montemorelos, Nuevo León, hecho con Three.js: edificios con alturas estimadas por satélite, calles con nombre, huertas, la Sierra Madre en el horizonte, los negocios de la ciudad y un sol que se arrastra para cambiar la hora. Funciona en celular y computadora sin servidor ni claves. Forma parte del atlas comunitario [México 3D](https://github.com/CoyStan/mexico-3d).

Visor: https://alejoreyna.github.io/Montemorelos3D/

![Centro de Montemorelos con la Sierra Madre al fondo](capturas/escritorio-centro.jpg)

## Qué incluye

- **Edificios:** 35,681 huellas: 33,970 de Overture Maps 2026-12-16.0 y 1,711 de Google Open Buildings v3 que Overture no trae. 30,980 tienen altura de Google Open Buildings 2.5D (2023); otros 4,698 se dibujan a 3 m. Al tocar uno ves de dónde sale su altura.
- **Calles:** red de OpenStreetMap vía Overture, con nombres que siguen la calle, y banquetas donde hay casas.
- **Mirador del Monumento a Morelos:** la estatua, su plaza, la escalinata, la capilla y la cruz de la Loma de la Cruz, hechas con código a partir de fotografías, con los faroles prendidos de noche. Ahí el relieve es más fino que en el resto del mapa.
- **Suelo, relieve y sierra:** color real de Sentinel-2 a 10 m sobre el relieve Copernicus GLO-30. Alrededor, 50 km de la Sierra Madre Oriental con Copernicus GLO-90. En la zona urbana el detalle fino de tierra y pasto es ilustrativo.
- **Hora del sol:** la naranja recorre el cielo de hoy en Montemorelos y pone la luz de esa hora. De noche se prenden las ventanas y las calles.
- **Negocios:** 1,718 negocios y lugares de Overture Places en 9 grupos (comida, tiendas, salud, escuelas, servicios, hospedaje, templos y cultura, deporte y gobierno), con filtros y ficha al tocarlos.
- **Navegación:** buscador de calles y lugares, recorridos por el centro, parques y museos, y monumentos, modo a pie que no atraviesa los muros y enlace para compartir la vista (`?v=`, `?hora=`, `?calle=`, `?recorrido=`).
- **Monumentos:** la fuente de la Plaza Zaragoza, la Parroquia de San Mateo, el Museo Histórico Valle del Pilón, el Ecoparque El Pilón, la plaza Paseo Fundadores, el Puente Negro, la antigua estación del ferrocarril y el centro del campus de la Universidad de Montemorelos son modelos aproximados sin medidas publicadas. Salvo la parroquia, se hicieron a partir de fotografías.

Los árboles salen del mapa de altura de copas de Meta y WRI; las hileras de las huertas, las ventanas y puertas, los tinacos y los colores de fachada y techo son detalles ilustrativos, no datos. Fuentes, versiones, conteos y limitaciones: [docs/FUENTES.md](docs/FUENTES.md).

| Al anochecer | A pie, en la fuente de la plaza | Teléfono |
| --- | --- | --- |
| ![Vista al anochecer](capturas/escritorio-noche.jpg) | ![La fuente de la Plaza Zaragoza a pie](capturas/modo-calle.jpg) | ![Teléfono](capturas/telefono-centro.jpg) |

## Estructura

```
Montemorelos3D/
├── web/                      Visor Vite + TypeScript + Three.js
│   ├── index.html
│   ├── src/main.ts           Arranque, cámara, paneles, buscador, recorridos y modo a pie
│   ├── src/mirador.ts        Mirador del Monumento a Morelos; morelos.ts es la figura y loma.ts el cerro
│   ├── src/suelo.ts          Terreno, sierra y sombra de contacto de los edificios
│   ├── src/edificios.ts      Muros, techos, pretiles y azoteas; fachadas.ts dibuja puertas y ventanas
│   ├── src/calles.ts         Pavimento, banquetas, río y nombres
│   ├── src/arboles.ts        Árboles medidos y huertas
│   ├── src/monumentos.ts     Fuente de la plaza y parroquia
│   ├── src/museo.ts          Museo Histórico Valle del Pilón
│   ├── src/ecoparque.ts      Ecoparque El Pilón
│   ├── src/ferrocarril.ts    Puente Negro
│   ├── src/estacion.ts       antigua estación del ferrocarril
│   ├── src/texturas.ts       piedra, aplanado, lámina, madera, concreto y balasto dibujados por código
│   ├── src/plaza.ts          Plaza Paseo Fundadores: Cinépolis, Bodega Aurrera, locales y estacionamiento
│   ├── src/campus.ts         Universidad de Montemorelos; tender.ts acuesta los suelos pintados sobre el terreno
│   ├── src/cielo.ts          Sol, crepúsculo, noche, bruma y sombras; hora.ts es el control de la naranja
│   ├── src/style.css
│   ├── public/texturas/      Materiales de Poly Haven (CC0)
│   └── public/escena/        Datos listos para el visor (4.6 MB en total)
├── pipeline/                 Scripts para regenerar la escena desde cero
│   ├── build_all.sh
│   ├── make_scene.py         Terreno, suelo, edificios y calles
│   ├── make_arboles.py       Árboles medidos con el mapa de copas de Meta y WRI
│   ├── make_usos.py          Tienda, escuela, salud, templo o gobierno para la fachada
│   ├── agregar_google.py     Construcciones de Google Open Buildings v3 que faltan en Overture
│   ├── make_ciudad_viva.py   Negocios y lugares
│   ├── etiquetas.py          Lleva cada etiqueta a su edificio
│   ├── make_entorno.py       Color de Sentinel-2 y relieve de la sierra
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

El script descarga Overture Maps directo de su bucket público en S3, agrega las construcciones de Google Open Buildings v3 que faltan, baja la carta N25 W100 de Copernicus GLO-30, lee por ventanas Sentinel-2 y GLO-90 y genera los archivos de `web/public/escena/`. Los archivos intermedios quedan en `work/`, que no se sube al repositorio.

Las alturas vienen en `pipeline/datos/alturas_open_buildings_2023.tif`. Para regenerarlas, corre `pipeline/earth_engine_alturas.js` en el editor de Google Earth Engine, exporta el GeoTIFF y pásalo con `ALTURAS_TIF=ruta.tif sh pipeline/build_all.sh`. Para cambiar a INEGI CEM 3.0 o a calles directas de Geofabrik, sigue `pipeline/fuentes_alternativas.sh`.

## Publicar en GitHub Pages

1. El repositorio vive en https://github.com/AlejoReyna/Montemorelos3D.
2. En Settings > Pages, elige "GitHub Actions" como fuente.
3. Cada push a `main` ejecuta `.github/workflows/pages.yml` y publica `web/dist` en https://alejoreyna.github.io/Montemorelos3D/.

## Licencia

Código bajo [MIT](LICENSE). Los datos conservan sus licencias: ODbL 1.0 para OpenStreetMap y Overture (edificios, transporte, uso y cobertura de suelo, agua), CDLA Permissive 2.0 para Overture Places, CC BY 4.0 para Google Open Buildings 2.5D y las licencias de Copernicus DEM y Copernicus Sentinel. Las texturas de Poly Haven son CC0 y las tipografías Shrikhand y Gabarito usan la SIL Open Font License 1.1. Los créditos completos están en el visor (botón Créditos).
