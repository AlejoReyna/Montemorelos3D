// Exporta alturas de edificios de Google Open Buildings 2.5D Temporal para Montemorelos.
// Pega este código en https://code.earthengine.google.com/ y presiona Run.
// Luego, en la pestaña Tasks, presiona RUN en "alturas_montemorelos". El archivo llega a tu Google Drive,
// carpeta "montemorelos3d". Licencia de los datos: CC BY 4.0 (Google).

var bbox = ee.Geometry.Rectangle([-99.90, 25.12, -99.78, 25.25]);
var col = ee.ImageCollection('GOOGLE/Research/open-buildings-temporal/v1').filterBounds(bbox);

// Año más reciente disponible para la zona
var ts = col.aggregate_array('system:time_start').distinct().sort();
var latest = ee.Number(ts.get(-1));
print('Año usado', ee.Date(latest).format('YYYY'));

var mosaic = col.filter(ee.Filter.eq('system:time_start', latest)).mosaic();

// Banda 1: altura en decímetros (entero). Banda 2: confianza de edificio x 100.
var out = mosaic.select('building_height').multiply(10).round().toInt16().rename('altura_dm')
  .addBands(mosaic.select('building_presence').multiply(100).round().toUint8().rename('presencia'))
  .clip(bbox);

Map.centerObject(bbox, 14);
Map.addLayer(mosaic.select('building_height'), {min: 0, max: 15, palette: ['000000', 'ffff00', 'ff0000']}, 'altura (m)');

Export.image.toDrive({
  image: out,
  description: 'alturas_montemorelos',
  folder: 'montemorelos3d',
  region: bbox,
  scale: 4,               // resolución efectiva del producto
  crs: 'EPSG:32614',      // UTM 14N, metros
  maxPixels: 1e9,
  fileFormat: 'GeoTIFF',
  formatOptions: {cloudOptimized: true}
});
