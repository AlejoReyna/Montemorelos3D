import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { lowPower, mulberry, type AlturaEn, type Meta } from './comun'

/**
 * Ecoparque El Pilón. El trazo se midió sobre fotografías aéreas que dio Alexis Reyna (no se incluyen en el repositorio),
 * llevadas al plano con las esquinas de la cancha de futbol; las tres vistas coinciden entre sí a unos metros. Alturas, mobiliario,
 * el tramo entre la entrada y el andador, y el final del andador al noreste son estimados. Coordenadas locales: x este, z sur, metros.
 */
type P = [number, number]
const ANDADOR: P[] = [[753, -737], [766, -735], [778, -740], [791, -741.5], [803, -738], [814, -729], [826, -719], [838, -714], [850, -713], [860, -718], [872, -724], [883, -723], [893, -717],
  [899, -707], [899, -697], [893, -687], [886, -677], [884, -664], [889, -653], [900, -644], [914, -639.5], [928, -643], [937, -653], [948, -675], [960, -694], [974, -709], [992, -724], [1010, -738], [1026, -751], [1040, -765]]
const PASEO: P[] = [[676, -704], [694, -725], [712, -741], [733, -745], [753, -737]]
const FUTBOL: P[] = [[776, -577], [862, -612], [838, -669], [756.5, -638]]
const CANCHA: P[] = [[906, -692.5], [932.5, -672], [917, -653], [893.5, -673.5]]
const LOTE: P[] = [[840, -746], [862, -739], [882, -731], [900, -724], [918, -717], [938, -714], [952, -709], [964, -700], [970, -710], [972, -724], [984, -738], [990, -756], [1003, -772], [996, -792], [960, -797], [905, -800], [862, -794], [838, -778]]
const PLAZA: P[] = [[842, -692], [852, -704], [873, -692], [862, -677]]
const ENTRADA: P[] = [[617, -703], [634, -729], [656, -716], [668, -722], [684, -740], [700, -724], [711, -719], [729, -718], [728, -707], [732, -706], [732, -695], [712, -694], [706, -677], [672, -677], [645, -674], [640, -681]]
/** Rectángulo que cubre el suelo pintado: oeste, norte, este, sur. */
const ZONA = [615, -805, 1050, -565]
const HOME: P = [784, -713]
const JARDIN: P[] = [[784, -716], [741, -685], [748, -673], [764, -664], [788, -659], [812, -661], [828, -669], [838, -677]]
const CARPA = { x: 672, z: -756, largo: 47, ancho: 26, giro: 0.757 }
const ENT = { x: 645, z: -706, giro: Math.atan2(-0.75, 0.66) }
const SOMBRAS: P[] = [[853, -677], [857.5, -673.5], [870, -663.5], [880.5, -654], [893.5, -643.5]]
/** Huellas de los datos que en las fotos son canchas, plazas o piezas que aquí se dibujan aparte. */
export const HUELLAS_FALSAS: P[] = [[808, -623], [858, -691], [705, -718], [712, -701], [652, -698], [815, -582], [836, -590], [672, -756], [768, -728], [763, -722], ...SOMBRAS]

const dentro = (p: P[], x: number, z: number) => {
  let d = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d
  return d
}
const aLinea = (l: P[], x: number, z: number) => {
  let m = Infinity
  for (let i = 1; i < l.length; i++) {
    const [ax, az] = l[i - 1], dx = l[i][0] - ax, dz = l[i][1] - az, t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1)
    m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t))
  }
  return m
}
/** Superficies donde no debe crecer un árbol, aunque el mapa de copas tenga uno a un par de metros. */
export function sinArboles(x: number, z: number) {
  if (x < 610 || x > 1050 || z < -810 || z > -560) return false
  return aLinea(ANDADOR, x, z) < 4.6 || aLinea(PASEO, x, z) < 4.6 || [FUTBOL, CANCHA, LOTE, PLAZA].some(p => dentro(p, x, z)) || Math.hypot(x - HOME[0], z - HOME[1]) < 26 && dentro(JARDIN, x, z) ||
    Math.hypot(x - CARPA.x, z - CARPA.z) < 20 || Math.hypot(x - ENT.x, z - ENT.z) < 13
}

export function ecoparque(meta: Meta, alturaEn: AlturaEn) {
  const g = new THREE.Group(); g.name = 'Ecoparque El Pilón (aproximado)'
  const suelo = piso(meta, alturaEn), focos: P[] = []; g.add(suelo)
  type Mat = 'concreto' | 'piedra' | 'viga' | 'naranja' | 'hoja' | 'lona' | 'metal' | 'blanco' | 'rojo' | 'azul' | 'luz' | 'mata' | 'oscuro'
  const partes: Partial<Record<Mat, THREE.BufferGeometry[]>> = {}
  const pon = (m: Mat, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, giro = 0) => {
    const q = (geo.index ? geo.toNonIndexed() : geo).rotateY(giro).translate(x, y, z); (partes[m] ??= []).push(q)
  }
  const caja = (a: number, h: number, f: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(a, h, f).translate(x, y + h / 2, z)
  const r = mulberry(77)

  // ---------- Entrada: muro de piedra con el nombre, esfera de naranja y marcos de vigas
  const ey = alturaEn(ENT.x, ENT.z), en = (m: Mat, geo: THREE.BufferGeometry) => pon(m, geo, ENT.x, ey, ENT.z, ENT.giro)
  const muro = caja(22, 2.6, 0.9, 0, -0.4, 0).toNonIndexed(), mp = muro.attributes.position, mn = muro.attributes.normal, mu = muro.attributes.uv
  for (let i = 0; i < mp.count; i++) mu.setXY(i, (Math.abs(mn.getX(i)) > 0.5 ? mp.getZ(i) : mp.getX(i)) / 2.2, (Math.abs(mn.getY(i)) > 0.5 ? mp.getZ(i) : mp.getY(i)) / 2.2)
  en('piedra', muro)
  en('naranja', new THREE.SphereGeometry(0.95, 24, 16).translate(-8.6, 2.95, -0.3))
  en('hoja', new THREE.SphereGeometry(0.4, 10, 6).scale(1.5, 0.12, 0.7).rotateZ(-0.5).translate(-8.2, 3.85, -0.1))
  const viga = (a: P, b: P, h: number, t = 0.42) => { // tramo horizontal entre dos esquinas
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) + t
    en('viga', new THREE.BoxGeometry(l, t, t).rotateY(Math.atan2(-dz, dx)).translate((a[0] + b[0]) / 2, h, (a[1] + b[1]) / 2))
  }
  for (const [c, h] of [[[[-6, -2.4], [9.5, -1.4], [10.5, -6], [-5, -7.5]], 4.7], [[[3, -2.2], [25, 3], [26.5, -4], [4, -7]], 6]] as [P[], number][]) {
    c.forEach((p, i) => { en('viga', caja(0.42, h + 0.5, 0.42, p[0], -0.3, p[1])); viga(p, c[(i + 1) % 4], h) }); viga(c[1], c[2], 0.22)
  }
  g.add(rotulo(ENT.x, ey, ENT.z))
  // jardineras con seto bajo
  for (const [x, z, a, f] of [[-6, 5, 8, 2.2], [3, 6.5, 8, 2.4], [13, 4, 7, 2.4], [15, -7, 7, 2.4], [-3, 11, 7, 2]]) {
    for (let k = 0; k < 34; k++) en('mata', new THREE.IcosahedronGeometry(0.3 + r() * 0.16, 1).scale(1.2, 0.9, 1).translate(x + (r() - 0.5) * a, 0.25, z + (r() - 0.5) * f))
  }

  // ---------- Carpa blanca de dos puntas
  {
    const { largo: L, ancho: A } = CARPA, n = 36, m = 22, geo = new THREE.PlaneGeometry(L, A, n, m).rotateX(-Math.PI / 2), p = geo.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), d = Math.min(Math.hypot(x - L / 4, z), Math.hypot(x + L / 4, z)), borde = Math.max(Math.abs(x) / (L / 2), Math.abs(z) / (A / 2))
      p.setY(i, 3.4 + 7 * Math.exp(-d / 4.6) + 1.1 * (1 - borde))
    }
    geo.computeVertexNormals(); const y = alturaEn(CARPA.x, CARPA.z), c = (m2: Mat, q: THREE.BufferGeometry) => pon(m2, q, CARPA.x, y, CARPA.z, CARPA.giro)
    c('lona', geo)
    for (const s of [-1, 1]) {
      c('metal', new THREE.CylinderGeometry(0.16, 0.16, 11, 8).translate((s * L) / 4, 5.3, 0)); c('blanco', new THREE.SphereGeometry(0.3, 8, 6).translate((s * L) / 4, 10.9, 0))
      for (let k = 0; k <= 5; k++) c('metal', new THREE.CylinderGeometry(0.09, 0.09, 3.9, 6).translate(-L / 2 + (k * L) / 5, 1.6, (s * A) / 2))
    }
  }

  // ---------- Luminarias del andador y del paseo
  const poste = (x: number, z: number, h: number, giro: number, brazo = 1.2) => {
    const y = alturaEn(x, z); focos.push([x + Math.cos(giro) * brazo, z - Math.sin(giro) * brazo])
    pon('metal', new THREE.CylinderGeometry(0.06, 0.11, h + 0.5, 6).translate(0, h / 2 - 0.25, 0), x, y, z); pon('metal', new THREE.BoxGeometry(brazo, 0.07, 0.07).translate(brazo / 2, h, 0), x, y, z, giro)
    pon('luz', new THREE.BoxGeometry(0.55, 0.09, 0.28).translate(brazo, h - 0.07, 0), x, y, z, giro)
  }
  for (const linea of [ANDADOR, PASEO]) {
    let falta = 6, lado = 1
    for (let i = 1; i < linea.length; i++) {
      const [ax, az] = linea[i - 1], dx = linea[i][0] - ax, dz = linea[i][1] - az, l = Math.hypot(dx, dz)
      for (; falta < l; falta += 24, lado = -lado) poste(ax + (dx * falta - dz * 4.4 * lado) / l, az + (dz * falta + dx * 4.4 * lado) / l, 6, Math.atan2(-dx * -lado, dz * lado))
      falta -= l
    }
  }
  for (const [x, z] of CANCHA) poste(x, z, 8, r() * 6)

  // ---------- Futbol: porterías, gradas techadas, bancas y torres
  const fg = Math.atan2(35, 86), uf: P = [Math.cos(fg), -Math.sin(fg)], vf: P = [Math.sin(fg), Math.cos(fg)], c0: P = [808.1, -624]
  const enF = (m: Mat, geo: THREE.BufferGeometry, u: number, v: number, giro = 0) => { const x = c0[0] + uf[0] * u + vf[0] * v, z = c0[1] + uf[1] * u + vf[1] * v; pon(m, geo, x, alturaEn(x, z), z, fg + giro) }
  for (const s of [-1, 1]) {
    enF('blanco', caja(0.12, 2.44, 0.12, 0, 0, -3.66), s * 42, 0); enF('blanco', caja(0.12, 2.44, 0.12, 0, 0, 3.66), s * 42, 0); enF('blanco', caja(0.12, 0.12, 7.44, 0, 2.38, 0), s * 42, 0)
    for (const w of [-3.66, 3.66]) enF('blanco', caja(1.6, 0.06, 0.06, s * 0.8, 0.05, w), s * 42, 0)
    for (const u of [-30, 30]) { enF('metal', new THREE.CylinderGeometry(0.12, 0.22, 14, 8).translate(0, 7, 0), u, s * 33.5); enF('luz', caja(2, 0.7, 0.25, 0, 13.4, 0), u, s * 33.5) }
    // gradas al sureste
    for (let k = 0; k < 5; k++) enF('concreto', caja(21, 0.4 * (k + 1), 0.8, 0, 0, k * 0.8), s * 11.5, 35)
    enF('oscuro', caja(22, 0.14, 5.4, 0, 4.6, 1.8), s * 11.5, 35); for (let k = 0; k < 5; k++) enF('metal', caja(0.12, 4.6, 0.12, -10.5 + k * 5.25, 0, 4.2), s * 11.5, 35)
    // techos blancos de las bancas
    enF('blanco', caja(6, 0.12, 2.6, 0, 2.3, 0), -8 + s * 8.5, -32.5); for (const a of [-2.8, 2.8]) enF('metal', caja(0.08, 2.3, 0.08, a, 0, -1.1), -8 + s * 8.5, -32.5); enF('azul', caja(5.2, 0.45, 0.45, 0, 0, -0.6), -8 + s * 8.5, -32.5)
  }

  // ---------- Beisbol: malla detrás de home y banca
  for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 - 0.75 + (k / 8) * 1.5, x = HOME[0] + Math.cos(a) * 8, z = HOME[1] + Math.sin(a) * 8; pon('metal', caja(0.09, 4.5, 0.09), x, alturaEn(x, z), z) }
  for (const h of [1.5, 3, 4.45]) for (let k = 0; k < 8; k++) { const a = -Math.PI / 2 - 0.75 + ((k + 0.5) / 8) * 1.5, x = HOME[0] + Math.cos(a) * 8, z = HOME[1] + Math.sin(a) * 8; pon('metal', caja(1.52, 0.05, 0.05), x, alturaEn(x, z) + h, z, -a - Math.PI / 2) }
  { const y = alturaEn(775, -714); pon('blanco', caja(6, 0.14, 2.6, 0, 2.3, 0), 775, y, -714, 0.64); pon('oscuro', caja(6, 2.3, 0.15, 0, 0, -1.2), 775, y, -714, 0.64) }

  // ---------- Cancha pequeña: tableros
  { const [a, b, c, d] = CANCHA, t = (p: P, q: P, k: number): P => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k], giro = Math.atan2(-(b[1] - a[1]), b[0] - a[0])
    for (const k of [0.27, 0.73]) for (const [p, s] of [[t(t(a, d, k), t(b, c, k), 0.07), 1], [t(t(a, d, k), t(b, c, k), 0.93), -1]] as [P, number][]) {
      const y = alturaEn(...p); pon('metal', caja(0.14, 3.6, 0.14), p[0], y, p[1]); pon('metal', caja(1.1, 0.1, 0.1, s * 0.5, 3.3, 0), p[0], y, p[1], giro); pon('blanco', caja(0.06, 1.05, 1.8, s * 1.05, 2.8, 0), p[0], y, p[1], giro)
      pon('rojo', new THREE.TorusGeometry(0.23, 0.025, 6, 14).rotateX(Math.PI / 2).translate(s * 1.32, 3.05, 0), p[0], y, p[1], giro)
    } }

  // ---------- Área de juegos: techitos y juegos de colores (en las fotos casi no se distinguen; son ilustrativos)
  SOMBRAS.forEach(([x, z], i) => {
    const y = alturaEn(x, z), gi = 0.7
    pon('blanco', caja(4.6, 0.12, 4.6, 0, 2.7, 0), x, y, z, gi); for (const a of [-2, 2]) for (const b of [-2, 2]) pon('metal', caja(0.1, 2.7, 0.1, a, 0, b), x, y, z, gi)
    pon('concreto', caja(1.8, 0.72, 0.8), x, y, z, gi)
    if (i && i < 4) { // resbaladilla y torre
      const jx = x + 4.5, jz = z - 5, jy = alturaEn(jx, jz)
      pon('rojo', caja(1.4, 0.1, 1.4, 0, 1.4, 0), jx, jy, jz, gi); for (const a of [-0.65, 0.65]) for (const b of [-0.65, 0.65]) pon('azul', caja(0.1, 2.6, 0.1, a, 0, b), jx, jy, jz, gi)
      pon('rojo', new THREE.ConeGeometry(1.25, 0.8, 4).rotateY(Math.PI / 4).translate(0, 3, 0), jx, jy, jz, gi); pon('naranja', new THREE.BoxGeometry(2.7, 0.07, 0.6).rotateZ(-0.55).translate(1.8, 0.72, 0), jx, jy, jz, gi)
    }
  })

  const M = (color: number, roughness = 0.85, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra })
  const luz = M(0xf4f4ee, 0.4, { emissive: 0xfff0cf, emissiveIntensity: 0 })
  const mats: Record<Mat, THREE.Material> = {
    concreto: M(0xbdb9b0), piedra: M(0xffffff, 0.95, { map: piedra() }), viga: M(0xd9641e, 0.55), naranja: M(0xe8820f, 0.5), hoja: M(0x5d8a3a), lona: M(0xf5f4ef, 0.7, { side: THREE.DoubleSide }),
    metal: M(0x4b4f55, 0.5, { metalness: 0.4 }), blanco: M(0xf0f0ec, 0.6), rojo: M(0xb8322a, 0.6), azul: M(0x2a6fa8, 0.6), luz, mata: M(0x6f8f3a, 1), oscuro: M(0x3d4145, 0.7),
  }
  for (const [k, gs] of Object.entries(partes) as [Mat, THREE.BufferGeometry[]][]) {
    const o = new THREE.Mesh(mergeGeometries(gs)!, mats[k]); o.castShadow = k !== 'luz'; o.receiveShadow = true; g.add(o)
  }
  // charcos de luz de las luminarias sobre andador, canchas y plazas
  const c = document.createElement('canvas'); c.width = 870; c.height = 480; const k = c.getContext('2d')!; k.fillStyle = '#000'; k.fillRect(0, 0, 870, 480); k.globalCompositeOperation = 'lighter'
  for (const [x, z, t] of [...focos.map(f => [...f, 13]), ...[-30, 30].flatMap(u => [-1, 1].map(s => [c0[0] + uf[0] * u + vf[0] * s * 20, c0[1] + uf[1] * u + vf[1] * s * 20, 32]))]) {
    const a = (x - ZONA[0]) * 2, b = (z - ZONA[1]) * 2, q = k.createRadialGradient(a, b, 0, a, b, t * 2); q.addColorStop(0, 'rgba(255,226,180,.8)'); q.addColorStop(0.4, 'rgba(255,214,160,.28)'); q.addColorStop(1, 'rgba(0,0,0,0)')
    k.fillStyle = q; k.fillRect(0, 0, 870, 480)
  }
  suelo.material.emissiveMap = new THREE.CanvasTexture(c); suelo.material.emissiveMap.colorSpace = THREE.SRGBColorSpace; suelo.material.emissive.set(0xffffff); suelo.material.emissiveIntensity = 0
  return { grupo: g, iluminar: (n: number) => { luz.emissiveIntensity = n * 3; suelo.material.emissiveIntensity = n * 0.35 } }
}

/** Letras blancas del muro, con canto oscuro para que se despeguen de la piedra. */
function rotulo(x: number, y: number, z: number) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 160; const k = c.getContext('2d')!
  k.font = '700 128px "DIN Condensed", "Arial Narrow", Arial, sans-serif'; k.textBaseline = 'middle'; k.textAlign = 'center'; k.letterSpacing = '14px'
  k.fillStyle = 'rgba(20,20,22,.75)'; k.fillText('ECOPARQUE   EL   PILÓN', 1030, 92, 1980); k.fillStyle = '#f7f6f2'; k.fillText('ECOPARQUE   EL   PILÓN', 1024, 84, 1980)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  const m = new THREE.Mesh(new THREE.PlaneGeometry(17.5, 1.37), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }))
  m.rotation.y = ENT.giro; m.position.set(x, y + 1.25, z).add(new THREE.Vector3(0.6, 0, 0.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), ENT.giro)); return m
}

/** Piedra de río acomodada, 2.2 m por lado. */
function piedra() {
  const L = 512, c = document.createElement('canvas'); c.width = c.height = L; const k = c.getContext('2d')!, r = mulberry(5)
  k.fillStyle = '#34302c'; k.fillRect(0, 0, L, L)
  for (let i = 0; i < 1500; i++) {
    const x = r() * L, y = r() * L, a = 8 + r() * 9, b = a * (0.6 + r() * 0.3), g = r(), l = 40 + r() * 28; k.fillStyle = `hsl(${25 + r() * 25}, ${4 + r() * 12}%, ${l}%)`; k.strokeStyle = 'rgba(25,22,20,.7)'; k.lineWidth = 2
    for (const dx of [0, -L, L]) for (const dy of [0, -L, L]) { k.beginPath(); k.ellipse(x + dx, y + dy, a, b, g * 3, 0, 7); k.fill(); k.stroke() }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t
}

/** Suelo del parque: el trazo se pinta en un lienzo y se tiende sobre los mismos triángulos del terreno. */
function piso(meta: Meta, alturaEn: AlturaEn) {
  const [X0, Z0, X1, Z1] = ZONA, E = lowPower ? 4.7 : 9.4
  const c = document.createElement('canvas'); c.width = Math.round((X1 - X0) * E); c.height = Math.round((Z1 - Z0) * E)
  const k = c.getContext('2d')!, r = mulberry(9); k.scale(E, E); k.translate(-X0, -Z0); k.lineJoin = k.lineCap = 'round'
  const pol = (p: P[]) => { k.beginPath(); p.forEach(([x, z], i) => (i ? k.lineTo(x, z) : k.moveTo(x, z))); k.closePath() }
  /** Curva suave que pasa cerca de los puntos. */
  const curva = (p: P[], cerrada = false) => {
    const v = new THREE.CatmullRomCurve3(p.map(([x, z]) => new THREE.Vector3(x, 0, z)), cerrada).getPoints(p.length * 8); k.beginPath(); v.forEach((q, i) => (i ? k.lineTo(q.x, q.z) : k.moveTo(q.x, q.z)))
  }
  const llena = (color: string) => { k.fillStyle = color; k.fill() }, traza = (color: string, w: number, guion: number[] = []) => { k.strokeStyle = color; k.lineWidth = w; k.setLineDash(guion); k.stroke(); k.setLineDash([]) }
  const manchas = (n: number, colores: string[], t0: number, t1: number, caja: number[]) => { k.save(); k.clip(); for (let i = 0; i < n; i++) { k.fillStyle = colores[(r() * colores.length) | 0]; k.beginPath(); k.ellipse(caja[0] + r() * caja[2], caja[1] + r() * caja[3], t0 + r() * t1, (t0 + r() * t1) * 0.6, r() * 3, 0, 7); k.fill() } k.restore() }
  const losas = (p: P[], paso: number, giro: number) => { k.save(); pol(p); k.clip(); k.translate(p[0][0], p[0][1]); k.rotate(giro); k.beginPath(); for (let a = -160; a <= 160; a += paso) { k.moveTo(a, -160); k.lineTo(a, 160); k.moveTo(-160, a); k.lineTo(160, a) } traza('rgba(90,88,84,.35)', 0.09); k.restore() }

  // explanada de grava
  k.save(); k.filter = 'blur(6px)'; curva(LOTE, true); llena('#77757a'); k.restore(); curva(LOTE, true); manchas(2600, ['rgba(96,94,100,.10)', 'rgba(140,136,132,.10)', 'rgba(110,112,90,.07)'], 0.3, 2.6, [835, -805, 175, 110])
  // beisbol
  curva(JARDIN, true); llena('#949655'); manchas(1500, ['rgba(120,128,62,.3)', 'rgba(160,140,95,.28)', 'rgba(104,110,54,.25)'], 0.3, 1.8, [738, -720, 104, 64])
  k.save(); k.beginPath(); k.arc(HOME[0] + 2, HOME[1] + 9, 21, 0, 7); llena('#b08463'); manchas(160, ['rgba(196,152,118,.3)', 'rgba(150,108,78,.25)'], 0.6, 3, [760, -728, 50, 48]); k.restore()
  k.beginPath(); k.moveTo(HOME[0] - 42, HOME[1] + 29); k.lineTo(...HOME); k.lineTo(HOME[0] + 53, HOME[1] + 36); traza('rgba(240,236,226,.75)', 0.16)
  for (const [u, w] of [[0, 0], [16, 0], [16, 16], [0, 16]]) { const bx = HOME[0] - 0.823 * u + 0.827 * w, bz = HOME[1] + 0.568 * u + 0.562 * w; k.fillStyle = '#f4f1ea'; k.fillRect(bx - 0.3, bz - 0.3, 0.6, 0.6) }
  // futbol: pasto sintético con franjas y rayado
  pol(FUTBOL); llena('#2f6b45'); k.save(); k.clip(); k.translate(808.1, -624); k.rotate(-Math.atan2(35, 86))
  for (let a = -48; a < 48; a += 12) { k.fillStyle = 'rgba(255,255,255,.045)'; k.fillRect(a, -40, 6, 80) }
  const W = 42, H = 27.5; k.strokeStyle = 'rgba(245,247,244,.9)'; k.lineWidth = 0.16; k.strokeRect(-W, -H, 2 * W, 2 * H); k.beginPath(); k.moveTo(0, -H); k.lineTo(0, H); k.moveTo(8, 0); k.arc(0, 0, 8, 0, 7); k.stroke()
  for (const s of [-1, 1]) { k.strokeRect(s < 0 ? -W : W - 14, -17, 14, 34); k.strokeRect(s < 0 ? -W : W - 5, -8, 5, 16) } k.restore()
  // cancha pequeña roja y verde, partida en dos
  { const [a, b, , d] = CANCHA, w = Math.hypot(b[0] - a[0], b[1] - a[1]), h = Math.hypot(d[0] - a[0], d[1] - a[1]); pol(CANCHA); llena('#a8483f'); k.save(); k.translate(...a); k.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]))
    for (const o of [0.06, 0.53]) { k.fillStyle = '#2f9a6c'; k.fillRect(2.2, h * o, w - 4.4, h * 0.41); k.strokeStyle = '#f2f2ee'; k.lineWidth = 0.1; k.strokeRect(2.8, h * o + 0.5, w - 5.6, h * 0.41 - 1); k.beginPath(); k.moveTo(w / 2, h * o + 0.5); k.lineTo(w / 2, h * (o + 0.41) - 0.5); k.moveTo(w / 2 + 1.8, h * (o + 0.205)); k.arc(w / 2, h * (o + 0.205), 1.8, 0, 7); k.stroke()
      for (const x of [2.8, w - 7.4]) { k.fillStyle = '#a8483f'; k.fillRect(x, h * (o + 0.205) - 1.8, 4.6, 3.6); k.strokeRect(x, h * (o + 0.205) - 1.8, 4.6, 3.6) } }
    k.restore() }
  // plazas de concreto y paseos
  for (const l of [[[873, -688], [879, -683], [886, -680]], [[886, -677], [894, -675]], [[784, -741], [786, -725], [784, -718]]] as P[][]) { curva(l); traza('#c4beb2', 1.7) }
  for (const p of [PLAZA, ENTRADA]) { pol(p); traza('#a9a59c', 0.5); llena('#bab7af'); manchas(900, ['rgba(160,157,150,.12)', 'rgba(206,203,196,.12)'], 0.3, 2, p === PLAZA ? [840, -706, 36, 32] : [625, -745, 110, 70]); losas(p, 3.2, p === PLAZA ? -0.7 : 0.85) }
  curva(PASEO); traza('#a9a59c', 7.4); traza('#b3b0a8', 6.8)
  k.fillStyle = '#a5503f'; k.save(); k.translate(700, -706); k.fillRect(0, 0, 29, 1.3); k.restore()
  { const co = Math.cos(ENT.giro), si = Math.sin(ENT.giro); for (const [x, z, a, f] of [[-6, 5, 9.4, 3.2], [3, 6.5, 9.4, 3.4], [13, 4, 8.4, 3.4], [15, -7, 8.4, 3.4], [-3, 11, 8.4, 3]]) { k.save(); k.translate(ENT.x + x * co + z * si, ENT.z - x * si + z * co); k.rotate(-ENT.giro); k.fillStyle = '#8f8c85'; k.fillRect(-a / 2 - 0.15, -f / 2 - 0.15, a + 0.3, f + 0.3); k.fillStyle = '#6c7d3c'; k.fillRect(-a / 2, -f / 2, a, f); k.restore() } }
  k.save(); k.translate(CARPA.x, CARPA.z); k.rotate(-CARPA.giro); k.fillStyle = '#b1aea6'; k.fillRect(-24.5, -14, 49, 28); k.restore()
  // andador: guarnición blanca, asfalto y raya de carril
  curva(ANDADOR); traza('#e6e3db', 6.6); traza('#7b7b83', 6); traza('rgba(235,235,230,.6)', 0.14, [2.2, 2.2])

  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16
  const { celda } = meta.terreno, [mx, mz] = meta.extension, i0 = Math.floor((X0 - mx) / celda), i1 = Math.ceil((X1 - mx) / celda), j0 = Math.floor((Z0 - mz) / celda), j1 = Math.ceil((Z1 - mz) / celda)
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], n = i1 - i0 + 1
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const x = mx + i * celda, z = mz + j * celda; pos.push(x, alturaEn(x, z) + 0.09, z); uv.push((x - X0) / (X1 - X0), 1 - (z - Z0) / (Z1 - Z0))
    if (i < i1 && j < j1) { const a = (j - j0) * n + i - i0; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1) }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals()
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
  m.receiveShadow = true; m.renderOrder = 1; return m
}
