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
const NEAR = 5, FAR = 40000
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, NEAR, FAR)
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
  // Paletas por tipo de construcción (estilo, no dato): casas de colores, edificios claros, naves grises
  const CASA = [[0.95, 0.9, 0.82], [0.97, 0.95, 0.9], [0.93, 0.78, 0.56], [0.96, 0.84, 0.62], [0.86, 0.6, 0.46], [0.78, 0.86, 0.82], [0.8, 0.82, 0.9],
    [0.94, 0.72, 0.68], [0.88, 0.86, 0.66], [0.98, 0.93, 0.76], [0.74, 0.5, 0.4], [0.9, 0.9, 0.88]]
  const EDIF = [[0.93, 0.92, 0.9], [0.86, 0.86, 0.85], [0.9, 0.86, 0.78], [0.8, 0.82, 0.84]]
  const NAVE = [[0.78, 0.79, 0.8], [0.86, 0.86, 0.84], [0.72, 0.74, 0.76]]
  const ROOF = [[0.62, 0.6, 0.57], [0.7, 0.68, 0.64], [0.55, 0.5, 0.46], [0.66, 0.44, 0.34], [0.76, 0.75, 0.72], [0.5, 0.52, 0.54], [0.82, 0.8, 0.76]]
  const tinacos: number[] = []
  const bboxes = new Float32Array(n * 4)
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
    let area = 0, minx = Infinity, minz = Infinity, maxx = -Infinity, maxz = -Infinity
    for (let k = 0; k < cnt; k++) {
      const a = ring[k], d = ring[(k + 1) % cnt]; area += a.x * d.y - d.x * a.y
      minx = Math.min(minx, a.x); maxx = Math.max(maxx, a.x); minz = Math.min(minz, a.y); maxz = Math.max(maxz, a.y)
    }
    area = Math.abs(area) / 2
    bboxes.set([minx, minz, maxx, maxz], b * 4)
    const hm = alt[b] / 10
    const pal = hm >= 7.5 ? EDIF : area > 700 ? NAVE : CASA
    const wc = pal[hash % pal.length], rc = ROOF[(hash >>> 8) % ROOF.length]
    // tinaco en casas: cerca de una esquina del techo (detalle ilustrativo)
    if (pal === CASA && area > 35 && area < 450 && (hash >>> 16) % 100 < 62) {
      const corner = ring[(hash >>> 4) % cnt]
      tinacos.push(cx + (corner.x - cx) * 0.55, ground + hm, cz + (corner.y - cz) * 0.55)
    }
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
  const walkP: number[] = [], walkI: number[] = [], lineP: number[] = [], lineC: number[] = [], lineI: number[] = []
  const streetTreeSpots: number[] = []
  const labelAnchors: { name: string; x: number; z: number; dx: number; dz: number }[] = []
  const nombres: string[] = await (await fetch(url('nombres_lineas.json'))).json()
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
    const conBanqueta = k >= 1 && k <= 4, conLinea = k === 1 || k === 2
    const lineColor = k === 1 ? [0.96, 0.8, 0.25] : [0.97, 0.97, 0.95]
    let run = 0, lastAnchor = -1e9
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
      if (conBanqueta) {
        const wb = w + 2.4, yb = y - 0.08, bb = walkP.length / 3
        walkP.push(x - dz * wb, yb, z + dx * wb, x + dz * wb, yb, z - dx * wb)
        if (s > 0) walkI.push(bb - 2, bb, bb - 1, bb - 1, bb, bb + 1)
      }
      if (s > 0) {
        const [ax, az] = dense[s - 1], seg = Math.hypot(x - ax, z - az)
        // línea discontinua al centro: 6 m pintados cada 12 m
        if (conLinea && seg > 1) {
          const t1 = Math.min(1, 6 / seg), ex = ax + (x - ax) * t1, ez = az + (z - az) * t1, hw = 0.16
          const y0 = heightAt(ax, az) + lift + 0.04, y1 = heightAt(ex, ez) + lift + 0.04, lb = lineP.length / 3
          lineP.push(ax - dz * hw, y0, az + dx * hw, ax + dz * hw, y0, az - dx * hw, ex - dz * hw, y1, ez + dx * hw, ex + dz * hw, y1, ez - dx * hw)
          lineC.push(...lineColor, ...lineColor, ...lineColor, ...lineColor)
          lineI.push(lb, lb + 2, lb + 1, lb + 1, lb + 2, lb + 3)
        }
        run += seg
        // árboles de banqueta (ilustrativos) en calles del centro
        if ((k === 2 || k === 3) && Math.hypot(x, z) < 1500 && Math.floor(run / 15) !== Math.floor((run - seg) / 15)) {
          for (const side of [-1, 1]) {
            const r = Math.sin(x * 12.9898 + z * 78.233 + side) * 43758.5453
            if (r - Math.floor(r) < 0.42) streetTreeSpots.push(x + side * dz * (w + 1.6), z - side * dx * (w + 1.6))
          }
        }
        // anclas para nombres de calles cada 320 m
        if (k <= 4 && nombres[l] && run - lastAnchor > 320 && run > 60) { labelAnchors.push({ name: nombres[l], x, z, dx, dz }); lastAnchor = run }
      }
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
  const upNormals = (len: number) => new THREE.Float32BufferAttribute(new Float32Array(len).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)
  const walkG = new THREE.BufferGeometry(); walkG.setAttribute('position', new THREE.Float32BufferAttribute(walkP, 3)); walkG.setIndex(walkI); walkG.setAttribute('normal', upNormals(walkP.length))
  const walkMesh = new THREE.Mesh(walkG, new THREE.MeshStandardMaterial({ color: 0xd9d4c8, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }))
  walkMesh.receiveShadow = true; scene.add(walkMesh)
  const lineG = new THREE.BufferGeometry(); lineG.setAttribute('position', new THREE.Float32BufferAttribute(lineP, 3)); lineG.setAttribute('color', new THREE.Float32BufferAttribute(lineC, 3)); lineG.setIndex(lineI); lineG.setAttribute('normal', upNormals(lineP.length))
  const lineMesh = new THREE.Mesh(lineG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))
  lineMesh.receiveShadow = true; scene.add(lineMesh)
  // Tinacos sobre techos de casas
  const tinacoGeo = mergeGeometries([tint(new THREE.CylinderGeometry(0.55, 0.55, 1.25, 10).translate(0, 0.62, 0), 0x1c1e20), tint(new THREE.CylinderGeometry(0.42, 0.55, 0.22, 10).translate(0, 1.35, 0), 0x2a2c2e)])!
  const tinacoMesh = new THREE.InstancedMesh(tinacoGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), tinacos.length / 3)
  for (let t = 0; t < tinacos.length / 3; t++) tinacoMesh.setMatrixAt(t, new THREE.Matrix4().makeTranslation(tinacos[t * 3], tinacos[t * 3 + 1], tinacos[t * 3 + 2]))
  tinacoMesh.castShadow = !lowPower; scene.add(tinacoMesh)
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

  // Árboles de banqueta, evitando huellas de edificios (rejilla de 25 m)
  {
    const CELL = 25, grid = new Map<number, number[]>()
    const key = (i: number, j: number) => i * 100003 + j
    for (let b = 0; b < n; b++) {
      const [x0, z0, x1, z1] = [bboxes[b * 4], bboxes[b * 4 + 1], bboxes[b * 4 + 2], bboxes[b * 4 + 3]]
      if (Math.hypot(centers[b * 2], centers[b * 2 + 1]) > 1700) continue
      for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const kk = key(i, j); (grid.get(kk) ?? grid.set(kk, []).get(kk)!).push(b)
      }
    }
    const libres: number[] = []
    for (let t = 0; t < streetTreeSpots.length; t += 2) {
      const x = streetTreeSpots[t], z = streetTreeSpots[t + 1]
      const hit = (grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []).some(b => x > bboxes[b * 4] - 0.8 && x < bboxes[b * 4 + 2] + 0.8 && z > bboxes[b * 4 + 1] - 0.8 && z < bboxes[b * 4 + 3] + 0.8)
      if (!hit) libres.push(x, z)
    }
    const streetGeo = mkTree(new THREE.IcosahedronGeometry(2.2, 1).scale(1, 0.95, 1).translate(0, 4.2, 0), 3.0, 0xffffff)
    const im = new THREE.InstancedMesh(streetGeo, treeMat, libres.length / 2)
    const TONOS = [0x5d7f3e, 0x4f7034, 0x6d8a45, 0x7a8f3f, 0x8e6fb5, 0x5a7a3a]
    const col = new THREE.Color()
    for (let t = 0; t < libres.length / 2; t++) {
      const x = libres[t * 2], z = libres[t * 2 + 1], s = 0.8 + rand() * 0.45
      ps.set(x, heightAt(x, z) + 0.6, z); qn.setFromAxisAngle(up, rand() * Math.PI * 2); sc.set(s, s * (0.9 + rand() * 0.2), s)
      im.setMatrixAt(t, m4.compose(ps, qn, sc))
      im.setColorAt(t, col.set(TONOS[(t * 7) % TONOS.length]))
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

  // Nombres de calles: etiquetas HTML que siguen la dirección de la calle, solo las cercanas y sin encimarse
  const streetLayer = document.getElementById('streets')!
  const MAXL = isPhone ? 12 : 26
  const pool = Array.from({ length: MAXL }, () => { const d = document.createElement('div'); d.className = 'street'; streetLayer.append(d); return d })
  const pa = new THREE.Vector3(), pb = new THREE.Vector3()
  for (const a of labelAnchors) (a as any).y = heightAt(a.x, a.z) + 1.5
  let frame = 0
  const updateStreetLabels = () => {
    const W = window.innerWidth, Hh = window.innerHeight, cam = camera.position
    const maxD = Math.min(1400, camera.position.distanceTo(controls.target) * 2.2)
    const cand: { a: typeof labelAnchors[number]; d: number }[] = []
    for (const a of labelAnchors) { const d = Math.hypot(a.x - cam.x, a.z - cam.z); if (d < maxD) cand.push({ a, d }) }
    cand.sort((p, q) => p.d - q.d)
    const boxes: number[][] = [], used = new Set<string>()
    let u = 0
    for (const { a } of cand) {
      if (u >= MAXL) break
      pa.set(a.x, (a as any).y, a.z).project(camera)
      if (pa.z > 1 || Math.abs(pa.x) > 0.95 || Math.abs(pa.y) > 0.95) continue
      pb.set(a.x + a.dx * 12, (a as any).y, a.z + a.dz * 12).project(camera)
      const sx = (pa.x + 1) / 2 * W, sy = (1 - pa.y) / 2 * Hh, ex = (pb.x + 1) / 2 * W, ey = (1 - pb.y) / 2 * Hh
      let ang = Math.atan2(ey - sy, ex - sx) * 180 / Math.PI
      if (ang > 90) ang -= 180; if (ang < -90) ang += 180
      const half = a.name.length * 3.3 + 8
      const box = [sx - half, sy - 10, sx + half, sy + 10]
      if (boxes.some(o => !(box[2] < o[0] || box[0] > o[2] || box[3] < o[1] || box[1] > o[3]))) continue
      if (used.has(a.name) && cand.length > MAXL) continue
      boxes.push(box); used.add(a.name)
      const el = pool[u++]
      if (el.textContent !== a.name) el.textContent = a.name
      el.style.display = ''
      el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -50%) rotate(${ang}deg)`
    }
    for (; u < MAXL; u++) pool[u].style.display = 'none'
  }

  // Ciudad viva: negocios y lugares de Overture Places como puntos de color por grupo
  type CV = { fuente: string; confianza_minima: number; grupos: { clave: string; nombre: string; color: string }[]; lugares: [string, number, string, number, number, number, string][] }
  const cv: CV = await (await fetch(url('ciudad_viva.json'))).json()
  const punto = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64
    const g = c.getContext('2d')!
    g.beginPath(); g.arc(32, 32, 27, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill()
    g.lineWidth = 6; g.strokeStyle = 'rgba(255,255,255,1)'; g.stroke()
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
  })()
  const borde = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64
    const g = c.getContext('2d')!
    g.beginPath(); g.arc(32, 32, 30, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill()
    return new THREE.CanvasTexture(c)
  })()
  const vivaGroup = new THREE.Group(); scene.add(vivaGroup)
  const vivaCapas: THREE.Points[] = []
  const vivaIdx: number[][] = cv.grupos.map(() => [])
  cv.lugares.forEach((l, i) => vivaIdx[l[1]].push(i))
  const tam = isPhone ? 11 : 9
  cv.grupos.forEach((g, gi) => {
    const pos = new Float32Array(vivaIdx[gi].length * 3)
    vivaIdx[gi].forEach((i, k) => { const [x, z] = toXZ(cv.lugares[i][3], cv.lugares[i][4]); pos.set([x, heightAt(x, z) + 9, z], k * 3) })
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    // aro blanco debajo y punto de color encima, del mismo tamaño en pantalla a cualquier distancia
    const aro = new THREE.Points(geo, new THREE.PointsMaterial({ size: tam + 4, sizeAttenuation: false, map: borde, alphaTest: 0.5, color: 0xffffff, fog: false }))
    const pt = new THREE.Points(geo, new THREE.PointsMaterial({ size: tam, sizeAttenuation: false, map: punto, alphaTest: 0.5, color: new THREE.Color(g.color), fog: false }))
    pt.renderOrder = 2; aro.renderOrder = 1
    pt.userData.grupo = gi; pt.add(aro); vivaGroup.add(pt); vivaCapas.push(pt)
  })
  // filtros por grupo en el panel
  const cvBox = document.getElementById('cv-grupos')!
  cv.grupos.forEach((g, gi) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip on'; b.setAttribute('aria-pressed', 'true')
    const dot = document.createElement('i'); dot.style.background = g.color
    const n = document.createElement('span'); n.textContent = g.nombre
    const c = document.createElement('small'); c.textContent = String(vivaIdx[gi].length)
    b.append(dot, n, c)
    b.addEventListener('click', () => {
      const on = !vivaCapas[gi].visible; vivaCapas[gi].visible = on
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on))
    })
    cvBox.append(b)
  })
  document.getElementById('cv-total')!.textContent = cv.lugares.length.toLocaleString('es-MX')

  // ---------- Interacción ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
  const FUENTES = ['Microsoft ML Buildings', 'Google Open Buildings', 'OpenStreetMap']
  let downAt = { x: 0, y: 0, t: 0 }
  canvas.addEventListener('pointerdown', e => { downAt = { x: e.clientX, y: e.clientY, t: performance.now() } })
  canvas.addEventListener('pointerup', e => {
    if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6 || performance.now() - downAt.t > 500) return
    ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1)
    ray.setFromCamera(ndc, camera)
    if (vivaGroup.visible) {
      // los puntos se tocan con un margen en pantalla de unos 14 px
      ray.params.Points = { threshold: 1 }
      let mejor: { i: number; d: number } | null = null
      for (const pt of vivaCapas) {
        if (!pt.visible) continue
        const pos = pt.geometry.getAttribute('position') as THREE.BufferAttribute
        for (let k = 0; k < pos.count; k++) {
          tmp.fromBufferAttribute(pos, k).project(camera)
          if (tmp.z > 1) continue
          const sx = (tmp.x + 1) / 2 * window.innerWidth, sy = (1 - tmp.y) / 2 * window.innerHeight
          const d = Math.hypot(sx - e.clientX, sy - e.clientY)
          if (d < (isPhone ? 18 : 12) && (!mejor || d < mejor.d)) mejor = { i: vivaIdx[pt.userData.grupo][k], d }
        }
      }
      if (mejor) {
        const l = cv.lugares[mejor.i], lineas = [l[2]]
        if (l[6]) lineas.push(l[6])
        lineas.push(`Overture Places, confianza ${Math.round(l[5] * 100)} %`)
        return showInfo(l[0], lineas, e.clientX, e.clientY)
      }
    }
    const hit = ray.intersectObjects([wallMesh, roofMesh, monumentos], true)[0]
    if (calle && (!hit || hit.distance > 120)) { hideInfo(); return caminarA(e) }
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
    edificios: [wallMesh, roofMesh, tinacoMesh], viva: [vivaGroup], calles: [roadMesh, walkMesh, lineMesh], arboles: [treeGroup], monumentos: [monumentos],
  }
  document.querySelectorAll<HTMLInputElement>('input[data-layer]').forEach(input => {
    input.addEventListener('change', () => {
      const key = input.dataset.layer!
      if (key === 'lugares') { labelLayer.style.display = input.checked ? '' : 'none'; return }
      if (key === 'nombres') { streetLayer.style.display = input.checked ? '' : 'none'; return }
      if (key === 'sombras') { sun.castShadow = input.checked; return }
      for (const o of groups[key]) o.visible = input.checked
    })
  })
  if (lowPower) { const s = document.querySelector<HTMLInputElement>('input[data-layer=sombras]'); if (s) { s.checked = false; sun.castShadow = false } }

  // Hora del sol: posición solar real para Montemorelos el día de hoy
  const slider = document.getElementById('hora') as HTMLInputElement
  const horaTxt = document.getElementById('hora-txt')!
  const C = (h: number) => new THREE.Color(h)
  const DAY = { hemiSky: C(0xdfeaf6), hemiGround: C(0x8c7c5c), fog: C(0xd6e2ea), sunCol: C(0xffeccc) }
  const DUSK = { sunCol: C(0xffa25a), fog: C(0xe7c6a6) }
  const NIGHT = { hemiSky: C(0x6f86b8), fog: C(0x0b1424), sunCol: C(0x9fb4ff) }
  const setHora = (min: number) => {
    const hh = Math.floor(min / 60), mm = Math.round(min % 60)
    horaTxt.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
    const now = new Date()
    const utc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0) + (min + 360) * 60000 // UTC-6
    const { alt, az } = sunPosition(new Date(utc), meta.origen[1], meta.origen[0])
    const altD = alt * 180 / Math.PI
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt))
    // de noche la luz direccional hace de luna, fija y tenue
    const day = THREE.MathUtils.smoothstep(altD, -6, 8), golden = 1 - THREE.MathUtils.smoothstep(altD, 2, 22)
    sunDir.copy(altD > 1 ? dir : new THREE.Vector3(-0.4, 0.8, 0.45).normalize())
    skyU.sunPosition.value.copy(dir)
    sky.visible = altD > -5
    scene.background = altD > -5 ? null : NIGHT.fog
    const fogC = NIGHT.fog.clone().lerp(DAY.fog.clone().lerp(DUSK.fog, golden * 0.7), day)
    ;(scene.fog as THREE.Fog).color.copy(fogC)
    hemi.intensity = 0.2 + 0.85 * day
    hemi.color.copy(NIGHT.hemiSky.clone().lerp(DAY.hemiSky, day))
    hemi.groundColor.copy(DAY.hemiGround)
    sun.intensity = altD > 1 ? 3.4 * THREE.MathUtils.smoothstep(altD, 0, 14) + 0.2 : 0.3
    sun.color.copy(altD > 1 ? DAY.sunCol.clone().lerp(DUSK.sunCol, golden) : NIGHT.sunCol)
    const lights = 1 - THREE.MathUtils.smoothstep(altD, -4, 4)
    wallMat.emissive.set(0xffd9a0); wallMat.emissiveIntensity = 1.4 * lights
    nightRoads.value = lights
    renderer.toneMappingExposure = 0.9 + 0.2 * lights
    document.body.classList.toggle('noche', lights > 0.5)
  }
  const qh = new URLSearchParams(location.search).get('hora')?.match(/^(\d{1,2}):?(\d{2})?$/)
  if (qh) slider.value = String(Math.min(1380, Math.max(300, +qh[1] * 60 + +(qh[2] ?? 0))))
  slider.addEventListener('input', () => setHora(+slider.value))
  setHora(+slider.value)
  document.querySelectorAll<HTMLButtonElement>('button[data-hora]').forEach(b => b.addEventListener('click', () => { slider.value = b.dataset.hora!; setHora(+slider.value) }))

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
  const flyTo = (t: THREE.Vector3, c: THREE.Vector3, instant = false) => {
    if (instant) { controls.target.copy(t); camera.position.copy(c); controls.update(); return }
    anim = { from: [controls.target.clone(), camera.position.clone()], to: [t.clone(), c.clone()], t0: performance.now() }
  }
  // cámara a cierta distancia del punto, mirando desde el rumbo dado (grados desde el norte)
  const viewOf = (x: number, z: number, dist = 260, rumbo = 210, alto = 0.62) => {
    const g = heightAt(x, z), a = rumbo * Math.PI / 180
    return { t: new THREE.Vector3(x, g, z), c: new THREE.Vector3(x + Math.sin(a) * dist, g + dist * alto, z - Math.cos(a) * dist) }
  }
  fly('centro', true)

  // ---------- Navegación ----------
  const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  type Hallazgo = { nombre: string; tipo: string; x: number; z: number }
  const indice: Hallazgo[] = lugares.map(l => { const [x, z] = toXZ(l.lng, l.lat); return { nombre: l.nombre, tipo: 'Lugar', x, z } })
  for (const l of cv.lugares) { const [x, z] = toXZ(l[3], l[4]); if (!indice.some(h => h.nombre === l[0])) indice.push({ nombre: l[0], tipo: l[2], x, z }) }
  {
    const porNombre = new Map<string, { x: number; z: number }[]>()
    for (const a of labelAnchors) (porNombre.get(a.name) ?? porNombre.set(a.name, []).get(a.name)!).push(a)
    for (const [nombre, pts] of porNombre) {
      // el punto de la calle más cercano al centro del pueblo
      const p = pts.reduce((m, q) => (Math.hypot(q.x, q.z) < Math.hypot(m.x, m.z) ? q : m))
      indice.push({ nombre, tipo: 'Calle', x: p.x, z: p.z })
    }
  }
  const marca = document.createElement('div'); marca.className = 'marca'; marca.style.display = 'none'; document.body.append(marca)
  let marcaPos: THREE.Vector3 | null = null
  const irA = (h: Hallazgo) => {
    salirCalle(); pararRecorrido()
    const v = viewOf(h.x, h.z, h.tipo === 'Calle' ? 330 : h.tipo === 'Lugar' ? 240 : 170)
    flyTo(v.t, v.c)
    marcaPos = new THREE.Vector3(h.x, heightAt(h.x, h.z) + 2, h.z)
  }
  const buscar = document.getElementById('buscar') as HTMLInputElement
  const resultados = document.getElementById('resultados')!
  let elegidos: Hallazgo[] = [], activo = 0
  const pintar = () => {
    resultados.replaceChildren(...elegidos.map((h, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = i === activo ? 'on' : ''
      const n = document.createElement('span'); n.textContent = h.nombre
      const t = document.createElement('small'); t.textContent = h.tipo
      b.append(n, t)
      b.addEventListener('pointerdown', ev => ev.preventDefault())
      b.addEventListener('click', () => { irA(h); buscar.value = h.nombre; cerrar() })
      return b
    }))
    resultados.hidden = elegidos.length === 0
  }
  const cerrar = () => { elegidos = []; pintar(); buscar.blur() }
  buscar.addEventListener('input', () => {
    const q = norm(buscar.value.trim())
    if (q.length < 2) { elegidos = []; pintar(); return }
    const palabras = q.split(/\s+/)
    elegidos = indice.filter(h => { const n = norm(h.nombre); return palabras.every(w => n.includes(w)) })
      .sort((a, b) => {
        const pa = a.tipo === 'Lugar' ? 0 : a.tipo === 'Calle' ? 2 : 1, pb = b.tipo === 'Lugar' ? 0 : b.tipo === 'Calle' ? 2 : 1
        const sa = norm(a.nombre).startsWith(palabras[0]) ? 0 : 1, sb = norm(b.nombre).startsWith(palabras[0]) ? 0 : 1
        return sa - sb || pa - pb || a.nombre.length - b.nombre.length
      }).slice(0, 8)
    activo = 0; pintar()
  })
  buscar.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { activo = Math.min(elegidos.length - 1, activo + 1); pintar(); e.preventDefault() }
    else if (e.key === 'ArrowUp') { activo = Math.max(0, activo - 1); pintar(); e.preventDefault() }
    else if (e.key === 'Enter' && elegidos[activo]) { const h = elegidos[activo]; irA(h); buscar.value = h.nombre; cerrar() }
    else if (e.key === 'Escape') cerrar()
  })
  buscar.addEventListener('blur', () => setTimeout(() => { elegidos = []; pintar() }, 150))

  // Recorridos: paradas en lugares de Overture Places
  const lugar = (n: string) => indice.find(h => h.nombre === n)!
  const RECORRIDOS: Record<string, { titulo: string; paradas: { h: Hallazgo; rumbo: number; dist: number }[] }> = {
    centro: { titulo: 'Centro', paradas: [
      { h: lugar('Plaza Zaragoza'), rumbo: 200, dist: 230 },
      { h: lugar('Presidencia Municipal de Montemorelos'), rumbo: 240, dist: 200 },
      { h: lugar('Parroquia San Mateo del Pilon'), rumbo: 160, dist: 170 },
    ] },
    parques: { titulo: 'Parques y museos', paradas: [
      { h: lugar('Ecoparque el Pilón'), rumbo: 190, dist: 420 },
      { h: lugar('Museo Valle del Pilón'), rumbo: 230, dist: 260 },
    ] },
    monumentos: { titulo: 'Monumentos', paradas: [
      { h: lugar('Museo Del Cristo Gigante'), rumbo: 150, dist: 300 },
      { h: lugar('Mirador Monumento a Morelos'), rumbo: 260, dist: 300 },
    ] },
  }
  const barra = document.getElementById('recorrido')!
  const rTitulo = barra.querySelector('strong')!, rParada = barra.querySelector('span')!
  let rec: { id: string; i: number; t: number } | null = null
  const verParada = () => {
    const r = RECORRIDOS[rec!.id], p = r.paradas[rec!.i]
    const v = viewOf(p.h.x, p.h.z, isPhone ? p.dist * 1.35 : p.dist, p.rumbo)
    flyTo(v.t, v.c); marcaPos = null
    rTitulo.textContent = r.titulo
    rParada.textContent = `${p.h.nombre} · ${rec!.i + 1} de ${r.paradas.length}`
    rec!.t = performance.now()
  }
  const empezarRecorrido = (id: string) => { salirCalle(); rec = { id, i: 0, t: 0 }; barra.hidden = false; document.body.classList.add('en-recorrido'); verParada() }
  const pararRecorrido = () => { if (!rec) return; rec = null; barra.hidden = true; document.body.classList.remove('en-recorrido') }
  const paso = (d: number) => { if (!rec) return; const n = RECORRIDOS[rec.id].paradas.length; rec.i = (rec.i + d + n) % n; verParada() }
  document.querySelectorAll<HTMLButtonElement>('button[data-recorrido]').forEach(b => b.addEventListener('click', () => { empezarRecorrido(b.dataset.recorrido!); if (isPhone) setOpen(false) }))
  barra.querySelector('[data-paso="-1"]')!.addEventListener('click', () => paso(-1))
  barra.querySelector('[data-paso="1"]')!.addEventListener('click', () => paso(1))
  barra.querySelector('[data-salir]')!.addEventListener('click', pararRecorrido)

  // Modo calle: a la altura de los ojos, con arrastre para mirar y teclas o botones para caminar
  const calleBar = document.getElementById('calle')!
  let calle: { yaw: number; pitch: number; antes: THREE.Vector3[]; ir: THREE.Vector3 | null } | null = null
  const teclas = new Set<string>()
  const OJOS = 1.7
  const entrarCalle = () => {
    pararRecorrido()
    const t = controls.target.clone(), d = t.clone().sub(camera.position)
    calle = { yaw: Math.atan2(-d.x, -d.z), pitch: 0, antes: [controls.target.clone(), camera.position.clone()], ir: null }
    anim = null; controls.enabled = false
    camera.position.set(t.x, heightAt(t.x, t.z) + OJOS, t.z)
    camera.near = 0.3; camera.far = 9000; camera.fov = 62; camera.updateProjectionMatrix()
    document.body.classList.add('en-calle'); calleBar.hidden = false; marcaPos = null; setOpen(false)
  }
  function salirCalle() {
    if (!calle) return
    controls.enabled = true
    controls.target.copy(calle.antes[0]); camera.position.copy(calle.antes[1]); camera.up.set(0, 1, 0); controls.update()
    camera.near = NEAR; camera.far = FAR; camera.fov = 45; camera.updateProjectionMatrix()
    calle = null; document.body.classList.remove('en-calle'); calleBar.hidden = true; if (!isPhone) setOpen(true)
  }
  document.getElementById('btn-calle')!.addEventListener('click', () => { calle ? salirCalle() : entrarCalle(); if (isPhone) setOpen(false) })
  calleBar.querySelector('[data-salir]')!.addEventListener('click', salirCalle)
  for (const b of calleBar.querySelectorAll<HTMLButtonElement>('[data-mover]')) {
    const k = b.dataset.mover!
    b.addEventListener('pointerdown', e => { e.preventDefault(); teclas.add(k) })
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => teclas.delete(k))
  }
  window.addEventListener('keydown', e => {
    if (!calle || e.target === buscar) return
    const k = ({ KeyW: 'w', ArrowUp: 'w', KeyS: 's', ArrowDown: 's', KeyA: 'a', KeyD: 'd', ArrowLeft: 'izq', ArrowRight: 'der', ShiftLeft: 'rapido', ShiftRight: 'rapido' } as Record<string, string>)[e.code]
    if (k) { teclas.add(k); e.preventDefault() }
    if (e.code === 'Escape') salirCalle()
  })
  window.addEventListener('keyup', e => { const k = ({ KeyW: 'w', ArrowUp: 'w', KeyS: 's', ArrowDown: 's', KeyA: 'a', KeyD: 'd', ArrowLeft: 'izq', ArrowRight: 'der', ShiftLeft: 'rapido', ShiftRight: 'rapido' } as Record<string, string>)[e.code]; if (k) teclas.delete(k) })
  let mirando: { x: number; y: number } | null = null
  canvas.addEventListener('pointerdown', e => { if (calle) { mirando = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId) } })
  canvas.addEventListener('pointermove', e => {
    if (!calle || !mirando) return
    const k = 0.0042 * (60 / camera.fov) * (isPhone ? 1.3 : 1)
    calle.yaw += (e.clientX - mirando.x) * k; calle.pitch = THREE.MathUtils.clamp(calle.pitch + (e.clientY - mirando.y) * k, -1.2, 1.2)
    mirando = { x: e.clientX, y: e.clientY }
  })
  canvas.addEventListener('pointerup', () => { mirando = null })
  // un toque en el suelo camina hasta ese punto
  const caminarA = (e: PointerEvent) => {
    ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1)
    ray.setFromCamera(ndc, camera)
    const o = ray.ray.origin, d = ray.ray.direction
    for (let s = 2; s < 600; s += 2) {
      const x = o.x + d.x * s, y = o.y + d.y * s, z = o.z + d.z * s
      if (y <= heightAt(x, z)) { calle!.ir = new THREE.Vector3(x, 0, z); return }
    }
  }
  let ultimoTiempo = performance.now()
  const moverCalle = () => {
    const ahora = performance.now(), dt = Math.min(0.1, (ahora - ultimoTiempo) / 1000); ultimoTiempo = ahora
    if (!calle) return
    const vel = teclas.has('rapido') ? 18 : 6
    if (teclas.has('izq')) calle.yaw += 1.6 * dt
    if (teclas.has('der')) calle.yaw -= 1.6 * dt
    const fx = -Math.sin(calle.yaw), fz = -Math.cos(calle.yaw)
    let mx = 0, mz = 0
    if (teclas.has('w')) { mx += fx; mz += fz }
    if (teclas.has('s')) { mx -= fx; mz -= fz }
    if (teclas.has('a')) { mx += fz; mz -= fx }
    if (teclas.has('d')) { mx -= fz; mz += fx }
    if (mx || mz) { calle.ir = null; const l = Math.hypot(mx, mz); camera.position.x += mx / l * vel * dt; camera.position.z += mz / l * vel * dt }
    else if (calle.ir) {
      const dx = calle.ir.x - camera.position.x, dz = calle.ir.z - camera.position.z, l = Math.hypot(dx, dz)
      if (l < 0.5) calle.ir = null
      else { const st = Math.min(l, Math.max(8, l * 1.5) * dt); camera.position.x += dx / l * st; camera.position.z += dz / l * st }
    }
    limit(camera.position)
    camera.position.y = heightAt(camera.position.x, camera.position.z) + OJOS
    camera.rotation.set(calle.pitch * -1, calle.yaw, 0, 'YXZ')
    controls.target.set(camera.position.x + fx * 30, camera.position.y, camera.position.z + fz * 30)
  }

  // Compartir: un enlace que abre esta misma vista y hora
  const aviso = document.getElementById('aviso')!
  const avisar = (t: string) => { aviso.textContent = t; aviso.hidden = false; clearTimeout((avisar as any).t); (avisar as any).t = setTimeout(() => (aviso.hidden = true), 2600) }
  document.getElementById('btn-compartir')!.addEventListener('click', async () => {
    const r = (v: number) => Math.round(v)
    const t = controls.target, c = camera.position
    const q = new URLSearchParams()
    q.set('v', [t.x, t.y, t.z, c.x, c.y, c.z].map(r).join(','))
    q.set('hora', (document.getElementById('hora-txt')!.textContent || '').replace(':', ''))
    if (calle) q.set('calle', [r(c.x), r(c.z), calle.yaw.toFixed(2), calle.pitch.toFixed(2)].join(','))
    const enlace = `${location.origin}${location.pathname}?${q}`
    try { await navigator.clipboard.writeText(enlace); avisar('Enlace copiado') }
    catch { buscar.value = enlace; buscar.select(); avisar('Copia el enlace del buscador') }
  })
  {
    const v = params.get('v')?.split(',').map(Number)
    if (v && v.length === 6 && v.every(Number.isFinite)) flyTo(new THREE.Vector3(v[0], v[1], v[2]), new THREE.Vector3(v[3], v[4], v[5]), true)
    const cl = params.get('calle')?.split(',').map(Number)
    if (cl && cl.length === 4 && cl.every(Number.isFinite)) {
      controls.target.set(cl[0], heightAt(cl[0], cl[1]), cl[1]); entrarCalle(); calle!.yaw = cl[2]; calle!.pitch = cl[3]
      calle!.antes = [new THREE.Vector3(cl[0], heightAt(cl[0], cl[1]), cl[1]), new THREE.Vector3(cl[0] - 200, heightAt(cl[0], cl[1]) + 180, cl[1] + 250)]
    }
    const r = params.get('recorrido'); if (r && RECORRIDOS[r]) empezarRecorrido(r)
  }
  // cualquier toque del usuario pausa el avance automático del recorrido
  canvas.addEventListener('pointerdown', () => { if (rec) rec.t = Infinity })

  // ---------- Bucle ----------
  const tmp = new THREE.Vector3()
  const limit = (p: THREE.Vector3) => { p.x = THREE.MathUtils.clamp(p.x, X0 + 300, X1 - 300); p.z = THREE.MathUtils.clamp(p.z, Z0 + 300, Z1 - 300) }
  renderer.setAnimationLoop(() => {
    if (anim) {
      const k = Math.min(1, (performance.now() - anim.t0) / 1600), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2
      controls.target.lerpVectors(anim.from[0], anim.to[0], e); camera.position.lerpVectors(anim.from[1], anim.to[1], e)
      if (k >= 1) anim = null
    }
    if (calle) moverCalle()
    else {
      if (anim) { /* vuelo en curso */ } else ultimoTiempo = performance.now()
      controls.update()
      limit(controls.target)
      // la cámara no atraviesa el terreno
      const gy = heightAt(camera.position.x, camera.position.z) + 8
      if (camera.position.y < gy) camera.position.y = gy
    }
    if (rec && !anim && performance.now() - rec.t > 7000) paso(1)
    // la sombra sigue el punto de interés
    const tg = controls.target
    sun.target.position.copy(tg)
    sun.position.copy(tg).addScaledVector(sunDir, 2500)
    const dist = camera.position.distanceTo(tg)
    const ext = THREE.MathUtils.clamp(dist * 0.9, 250, 1600)
    const sc = sun.shadow.camera
    if (Math.abs(sc.right - ext) > 30) { sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.updateProjectionMatrix() }
    renderer.render(scene, camera)
    if (frame++ % 3 === 0) updateStreetLabels()
    if (marcaPos) {
      tmp.copy(marcaPos).project(camera)
      const vis = tmp.z < 1 && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1.05
      marca.style.display = vis ? '' : 'none'
      if (vis) marca.style.transform = `translate(${(tmp.x + 1) / 2 * window.innerWidth}px, ${(1 - tmp.y) / 2 * window.innerHeight}px) translate(-50%, -50%)`
    } else marca.style.display = 'none'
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
// Posición del sol (aproximación de bajo costo, error menor a 1°). Devuelve altura y azimut desde el norte, en radianes.
function sunPosition(date: Date, lat: number, lng: number) {
  const r = Math.PI / 180, d = date.getTime() / 86400000 - 10957.5
  const g = (357.529 + 0.98560028 * d) * r, q = 280.459 + 0.98564736 * d
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * r, e = (23.439 - 0.00000036 * d) * r
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L))
  const gmst = ((18.697374558 + 24.06570982441908 * d) % 24 + 24) % 24
  const H = (gmst * 15 + lng) * r - ra, la = lat * r
  const alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H))
  const az = Math.atan2(-Math.cos(dec) * Math.sin(H), Math.sin(dec) * Math.cos(la) - Math.cos(dec) * Math.sin(la) * Math.cos(H))
  return { alt, az }
}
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
