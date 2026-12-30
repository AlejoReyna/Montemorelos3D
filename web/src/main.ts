import * as THREE from 'three'
import { MapControls } from 'three/examples/jsm/controls/MapControls.js'
import { crearArboles } from './arboles'
import { crearCalles, leerLineas, rejillaCalles } from './calles'
import { crearCielo } from './cielo'
import { isPhone, json, lowPower, params, reducedMotion, uni, type Entorno, type Meta } from './comun'
import { crearEdificios, dentroDeEdificio, leerEdificios } from './edificios'
import { controlHora } from './hora'
import { GRUPO, pictograma } from './iconos'
import { Rejilla } from './instancias'
import { fuente, materialesMonumento, templo } from './monumentos'
import { museo, MUSEO } from './museo'
import { campus, campusSinArboles } from './campus'
import { enPlaza, plaza as plazaFundadores, plazaSinArboles } from './plaza'
import { cortarVia, ferrocarril, viaSinArboles } from './ferrocarril'
import { ecoparque, HUELLAS_FALSAS, sinArboles } from './ecoparque'
import { cargarRelieve, crearSuelo, hornearHuellas } from './suelo'
import { mirador } from './mirador'
import './style.css'

type Lugar = { nombre: string; corto: string; lng: number; lat: number; confianza: number; fuente: string }
type CiudadViva = { grupos: { clave: string; nombre: string; color: string }[]; lugares: [string, number, string, number, number, number, string][] }

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s)!
const $$ = <T extends Element = HTMLElement>(s: string) => document.querySelectorAll<T>(s)

// ---------- Pantalla de carga: la naranja sube conforme avanza ----------
const loading = $('#loading')
const avance = (f: number, t?: string) => {
  const a = Math.PI * (1 - f * 0.5)
  $('#carga-sol').setAttribute('transform', `translate(${160 + Math.cos(a) * 140} ${140 - Math.sin(a) * 130})`)
  if (t) loading.querySelector('span')!.textContent = t
  return new Promise<void>(r => { requestAnimationFrame(() => setTimeout(r)); setTimeout(r, 60) }) // deja pintar antes de seguir
}

// ---------- Render ----------
const canvas = $<HTMLCanvasElement>('#scene')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isPhone ? 1.75 : 2))
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.toneMapping = THREE.NeutralToneMapping
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap

const scene = new THREE.Scene()
const FAR = 90000
const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 5, FAR)
const controls = new MapControls(camera, canvas)
Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, screenSpacePanning: false, rotateSpeed: 0.75, maxPolarAngle: 1.5, minDistance: 30, maxDistance: 11000, zoomToCursor: true })

async function main() {
  await avance(0.05, 'Cargando el relieve')
  const [meta, entorno, lugares, cv, lineas] = await Promise.all([
    json<Meta>('meta.json'), json<Entorno>('entorno.json'), json<Lugar[]>('lugares.json'), json<CiudadViva>('ciudad_viva.json'), leerLineas(),
  ])
  const [X0, Z0, X1, Z1] = meta.extension
  const toXZ = (lng: number, lat: number): [number, number] => [(lng - meta.origen[0]) * meta.kx, (meta.origen[1] - lat) * meta.ky]
  const { H, alturaEn: heightAt } = await cargarRelieve(meta)
  const cielo = crearCielo(scene, renderer)

  await avance(0.3, 'Levantando 35,681 edificios')
  const ed = await leerEdificios(meta, heightAt)
  const calleCerca = rejillaCalles(meta, lineas), comercioCerca = new Rejilla(X0, Z0, X1, Z1, 4), habitado = new Rejilla(X0, Z0, X1, Z1, 40)
  for (const l of cv.lugares) if (![2, 3, 6, 7, 8].includes(l[1])) comercioCerca.marcar(...toXZ(l[3], l[4]), 11)
  for (let b = 0; b < ed.n; b++) habitado.marcar(ed.centros[b * 2], ed.centros[b * 2 + 1], 45)

  // La parroquia aproximada toma el lugar de su huella; la fuente va al centro de la plaza
  const monumentos = new THREE.Group(), ocultos = new Set<number>()
  const mats = await materialesMonumento()
  const lugarEn = (nombre: string) => { const l = lugares.find(q => q.nombre === nombre); return l ? toXZ(l.lng, l.lat) : null }
  const plaza = lugarEn('Plaza Zaragoza')
  if (plaza) { const f = fuente(mats); f.position.set(plaza[0], heightAt(...plaza) + 0.25, plaza[1]); monumentos.add(f) }
  const parroquia = lugarEn('Parroquia San Mateo del Pilon')
  let torre: THREE.Vector3 | null = null
  const morelos = mirador(ed, lineas, heightAt, ocultos); monumentos.add(morelos.grupo)
  if (parroquia) {
    const [x, z] = parroquia
    let mejor = -1, bd = 40
    for (let b = 0; b < ed.n; b++) { const d = Math.hypot(ed.centros[b * 2] - x, ed.centros[b * 2 + 1] - z); if (d < bd) { bd = d; mejor = b } }
    const t = templo(mats); t.position.set(x, heightAt(x, z), z)
    if (mejor >= 0) {
      const [x0, z0, x1, z1] = ed.cajas.subarray(mejor * 4, mejor * 4 + 4), largoX = x1 - x0 > z1 - z0
      t.position.set((x0 + x1) / 2, ed.bases[mejor], (z0 + z1) / 2); t.scale.setScalar(THREE.MathUtils.clamp(Math.max(x1 - x0, z1 - z0) / 39, 0.7, 1.3))
      if (largoX) t.rotation.y = Math.PI / 2
      ocultos.add(mejor)
    }
    monumentos.add(t); t.updateMatrixWorld(); torre = t.localToWorld(new THREE.Vector3(-5.2, 34, 17.6)) // punta de la torre
  }
  // El museo va sobre su huella, con la terraza al ras del punto más alto del terreno que ocupa
  const sitioMuseo = lugarEn('Museo Valle del Pilón')
  if (sitioMuseo) {
    const [x, z] = sitioMuseo, g = museo(mats), co = Math.cos(MUSEO.rumbo), si = Math.sin(MUSEO.rumbo)
    let piso = -Infinity
    for (const u of [-0.5, 0, 0.5]) for (const v of [-0.5, 0, 0.5]) { const a = u * MUSEO.ancho, b = v * MUSEO.fondo; piso = Math.max(piso, heightAt(x + a * co + b * si, z - a * si + b * co)) }
    g.position.set(x, piso + 0.55, z); g.rotation.y = MUSEO.rumbo; monumentos.add(g)
    for (let b = 0; b < ed.n; b++) if (Math.hypot(ed.centros[b * 2] - x, ed.centros[b * 2 + 1] - z) < 8) ocultos.add(b)
  }
  // En el Ecoparque varias canchas y plazas venían como edificios: se quitan y se dibuja el trazo tomado de las fotos aéreas
  const parque = ecoparque(meta, heightAt); monumentos.add(parque.grupo)
  for (let b = 0; b < ed.n; b++) {
    const x = ed.centros[b * 2], z = ed.centros[b * 2 + 1], [x0, z0, x1, z1] = ed.cajas.subarray(b * 4, b * 4 + 4)
    if (HUELLAS_FALSAS.some(p => p[0] > x0 && p[0] < x1 && p[1] > z0 && p[1] < z1 && Math.hypot(p[0] - x, p[1] - z) < 14)) { ocultos.add(b); ed.cajas.set([0, 0, -9, -9], b * 4) } // sin caja no estorba al caminar
  }
  const universidad = campus(meta, ed, heightAt, ocultos); monumentos.add(universidad.grupo)
  const fundadores = plazaFundadores(meta, ed, heightAt, ocultos); monumentos.add(fundadores.grupo)
  monumentos.add(ferrocarril(ed, heightAt, ocultos))
  scene.add(monumentos)
  const edificios = await crearEdificios(ed, calleCerca, comercioCerca, ocultos)
  scene.add(edificios.grupo)

  await avance(0.6, 'Trazando calles y huertas')
  const zona = new THREE.Vector4(-4000, -3500, 7000, 7000)
  const huellas = hornearHuellas(renderer, edificios.techos, zona)
  const [suelo, red] = await Promise.all([crearSuelo(meta, entorno, H, zona, huellas), crearCalles(cortarVia(lineas).filter(l => !(l.tipo === 4 && l.pts.filter(p => enPlaza(...p)).length > l.pts.length / 2)), heightAt, habitado)])
  scene.add(suelo.grupo, ...red.calles, red.agua)
  await avance(0.8, 'Plantando árboles')
  const libre = new Rejilla(X0, Z0, X1, Z1, 2) // dónde hay edificios cerca del centro, para saber qué nombres tapan
  for (let b = 0; b < ed.n; b++) {
    const [x0, z0, x1, z1] = ed.cajas.subarray(b * 4, b * 4 + 4); if (Math.hypot(x0, z0) > 2600) continue
    for (let x = x0; x <= x1 + 2; x += 2) for (let z = z0; z <= z1 + 2; z += 2) libre.marcar(Math.min(x, x1), Math.min(z, z1), 0.8)
  }
  const enTerraza = (x: number, z: number) => {
    if (!sitioMuseo) return false
    const dx = x - sitioMuseo[0], dz = z - sitioMuseo[1], co = Math.cos(MUSEO.rumbo), si = Math.sin(MUSEO.rumbo), u = dx * co - dz * si, v = dx * si + dz * co
    return Math.abs(u) < MUSEO.ancho / 2 + 2 && v > -MUSEO.fondo / 2 - 4 && v < MUSEO.fondo / 2 + MUSEO.terraza + 2
  }
  const arboles = await crearArboles(heightAt, (x, z) => (!!plaza && Math.hypot(x - plaza[0], z - plaza[1]) < 14) || enTerraza(x, z) || sinArboles(x, z) || campusSinArboles(x, z) || plazaSinArboles(x, z) || viaSinArboles(x, z))
  scene.add(arboles.grupo)

  // ---------- Etiquetas ----------
  const labelLayer = $('#labels'), streetLayer = $('#streets')
  const labels = lugares.map(l => {
    const [x, z] = toXZ(l.lng, l.lat), el = document.createElement('button')
    el.className = 'pin'; el.type = 'button'; el.innerHTML = '<span class="lbl"></span><span class="asta"></span>'
    el.querySelector('.lbl')!.textContent = l.corto
    el.addEventListener('click', ev => { ev.stopPropagation(); showInfo(l.nombre, ['Lugar de Overture Places', `Confianza de la fuente: ${Math.round(l.confianza * 100)} %`], ev.clientX, ev.clientY) })
    labelLayer.append(el)
    return { el, medio: l.corto.length * 4.2 + 12, menor: ['Presidencia Municipal de Montemorelos', 'Parroquia San Mateo del Pilon'].includes(l.nombre), pos: torre && l.nombre.startsWith('Parroquia') ? torre : new THREE.Vector3(x, heightAt(x, z) + 13, z), caja: null as number[] | null }
  })
  labels[lugares.findIndex(l => l.nombre === 'Mirador Monumento a Morelos')]?.pos.copy(morelos.punta)
  const tmp = new THREE.Vector3(), pb = new THREE.Vector3()
  const enPantalla = (v: THREE.Vector3) => { v.project(camera); return [(v.x + 1) / 2 * window.innerWidth, (1 - v.y) / 2 * window.innerHeight] }
  const piscina = (n: number, clase: string) => Array.from({ length: n }, () => { const d = document.createElement('div'); d.className = clase; d.style.display = 'none'; streetLayer.append(d); return d })
  const poolCalles = piscina(isPhone ? 10 : 22, 'street'), poolNegocios = piscina(isPhone ? 8 : 18, 'negocio')
  let zonasUI: number[][] = []
  const medirUI = () => { zonasUI = [...$$('.titulo, .arriba, .riel, .muelle, .sol, .panel, .barra, .credits-btn')].map(e => e.getBoundingClientRect()).filter(r => r.width).map(r => [r.left - 4, r.top - 4, r.right + 4, r.bottom + 4]) }
  const choca = (cajas: number[][], c: number[]) => cajas.some(o => !(c[2] < o[0] || c[0] > o[2] || c[3] < o[1] || c[1] > o[3]))

  // ---------- Negocios: puntos por grupo, apagados hasta que se eligen ----------
  const capasViva = cv.grupos.map((g, gi) => {
    const lista = cv.lugares.filter(l => l[1] === gi), pos = new Float32Array(lista.length * 3)
    lista.forEach((l, k) => { const [x, z] = toXZ(l[3], l[4]); pos.set([x, heightAt(x, z) + 9, z], k * 3) })
    const c = document.createElement('canvas'); c.width = c.height = 96
    const q = c.getContext('2d')!
    q.fillStyle = '#fff'; q.beginPath(); q.arc(48, 48, 46, 0, 7); q.fill()
    q.fillStyle = g.color; q.beginPath(); q.arc(48, 48, 39, 0, 7); q.fill()
    q.translate(21, 21); q.scale(2.25, 2.25); q.fillStyle = '#fff'; q.fill(new Path2D(GRUPO[g.clave] ?? ''), 'evenodd')
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace
    const mat = new THREE.PointsMaterial({ size: isPhone ? 30 : 27, sizeAttenuation: false, map, alphaTest: 0.5, fog: false, toneMapped: false })
    // de lejos los puntos se encogen para no tapar la ciudad
    mat.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = size * clamp(620.0 / -mvPosition.z, 0.3, 1.0);') }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const puntos = new THREE.Points(geo, mat); puntos.visible = false; puntos.renderOrder = 5; scene.add(puntos)
    const b = document.createElement('button'); b.type = 'button'; b.className = 'filtro'; b.style.setProperty('--tono', g.color)
    b.innerHTML = `<i>${pictograma(GRUPO[g.clave] ?? '')}</i><span></span><small>${lista.length}</small>`; b.querySelector('span')!.textContent = g.nombre
    $('#cv-grupos').append(b)
    const ver = (on: boolean) => { puntos.visible = on; b.setAttribute('aria-pressed', String(on)) }
    b.addEventListener('click', () => { ver(!puntos.visible); todos() }); ver(false)
    return { lista, puntos, pos, ver }
  })
  const btnTodos = $('#cv-todos')
  const todos = () => { btnTodos.textContent = capasViva.every(c => c.puntos.visible) ? 'Quitar todos' : 'Ver todos' }
  btnTodos.addEventListener('click', () => { const on = !capasViva.every(c => c.puntos.visible); capasViva.forEach(c => c.ver(on)); todos() })
  $('#cv-total').textContent = cv.lugares.length.toLocaleString('es-MX')

  /** Nombres de calles y negocios cercanos, sin encimarse entre sí ni con los letreros de lugares. */
  const actualizarNombres = () => {
    medirUI()
    const cajas = [...zonasUI, ...labels.flatMap(l => (l.caja ? [l.caja] : []))], cam = camera.position, usadas = new Set<string>()
    let u = 0
    const tapado = (x: number, z: number) => { // a pie, los muros tapan los nombres
      const d = Math.hypot(x - cam.x, z - cam.z), n = Math.floor(d / 2)
      for (let k = 1; k < n; k++) { const px = cam.x + (x - cam.x) * k / n, pz = cam.z + (z - cam.z) * k / n; if (libre.en(px, pz) && dentroDeEdificio(ed, px, pz)) return true }
      return false
    }
    const lejos = Math.min(1500, cam.distanceTo(controls.target) * 2.2)
    const cand = red.anclas.map(a => ({ a, d: Math.hypot(a.x - cam.x, a.z - cam.z) })).filter(c => c.d < lejos).sort((p, q) => p.d - q.d)
    for (const { a } of cand) {
      if (u >= poolCalles.length) break
      if (usadas.has(a.name)) continue
      const [sx, sy] = enPantalla(tmp.set(a.x, a.y, a.z))
      if (tmp.z > 1 || Math.abs(tmp.x) > 0.95 || Math.abs(tmp.y) > 0.95 || (calle && tapado(a.x, a.z))) continue
      const [ex, ey] = enPantalla(pb.set(a.x + a.dx * 12, a.y, a.z + a.dz * 12))
      let ang = Math.atan2(ey - sy, ex - sx) * 180 / Math.PI
      if (ang > 90) ang -= 180; if (ang < -90) ang += 180
      const medio = a.name.length * 3.7 + 8, r = Math.abs(ang) * Math.PI / 180, mx = medio * Math.cos(r) + 6, my = medio * Math.sin(r) + 9, caja = [sx - mx, sy - my, sx + mx, sy + my]
      if (choca(cajas, caja)) continue
      cajas.push(caja); usadas.add(a.name)
      const el = poolCalles[u++]; if (el.textContent !== a.name) el.textContent = a.name
      el.style.display = ''; el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -50%) rotate(${ang}deg)`
    }
    for (; u < poolCalles.length; u++) poolCalles[u].style.display = 'none'
    u = 0
    const cerca: { n: string; x: number; y: number; z: number; d: number }[] = []
    for (const c of capasViva) if (c.puntos.visible) c.lista.forEach((l, k) => { const x = c.pos[k * 3], y = c.pos[k * 3 + 1], z = c.pos[k * 3 + 2], d = Math.hypot(x - cam.x, y - cam.y, z - cam.z); if (d < 520) cerca.push({ n: l[0], x, y, z, d }) })
    cerca.sort((p, q) => p.d - q.d)
    for (const p of cerca) {
      if (u >= poolNegocios.length) break
      const [sx, sy] = enPantalla(tmp.set(p.x, p.y, p.z)); if (tmp.z > 1 || Math.abs(tmp.x) > 1 || Math.abs(tmp.y) > 1) continue
      const n = p.n.length > 26 ? `${p.n.slice(0, 25)}…` : p.n, caja = [sx - 14, sy - 14, sx + 20 + n.length * 7, sy + 14]
      if (choca(cajas, caja)) continue
      cajas.push(caja); const el = poolNegocios[u++]; if (el.textContent !== n) el.textContent = n
      el.style.display = ''; el.style.transform = `translate(${sx + 18}px, ${sy}px) translateY(-50%)`
    }
    for (; u < poolNegocios.length; u++) poolNegocios[u].style.display = 'none'
  }

  // ---------- Paneles ----------
  const abrirPanel = (id: string | null) => {
    $$<HTMLButtonElement>('[data-panel]').forEach(b => { const on = b.dataset.panel === id; b.setAttribute('aria-expanded', String(on)); $(`#panel-${b.dataset.panel}`).hidden = !on })
  }
  $$<HTMLButtonElement>('[data-panel]').forEach(b => b.addEventListener('click', () => { if (calle) salirCalle(); abrirPanel(b.getAttribute('aria-expanded') === 'true' ? null : b.dataset.panel!) }))

  // ---------- Tocar el mapa ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
  const apuntar = (e: PointerEvent) => { ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera) }
  const FUENTES = ['Microsoft ML Buildings', 'Google Open Buildings', 'OpenStreetMap']
  const USOS = ['', 'Tienda', 'Escuela', 'Salud', 'Templo', 'Templo', 'Gobierno o cultura']
  const fichaNegocio = (l: CiudadViva['lugares'][number], x: number, y: number) => showInfo(l[0], [l[2], ...(l[6] ? [l[6]] : []), `Overture Places, confianza ${Math.round(l[5] * 100)} %`], x, y)
  let downAt = { x: 0, y: 0, t: 0 }
  canvas.addEventListener('pointerdown', e => { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; hideInfo() })
  canvas.addEventListener('pointerup', e => {
    if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6 || performance.now() - downAt.t > 500) return
    if (isPhone) abrirPanel(null)
    let mejor: { l: CiudadViva['lugares'][number]; d: number } | null = null
    for (const c of capasViva) if (c.puntos.visible) c.lista.forEach((l, k) => {
      const [sx, sy] = enPantalla(tmp.fromArray(c.pos, k * 3)); if (tmp.z > 1) return
      const d = Math.hypot(sx - e.clientX, sy - e.clientY); if (d < (isPhone ? 20 : 14) && (!mejor || d < mejor.d)) mejor = { l, d }
    })
    if (mejor) return fichaNegocio((mejor as { l: CiudadViva['lugares'][number] }).l, e.clientX, e.clientY)
    apuntar(e)
    const hit = ray.intersectObjects([...edificios.tocables, monumentos].filter(o => o.visible && o.parent?.visible), true)[0]
    if (calle && (!hit || hit.distance > 120)) return caminarA(e)
    if (!hit || hit.faceIndex == null) return
    const dueno = hit.object.userData.dueno as Uint32Array | undefined
    if (!dueno) return showInfo(hit.object.parent?.name || 'Monumento', hit.object.parent?.userData.ficha ?? ['Modelo aproximado hecho a mano, sin medidas publicadas.'], e.clientX, e.clientY)
    const b = dueno[hit.faceIndex], h = ed.alto[b] / 10
    const linea = ed.est[b] === 0 ? `Altura publicada: ${h} m` : ed.est[b] === 1 ? `Altura estimada por pisos: ${h} m` : ed.est[b] === 3 ? `Altura de Google Open Buildings 2.5D: ${h} m` : 'Altura supuesta: 1 piso (3 m)'
    const uso = USOS[ed.uso[b]]
    showInfo(uso || 'Edificio', [linea, `Huella: ${FUENTES[ed.fuente[b]]}`, ...(uso ? ['Uso según OpenStreetMap u Overture. La fachada es ilustrativa.'] : [])], e.clientX, e.clientY)
  })

  // ---------- Capas ----------
  const grupos: Record<string, THREE.Object3D[]> = { edificios: [edificios.grupo], calles: red.calles, arboles: [arboles.grupo], monumentos: [monumentos] }
  $$<HTMLInputElement>('input[data-layer]').forEach(input => {
    const key = input.dataset.layer!
    if (key === 'sombras' && lowPower) { input.checked = false; cielo.sol.castShadow = false }
    input.addEventListener('change', () => {
      if (key === 'satelite') void suelo.satelite(input.checked)
      else if (key === 'lugares') labelLayer.style.display = input.checked ? '' : 'none'
      else if (key === 'nombres') streetLayer.style.display = input.checked ? '' : 'none'
      else if (key === 'sombras') cielo.sol.castShadow = input.checked
      else for (const o of grupos[key]) o.visible = input.checked
    })
  })

  // ---------- Hora ----------
  const hora = controlHora(meta.origen[1], meta.origen[0], (_, alt, az) => {
    const luces = cielo.aplicar(alt, az)
    mats.vitral.emissiveIntensity = luces * 1.1; parque.iluminar(luces); universidad.iluminar(luces); fundadores.iluminar(luces)
    document.body.classList.toggle('noche', luces > 0.5)
  })
  const qh = params.get('hora')?.match(/^(\d{1,2}):?(\d{2})?$/)
  if (qh) hora.poner(+qh[1] * 60 + +(qh[2] ?? 0)); else hora.aplicar()

  // ---------- Cámara ----------
  const g0 = heightAt(0, 0)
  const VISTAS: Record<string, { t: number[]; c: number[] }> = {
    centro: { t: [60, g0, 0], c: isPhone ? [480, g0 + 92, 190] : [450, g0 + 112, 170] },
    pueblo: { t: [-200, g0, 100], c: [2700, g0 + 1500, 2900] },
    planta: { t: [0, g0, 0], c: [0, g0 + 1500, 1] },
  }
  // los vuelos giran alrededor del destino y se elevan si el salto es largo
  let anim: { t0: THREE.Vector3; t1: THREE.Vector3; s0: THREE.Spherical; s1: THREE.Spherical; salto: number; ms: number; ini: number } | null = null
  const esf = new THREE.Spherical()
  const flyTo = (t: THREE.Vector3, c: THREE.Vector3, instant = false, ms = 1700) => {
    if (instant || reducedMotion) { anim = null; controls.target.copy(t); camera.position.copy(c); controls.update(); return }
    const s0 = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)), s1 = new THREE.Spherical().setFromVector3(c.clone().sub(t))
    s1.theta = s0.theta + THREE.MathUtils.euclideanModulo(s1.theta - s0.theta + Math.PI, Math.PI * 2) - Math.PI
    const d = controls.target.distanceTo(t)
    anim = { t0: controls.target.clone(), t1: t.clone(), s0, s1, salto: Math.min(1.6, d / (s0.radius + s1.radius) * 0.7), ms: ms + Math.min(1400, d * 0.5), ini: performance.now() }
  }
  const fly = (n: string, instant = false) => flyTo(new THREE.Vector3(...VISTAS[n].t), new THREE.Vector3(...VISTAS[n].c), instant)
  const viewOf = (x: number, z: number, dist = 260, rumbo = 210, alto = 0.55) => {
    const g = heightAt(x, z), a = rumbo * Math.PI / 180
    return { t: new THREE.Vector3(x, g + 4, z), c: new THREE.Vector3(x + Math.sin(a) * dist, g + dist * alto, z - Math.cos(a) * dist) }
  }
  $$<HTMLButtonElement>('button[data-view]').forEach(b => b.addEventListener('click', () => { pararRecorrido(); hideInfo(); fly(b.dataset.view!); if (isPhone) abrirPanel(null) }))
  $$<HTMLButtonElement>('button[data-zoom]').forEach(b => b.addEventListener('click', () => {
    const o = camera.position.clone().sub(controls.target); o.setLength(THREE.MathUtils.clamp(o.length() * +b.dataset.zoom!, 40, 9000))
    flyTo(controls.target.clone(), controls.target.clone().add(o), false, 420)
  }))
  const brujula = $('#brujula'), aguja = brujula.querySelector('svg')!
  brujula.addEventListener('click', () => {
    esf.setFromVector3(camera.position.clone().sub(controls.target)); esf.theta = 0
    flyTo(controls.target.clone(), controls.target.clone().add(new THREE.Vector3().setFromSpherical(esf)), false, 700)
  })

  // ---------- Buscador ----------
  const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  type Hallazgo = { nombre: string; tipo: string; x: number; z: number; negocio?: CiudadViva['lugares'][number] }
  const indice: Hallazgo[] = lugares.map(l => { const [x, z] = toXZ(l.lng, l.lat); return { nombre: l.nombre, tipo: 'Lugar', x, z } })
  const vistos = new Set(indice.map(h => h.nombre))
  for (const l of cv.lugares) if (!vistos.has(l[0])) { const [x, z] = toXZ(l[3], l[4]); vistos.add(l[0]); indice.push({ nombre: l[0], tipo: l[2], x, z, negocio: l }) }
  {
    const porNombre = new Map<string, { x: number; z: number }>() // el punto de cada calle más cercano a la plaza
    for (const a of red.anclas) { const p = porNombre.get(a.name); if (!p || Math.hypot(a.x, a.z) < Math.hypot(p.x, p.z)) porNombre.set(a.name, a) }
    for (const [nombre, p] of porNombre) indice.push({ nombre, tipo: 'Calle', x: p.x, z: p.z })
  }
  const marca = document.createElement('div'); marca.className = 'marca'; marca.style.display = 'none'; document.body.append(marca)
  let marcaPos: THREE.Vector3 | null = null
  const irA = (h: Hallazgo) => {
    salirCalle(); pararRecorrido(); hideInfo(); abrirPanel(null)
    const v = viewOf(h.x, h.z, h.tipo === 'Calle' ? 330 : h.tipo === 'Lugar' ? 240 : 170); flyTo(v.t, v.c)
    marcaPos = new THREE.Vector3(h.x, heightAt(h.x, h.z) + 2, h.z)
  }
  const buscar = $<HTMLInputElement>('#buscar'), resultados = $('#resultados')
  let elegidos: Hallazgo[] = [], activo = 0
  const pintar = () => {
    resultados.replaceChildren(...elegidos.map((h, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = i === activo ? 'on' : ''
      const n = document.createElement('span'); n.textContent = h.nombre
      const t = document.createElement('small'); t.textContent = h.tipo
      b.append(n, t); b.addEventListener('pointerdown', ev => ev.preventDefault())
      b.addEventListener('click', () => { irA(h); buscar.value = h.nombre; cerrar() })
      return b
    }))
    resultados.hidden = elegidos.length === 0
  }
  const cerrar = () => { elegidos = []; pintar(); buscar.blur() }
  buscar.addEventListener('input', () => {
    const q = norm(buscar.value.trim())
    if (!q) marcaPos = null
    if (q.length < 2) { elegidos = []; pintar(); return }
    const palabras = q.split(/\s+/), orden = (h: Hallazgo) => (h.tipo === 'Lugar' ? 0 : h.tipo === 'Calle' ? 2 : 1), empieza = (h: Hallazgo) => (norm(h.nombre).startsWith(palabras[0]) ? 0 : 1)
    elegidos = indice.filter(h => { const n = norm(h.nombre); return palabras.every(w => n.includes(w)) })
      .sort((a, b) => empieza(a) - empieza(b) || orden(a) - orden(b) || a.nombre.length - b.nombre.length).slice(0, 8)
    activo = 0; pintar()
  })
  buscar.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { activo = Math.min(elegidos.length - 1, activo + 1); pintar(); e.preventDefault() }
    else if (e.key === 'ArrowUp') { activo = Math.max(0, activo - 1); pintar(); e.preventDefault() }
    else if (e.key === 'Enter' && elegidos[activo]) { const h = elegidos[activo]; irA(h); buscar.value = h.nombre; cerrar() }
    else if (e.key === 'Escape') cerrar()
  })
  buscar.addEventListener('blur', () => setTimeout(() => { elegidos = []; pintar() }, 150))

  // ---------- Recorridos ----------
  const lugar = (n: string) => indice.find(h => h.nombre === n)!
  const RECORRIDOS: Record<string, { titulo: string; paradas: { h: Hallazgo; rumbo: number; dist: number; alto?: number }[] }> = {
    centro: { titulo: 'Centro', paradas: [
      { h: lugar('Plaza Zaragoza'), rumbo: 172, dist: 40, alto: 0.72 }, { h: lugar('Presidencia Municipal de Montemorelos'), rumbo: 215, dist: 170 }, { h: lugar('Parroquia San Mateo del Pilon'), rumbo: 150, dist: 125 }] },
    parques: { titulo: 'Parques y museos', paradas: [
      { h: lugar('Ecoparque el Pilón'), rumbo: 190, dist: 380 }, { h: lugar('Museo Valle del Pilón'), rumbo: 230, dist: 240 }] },
    monumentos: { titulo: 'Monumentos', paradas: [
      { h: lugar('Museo Del Cristo Gigante'), rumbo: 80, dist: 300 }, { h: { ...lugar('Mirador Monumento a Morelos'), x: 1638, z: -7 }, rumbo: 252, dist: 108, alto: 0.3 }] },
  }
  const barra = $('#recorrido'), rTitulo = barra.querySelector('strong')!, rParada = barra.querySelector('span')!
  let rec: { id: string; i: number; t: number } | null = null
  const verParada = () => {
    const r = RECORRIDOS[rec!.id], p = r.paradas[rec!.i], v = viewOf(p.h.x, p.h.z, isPhone ? p.dist * 1.35 : p.dist, p.rumbo, p.alto ?? 0.42)
    flyTo(v.t, v.c, false, 2200); marcaPos = null
    rTitulo.textContent = p.h.nombre; rParada.textContent = `${r.titulo}, parada ${rec!.i + 1} de ${r.paradas.length}`; rec!.t = performance.now()
  }
  const empezarRecorrido = (id: string) => { salirCalle(); abrirPanel(null); hideInfo(); buscar.value = ''; rec = { id, i: 0, t: 0 }; barra.hidden = false; verParada() }
  function pararRecorrido() { rec = null; barra.hidden = true }
  const paso = (d: number) => { if (!rec) return; const n = RECORRIDOS[rec.id].paradas.length; rec.i = (rec.i + d + n) % n; verParada() }
  $$<HTMLButtonElement>('button[data-recorrido]').forEach(b => b.addEventListener('click', () => empezarRecorrido(b.dataset.recorrido!)))
  barra.querySelector('[data-paso="-1"]')!.addEventListener('click', () => paso(-1))
  barra.querySelector('[data-paso="1"]')!.addEventListener('click', () => paso(1))
  barra.querySelector('[data-salir]')!.addEventListener('click', pararRecorrido)
  canvas.addEventListener('pointerdown', () => { if (rec) rec.t = Infinity; anim = null }) // tocar el mapa pausa el avance

  // ---------- A pie: a la altura de los ojos ----------
  const calleBar = $('#calle'), btnCalle = $('#btn-calle')
  if (isPhone) calleBar.querySelector('.ayuda')!.textContent = 'Arrastra para mirar y toca el suelo para caminar.'
  let calle: { yaw: number; pitch: number; antes: THREE.Vector3[]; ir: THREE.Vector3 | null } | null = null
  const teclas = new Set<string>(), OJOS = 1.95 // incluye el grosor del pavimento
  const lente = (fov: number, near: number) => { camera.fov = fov; camera.near = near; camera.updateProjectionMatrix() }
  const entrarCalle = () => {
    pararRecorrido(); abrirPanel(null); hideInfo()
    const t = controls.target.clone(), d = t.clone().sub(camera.position)
    // cae en la calle más cercana, no dentro de una casa
    let mejor = Infinity, px = t.x, pz = t.z, yaw = Math.atan2(-d.x, -d.z)
    for (const l of lineas) if (l.tipo <= 4) l.pts.forEach(([x, z], k) => {
      const q = Math.hypot(x - t.x, z - t.z); if (q >= mejor || q > 200) return
      const o = l.pts[k + 1] ?? l.pts[k - 1]; if (!o) return
      mejor = q; px = x; pz = z
      const sx = o[0] - x, sz = o[1] - z, s = sx * d.x + sz * d.z < 0 ? -1 : 1 // a lo largo de la calle, hacia donde ya se miraba
      yaw = Math.atan2(-sx * s, -sz * s)
    })
    calle = { yaw, pitch: 0, antes: [controls.target.clone(), camera.position.clone()], ir: null }
    anim = null; controls.enabled = false; camera.position.set(px, heightAt(px, pz) + OJOS, pz); lente(62, 0.25)
    document.body.classList.add('en-calle'); calleBar.hidden = false; btnCalle.classList.add('activo'); marcaPos = null
  }
  function salirCalle() {
    if (!calle) return
    controls.enabled = true; controls.target.copy(calle.antes[0]); camera.position.copy(calle.antes[1]); camera.up.set(0, 1, 0); lente(40, 5); controls.update()
    calle = null; document.body.classList.remove('en-calle'); calleBar.hidden = true; btnCalle.classList.remove('activo')
  }
  btnCalle.addEventListener('click', () => (calle ? salirCalle() : entrarCalle()))
  calleBar.querySelector('[data-salir]')!.addEventListener('click', salirCalle)
  for (const b of calleBar.querySelectorAll<HTMLButtonElement>('[data-mover]')) {
    const k = b.dataset.mover!
    b.addEventListener('pointerdown', e => { e.preventDefault(); teclas.add(k) })
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => teclas.delete(k))
  }
  const TECLA: Record<string, string> = { KeyW: 'w', ArrowUp: 'w', KeyS: 's', ArrowDown: 's', KeyA: 'a', KeyD: 'd', ArrowLeft: 'izq', ArrowRight: 'der', ShiftLeft: 'rapido', ShiftRight: 'rapido' }
  window.addEventListener('keydown', e => {
    if (e.target instanceof HTMLInputElement) return
    if (e.code === 'Escape') { calle ? salirCalle() : (abrirPanel(null), hideInfo()); return }
    const k = TECLA[e.code]; if (calle && k) { teclas.add(k); e.preventDefault() }
  })
  window.addEventListener('keyup', e => { const k = TECLA[e.code]; if (k) teclas.delete(k) })
  window.addEventListener('blur', () => teclas.clear())
  let mirando: { x: number; y: number } | null = null
  canvas.addEventListener('pointerdown', e => { if (calle) { mirando = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId) } })
  canvas.addEventListener('pointermove', e => {
    if (!calle || !mirando) return
    const k = 0.0042 * (isPhone ? 1.3 : 1)
    calle.yaw += (e.clientX - mirando.x) * k; calle.pitch = THREE.MathUtils.clamp(calle.pitch + (e.clientY - mirando.y) * k, -1.2, 1.2); mirando = { x: e.clientX, y: e.clientY }
  })
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => { mirando = null })
  const caminarA = (e: PointerEvent) => { // un toque en el suelo camina hasta ese punto
    apuntar(e)
    const o = ray.ray.origin, d = ray.ray.direction
    for (let s = 2; s < 600; s += 1) { const x = o.x + d.x * s, z = o.z + d.z * s; if (o.y + d.y * s <= heightAt(x, z)) { calle!.ir = new THREE.Vector3(x, 0, z); return } }
  }
  const limit = (p: THREE.Vector3) => { p.x = THREE.MathUtils.clamp(p.x, X0 + 300, X1 - 300); p.z = THREE.MathUtils.clamp(p.z, Z0 + 300, Z1 - 300) }
  /** Avanza sin atravesar muros: si topa de frente, resbala a lo largo. Devuelve si pudo moverse. */
  const andar = (p: THREE.Vector3, dx: number, dz: number) => {
    const muro = (x: number, z: number) => dentroDeEdificio(ed, x, z, 0.6)
    if (muro(p.x, p.z) || !muro(p.x + dx, p.z + dz)) { p.x += dx; p.z += dz; return true }
    if (Math.abs(dx) > 1e-4 && !muro(p.x + dx, p.z)) { p.x += dx; return true }
    if (Math.abs(dz) > 1e-4 && !muro(p.x, p.z + dz)) { p.z += dz; return true }
    return false
  }
  const moverCalle = (dt: number) => {
    if (!calle) return
    const vel = teclas.has('rapido') ? 18 : 6, p = camera.position
    if (teclas.has('izq')) calle.yaw += 1.6 * dt
    if (teclas.has('der')) calle.yaw -= 1.6 * dt
    const fx = -Math.sin(calle.yaw), fz = -Math.cos(calle.yaw), av = +teclas.has('w') - +teclas.has('s'), la = +teclas.has('d') - +teclas.has('a')
    const mx = fx * av - fz * la, mz = fz * av + fx * la, l = Math.hypot(mx, mz)
    if (l) { calle.ir = null; andar(p, mx / l * vel * dt, mz / l * vel * dt) }
    else if (calle.ir) {
      const dx = calle.ir.x - p.x, dz = calle.ir.z - p.z, r = Math.hypot(dx, dz), st = Math.min(r, Math.max(8, r * 1.5) * dt)
      if (r < 0.5 || !andar(p, dx / r * st, dz / r * st)) calle.ir = null
    }
    limit(p); p.y = heightAt(p.x, p.z) + OJOS
    camera.rotation.set(-calle.pitch, calle.yaw, 0, 'YXZ'); controls.target.set(p.x + fx * 30, p.y, p.z + fz * 30)
  }

  // ---------- Arrastrar gira o mueve ----------
  type MouseMode = 'rotar' | 'mover'
  let mouseMode: MouseMode = 'rotar'
  const setMouseMode = (m: MouseMode) => {
    mouseMode = m
    const gira = m === 'rotar'
    controls.mouseButtons = { LEFT: gira ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: gira ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE }
    controls.touches = gira ? { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN } : { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }
    $$<HTMLButtonElement>('button[data-mouse-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mouseMode === m)))
    $('#mouse-hint').textContent = isPhone
      ? (gira ? 'Un dedo gira la vista y dos la mueven o acercan.' : 'Un dedo mueve el mapa y dos lo giran o acercan.')
      : `Arrastrar ${gira ? 'gira la vista; con clic derecho mueves el mapa' : 'mueve el mapa; con clic derecho giras la vista'}. La tecla R cambia de modo.`
  }
  $$<HTMLButtonElement>('button[data-mouse-mode]').forEach(b => b.addEventListener('click', () => setMouseMode(b.dataset.mouseMode as MouseMode)))
  window.addEventListener('keydown', e => { if (e.target instanceof HTMLInputElement || calle || e.metaKey || e.ctrlKey || e.altKey || e.code !== 'KeyR') return; setMouseMode(mouseMode === 'rotar' ? 'mover' : 'rotar') })
  setMouseMode('rotar')

  // ---------- Compartir: un enlace que abre esta misma vista y hora ----------
  const aviso = $('#aviso'); let avisoT = 0
  const avisar = (t: string) => { aviso.textContent = t; aviso.hidden = false; clearTimeout(avisoT); avisoT = window.setTimeout(() => (aviso.hidden = true), 2600) }
  $('#btn-compartir').addEventListener('click', async () => {
    const t = controls.target, c = camera.position, q = new URLSearchParams()
    q.set('v', [t.x, t.y, t.z, c.x, c.y, c.z].map(Math.round).join(',')); q.set('hora', hora.texto().replace(':', '').padStart(4, '0'))
    if (calle) q.set('calle', [Math.round(c.x), Math.round(c.z), calle.yaw.toFixed(2), calle.pitch.toFixed(2)].join(','))
    const enlace = `${location.origin}${location.pathname}?${q}`
    try { await navigator.clipboard.writeText(enlace); avisar('Enlace copiado') } catch { buscar.value = enlace; buscar.select(); avisar('Copia el enlace del buscador') }
  })

  // ---------- Vista inicial ----------
  fly('centro', true)
  let entrada = !reducedMotion
  {
    const nums = (k: string, n: number) => { const v = params.get(k)?.split(',').map(Number); return v && v.length === n && v.every(Number.isFinite) ? v : null }
    const v = nums('v', 6), cl = nums('calle', 4), r = params.get('recorrido')
    if (v || cl || r) entrada = false
    if (v) flyTo(new THREE.Vector3(v[0], v[1], v[2]), new THREE.Vector3(v[3], v[4], v[5]), true)
    if (cl) {
      controls.target.set(cl[0], heightAt(cl[0], cl[1]), cl[1]); entrarCalle()
      if (!dentroDeEdificio(ed, cl[0], cl[1], 0.6)) camera.position.set(cl[0], 0, cl[1])
      calle!.yaw = cl[2]; calle!.pitch = cl[3]
      if (!v) calle!.antes = [new THREE.Vector3(cl[0], heightAt(cl[0], cl[1]), cl[1]), new THREE.Vector3(cl[0] + 200, heightAt(cl[0], cl[1]) + 180, cl[1] + 250)]
    }
    if (r && RECORRIDOS[r]) empezarRecorrido(r)
    if (entrada) { // un solo acercamiento al abrir
      const { t, c } = VISTAS.centro
      flyTo(new THREE.Vector3(-150, g0, -60), new THREE.Vector3(1500, g0 + 460, 620), true); flyTo(new THREE.Vector3(...t), new THREE.Vector3(...c), false, 3200)
    }
  }

  // ---------- Bucle ----------
  let ultimo = performance.now(), cuadro = 0, lento = 0, nitidez = renderer.getPixelRatio()
  // si el equipo no alcanza, baja la nitidez antes que la fluidez
  const regular = (dt: number) => {
    if (document.hidden || dt > 0.09) return
    lento = lento * 0.96 + (dt > 0.024 ? 0.04 : 0)
    if (lento > 0.72 && nitidez > 1.1) { nitidez = Math.max(1, nitidez * 0.86); lento = 0; renderer.setPixelRatio(nitidez) }
  }
  const bucle = () => {
    const now = performance.now(), dt = Math.min(0.1, (now - ultimo) / 1000); ultimo = now
    regular(dt)
    if (!reducedMotion) uni.uTiempo.value += dt
    if (anim) {
      const k = Math.min(1, Math.max(0, (now - anim.ini) / anim.ms)), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
      esf.set(Math.exp(THREE.MathUtils.lerp(Math.log(anim.s0.radius), Math.log(anim.s1.radius), e)) * (1 + anim.salto * Math.sin(Math.PI * e)), THREE.MathUtils.lerp(anim.s0.phi, anim.s1.phi, e), THREE.MathUtils.lerp(anim.s0.theta, anim.s1.theta, e))
      controls.target.lerpVectors(anim.t0, anim.t1, e); camera.position.setFromSpherical(esf).add(controls.target)
      if (k >= 1) anim = null
    }
    uni.uAire.value = calle ? 0 : 1
    if (calle) moverCalle(dt)
    else {
      controls.update(); limit(controls.target)
      const libre = camera.position.y - heightAt(camera.position.x, camera.position.z) // la cámara no atraviesa el terreno
      if (libre < 6) camera.position.y += 6 - libre
      const near = THREE.MathUtils.clamp(libre * 0.1, 0.8, 60); if (Math.abs(near - camera.near) > camera.near * 0.15) { camera.near = near; camera.updateProjectionMatrix() }
    }
    if (rec && !anim && now - rec.t > 9000) paso(1)
    const cam = camera.position
    for (const m of arboles.mosaicos) m.actualizar(cam)
    for (const m of edificios.azotea) m.actualizar(cam)
    cielo.mover(cam, reducedMotion ? 0 : dt * 0.4); cielo.seguir(controls.target, calle ? 130 : cam.distanceTo(controls.target))
    renderer.render(scene, camera)

    aguja.style.transform = `rotate(${controls.getAzimuthalAngle()}rad)`
    for (const l of labels) {
      const d = cam.distanceTo(l.pos), [sx, sy] = enPantalla(tmp.copy(l.pos))
      const ver = tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1 && d < (l.menor ? 1800 : 5500), caja = [sx - l.medio, sy - 52, sx + l.medio, sy - 22], cabe = ver && !choca(zonasUI, caja)
      l.el.style.display = cabe ? '' : 'none'; l.caja = cabe && !calle ? caja : null
      if (cabe) l.el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`
    }
    if (cuadro++ % 3 === 0) actualizarNombres()
    let ver = false
    if (marcaPos) { const [sx, sy] = enPantalla(tmp.copy(marcaPos)); ver = tmp.z < 1 && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1.05; if (ver) marca.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -50%)` }
    marca.style.display = ver ? '' : 'none'
  }
  await avance(1, 'Listo')
  for (const m of arboles.mosaicos) m.actualizar(camera.position)
  renderer.compile(scene, camera)
  if (anim) (anim as { ini: number }).ini = performance.now() + 500
  ultimo = performance.now()
  renderer.setAnimationLoop(bucle)
  loading.classList.add('hidden')
  if (import.meta.env.DEV) Object.assign(window, { visor: { nitidez: () => nitidez, renderer, scene, camera, controls, cielo, hora } })
}

// ---------- Ficha ----------
const info = $('#info')
function showInfo(title: string, lines: string[], x: number, y: number) {
  const h = document.createElement('strong'); h.textContent = title
  info.replaceChildren(h, ...lines.map(t => { const p = document.createElement('div'); p.textContent = t; return p }))
  info.style.display = 'block'
  const r = info.getBoundingClientRect()
  info.style.left = `${Math.min(window.innerWidth - r.width - 8, Math.max(8, x - r.width / 2))}px`
  info.style.top = `${y - r.height - 18 < 8 ? y + 18 : y - r.height - 18}px`
}
function hideInfo() { info.style.display = 'none' }

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
})
const credits = $<HTMLDialogElement>('#credits')
$('#credits-btn').addEventListener('click', () => { credits.showModal(); credits.scrollTop = 0 })

main().catch(err => { loading.querySelector('span')!.textContent = 'No se pudo cargar el mapa. Revisa tu conexión y vuelve a abrir la página.'; console.error(err, err?.stack) })
