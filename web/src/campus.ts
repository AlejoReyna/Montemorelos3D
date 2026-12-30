import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { lowPower, mulberry, type AlturaEn, type Meta } from './comun'
import type { Datos } from './edificios'
import { tender } from './tender'

/**
 * Campus de la Universidad de Montemorelos. Plantas y nombres: OpenStreetMap. Colores, vanos, pórticos y monumento: cuadros del
 * recorrido virtual de la universidad que grabó Alexis Reyna (referencia, no incluidos en el repositorio). La altura de cada
 * edificio sale del número de pisos que se ve; cuál huella es cada dormitorio se dedujo de lo que se ve alrededor.
 */
type P = [number, number]
type Muro = { largo: number; mira: P; i: number; caja: (m: Mat, x: number, w: number, y: number, h: number, sale: number, color?: number) => void; ventana: (x: number, y: number, w: number, h: number, marco?: number) => void }
type Mat = 'pintura' | 'vidrio' | 'lamina'
type Edificio = { nombre: string; en: P; alto: number; muro: number; techo?: number; paneles?: boolean; vestir: (e: Muro) => void }

/** Reparte tramos de ancho parecido a `ancho` y llama con el centro de cada uno. */
const tramos = (l: number, ancho: number, f: (x: number, k: number, paso: number) => void) => { const n = Math.max(1, Math.round(l / ancho)), p = l / n; for (let k = 0; k < n; k++) f((k + 0.5) * p, k, p) }
const franjas = (color: number, pisos: number, h: number) => (e: Muro) => tramos(e.largo, 4.6, (x, k, p) => {
  e.caja('pintura', x - p / 2, p * 0.3, 0, h, 0.12, color); if (k === Math.round(e.largo / 4.6) - 1) e.caja('pintura', e.largo, p * 0.16, 0, h, 0.12, color)
  for (let q = 0; q < pisos; q++) if (e.largo > 7 || k % 2) e.ventana(x, q * 3.3 + 1.05, 1.35, 1.5)
})
const AZUL = 0x4f86b8, ROSA = 0xd8485c, CREMA = 0xf0ece0

const EDIFICIOS: Edificio[] = [
  { nombre: 'Rectoría', en: [-1485.5, -453.3], alto: 8.4, muro: 0xf1ede2, paneles: true, vestir: e => {
    if (e.largo < 5) return
    e.caja('pintura', e.largo / 2, e.largo + 1.6, 6.9, 1.5, 0.9, 0xf4f1e8); e.caja('pintura', e.largo / 2, e.largo + 1.4, 6.8, 0.1, 0.85, 0xd99a3e)
    const balcon = e.largo > 18 || e.mira[0] > 0.6
    if (balcon) { e.caja('pintura', e.largo / 2, e.largo, 3.35, 0.7, 1.1, 0xf4f1e8); for (const y of [4.45, 4.75, 5.05]) e.caja('lamina', e.largo / 2, e.largo, y, 0.05, 1.08, 0xc9ccd0); tramos(e.largo, 2, x => e.caja('lamina', x, 0.06, 4.05, 1.05, 1.1, 0xc9ccd0)) }
    tramos(e.largo, 6, x => { for (const d of [-1.5, -0.5, 0.5, 1.5]) for (const y of [0.45, 4.15]) e.ventana(x + d, y, 0.5, 2.3, 0x3f4a55) })
  } },
  { nombre: 'Facultad de Teología', en: [-1474.1, -377.1], alto: 10.2, muro: 0xf0ede6, techo: 0xd6d4ce, vestir: e => {
    tramos(e.largo, 3.9, (x, _k, p) => { e.caja('pintura', x - p / 2, 1.25, 0, 10.35, 0.35, 0x6e2f2b); for (const y of [0.8, 4.0, 7.2]) e.ventana(x + 0.05, y, 1.9, 1.75) }); e.caja('pintura', e.largo, 0.8, 0, 10.35, 0.35, 0x6e2f2b)
    if (e.mira[0] < -0.6) { const c = e.largo / 2; e.caja('vidrio', c, 4.6, 0.1, 2.9, 0.5); e.caja('pintura', c, 6, 3.0, 0.45, 2.2, 0xf4f1e8); for (const d of [-2.8, 2.8]) e.caja('pintura', c + d, 0.35, 0, 3, 2.1, 0xf4f1e8); for (let k = 0; k < 3; k++) e.caja('pintura', c, 8 - k, 0, 0.14 * (k + 1), 3.4 - k * 0.5, 0xb9826f) }
  } },
  { nombre: 'Biblioteca', en: [-1508.7, -527.1], alto: 7.4, muro: 0xd9907a, techo: 0xdcd8d0, vestir: e => {
    e.caja('pintura', e.largo / 2, e.largo + 0.3, 6.9, 0.55, 0.15, 0xc97c66)
    if (e.mira[0] > 0.45 && e.mira[1] > 0.3 && e.largo > 20) { e.caja('pintura', e.largo / 2, e.largo, 0, 6.9, 0.08, 0xd4593a); return }
    if (e.largo > 14) tramos(e.largo, 5.5, x => e.ventana(x, 1.2, 1.5, 1.6, 0xb8705c))
  } },
  { nombre: 'Facultad de Ciencias de la Salud', en: [-1425.6, -511.1], alto: 8.6, muro: 0x7e2f31, techo: 0xdedbd4, paneles: true, vestir: e => {
    if (e.largo < 5) return
    e.caja('pintura', e.largo / 2, e.largo + 0.2, 8.2, 0.5, 0.12, 0x6c2629)
    const frente = e.mira[0] < -0.6 && e.largo > 15 && e.largo < 18.5
    tramos(e.largo, 5.4, x => { for (const y of [1.1, 4.8]) if (!frente || y > 2 && Math.abs(x - e.largo / 2) > 2 || Math.abs(x - e.largo / 2) > 5) e.ventana(x, y, 1.5, 1.4) })
    if (frente) { const c = e.largo / 2; e.caja('vidrio', c, 3.6, 0.1, 3.2, 0.14); e.caja('pintura', c, 4.8, 3.3, 0.35, 1.5, 0xe9e6df); for (const d of [-2, 2]) e.caja('pintura', c + d, 0.2, 0, 3.3, 0.3, 0xe9e6df); e.ventana(c, 4.8, 1.7, 1.5) }
  } },
  { nombre: 'Comedor universitario', en: [-1636.2, -508.5], alto: 5.8, muro: 0xefeedb, techo: 0xd8d5cd, vestir: e => {
    if (e.mira[0] > 0.6 && e.largo > 20) {
      const c = e.largo / 2, w = e.largo * 0.78
      e.caja('vidrio', c, w, 0.1, 2.9, 0.1); e.caja('pintura', c, w + 1.5, 3.35, 0.55, 3.2, 0x8a5a35); e.caja('pintura', c, w + 1.7, 3.9, 0.12, 3.3, 0xe3bf3e)
      tramos(w, 4.6, (x, _k, p) => { e.caja('pintura', c - w / 2 + x - p / 2, 0.4, 0, 3.4, 0.35, 0xe3bf3e) }); e.caja('pintura', c + w / 2, 0.4, 0, 3.4, 0.35, 0xe3bf3e)
    } else if (e.largo > 7) tramos(e.largo, 5, x => e.ventana(x, 1.1, 1.7, 1.4))
  } },
  { nombre: 'Dormitorio de varones', en: [-1630.6, -567.9], alto: 10.4, muro: 0xf1f1ee, vestir: franjas(AZUL, 3, 10.5) },
  { nombre: 'Dormitorio de varones', en: [-1599.4, -559.2], alto: 10.4, muro: 0xf1f1ee, vestir: franjas(AZUL, 3, 10.5) },
  { nombre: 'Dormitorio de señoritas', en: [-1667.9, -449.3], alto: 10.4, muro: 0xf1f0ec, vestir: franjas(ROSA, 3, 10.5) },
  { nombre: 'Dormitorio de señoritas', en: [-1636.8, -440], alto: 10.4, muro: 0xf1f0ec, vestir: franjas(ROSA, 3, 10.5) },
]
const FUENTE_ORO: P = [-1531.3, -468.5], ENTRADA: P = [-1427.2, -386], ZONA = [-1700, -725, -1385, -355]
const PISTA: P[] = [[-1519, -707.2], [-1546.9, -612], [-1535.5, -594], [-1500.4, -584.1], [-1483.7, -588.6], [-1455.1, -693.7], [-1469.6, -706.2], [-1496.6, -712.1]]
const BEIS: P[] = [[-1418.1, -552.4], [-1393, -621], [-1419.7, -624.7], [-1447.7, -618.6], [-1472.1, -601.5], [-1485.4, -575.7]]
const TENIS: P[][] = [[[-1411, -701.3], [-1401.2, -682.3], [-1392, -686.6], [-1402.3, -705.6]], [[-1413.7, -674.5], [-1404.2, -679.1], [-1415.6, -699.7], [-1424.2, -694.9]]]
const JARDINES: P[] = [[-1680, -474], [-1652, -575], [-1600, -590], [-1470, -553], [-1410, -532], [-1428, -440], [-1448, -385], [-1500, -382], [-1600, -415], [-1640, -432]]
const EXPLANADA: P[] = [[-1606.5, -519], [-1580, -510.5], [-1589, -481], [-1616, -490]]

const dentro = (p: P[], x: number, z: number) => {
  let d = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d
  return d
}
export const campusSinArboles = (x: number, z: number) => x > ZONA[0] && x < -1380 && z > ZONA[1] && z < -360 &&
  ([PISTA, BEIS, EXPLANADA, ...TENIS].some(p => dentro(p, x, z)) || Math.hypot(x - FUENTE_ORO[0], z - FUENTE_ORO[1]) < 10 || Math.hypot(x - ENTRADA[0], z - ENTRADA[1]) < 13)

export function campus(meta: Meta, ed: Datos, alturaEn: AlturaEn, ocultos: Set<number>) {
  const grupo = new THREE.Group(); grupo.name = 'Universidad de Montemorelos'
  const M = (roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness, ...extra })
  const vidrio = M(0.2, { emissive: 0xffc070, emissiveIntensity: 0 }), mats: Record<Mat, THREE.Material> = { pintura: M(0.9), vidrio, lamina: M(0.45, { metalness: 0.4, side: THREE.DoubleSide }) }
  const color = new THREE.Color()
  let rotulo: ReturnType<typeof rotuloEntrada> | null = null
  const nuevo = (nombre: string) => {
    const partes: Partial<Record<Mat, THREE.BufferGeometry[]>> = {}
    const pon = (m: Mat, geo: THREE.BufferGeometry, hex: number) => {
      const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new Float32Array(n * 3); color.set(hex)
      for (let i = 0; i < n; i++) color.toArray(c, i * 3)
      g.setAttribute('color', new THREE.BufferAttribute(c, 3)); (partes[m] ??= []).push(g)
    }
    const cerrar = () => { const g = new THREE.Group(); g.name = nombre; for (const [k, gs] of Object.entries(partes) as [Mat, THREE.BufferGeometry[]][]) { const o = new THREE.Mesh(mergeGeometries(gs)!, mats[k]); o.castShadow = o.receiveShadow = true; g.add(o) } grupo.add(g) }
    return { pon, cerrar }
  }

  for (let i = 0; i < ed.n; i++) if (Math.hypot(ed.centros[i * 2] + 1416.1, ed.centros[i * 2 + 1] + 389.5) < 3) { ocultos.add(i); ed.cajas.set([0, 0, -9, -9], i * 4) } // huella que es el extremo del marco de entrada
  for (const q of EDIFICIOS) {
    let b = -1, bd = 6
    for (let i = 0; i < ed.n; i++) { const d = Math.hypot(ed.centros[i * 2] - q.en[0], ed.centros[i * 2 + 1] - q.en[1]); if (d < bd) { bd = d; b = i } }
    if (b < 0) continue
    ocultos.add(b)
    let pts: P[] = Array.from({ length: ed.conteo[b] }, (_, k) => { const i = (ed.inicio[b] + k) * 2; return [ed.xy[i] / 4, ed.xy[i + 1] / 4] as P })
    if (Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.3) pts.pop()
    if (pts.reduce((s, p, i) => { const r = pts[(i + 1) % pts.length]; return s + p[0] * r[1] - r[0] * p[1] }, 0) > 0) pts = pts.reverse()
    const y0 = ed.bases[b], { pon, cerrar } = nuevo(q.nombre), H = q.alto
    const forma = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)))
    pon('pintura', new THREE.ExtrudeGeometry(forma, { depth: H + 1.5, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y0 - 2, 0), q.muro) // azotea a 50 cm bajo el pretil
    pon('pintura', new THREE.ShapeGeometry(forma).rotateX(-Math.PI / 2).translate(0, y0 + H - 0.46, 0), q.techo ?? 0xd9d7d0)
    pts.forEach((a, i) => {
      const c = pts[(i + 1) % pts.length], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz); if (l < 0.6) return
      const mira: P = [-dz / l, dx / l], giro = Math.atan2(mira[0], mira[1]), sentido = Math.cos(giro) * dx - Math.sin(giro) * dz > 0 ? 1 : -1
      const caja = (m: Mat, x: number, w: number, y: number, h: number, sale: number, hex = q.muro, entra = 0.2) =>
        pon(m, new THREE.BoxGeometry(w, h, sale + entra).translate(sentido * (x - l / 2), y + h / 2, (sale - entra) / 2).rotateY(giro).translate((a[0] + c[0]) / 2, y0, (a[1] + c[1]) / 2), hex)
      caja('pintura', l / 2, l, H - 0.5, 0.5, 0)
      q.vestir({ largo: l, mira, i, caja: (m, x, w, y, h, s, hex) => caja(m, x, w, y, h, s, hex ?? (m === 'vidrio' ? 0x33434f : q.muro)),
        ventana: (x, y, w, h, marco = 0xdfe2e2) => { caja('pintura', x, w + 0.16, y - 0.08, h + 0.16, 0.05, marco, 0.05); caja('vidrio', x, w, y, h, 0.08, 0x3d566a, 0.05); caja('pintura', x, 0.06, y, h, 0.11, marco, 0.05) } })
    })
    if (q.paneles) { // paneles solares en filas, a lo largo del ala más larga
      const i = pts.reduce((m, p, k) => { const r = pts[(k + 1) % pts.length], s = pts[(m + 1) % pts.length]; return Math.hypot(r[0] - p[0], r[1] - p[1]) > Math.hypot(s[0] - pts[m][0], s[1] - pts[m][1]) ? k : m }, 0)
      const a = pts[i], c = pts[(i + 1) % pts.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]), ux = (c[0] - a[0]) / l, uz = (c[1] - a[1]) / l
      for (let s = 4; s < l - 4; s += 2.6) for (const t of [3, 5.4]) { const x = a[0] + ux * s + uz * t, z = a[1] + uz * s - ux * t; if (dentro(pts, x, z)) pon('vidrio', new THREE.BoxGeometry(2.1, 0.06, 1.7).rotateX(0.2).rotateY(Math.atan2(-uz, ux)).translate(x, y0 + H - 0.1, z), 0x1f2f4d) }
    }
    if (q.nombre === 'Rectoría') portico(pon, y0)
    if (q.nombre === 'Biblioteca') portal(pon, y0)
    cerrar()
  }

  // ---------- Entrada principal: marco morado con el arco rebajado, medido por proporción en los cuadros del recorrido
  {
    const { pon, cerrar } = nuevo('Entrada principal de la universidad'), [x, z] = ENTRADA, y = alturaEn(x, z) + 0.12, giro = Math.atan2(0.49, 0.87), co = Math.cos(giro), si = Math.sin(giro)
    const c = (g: THREE.BufferGeometry, hex: number, m: Mat = 'pintura') => pon(m, g.rotateY(giro).translate(x, y, z), hex)
    const cubo = (w: number, h: number, d: number, a: number, b: number, e: number, hex: number, m: Mat = 'pintura') => c(new THREE.BoxGeometry(w, h, d).translate(a, b + h / 2, e), hex, m)
    /** Pieza apoyada en el suelo, que sube y baja con el terreno. */
    const suelo = (a: number, e: number) => alturaEn(x + a * co + e * si, z - a * si + e * co) - y + 0.47
    const MORADO = 0x452a8f, GRIS = 0x55535c, AMARILLO = 0xf2bd12, FONDO = 2.8, V = 5.6, ARR = 3.55, CLAVE = 4.27
    const arco = (k: THREE.Shape, w: number, sube: number) => { k.lineTo(w, -1); k.lineTo(w, ARR + sube); k.quadraticCurveTo(0, 2 * CLAVE - ARR + sube, -w, ARR + sube); k.lineTo(-w, -1) }
    const s = new THREE.Shape(); s.moveTo(-10, -1); s.lineTo(-10, 6.2); s.lineTo(10, 6.2); s.lineTo(10, -1); arco(s, V, 0); s.closePath()
    c(new THREE.ExtrudeGeometry(s, { depth: FONDO, bevelEnabled: false, curveSegments: 24 }).translate(0, 0, -FONDO / 2), MORADO)
    // forro gris del paso: jambas e intradós
    const f = new THREE.Shape(); f.moveTo(V + 0.02, -1); f.lineTo(V + 0.02, ARR + 0.02); f.quadraticCurveTo(0, 2 * CLAVE - ARR + 0.02, -V - 0.02, ARR + 0.02); f.lineTo(-V - 0.02, -1); f.lineTo(-V + 0.05, -1); f.lineTo(-V + 0.05, ARR - 0.05); f.quadraticCurveTo(0, 2 * CLAVE - ARR - 0.05, V - 0.05, ARR - 0.05); f.lineTo(V - 0.05, -1); f.closePath()
    c(new THREE.ExtrudeGeometry(f, { depth: FONDO + 0.02, bevelEnabled: false, curveSegments: 24 }).translate(0, 0, -FONDO / 2 - 0.01), GRIS)
    cubo(20.2, 0.08, FONDO + 0.2, 0, 6.2, 0, 0x5a3fa6)
    for (const l of [-1, 1]) {
      cubo(1.3, 0.12, 0.14, l * (V - 0.75), ARR - 0.12, FONDO / 2 - 0.35, 0xe8e6df); cubo(0.22, 0.2, 0.3, l * 6.75, 3.9, FONDO / 2 + 0.15, 0xf2f1ec, 'vidrio') // lámparas y reflectores
      cubo(0.3, 0.32, FONDO + 0.4, l * (V - 0.14), -0.02, 0, AMARILLO); cubo(0.75, 0.42, 0.55, l * (V - 0.1), -0.02, FONDO / 2 + 0.3, AMARILLO)
      // reja blanca sobre un murete, por delante del muro
      const zr = FONDO / 2 + 0.75, x0 = l * 5.55, n = 26, paso = 0.27
      cubo(n * paso, 0.45, 0.25, x0 + (l * n * paso) / 2, -0.35, zr, 0x8f8d8a)
      for (let k = 0; k <= n; k++) cubo(k % 9 ? 0.035 : 0.09, 1.95, k % 9 ? 0.035 : 0.09, x0 + l * k * paso, 0.05, zr, 0xf3f2f5, 'lamina')
      for (const h of [0.12, 0.4, 0.95, 1.5, 1.97]) cubo(n * paso, 0.05, 0.05, x0 + (l * n * paso) / 2, h, zr, 0xf3f2f5, 'lamina')
      // setos recortados con guarnición amarilla hacia adentro
      for (let k = 0; k < 9; k++) { const e = -4.5 - k * 1.7, a = l * (V + 0.6), g = suelo(a, e); cubo(1.5, 1.0, 1.74, a + l * 0.5, g - 0.2, e, k % 2 ? 0x5f8a34 : 0x6a9539); cubo(0.22, 0.3, 1.72, a - l * 0.4, g - 0.2, e, AMARILLO) }
    }
    // tope y rayas amarillas del pavimento
    cubo(11.2, 0.09, 0.35, 0, suelo(0, FONDO / 2 + 0.4) - 0.06, FONDO / 2 + 0.4, AMARILLO)
    const raya = (a0: number, e0: number, a1: number, e1: number, w: number) => { const l = Math.hypot(a1 - a0, e1 - e0), n = Math.ceil(l / 1.5); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, a = a0 + (a1 - a0) * t, e = e0 + (e1 - e0) * t; c(new THREE.BoxGeometry(w, 0.05, l / n + 0.03).rotateY(Math.atan2(a1 - a0, e1 - e0)).translate(a, suelo(a, e), e), AMARILLO) } }
    raya(-1.5, FONDO / 2 + 0.4, -3.1, 9, 0.24); raya(-1.5, FONDO / 2 + 0.4, 0, -6, 0.24); raya(0, -6, 0, -12, 0.24)
    for (const [a, e, h] of [[-1.8, 1.9, 2.05], [-2.5, 3.4, 1.35]]) { cubo(0.16, h + 0.3, 0.16, a, suelo(a, e) - 0.3, e, AMARILLO); cubo(0.18, 0.05, 0.18, a, suelo(a, e) + h, e, 0xd9a30c) }
    // isleta con caseta de cobro, alto y plumas
    { const e = -13, g = suelo(0, e); cubo(1.2, 0.3, 3, 0, g - 0.1, e, AMARILLO); cubo(0.7, 1.35, 0.8, -0.35, g + 0.15, e, 0xf4f3ef); cubo(0.35, 1.25, 0.4, 0.35, g + 0.15, e + 0.6, 0xc8382c)
      cubo(0.07, 2.1, 0.07, 0.35, g, e + 1.1, 0xd9dcdc, 'lamina'); c(new THREE.CylinderGeometry(0.38, 0.38, 0.05, 8).rotateY(Math.PI / 8).rotateX(Math.PI / 2).translate(0.35, g + 1.95, e + 1.16), 0xc0261f)
      for (const l of [-1, 1]) { for (let k = 0; k < 8; k++) cubo(0.58, 0.1, 0.07, l * (0.75 + k * 0.58), g + 1.0, e, k % 2 ? 0xc8382c : 0xf4f3ef); cubo(0.22, 1.1, 0.22, l * 5.35, g - 0.1, e, l < 0 ? AMARILLO : 0xd9641e) } }
    // jardinera de flores a la derecha
    { const r = mulberry(8); cubo(4.4, 0.75, 1.5, 8.4, -0.3, FONDO / 2 + 2.1, 0x6f6c6a); for (let k = 0; k < 90; k++) c(new THREE.IcosahedronGeometry(0.13 + r() * 0.12, 0).translate(6.4 + r() * 4, 0.5 + r() * 0.55, FONDO / 2 + 1.5 + r() * 1.2), [0x4f7a35, 0x5d8a3a, 0x3f6a30, 0xc8322a, 0xe0792b, 0xd9a02c][(r() * 6) | 0]) }
    cerrar(); rotulo = rotuloEntrada(new THREE.Vector3(x + si * (FONDO / 2 + 0.03), y + 5.08, z + co * (FONDO / 2 + 0.03)), giro); grupo.add(rotulo)
  }

  // ---------- Monumento Ad Missionem: alas de lámina perforada sobre una base redonda
  {
    const { pon, cerrar } = nuevo('Monumento Ad Missionem'), [x, z] = FUENTE_ORO, y = alturaEn(x, z), c = (g: THREE.BufferGeometry, hex: number, m: Mat = 'pintura') => pon(m, g.translate(x, y, z), hex)
    c(new THREE.CylinderGeometry(5.6, 5.6, 0.9, 40).translate(0, 0.1, 0), 0x3f4347); c(new THREE.CylinderGeometry(5, 5, 0.12, 40).translate(0, 0.58, 0), 0x6f8f3e)
    for (let k = 0; k < 6; k++) {
      const g = new THREE.PlaneGeometry(1, 1, 5, 14), p = g.attributes.position
      for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, t = p.getY(i) + 0.5, w = 0.95 * Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.05)), fuera = 0.7 + 3.5 * Math.sin(t * 2.2) * (1 - t * 0.25); p.setXYZ(i, u * w, 0.6 + 4.6 * Math.sin(t * 1.75), fuera - Math.abs(u) * 0.25) }
      g.computeVertexNormals(); c(g.rotateY((k * Math.PI) / 3), 0xb9cbd6, 'lamina')
    }
    for (let k = 0; k < 4; k++) c(new THREE.BoxGeometry(4, 0.55, 0.7).translate(0, 0.15, 9.2).rotateY(0.6 + k * 1.57), 0x4a4d50)
    cerrar()
  }

  // ---------- Explanada del comedor: astas en fila (posición estimada)
  {
    const { pon, cerrar } = nuevo('Explanada del comedor'), telas = [0xb8322a, 0x2a5fa8, 0xe3bf3e, 0x2f7a52]
    for (let k = 0; k < 7; k++) { const x = -1581 - k * 1.35, z = -509 + k * 4.4, y = alturaEn(x, z); pon('lamina', new THREE.CylinderGeometry(0.06, 0.1, 9, 8).translate(x, y + 4.3, z), 0xc4c8cc); pon('lamina', new THREE.BoxGeometry(0.35, 1.7, 0.04).rotateY(k).translate(x + 0.2, y + 7.7, z), telas[k % 4]) }
    cerrar()
  }

  // ---------- Palmas de la biblioteca y faroles
  {
    const { pon, cerrar } = nuevo('Jardines de la universidad'), r = mulberry(41)
    for (const [x, z] of [[-1499, -503], [-1496, -505.5], [-1493.5, -503.5], [-1497, -475], [-1501, -462]]) {
      const y = alturaEn(x, z), h = 9 + r() * 3; pon('pintura', new THREE.CylinderGeometry(0.17, 0.27, h + 1, 8).translate(x, y + h / 2 - 0.5, z), 0xa39a8c)
      for (let k = 0; k < 14; k++) { const g = new THREE.PlaneGeometry(3.2, 0.9, 5, 1).translate(1.6, 0, 0).rotateX(-Math.PI / 2 + r() - 0.5), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - p.getX(i) ** 2 * 0.14); g.computeVertexNormals(); pon('lamina', g.rotateZ(0.65 - r() * 0.7).rotateY(k * 2.4).translate(x, y + h, z), 0x54763a) }
    }
    for (const [x, z] of [[-1541, -478], [-1522, -479], [-1521, -458], [-1541, -458], [-1513, -496], [-1528, -503], [-1607, -545], [-1625, -549], [-1650, -478], [-1629, -470]]) {
      const y = alturaEn(x, z); pon('pintura', new THREE.CylinderGeometry(0.06, 0.09, 3.6, 8).translate(x, y + 1.7, z), 0x1c1e20); pon('pintura', new THREE.CylinderGeometry(0.2, 0.28, 0.7, 6).translate(x, y + 0.25, z), 0x1c1e20); pon('vidrio', new THREE.CylinderGeometry(0.22, 0.13, 0.5, 6).translate(x, y + 3.7, z), 0xe8e4d0)
    }
    cerrar()
  }
  grupo.add(piso(meta, alturaEn))
  return { grupo, iluminar: (n: number) => { vidrio.emissiveIntensity = n * 0.55; if (rotulo) rotulo.material.emissiveIntensity = n * 0.8 } }

  /** Pórtico de Rectoría en el patio, con escalera al segundo piso. */
  function portico(pon: (m: Mat, g: THREE.BufferGeometry, c: number) => void, y: number) {
    const giro = Math.atan2(0.957, 0.289), c = (m: Mat, g: THREE.BufferGeometry, hex: number) => pon(m, g.rotateY(giro).translate(-1486.6, y, -453.4), hex)
    c('pintura', new THREE.BoxGeometry(11, 1.9, 5).translate(0, 7.6, 2.5), 0xf4f1e8); for (const x of [-4.9, -3.4, 3.4, 4.9]) c('pintura', new THREE.BoxGeometry(0.55, 7, 0.55).translate(x, 3.3, 4.6), 0xf4f1e8)
    c('pintura', new THREE.BoxGeometry(6.4, 0.35, 3).translate(0, 3.6, 1.5), 0xf4f1e8); c('vidrio', new THREE.BoxGeometry(3.4, 2.5, 0.2).translate(0, 5.1, 0.2), 0x33434f); c('vidrio', new THREE.BoxGeometry(3.4, 2.6, 0.2).translate(0, 1.4, 0.2), 0x33434f)
    for (const l of [-1, 1]) for (let k = 0; k < 12; k++) { const a = (k / 11) * 1.35; c('pintura', new THREE.BoxGeometry(1.5, 0.16, 0.45).translate(l * (3 + Math.sin(a) * 1.4), 0.3 * (k + 1), 6.4 - k * 0.42), 0xe9e4d8); c('lamina', new THREE.BoxGeometry(0.05, 1, 0.05).translate(l * (3.75 + Math.sin(a) * 1.4), 0.3 * (k + 1) + 0.5, 6.4 - k * 0.42), 0xc9ccd0) }
    for (const x of [-4, 4]) c('pintura', new THREE.BoxGeometry(5, 1, 1.4).translate(x, 0.3, 9.5), 0xb98a66)
    grupo.add(letrero('UNIVERSIDAD DE MONTEMORELOS', 7.4, 0.62, '#8a8780', new THREE.Vector3(-1486.6, y + 7.7, -453.4), giro, 5.04))
  }
  /** Portal de la biblioteca: cuerpo saliente con vidriera al centro y un arco a cada lado. */
  function portal(pon: (m: Mat, g: THREE.BufferGeometry, c: number) => void, y: number) {
    const giro = Math.atan2(-0.3, 0.95), c = (m: Mat, g: THREE.BufferGeometry, hex: number) => pon(m, g.rotateY(giro).translate(-1511.5, y, -516), hex)
    c('pintura', new THREE.BoxGeometry(17, 9, 6).translate(0, 3.7, -1), 0xdc937c); c('pintura', new THREE.BoxGeometry(17.3, 0.5, 6.3).translate(0, 8, -1), 0xc97c66); c('pintura', new THREE.BoxGeometry(5.4, 0.9, 1.6).translate(0, 6.6, 2.6), 0xd98a72)
    c('vidrio', new THREE.BoxGeometry(3.6, 5.9, 0.3).translate(0, 3.1, 2), 0x34505f); for (const x of [-1.8, 0, 1.8]) c('pintura', new THREE.BoxGeometry(0.1, 5.9, 0.1).translate(x, 3.1, 2.18), 0xd9dcdc); for (const h of [2.4, 4.2]) c('pintura', new THREE.BoxGeometry(3.6, 0.1, 0.1).translate(0, h, 2.18), 0xd9dcdc)
    for (const l of [-1, 1]) { const s = new THREE.Shape(); s.moveTo(-2.1, 0); s.lineTo(2.1, 0); s.lineTo(2.1, 1.3); s.absellipse(0, 1.3, 2.1, 1.7, 0, Math.PI, false); s.lineTo(-2.1, 0); c('vidrio', new THREE.ExtrudeGeometry(s, { depth: 0.15, bevelEnabled: false }).translate(l * 5.4, 0.1, 1.95), 0x2a3338) }
    c('pintura', new THREE.BoxGeometry(1.6, 3.6, 0.4).translate(11.5, 1.6, 3.4), 0x4a2a8c); c('pintura', new THREE.BoxGeometry(1.6, 1, 0.42).translate(11.5, 3.9, 3.4), 0xf2f0f6)
  }
}

/** Nombre y emblema (flama sobre un libro abierto) del frente de la entrada, con su sombra sobre el muro. */
function rotuloEntrada(pos: THREE.Vector3, giro: number) {
  const W = 14.6, H = 1.7, E = 140, c = document.createElement('canvas'); c.width = W * E; c.height = H * E; const k = c.getContext('2d')!; k.scale(E, E); k.translate(W / 2, H / 2)
  const dibuja = (tinta: string) => {
    k.fillStyle = tinta; k.font = '400 0.5px "Trebuchet MS", "Segoe UI", Arial, sans-serif'; k.textBaseline = 'middle'
    const texto = (t: string, a: number, b: number) => { const l = [...t], w = l.map(q => k.measureText(q).width), e = (b - a - w.reduce((m, q) => m + q, 0)) / (l.length - 1); let x = a; l.forEach((q, i) => { k.fillText(q, x, 0); x += w[i] + e }) }
    texto('UNIVERSIDAD DE', -7.05, -1.05); texto('MONTEMORELOS', 1.1, 7.05)
    const flama = (d: string) => k.fill(new Path2D(d))
    flama('M-.02 -.8 C.12 -.5 -.12 -.3 -.16 -.08 C-.19 .1 -.1 .24 .02 .33 C-.26 .28 -.42 .08 -.36 -.14 C-.3 -.38 -.02 -.5 -.02 -.8 Z')
    flama('M.12 -.55 C.24 -.34 .08 -.2 .02 -.02 C-.03 .12 0 .24 .06 .32 C-.1 .22 -.15 .06 -.1 -.08 C-.04 -.24 .13 -.34 .12 -.55 Z')
    flama('M.33 -.28 C.42 -.02 .3 .2 .1 .3 C.06 .16 .1 .06 .18 -.03 C.26 -.11 .32 -.18 .33 -.28 Z')
    flama('M0 .52 C-.2 .36 -.45 .33 -.66 .36 L-.8 .6 C-.5 .53 -.22 .55 0 .66 C.22 .55 .5 .53 .8 .6 L.66 .36 C.45 .33 .2 .36 0 .52 Z')
  }
  k.save(); k.translate(-0.05, 0.07); dibuja('rgba(24,12,60,.6)'); k.restore(); dibuja('#d6dbe8')
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 })); m.rotation.y = giro; m.position.copy(pos); return m
}

function letrero(texto: string, w: number, h: number, tinta: string, pos: THREE.Vector3, giro: number, sale: number) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round((1024 * h) / w); const k = c.getContext('2d')!
  k.fillStyle = tinta; k.font = `500 ${c.height * 0.72}px "Trebuchet MS", Arial, sans-serif`; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(texto, 512, c.height / 2, 1010)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }))
  m.rotation.y = giro; m.position.copy(pos).add(new THREE.Vector3(Math.sin(giro) * sale, 0, Math.cos(giro) * sale)); return m
}

/** Pista, canchas y explanada. El trazo es de OpenStreetMap; los colores de las canchas son ilustrativos. */
function piso(meta: Meta, alturaEn: AlturaEn) {
  const E = lowPower ? 3.2 : 6.4, [X0, Z0, X1, Z1] = ZONA, c = document.createElement('canvas'); c.width = Math.round((X1 - X0) * E); c.height = Math.round((Z1 - Z0) * E)
  const k = c.getContext('2d')!, r = mulberry(12); k.scale(E, E); k.translate(-X0, -Z0); k.lineJoin = 'round'
  const pol = (p: P[]) => { k.beginPath(); p.forEach(([x, z], i) => (i ? k.lineTo(x, z) : k.moveTo(x, z))); k.closePath() }
  const curva = (p: P[]) => { k.beginPath(); new THREE.CatmullRomCurve3(p.map(([x, z]) => new THREE.Vector3(x, 0, z)), true).getPoints(100).forEach((q, i) => (i ? k.lineTo(q.x, q.z) : k.moveTo(q.x, q.z))); k.closePath() }
  const llena = (f: string) => { k.fillStyle = f; k.fill() }, traza = (f: string, w: number) => { k.strokeStyle = f; k.lineWidth = w; k.stroke() }
  // jardines regados: en el recorrido todo el centro del campus es pasto verde
  k.save(); k.filter = `blur(${Math.round(E * 2.5)}px)`; pol(JARDINES); llena('rgba(108,142,62,.86)'); k.restore()
  for (let i = 0; i < 9000; i++) { const x = -1690 + r() * 280, z = -590 + r() * 215; if (!dentro(JARDINES, x, z)) continue; k.fillStyle = r() < 0.5 ? 'rgba(74,108,40,.13)' : 'rgba(158,176,92,.13)'; k.beginPath(); k.ellipse(x, z, 0.4 + r() * 1.8, 0.3 + r(), r() * 3, 0, 7); k.fill() }
  // pista de tierra alrededor de la cancha
  curva(PISTA); llena('#7d9149'); traza('#a98a66', 6); traza('rgba(240,236,226,.5)', 0.12)
  k.save(); k.translate(-1501, -648); k.rotate(Math.atan2(95.2, -27.9) - Math.PI / 2); k.fillStyle = '#6f9045'; k.fillRect(-28, -44, 56, 88); k.strokeStyle = 'rgba(245,247,244,.85)'; k.lineWidth = 0.16; k.strokeRect(-26, -42, 52, 84)
  k.beginPath(); k.moveTo(-26, 0); k.lineTo(26, 0); k.moveTo(8, 0); k.arc(0, 0, 8, 0, 7); k.stroke(); for (const s of [-1, 1]) { k.strokeRect(-16, s < 0 ? -42 : 28, 32, 14); k.strokeRect(-8, s < 0 ? -42 : 37, 16, 5) } k.restore()
  // beisbol: el home queda en la esquina sureste del trazo
  curva(BEIS); llena('#8b9a50'); k.save(); k.clip(); k.beginPath(); k.arc(-1424, -561, 24, 0, 7); llena('#b08a63'); k.beginPath(); k.moveTo(-1475, -577); k.lineTo(-1422, -557); k.lineTo(-1398, -618); traza('rgba(245,240,228,.8)', 0.16); k.restore()
  for (const t of TENIS) { pol(t); llena('#3f7d62'); traza('#5b8f78', 0.6); const m = (i: number, j: number, f: number): P => [t[i][0] + (t[j][0] - t[i][0]) * f, t[i][1] + (t[j][1] - t[i][1]) * f]; k.beginPath(); k.moveTo(...m(0, 1, 0.5)); k.lineTo(...m(3, 2, 0.5)); for (const f of [0.18, 0.82]) { k.moveTo(...m(0, 3, f)); k.lineTo(...m(1, 2, f)) } traza('#f0f2ee', 0.12) }
  // adoquín de la explanada y de la glorieta del monumento
  const adoquin = () => { llena('#b3aba0'); k.save(); k.clip(); for (let i = 0; i < 2600; i++) { k.fillStyle = ['rgba(150,140,130,.35)', 'rgba(200,192,180,.35)', 'rgba(170,140,125,.25)'][(r() * 3) | 0]; k.fillRect(-1620 + r() * 100, -522 + r() * 70, 0.7, 0.45) } k.restore() }
  k.beginPath(); k.arc(...FUENTE_ORO, 11.5, 0, 7); adoquin(); traza('#e4e0d6', 0.3); pol(EXPLANADA); adoquin(); traza('#e4e0d6', 0.3)
  k.save(); pol(EXPLANADA); k.clip(); for (const [x, z, a, f] of [[-1604, -505, 7, '#3f78b4'], [-1600, -500, 5, '#5b9ac6'], [-1606, -498, 4, '#c79ab0'], [-1598, -507, 3.4, '#e6e0c8']] as [number, number, number, string][]) { k.globalAlpha = 0.6; k.fillStyle = f; k.beginPath(); k.ellipse(x, z, a, a * 0.5, 1.2, 0, 7); k.fill() } k.restore()
  return tender(meta, alturaEn, ZONA, c)
}
