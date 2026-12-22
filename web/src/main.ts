import * as THREE from 'three'
import { MapControls } from 'three/examples/jsm/controls/MapControls.js'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import './style.css'

// Escena en metros locales: origen en Plaza Zaragoza, +X al este, -Z al norte, +Y arriba.
type Meta = {
  origen: [number, number]; kx: number; ky: number; extension: [number, number, number, number]
  terreno: { nx: number; nz: number; celda: number; min: number; max: number }
  edificios: { n: number; vertices: number }
  arboles: { bosque: number; huerta: number }
}
type Lugar = { nombre: string; corto: string; lng: number; lat: number; confianza: number; fuente: string }

const BASE = import.meta.env.BASE_URL
const url = (f: string) => `${BASE}escena/${f}`
const isPhone = window.matchMedia('(max-width: 640px)').matches
const params = new URLSearchParams(location.search)
const lowPower = params.has('sombras') ? false : isPhone || (navigator.hardwareConcurrency ?? 8) <= 4

const loading = document.getElementById('loading')!
const setLoading = (t: string) => { loading.querySelector('span')!.textContent = t }

// ---------- Render básico ----------
const canvas = document.getElementById('scene') as HTMLCanvasElement
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isPhone, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isPhone ? 1.5 : 2))
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.9
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 5, 40000)
const controls = new MapControls(camera, canvas)
controls.enableDamping = true
controls.dampingFactor = 0.08
controls.screenSpacePanning = false
controls.maxPolarAngle = 1.38
controls.minDistance = 35
controls.maxDistance = 11000
controls.zoomToCursor = true

// Cielo, niebla y luces
const sky = new Sky()
sky.scale.setScalar(30000)
scene.add(sky)
const skyU = sky.material.uniforms
skyU.rayleigh.value = 1.6
skyU.mieCoefficient.value = 0.006
skyU.mieDirectionalG.value = 0.8
const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(63), THREE.MathUtils.degToRad(235))
skyU.sunPosition.value.copy(sunDir)

scene.fog = new THREE.Fog(0xd6e2ea, 2600, 10500)
const hemi = new THREE.HemisphereLight(0xdfeaf6, 0x8c7c5c, 1.0)
scene.add(hemi)
const sun = new THREE.DirectionalLight(0xffeccc, 3.4)
sun.castShadow = true
sun.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048)
const SH = 700
Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 10, far: 6000 })
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.bias = -0.0004
sun.shadow.normalBias = 0.6
scene.add(sun, sun.target)

// ---------- Datos ----------
async function bin(f: string) { return (await fetch(url(f))).arrayBuffer() }

async function main() {
  const meta: Meta = await (await fetch(url('meta.json'))).json()
  const [X0, Z0, X1, Z1] = meta.extension
  const { nx, nz, celda } = meta.terreno
  setLoading('Cargando relieve')
  const hdm = new Uint16Array(await bin('terreno.bin'))
  const H = (i: number, j: number) => hdm[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))] / 10
  const heightAt = (x: number, z: number) => {
    const fx = (x - X0) / celda, fz = (z - Z0) / celda
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j
    return (H(i, j) * (1 - tx) + H(i + 1, j) * tx) * (1 - tz) + (H(i, j + 1) * (1 - tx) + H(i + 1, j + 1) * tx) * tz
  }
  const toXZ = (lng: number, lat: number): [number, number] => [(lng - meta.origen[0]) * meta.kx, (meta.origen[1] - lat) * meta.ky]

  // Terreno con la textura del suelo
  {
    const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2)
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, x = X0 + i * celda, z = Z0 + j * celda
      pos.set([x, H(i, j), z], k * 3)
      uv.set([(x - X0) / (X1 - X0), 1 - (z - Z0) / (Z1 - Z0)], k * 2)
    }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6)
    let p = 0
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1
      idx.set([a, c, b, b, c, d], p); p += 6
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.setIndex(new THREE.BufferAttribute(idx, 1))
    g.computeVertexNormals()
    const tex = await new THREE.TextureLoader().loadAsync(url('suelo.jpg'))
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy()
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0 }))
    m.receiveShadow = true
    m.name = 'terreno'
    scene.add(m)
  }

  // Edificios
  setLoading('Levantando edificios')
  const eb = await bin('edificios.bin')
  const n = new Uint32Array(eb, 0, 1)[0]
  const counts = new Uint16Array(eb, 4, n)
  const alt = new Uint16Array(eb, 4 + 2 * n, n)
  const est = new Uint8Array(eb, 4 + 4 * n, n)
  const fuente = new Uint8Array(eb, 4 + 5 * n, n)
  let off = 4 + 6 * n
  if ((2 * n) % 4) off += 4 - ((2 * n) % 4)
  const xy = new Int16Array(eb, off, meta.edificios.vertices * 2)

  const wallVerts = meta.edificios.vertices * 4
  const wP = new Float32Array(wallVerts * 3), wN = new Float32Array(wallVerts * 3), wU = new Float32Array(wallVerts * 2), wC = new Float32Array(wallVerts * 3)
  const wI = new Uint32Array(meta.edificios.vertices * 6)
  const rP: number[] = [], rC: number[] = [], rI: number[] = []
  const wallOwner = new Uint32Array(meta.edificios.vertices * 2), roofOwner: number[] = []
  const bases = new Float32Array(n), centers = new Float32Array(n * 2)
  const WALL = [[0.93, 0.89, 0.82], [0.96, 0.94, 0.9], [0.9, 0.8, 0.66], [0.93, 0.84, 0.72], [0.84, 0.86, 0.84], [0.96, 0.87, 0.7], [0.88, 0.74, 0.64], [0.8, 0.84, 0.8]]
  const ROOF = [[0.62, 0.6, 0.57], [0.7, 0.68, 0.64], [0.55, 0.5, 0.46], [0.66, 0.44, 0.34], [0.76, 0.75, 0.72], [0.5, 0.52, 0.54]]
  let v = 0, wi = 0, wt = 0, c = 0
  for (let b = 0; b < n; b++) {
    const cnt = counts[b], ring: THREE.Vector2[] = []
    let ground = Infinity, cx = 0, cz = 0
    for (let k = 0; k < cnt; k++) {
      const x = xy[(c + k) * 2] / 4, z = xy[(c + k) * 2 + 1] / 4
      ring.push(new THREE.Vector2(x, z)); cx += x; cz += z
      ground = Math.min(ground, heightAt(x, z))
    }
    c += cnt
    cx /= cnt; cz /= cnt
    centers[b * 2] = cx; centers[b * 2 + 1] = cz
    const base = ground - 0.6, top = ground + alt[b] / 10
    bases[b] = ground
    const hash = (b * 2654435761) >>> 0
    const wc = WALL[hash % WALL.length], rc = ROOF[(hash >>> 8) % ROOF.length]
    let per = 0
    for (let k = 0; k < cnt; k++) {
      const a = ring[k], d = ring[(k + 1) % cnt]
      const dx = d.x - a.x, dz = d.y - a.y, len = Math.hypot(dx, dz) || 1
      const nxw = -dz / len, nzw = dx / len
      const u0 = per / 28, u1 = (per + len) / 28 // 8 vanos de 3.5 m por repetición
      per += len
      const v0 = (base - ground) / 24, v1 = (top - ground) / 24 // 8 pisos de 3 m por repetición
      const quad = [[a.x, base, a.y, u0, v0], [d.x, base, d.y, u1, v0], [d.x, top, d.y, u1, v1], [a.x, top, a.y, u0, v1]]
      for (const q of quad) {
        wP.set([q[0], q[1], q[2]], v * 3); wN.set([nxw, 0, nzw], v * 3); wU.set([q[3], q[4]], v * 2); wC.set(wc, v * 3); v++
      }
      const s = v - 4
      wI.set([s, s + 1, s + 2, s, s + 2, s + 3], wi); wi += 6
      wallOwner[wt++] = b; wallOwner[wt++] = b
    }
    const tris = THREE.ShapeUtils.triangulateShape(ring, [])
    const r0 = rP.length / 3
    for (const p of ring) { rP.push(p.x, top, p.y); rC.push(rc[0], rc[1], rc[2]) }
    for (const t of tris) { rI.push(r0 + t[0], r0 + t[2], r0 + t[1]); roofOwner.push(b) }
  }
  const walls = new THREE.BufferGeometry()
  walls.setAttribute('position', new THREE.BufferAttribute(wP, 3))
  walls.setAttribute('normal', new THREE.BufferAttribute(wN, 3))
  walls.setAttribute('uv', new THREE.BufferAttribute(wU, 2))
  walls.setAttribute('color', new THREE.BufferAttribute(wC, 3))
  walls.setIndex(new THREE.BufferAttribute(wI, 1))
  const roofs = new THREE.BufferGeometry()
  roofs.setAttribute('position', new THREE.Float32BufferAttribute(rP, 3))
  roofs.setAttribute('color', new THREE.Float32BufferAttribute(rC, 3))
  roofs.setIndex(rI)
  roofs.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(rP.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))

  const { day: winDay, night: winNight } = windowTextures()
  const wallMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: winDay, emissiveMap: winNight, emissive: 0x000000, roughness: 0.92, side: THREE.DoubleSide, shadowSide: THREE.BackSide })
  const roofMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })
  const wallMesh = new THREE.Mesh(walls, wallMat), roofMesh = new THREE.Mesh(roofs, roofMat)
  for (const m of [wallMesh, roofMesh]) { m.castShadow = true; m.receiveShadow = true; scene.add(m) }

  // Calles, vías y ríos como cintas sobre el relieve
  setLoading('Trazando calles')
  const lb = await bin('lineas.bin')
  const nl = new Uint32Array(lb, 0, 1)[0]
  const lc = new Uint16Array(lb, 4, nl), lk = new Uint8Array(lb, 4 + 2 * nl, nl)
  let loff = 4 + 3 * nl; if (loff % 2) loff++
  const total = lc.reduce((a, b) => a + b, 0)
  const lxy = new Int16Array(lb, loff, total * 2)
  //            -     1 troncal  2 secund  3 resid   4 servicio 5 terrac 6 andador 7 tren   8 río    9 arroyo
  const WID = [0, 13, 10, 7.5, 5, 4, 2.2, 3.2, 34, 5]
  const COL = [[0, 0, 0], [0.95, 0.78, 0.48], [0.97, 0.9, 0.7], [0.93, 0.92, 0.9], [0.9, 0.89, 0.86], [0.8, 0.72, 0.58], [0.88, 0.84, 0.76], [0.36, 0.34, 0.32], [0.42, 0.62, 0.78], [0.48, 0.66, 0.8]]
  const roadP: number[] = [], roadC: number[] = [], roadI: number[] = [], roadE: number[] = []
  const waterP: number[] = [], waterI: number[] = []
  let q = 0
  for (let l = 0; l < nl; l++) {
    const k = lk[l], w = WID[k] / 2, isWater = k >= 8
    const pts: [number, number][] = []
    for (let s = 0; s < lc[l]; s++) pts.push([lxy[(q + s) * 2] / 4, lxy[(q + s) * 2 + 1] / 4])
    q += lc[l]
    if (pts.length < 2) continue
    // densificar para seguir el relieve
    const dense: [number, number][] = []
    for (let s = 0; s < pts.length - 1; s++) {
      const [ax, az] = pts[s], [bx, bz] = pts[s + 1], steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 12))
      for (let t = 0; t < steps; t++) dense.push([ax + (bx - ax) * t / steps, az + (bz - az) * t / steps])
    }
    dense.push(pts[pts.length - 1])
    const P = isWater ? waterP : roadP, I = isWater ? waterI : roadI
    const lift = isWater ? 0.5 : 0.8 + (9 - k) * 0.02
    for (let s = 0; s < dense.length; s++) {
      const [x, z] = dense[s]
      const [px, pz] = dense[Math.max(0, s - 1)], [qx, qz] = dense[Math.min(dense.length - 1, s + 1)]
      let dx = qx - px, dz = qz - pz; const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len
      const y = heightAt(x, z) + lift
      const base = P.length / 3
      P.push(x - dz * w, y, z + dx * w, x + dz * w, y, z - dx * w)
      if (!isWater) { roadC.push(...COL[k], ...COL[k]); const e = k <= 2 ? 0.8 : k <= 4 ? 0.12 : 0; roadE.push(e, e) }
      if (s > 0) I.push(base - 2, base, base - 1, base - 1, base, base + 1)
    }
  }
  const roadG = new THREE.BufferGeometry()
  roadG.setAttribute('position', new THREE.Float32BufferAttribute(roadP, 3))
  roadG.setAttribute('color', new THREE.Float32BufferAttribute(roadC, 3))
  roadG.setAttribute('glow', new THREE.Float32BufferAttribute(roadE, 1))
  roadG.setIndex(roadI)
  roadG.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(roadP.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  const roadMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  const nightRoads = { value: 0 }
  roadMat.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = nightRoads
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;\nvarying float vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.62, 0.28) * vGlow * uNight * 0.55;')
  }
  const roadMesh = new THREE.Mesh(roadG, roadMat); roadMesh.receiveShadow = true; scene.add(roadMesh)
  const waterG = new THREE.BufferGeometry()
  waterG.setAttribute('position', new THREE.Float32BufferAttribute(waterP, 3)); waterG.setIndex(waterI)
  waterG.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(waterP.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x5f93b8, roughness: 0.25, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  const waterMesh = new THREE.Mesh(waterG, waterMat); waterMesh.receiveShadow = true; scene.add(waterMesh)

  // Árboles: bosque ribereño y huertas de naranjos
  setLoading('Sembrando árboles')
  const ab = await bin('arboles.bin')
  const [nb, nh] = new Uint32Array(ab, 0, 2)
  const axy = new Int16Array(ab, 8, (nb + nh) * 2)
  const treeGroup = new THREE.Group(); scene.add(treeGroup)
  const mkTree = (crown: THREE.BufferGeometry, trunkH: number, color: number) => {
    const trunk = new THREE.CylinderGeometry(0.18, 0.28, trunkH, 5).translate(0, trunkH / 2, 0)
    return mergeGeometries([tint(trunk, 0x6b513a), tint(crown, color)])!
  }
  const forestGeo = mkTree(new THREE.IcosahedronGeometry(2.6, 0).scale(1, 1.25, 1).translate(0, 4.6, 0), 2.6, 0x58723e)
  const orangeGeo = mkTree(new THREE.IcosahedronGeometry(1.9, 1).scale(1, 0.85, 1).translate(0, 2.4, 0), 1.0, 0x3f6a2c)
  const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true })
  const m4 = new THREE.Matrix4(), qn = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  const rand = mulberry(11)
  for (const [geo, from, count, smin, smax] of [[forestGeo, 0, nb, 0.75, 1.45], [orangeGeo, nb, nh, 0.85, 1.1]] as const) {
    const im = new THREE.InstancedMesh(geo, treeMat, count)
    for (let t = 0; t < count; t++) {
      const x = axy[(from + t) * 2] / 4, z = axy[(from + t) * 2 + 1] / 4, s = smin + rand() * (smax - smin)
      ps.set(x, heightAt(x, z) - 0.2, z); qn.setFromAxisAngle(up, rand() * Math.PI * 2); sc.set(s, s * (0.9 + rand() * 0.25), s)
      im.setMatrixAt(t, m4.compose(ps, qn, sc))
    }
    im.castShadow = !lowPower; im.receiveShadow = true
    treeGroup.add(im)
  }

  // Monumentos aproximados (no cumplen el estándar de México 3D: sin altura publicada)
  const lugares: Lugar[] = await (await fetch(`${BASE}escena/lugares.json`)).json()
  const findLugar = (nombre: string) => lugares.find(l => l.nombre === nombre)
  const monumentos = new THREE.Group(); scene.add(monumentos)
  const plaza = findLugar('Plaza Zaragoza')
  if (plaza) { const [x, z] = toXZ(plaza.lng, plaza.lat); const k = kiosco(); k.position.set(x, heightAt(x, z), z); monumentos.add(k) }
  const parroquia = findLugar('Parroquia San Mateo del Pilon')
  if (parroquia) {
    const [x, z] = toXZ(parroquia.lng, parroquia.lat)
    // orienta la nave como el edificio de Overture más cercano
    let best = -1, bd = Infinity
    for (let b = 0; b < n; b++) { const d = Math.hypot(centers[b * 2] - x, centers[b * 2 + 1] - z); if (d < bd) { bd = d; best = b } }
    const t = templo(); t.position.set(x, heightAt(x, z), z); monumentos.add(t)
    if (best >= 0 && bd < 40) t.position.set(centers[best * 2], bases[best], centers[best * 2 + 1])
  }
  monumentos.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true } })

  // Etiquetas HTML de lugares
  const labelLayer = document.getElementById('labels')!
  const labels = lugares.map(l => {
    const [x, z] = toXZ(l.lng, l.lat)
    const el = document.createElement('button'); el.className = 'pin'; el.type = 'button'
    el.innerHTML = '<span class="lbl"></span><span class="dot"></span>'
    el.querySelector('.lbl')!.textContent = l.corto
    el.addEventListener('click', (ev) => { ev.stopPropagation(); showInfo(l.nombre, [`Ubicación: ${l.fuente}`, `Confianza de la fuente: ${Math.round(l.confianza * 100)} %`], ev.clientX, ev.clientY) })
    labelLayer.append(el)
    const menor = ['Presidencia Municipal de Montemorelos', 'Parroquia San Mateo del Pilon'].includes(l.nombre)
    return { el, menor, pos: new THREE.Vector3(x, heightAt(x, z) + 14, z) }
  })

  // ---------- Interacción ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
  const FUENTES = ['Microsoft ML Buildings', 'Google Open Buildings', 'OpenStreetMap']
  let downAt = { x: 0, y: 0, t: 0 }
  canvas.addEventListener('pointerdown', e => { downAt = { x: e.clientX, y: e.clientY, t: performance.now() } })
  canvas.addEventListener('pointerup', e => {
    if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6 || performance.now() - downAt.t > 500) return
    ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1)
    ray.setFromCamera(ndc, camera)
    const hit = ray.intersectObjects([wallMesh, roofMesh, monumentos], true)[0]
    if (!hit || hit.faceIndex == null) return hideInfo()
    if (monumentos.getObjectById(hit.object.id)) {
      return showInfo(hit.object.parent?.name || 'Monumento', ['Modelo aproximado hecho a mano, sin medidas publicadas.'], e.clientX, e.clientY)
    }
    const b = hit.object === wallMesh ? wallOwner[hit.faceIndex] : roofOwner[hit.faceIndex]
    const h = alt[b] / 10
    const linea = est[b] === 0 ? `Altura publicada: ${h} m` : est[b] === 1 ? `Altura estimada por pisos: ${h} m` : est[b] === 3 ? `Altura de Google Open Buildings 2.5D: ${h} m` : 'Altura supuesta: 1 piso (3 m)'
    showInfo('Edificio', [linea, `Huella: ${FUENTES[fuente[b]]}`], e.clientX, e.clientY)
  })

  // Capas
  const groups: Record<string, THREE.Object3D[]> = {
    edificios: [wallMesh, roofMesh], calles: [roadMesh], arboles: [treeGroup], monumentos: [monumentos],
  }
  document.querySelectorAll<HTMLInputElement>('input[data-layer]').forEach(input => {
    input.addEventListener('change', () => {
      const key = input.dataset.layer!
      if (key === 'lugares') { labelLayer.style.display = input.checked ? '' : 'none'; return }
      if (key === 'sombras') { sun.castShadow = input.checked; return }
      for (const o of groups[key]) o.visible = input.checked
    })
  })
  if (lowPower) { const s = document.querySelector<HTMLInputElement>('input[data-layer=sombras]'); if (s) { s.checked = false; sun.castShadow = false } }

  // Día y noche
  let night = false
  const nightBtn = document.getElementById('night-btn')!
  const setNight = (on: boolean) => {
    night = on
    document.body.classList.toggle('noche', on)
    nightBtn.textContent = on ? 'Ver de día' : 'Ver de noche'
    sky.visible = !on
    scene.background = on ? new THREE.Color(0x0b1424) : null
    ;(scene.fog as THREE.Fog).color.set(on ? 0x0b1424 : 0xd6e2ea)
    hemi.intensity = on ? 0.22 : 1.0
    hemi.color.set(on ? 0x6f86b8 : 0xdfeaf6)
    sun.intensity = on ? 0.35 : 3.4
    sun.color.set(on ? 0x9fb4ff : 0xffeccc)
    wallMat.emissive.set(on ? 0xffd9a0 : 0x000000)
    wallMat.emissiveIntensity = on ? 1.4 : 0
    nightRoads.value = on ? 1 : 0
    renderer.toneMappingExposure = on ? 1.1 : 0.9
  }
  nightBtn.addEventListener('click', () => setNight(!night))

  // Vistas
  const ground0 = heightAt(0, 0)
  const VIEWS: Record<string, { t: [number, number, number]; c: [number, number, number] }> = {
    centro: { t: [0, ground0, 0], c: isPhone ? [-330, ground0 + 300, 420] : [-260, ground0 + 220, 330] },
    pueblo: { t: [80, ground0, 400], c: [-1500, ground0 + 2100, 3500] },
    planta: { t: [0, ground0, 0], c: [0, ground0 + 1400, 1] },
  }
  let anim: { from: THREE.Vector3[]; to: THREE.Vector3[]; t0: number } | null = null
  const fly = (name: string, instant = false) => {
    const v = VIEWS[name]
    const to = [new THREE.Vector3(...v.t), new THREE.Vector3(...v.c)]
    if (instant) { controls.target.copy(to[0]); camera.position.copy(to[1]); controls.update(); return }
    anim = { from: [controls.target.clone(), camera.position.clone()], to, t0: performance.now() }
  }
  document.querySelectorAll<HTMLButtonElement>('button[data-view]').forEach(b => b.addEventListener('click', () => fly(b.dataset.view!)))
  fly('centro', true)

  // ---------- Bucle ----------
  const tmp = new THREE.Vector3()
  const limit = (p: THREE.Vector3) => { p.x = THREE.MathUtils.clamp(p.x, X0 + 300, X1 - 300); p.z = THREE.MathUtils.clamp(p.z, Z0 + 300, Z1 - 300) }
  renderer.setAnimationLoop(() => {
    if (anim) {
      const k = Math.min(1, (performance.now() - anim.t0) / 1600), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2
      controls.target.lerpVectors(anim.from[0], anim.to[0], e); camera.position.lerpVectors(anim.from[1], anim.to[1], e)
      if (k >= 1) anim = null
    }
    controls.update()
    limit(controls.target)
    // la cámara no atraviesa el terreno
    const gy = heightAt(camera.position.x, camera.position.z) + 8
    if (camera.position.y < gy) camera.position.y = gy
    // la sombra sigue el punto de interés
    const tg = controls.target
    sun.target.position.copy(tg)
    sun.position.copy(tg).addScaledVector(sunDir, 2500)
    const dist = camera.position.distanceTo(tg)
    const ext = THREE.MathUtils.clamp(dist * 0.9, 250, 1600)
    const sc = sun.shadow.camera
    if (Math.abs(sc.right - ext) > 30) { sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.updateProjectionMatrix() }
    renderer.render(scene, camera)
    // etiquetas
    for (const l of labels) {
      tmp.copy(l.pos).project(camera)
      const d = camera.position.distanceTo(l.pos)
      const visible = tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1 && d < (l.menor ? 1800 : 4500)
      l.el.style.display = visible ? '' : 'none'
      if (visible) l.el.style.transform = `translate(${(tmp.x + 1) / 2 * window.innerWidth}px, ${(1 - tmp.y) / 2 * window.innerHeight}px) translate(-50%, -100%)`
    }
  })
  loading.classList.add('hidden')
}

// ---------- Auxiliares ----------
function tint(geo: THREE.BufferGeometry, hex: number) {
  const g = geo.index ? geo.toNonIndexed() : geo
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
  const col = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  return g
}
function mulberry(a: number) { return () => { a |= 0; a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }

// Textura de ventanas: 8 vanos de 3.5 m por 8 pisos de 3 m. De día, vidrio oscuro; de noche, algunas encendidas.
function windowTextures() {
  const S = 512, cw = S / 8, ch = S / 8, rnd = mulberry(5)
  const mk = (night: boolean) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = S
    const g = cv.getContext('2d')!
    g.fillStyle = night ? '#000' : '#fff'; g.fillRect(0, 0, S, S)
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      const lit = rnd() < 0.42
      const x = i * cw + cw * 0.3, y = j * ch + ch * 0.28, w = cw * 0.4, h = ch * 0.42
      if (night) { if (lit) { g.fillStyle = `hsl(${32 + rnd() * 14}, 90%, ${55 + rnd() * 20}%)`; g.fillRect(x, y, w, h) } }
      else { g.fillStyle = '#5d6670'; g.fillRect(x, y, w, h); g.fillStyle = '#d8d2c6'; g.fillRect(x - 2, y + h, w + 4, 3) }
    }
    const t = new THREE.CanvasTexture(cv)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  }
  return { day: mk(false), night: mk(true) }
}

// Kiosco de plaza: plataforma octagonal, columnas y cúpula. Medidas aproximadas, no verificadas.
function kiosco() {
  const g = new THREE.Group(); g.name = 'Kiosco de Plaza Zaragoza (aproximado)'
  const piedra = new THREE.MeshStandardMaterial({ color: 0xe8e0d0, roughness: 0.85 })
  const herreria = new THREE.MeshStandardMaterial({ color: 0x2f3a33, roughness: 0.5, metalness: 0.4 })
  const techo = new THREE.MeshStandardMaterial({ color: 0x9a5b3c, roughness: 0.7 })
  const base = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 8, 1.4, 8), piedra); base.position.y = 0.7; g.add(base)
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 4.2, 8), herreria)
    col.position.set(Math.cos(a) * 6.4, 1.4 + 2.1, Math.sin(a) * 6.4); g.add(col)
  }
  const cornisa = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.2, 0.5, 8), piedra); cornisa.position.y = 5.85; g.add(cornisa)
  const cupula = new THREE.Mesh(new THREE.SphereGeometry(6.6, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), techo); cupula.scale.y = 0.55; cupula.position.y = 6.1; g.add(cupula)
  const remate = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2, 8), herreria); remate.position.y = 10.6; g.add(remate)
  return g
}
// Templo con nave, campanario y cúpula. Medidas aproximadas, no verificadas.
function templo() {
  const g = new THREE.Group(); g.name = 'Parroquia San Mateo (aproximado)'
  const muro = new THREE.MeshStandardMaterial({ color: 0xe9dcc4, roughness: 0.9 })
  const cantera = new THREE.MeshStandardMaterial({ color: 0xc9a77f, roughness: 0.85 })
  const azulejo = new THREE.MeshStandardMaterial({ color: 0x3f6f8f, roughness: 0.5 })
  const nave = new THREE.Mesh(new THREE.BoxGeometry(14, 13, 40), muro); nave.position.set(0, 6.5, 0); g.add(nave)
  const boveda = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 40, 16, 1, false, 0, Math.PI), muro)
  boveda.rotation.set(Math.PI / 2, 0, Math.PI / 2); boveda.position.y = 13; g.add(boveda)
  const torre = new THREE.Mesh(new THREE.BoxGeometry(6.5, 26, 6.5), cantera); torre.position.set(-4.5, 13, 21); g.add(torre)
  const campanario = new THREE.Mesh(new THREE.BoxGeometry(5, 6, 5), cantera); campanario.position.set(-4.5, 29, 21); g.add(campanario)
  const aguja = new THREE.Mesh(new THREE.ConeGeometry(3, 6, 4), azulejo); aguja.position.set(-4.5, 35, 21); aguja.rotation.y = Math.PI / 4; g.add(aguja)
  const tambor = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 4, 12), cantera); tambor.position.set(0, 15, -10); g.add(tambor)
  const cup = new THREE.Mesh(new THREE.SphereGeometry(4.8, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), azulejo); cup.position.set(0, 17, -10); g.add(cup)
  const fachada = new THREE.Mesh(new THREE.BoxGeometry(14.4, 15, 1.2), cantera); fachada.position.set(0, 7.5, 20.4); g.add(fachada)
  return g
}

// Ventana de información
const info = document.getElementById('info')!
function showInfo(title: string, lines: string[], x: number, y: number) {
  info.replaceChildren()
  const h = document.createElement('strong'); h.textContent = title; info.append(h)
  for (const t of lines) { const p = document.createElement('div'); p.textContent = t; info.append(p) }
  info.style.display = 'block'
  const r = info.getBoundingClientRect()
  info.style.left = `${Math.min(window.innerWidth - r.width - 8, Math.max(8, x - r.width / 2))}px`
  info.style.top = `${Math.max(8, y - r.height - 14)}px`
}
function hideInfo() { info.style.display = 'none' }

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
})

// Panel y créditos
const panel = document.getElementById('panel')!
const toggle = document.getElementById('panel-toggle')!
const setOpen = (open: boolean) => { panel.classList.toggle('open', open); toggle.setAttribute('aria-expanded', String(open)) }
setOpen(!isPhone)
toggle.addEventListener('click', () => setOpen(!panel.classList.contains('open')))
const credits = document.getElementById('credits') as HTMLDialogElement
document.getElementById('credits-btn')!.addEventListener('click', () => credits.showModal())

main().catch(err => { setLoading('No se pudo cargar la escena'); console.error(err, err?.stack) })
