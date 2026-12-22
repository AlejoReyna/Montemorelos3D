import * as maplibregl from 'maplibre-gl'
import type { StyleSpecification, MapGeoJSONFeature } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Protocol } from 'pmtiles'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import './style.css'

maplibregl.setWorkerUrl(workerUrl)
const protocol = new Protocol()
maplibregl.addProtocol('pmtiles', protocol.tile)

const dataUrl = (file: string) => 'pmtiles://' + new URL(`${import.meta.env.BASE_URL}data/${file}`, location.href).href
const PLAZA: [number, number] = [-99.8285, 25.1888]
const isPhone = window.matchMedia('(max-width: 640px)').matches

const VIEWS = {
  centro: { center: PLAZA, zoom: isPhone ? 15.6 : 16.2, pitch: 60, bearing: -25 },
  pueblo: { center: [-99.832, 25.186] as [number, number], zoom: isPhone ? 13.2 : 13.8, pitch: 50, bearing: 0 },
  planta: { center: PLAZA, zoom: isPhone ? 15.2 : 15.8, pitch: 0, bearing: 0 },
}

// Ancho en píxeles por clase; extra suma el borde.
const roadWidth = (extra = 0): maplibregl.ExpressionSpecification => [
  'interpolate', ['exponential', 1.6], ['zoom'],
  12, ['+', extra * 0.3, ['match', ['get', 'clase'], ['trunk', 'primary'], 1.4, ['secondary', 'tertiary'], 1, ['footway', 'path', 'track'], 0.35, 0.6]],
  17, ['+', extra, ['*', 9, ['match', ['get', 'clase'], ['trunk', 'primary'], 1.6, ['secondary', 'tertiary'], 1.15, ['footway', 'path', 'track'], 0.3, 0.75]]],
]

const style: StyleSpecification = {
  version: 8,
  sources: {
    terreno: { type: 'raster-dem', url: dataUrl('terreno.pmtiles'), encoding: 'terrarium', tileSize: 256 },
    sombras: { type: 'raster-dem', url: dataUrl('terreno.pmtiles'), encoding: 'terrarium', tileSize: 256 },
    calles: { type: 'vector', url: dataUrl('calles.pmtiles') },
    edificios: { type: 'vector', url: dataUrl('montemorelos.pmtiles') },
  },
  layers: [
    { id: 'fondo', type: 'background', paint: { 'background-color': '#eceee4' } },
    { id: 'relieve-sombra', type: 'hillshade', source: 'sombras',
      paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#5b6b55', 'hillshade-highlight-color': '#fbfbf4' } },
    { id: 'espacios', type: 'fill', source: 'calles', 'source-layer': 'espacios',
      paint: { 'fill-color': ['match', ['get', 'tipo'], ['park', 'recreation', 'managed', 'protected'], '#c5ddb0', 'cemetery', '#d2dcc6', '#e4ded0'], 'fill-opacity': 0.85 } },
    { id: 'agua-area', type: 'fill', source: 'calles', 'source-layer': 'agua', filter: ['==', ['geometry-type'], 'Polygon'],
      paint: { 'fill-color': '#a9cfe6' } },
    { id: 'agua-linea', type: 'line', source: 'calles', 'source-layer': 'agua', filter: ['==', ['geometry-type'], 'LineString'],
      paint: { 'line-color': '#7fb2d4', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, ['match', ['get', 'tipo'], 'river', 2, 0.8], 17, ['match', ['get', 'tipo'], 'river', 14, 4]] } },
    { id: 'calles-borde', type: 'line', source: 'calles', 'source-layer': 'calles', filter: ['==', ['get', 'tipo'], 'road'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#b9b4a6', 'line-width': roadWidth(2.5), 'line-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0, 13.5, 1] } },
    { id: 'calles', type: 'line', source: 'calles', 'source-layer': 'calles', filter: ['==', ['get', 'tipo'], 'road'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ['match', ['get', 'clase'], ['trunk', 'primary'], '#f3c071', ['secondary', 'tertiary'], '#fbe3a6', '#ffffff'], 'line-width': roadWidth() } },
    { id: 'tren', type: 'line', source: 'calles', 'source-layer': 'calles', filter: ['==', ['get', 'tipo'], 'rail'],
      paint: { 'line-color': '#7d7a72', 'line-width': 1.6, 'line-dasharray': [3, 2] } },
    { id: 'edificios', type: 'fill-extrusion', source: 'edificios', 'source-layer': 'buildings', minzoom: 13,
      paint: {
        'fill-extrusion-color': ['case', ['==', ['get', 'est'], 0], '#c27f4e', ['==', ['get', 'est'], 1], '#d4a777', '#ddcdb2'],
        'fill-extrusion-height': ['coalesce', ['get', 'h'], 3],
        'fill-extrusion-base': ['coalesce', ['get', 'min_h'], 0],
        'fill-extrusion-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 0.92],
        'fill-extrusion-vertical-gradient': true,
      } },
  ],
  sky: { 'sky-color': '#bcd6ea', 'horizon-color': '#eef3f4', 'fog-color': '#eef3f4', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.75, 'atmosphere-blend': 0 },
}

const map = new maplibregl.Map({
  container: 'map',
  style,
  ...VIEWS.centro,
  maxPitch: 75,
  minZoom: 11.5,
  maxZoom: 18.5,
  maxBounds: [[-99.96, 25.08], [-99.72, 25.29]],
  pixelRatio: Math.min(window.devicePixelRatio, 2),
  attributionControl: false,
  canvasContextAttributes: { antialias: !isPhone },
})

map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')
map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: false }), 'top-right')
map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left')
map.addControl(new maplibregl.AttributionControl({
  compact: true,
  customAttribution: [
    '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    '<a href="https://docs.overturemaps.org/attribution/" target="_blank" rel="noopener">Overture Maps</a>',
    'Copernicus DEM GLO-30',
  ],
}), 'bottom-right')

map.on('load', () => {
  map.setTerrain({ source: 'terreno', exaggeration: 1 })
})

// Lugares de Overture Places como marcadores HTML (no hacen falta fuentes tipográficas externas).
type Lugar = { nombre: string; corto: string; lng: number; lat: number; confianza: number; fuente: string }
const markers: maplibregl.Marker[] = []
// Vecinos muy cercanos a Plaza Zaragoza: su etiqueta solo aparece de cerca para que no se encimen.
const MENORES = new Set(['Presidencia Municipal de Montemorelos', 'Parroquia San Mateo del Pilon'])
const syncLabels = () => document.body.classList.toggle('lejos', map.getZoom() < 15)
map.on('zoom', syncLabels)
syncLabels()
fetch(`${import.meta.env.BASE_URL}data/lugares.json`).then(r => r.json()).then((lugares: Lugar[]) => {
  for (const l of lugares) {
    const el = document.createElement('button')
    el.className = 'pin'
    el.type = 'button'
    el.innerHTML = `<span class="dot"></span><span class="lbl"></span>`
    el.querySelector('.lbl')!.textContent = l.corto
    if (MENORES.has(l.nombre)) el.classList.add('menor')
    const popup = new maplibregl.Popup({ offset: 14, closeButton: false }).setDOMContent(info(l.nombre, [
      `Ubicación de ${l.fuente}`, `Confianza de la fuente: ${Math.round(l.confianza * 100)} %`,
    ]))
    markers.push(new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([l.lng, l.lat]).setPopup(popup).addTo(map))
  }
})

function info(title: string, lines: string[]) {
  const div = document.createElement('div')
  const h = document.createElement('strong'); h.textContent = title; div.append(h)
  for (const t of lines) { const p = document.createElement('div'); p.textContent = t; div.append(p) }
  return div
}

const CLASES: Record<string, string> = {
  trunk: 'Carretera troncal', primary: 'Vía primaria', secondary: 'Vía secundaria', tertiary: 'Vía terciaria',
  residential: 'Calle residencial', service: 'Calle de servicio', unclassified: 'Camino sin clasificar',
  footway: 'Andador', path: 'Sendero', track: 'Camino de terracería', living_street: 'Calle peatonal', unknown: 'Sin clasificar',
}
const FUENTES: Record<string, string> = { microsoft: 'Microsoft ML Buildings', google: 'Google Open Buildings', osm: 'OpenStreetMap' }

map.on('click', (e) => {
  const feats: MapGeoJSONFeature[] = map.queryRenderedFeatures(e.point, { layers: ['edificios', 'calles'] })
  const f = feats[0]
  if (!f) return
  const p = f.properties as Record<string, string | number>
  let content: HTMLElement
  if (f.layer.id === 'edificios') {
    const altura = p.est === 0 ? `Altura publicada: ${p.h} m` : p.est === 1 ? `Altura estimada por pisos: ${p.h} m` : 'Altura supuesta: 1 piso (3 m)'
    content = info(String(p.nombre ?? 'Edificio'), [altura, `Huella: ${FUENTES[p.fuente as string] ?? p.fuente}`])
  } else {
    content = info(String(p.nombre ?? 'Calle sin nombre en los datos'), [CLASES[p.clase as string] ?? String(p.clase)])
  }
  new maplibregl.Popup({ closeButton: false, maxWidth: '240px' }).setLngLat(e.lngLat).setDOMContent(content).addTo(map)
})
for (const id of ['edificios', 'calles']) {
  map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer' })
  map.on('mouseleave', id, () => { map.getCanvas().style.cursor = '' })
}

// Capas
const GROUPS: Record<string, string[]> = {
  edificios: ['edificios'],
  calles: ['calles', 'calles-borde', 'tren'],
  relieve: ['relieve-sombra'],
}
document.querySelectorAll<HTMLInputElement>('input[data-layer]').forEach((input) => {
  input.addEventListener('change', () => {
    const key = input.dataset.layer!
    const vis = input.checked ? 'visible' : 'none'
    if (key === 'lugares') { markers.forEach(m => { m.getElement().style.display = input.checked ? '' : 'none' }); return }
    for (const id of GROUPS[key]) map.setLayoutProperty(id, 'visibility', vis)
    if (key === 'relieve') map.setTerrain(input.checked ? { source: 'terreno', exaggeration: 1 } : null)
  })
})

document.querySelectorAll<HTMLButtonElement>('button[data-view]').forEach((b) => {
  b.addEventListener('click', () => map.flyTo({ ...VIEWS[b.dataset.view as keyof typeof VIEWS], duration: 1600, essential: true }))
})

const panel = document.getElementById('panel')!
const toggle = document.getElementById('panel-toggle')!
const setOpen = (open: boolean) => { panel.classList.toggle('open', open); toggle.setAttribute('aria-expanded', String(open)) }
setOpen(!isPhone)
toggle.addEventListener('click', () => setOpen(!panel.classList.contains('open')))

const credits = document.getElementById('credits') as HTMLDialogElement
document.getElementById('credits-btn')!.addEventListener('click', () => credits.showModal())
