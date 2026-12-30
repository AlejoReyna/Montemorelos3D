import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { lowPower, mulberry, type AlturaEn } from './comun'
import type { Linea } from './calles'
import type { Datos } from './edificios'

/**
 * Puente Negro y antigua estación del ferrocarril. El trazo de la vía y la planta de la estación son de OpenStreetMap; la forma, los
 * colores y las proporciones se tomaron de fotografías que mandó Alexis Reyna (referencia, no incluidas en el repositorio).
 * El largo del puente (cuatro tramos, unos 186 m) y su altura son estimados: se dedujeron de la perspectiva de una foto y del cauce.
 */
type P = [number, number]
type Mat = 'fierro' | 'piedra' | 'riel' | 'lamina' | 'vidrio'

/** Eje de la vía cerca del río; el metro 0 está en la orilla norte, junto a la calle Armendáriz. */
const EJE: P[] = [[1129.9, 395.6], [1104.4, 431.9], [1076.2, 465.1], [1014.6, 536], [859.4, 720.1], [714, 913.7]]
const LARGOS = EJE.slice(1).map((p, i) => Math.hypot(p[0] - EJE[i][0], p[1] - EJE[i][1])), CERO = LARGOS[0] + LARGOS[1] + LARGOS[2]
const RAMPA_N = -92, INICIO = 5, TRAMO = 46.5, TRAMOS = 4, FIN = INICIO + TRAMO * TRAMOS, RAMPA_S = 430
const enEje = (s: number) => {
  let q = s + CERO, i = 0; while (i < LARGOS.length - 1 && q > LARGOS[i]) q -= LARGOS[i++]
  const [ax, az] = EJE[i], dx = (EJE[i + 1][0] - ax) / LARGOS[i], dz = (EJE[i + 1][1] - az) / LARGOS[i]; return { x: ax + dx * q, z: az + dz * q, dx, dz }
}
/** Metro del eje más cercano a un punto y distancia al eje. */
const metro = (x: number, z: number) => {
  let mejor = { s: 0, d: Infinity }, run = -CERO
  LARGOS.forEach((l, i) => { const [ax, az] = EJE[i], dx = (EJE[i + 1][0] - ax) / l, dz = (EJE[i + 1][1] - az) / l, t = Math.min(l, Math.max(0, (x - ax) * dx + (z - az) * dz)), d = Math.hypot(ax + dx * t - x, az + dz * t - z); if (d < mejor.d) mejor = { s: run + t, d }; run += l })
  return mejor
}

const ESTACION = { x: 1228.5, z: 213.1, giro: Math.atan2(0.9, 0.433) }
const co = Math.cos(ESTACION.giro), si = Math.sin(ESTACION.giro)
/** De metros de la estación (a = hacia el norte, e = hacia la vía) a metros del mapa. */
const enEstacion = (a: number, e: number): P => [ESTACION.x + a * co + e * si, ESTACION.z - a * si + e * co]

export const viaSinArboles = (x: number, z: number) => {
  if (x > 1190 && x < 1290 && z > 150 && z < 280) { const dx = x - ESTACION.x, dz = z - ESTACION.z, a = dx * co - dz * si, e = dx * si + dz * co; if (Math.abs(a) < 36 && e > -8 && e < 23) return true }
  if (x < 700 || x > 1140 || z < 390 || z > 920) return false
  const { s, d } = metro(x, z); return s > RAMPA_N && s < RAMPA_S && d < 7
}
/** Quita la vía al ras del suelo donde ahora va el terraplén o el puente. */
export const cortarVia = (lineas: Linea[]) => lineas.flatMap(l => {
  if (l.tipo !== 7) return [l]
  const partes: Linea[] = []; let pts: P[] = []
  for (const p of l.pts) { const { s, d } = metro(...p); if (d < 6 && s > RAMPA_N + 1 && s < RAMPA_S - 1) { if (pts.length > 1) partes.push({ ...l, pts }); pts = [] } else pts.push(p) }
  if (pts.length > 1) partes.push({ ...l, pts }); return partes
})

export function ferrocarril(ed: Datos, alturaEn: AlturaEn, ocultos: Set<number>) {
  const grupo = new THREE.Group(); grupo.name = 'Ferrocarril'
  const M = (roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness, ...extra })
  const mats: Record<Mat, THREE.Material> = { fierro: M(0.72, { metalness: 0.15 }), piedra: M(0.95), riel: M(0.4, { metalness: 0.6 }), lamina: M(0.6, { side: THREE.DoubleSide }), vidrio: M(0.35) }
  const color = new THREE.Color(), r = mulberry(1905)
  const nuevo = (nombre: string) => {
    const partes: Partial<Record<Mat, THREE.BufferGeometry[]>> = {}
    /** varia: cuánto cambia el tono de una pieza a otra. */
    const pon = (m: Mat, geo: THREE.BufferGeometry, hex: number, varia = 0) => {
      const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new Float32Array(n * 3); g.deleteAttribute('uv'); color.set(hex).multiplyScalar(1 + (r() - 0.5) * varia)
      for (let i = 0; i < n; i++) color.toArray(c, i * 3)
      g.setAttribute('color', new THREE.BufferAttribute(c, 3)); (partes[m] ??= []).push(g)
    }
    const cerrar = () => { const g = new THREE.Group(); g.name = nombre; for (const [k, gs] of Object.entries(partes) as [Mat, THREE.BufferGeometry[]][]) { const o = new THREE.Mesh(mergeGeometries(gs)!, mats[k]); o.castShadow = o.receiveShadow = true; g.add(o) } grupo.add(g) }
    return { pon, cerrar }
  }
  const NARANJA = 0xb8431f, CONCRETO = 0x7d776c, DURMIENTE = 0x4c3f33, RIEL = 0x6b5a4e, BALASTO = 0x8d8880

  // ---------- Puente Negro
  {
    const { pon, cerrar } = nuevo('Puente Negro'), calle = enEje(17), D = alturaEn(calle.x, calle.z) + 5.5
    const suelo = (s: number) => { const q = enEje(s); return alturaEn(q.x, q.z) }, suave = (t: number) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u) }
    /** Nivel del riel: plano en el puente y con rampa suave hasta el terreno. */
    const nivel = (s: number) => s < INICIO ? THREE.MathUtils.lerp(suelo(s) + 0.45, D, suave((s - RAMPA_N) / (INICIO - RAMPA_N - 6))) : s > FIN ? THREE.MathUtils.lerp(D, suelo(s) + 0.45, suave((s - FIN - 6) / (RAMPA_S - FIN - 6))) : D
    const { x: ox, z: oz, dx, dz } = enEje(0), giro = Math.atan2(-dz, dx)
    /** Pieza en metros del puente: s a lo largo, y sobre el riel, t a la derecha de quien va al sur. */
    const p = (m: Mat, g: THREE.BufferGeometry, hex: number, varia = 0.16) => pon(m, g.rotateY(giro).translate(ox, D, oz), hex, varia)
    const viga = (a: [number, number, number], b: [number, number, number], ancho: number, alto: number, hex = NARANJA) => {
      const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = v.length(), g = new THREE.BoxGeometry(l, alto, ancho), eje = v.normalize(), lado = Math.abs(eje.y) > 0.99 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(-eje.z, 0, eje.x).normalize()
      p('fierro', g.applyMatrix4(new THREE.Matrix4().makeBasis(eje, new THREE.Vector3().crossVectors(lado, eje), lado)).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), hex)
    }
    const N = 7, PASO = (TRAMO - 0.7) / N, W = 2.75, ABAJO = -1.05, ARRIBA = 7.3
    for (let k = 0; k < TRAMOS; k++) {
      const s0 = INICIO + k * TRAMO + 0.35, X = (i: number) => s0 + i * PASO
      for (const l of [-W, W]) {
        viga([X(0), ABAJO, l], [X(N), ABAJO, l], 0.42, 0.5); viga([X(1), ARRIBA, l], [X(N - 1), ARRIBA, l], 0.5, 0.5)
        viga([X(0), ABAJO, l], [X(1), ARRIBA, l], 0.52, 0.52); viga([X(N), ABAJO, l], [X(N - 1), ARRIBA, l], 0.52, 0.52)
        for (let i = 1; i < N; i++) viga([X(i), ABAJO, l], [X(i), ARRIBA, l], 0.32, 0.3)
        for (let i = 1; i < N - 1; i++) { if (i < N / 2 - 0.6) viga([X(i), ARRIBA, l], [X(i + 1), ABAJO, l], 0.24, 0.3); else if (i > N / 2 - 0.4) viga([X(i + 1), ARRIBA, l], [X(i), ABAJO, l], 0.24, 0.3); else { viga([X(i), ARRIBA, l], [X(i + 1), ABAJO, l], 0.16, 0.18); viga([X(i + 1), ARRIBA, l], [X(i), ABAJO, l], 0.16, 0.18) } }
        for (let i = 1; i < N; i++) for (const y of [ABAJO, ARRIBA]) p('fierro', new THREE.BoxGeometry(1.1, 0.95, 0.06).translate(X(i), y + (y < 0 ? 0.25 : -0.25), l + Math.sign(l) * 0.24), NARANJA)
      }
      for (let i = 0; i <= N; i++) p('fierro', new THREE.BoxGeometry(0.3, 0.95, 2 * W).translate(X(i), -0.98, 0), 0xc24a22) // travesaños del piso
      for (const l of [-0.8, 0.8]) viga([X(0), -0.72, l], [X(N), -0.72, l], 0.26, 0.55, 0x9c3a1e)
      for (let i = 1; i < N; i++) viga([X(i), ARRIBA, -W], [X(i), ARRIBA, W], 0.3, 0.36)
      for (let i = 1; i < N - 1; i++) { viga([X(i), ARRIBA, -W], [X(i + 1), ARRIBA, W], 0.14, 0.14); viga([X(i), ARRIBA, W], [X(i + 1), ARRIBA, -W], 0.14, 0.14) }
      for (const [i, j] of [[1, 0], [N - 1, N]]) { const t = 0.16, y = ARRIBA + (ABAJO - ARRIBA) * t, s = X(i) + (X(j) - X(i)) * t; viga([s, y, -W], [s, y, W], 0.2, 0.3); viga([X(i), ARRIBA, -W], [s, y, W], 0.12, 0.12); viga([X(i), ARRIBA, W], [s, y, -W], 0.12, 0.12) } // portal
    }
    // durmientes, rieles y contrarrieles
    for (let s = INICIO - 1; s < FIN + 1; s += lowPower ? 1.1 : 0.55) p('piedra', new THREE.BoxGeometry(0.24, 0.24, 3 + (r() < 0.12 ? 0.5 : 0)).translate(s, -0.29, (r() - 0.5) * 0.1), DURMIENTE, 0.5)
    // pasillo de tablones con barandal, del lado poniente, y su escalera
    const PB = W + 0.95
    p('piedra', new THREE.BoxGeometry(FIN - INICIO, 0.08, 1.05).translate((INICIO + FIN) / 2, -0.42, PB), 0x6a5a4a); for (const y of [0.1, 0.65]) p('fierro', new THREE.BoxGeometry(FIN - INICIO, 0.06, 0.06).translate((INICIO + FIN) / 2, y, PB + 0.5), 0x8f3a22)
    for (let s = INICIO; s <= FIN; s += TRAMO / 20) p('fierro', new THREE.BoxGeometry(0.06, 1.15, 0.06).translate(s, 0.1, PB + 0.5), 0x8f3a22)
    for (let s = INICIO + 1; s <= FIN; s += PASO) p('fierro', new THREE.BoxGeometry(0.12, 0.12, 1.6).translate(s, -0.55, PB - 0.2), 0x9c3a1e)
    { const alto = D - 0.45 - suelo(INICIO), n = Math.ceil(alto / 0.2); for (let i = 0; i < n; i++) p('piedra', new THREE.BoxGeometry(1.2, alto - i * 0.2, 0.3).translate(INICIO - 1.2, -0.45 - i * 0.2 - (alto - i * 0.2) / 2, PB + 0.7 + i * 0.3), 0xa39d92)
      for (const q of [-0.55, 0.55]) viga([INICIO - 1.2 + q, 0.55, PB + 0.6], [INICIO - 1.2 + q, 0.55 - alto, PB + 0.6 + n * 0.3], 0.06, 0.06, 0x8f3a22)
      for (const q of [-0.55, 0.55]) for (let i = 0; i < n; i += 4) p('fierro', new THREE.BoxGeometry(0.06, 1, 0.06).translate(INICIO - 1.2 + q, 0.05 - i * 0.2, PB + 0.7 + i * 0.3), 0x8f3a22) }
    // pilas de concreto con tajamar y estribos
    for (let k = 1; k < TRAMOS; k++) {
      const s = INICIO + k * TRAMO, base = suelo(s) - 2.5 - D, h = -1.45 - base, f = new THREE.Shape(); f.moveTo(-1.5, -3.6); f.lineTo(1.5, -3.6); f.lineTo(1.5, 3.6); f.lineTo(0, 5.4); f.lineTo(-1.5, 3.6); f.closePath()
      const g = new THREE.ExtrudeGeometry(f, { depth: h, bevelEnabled: false }).rotateX(Math.PI / 2), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const e = 1 + 0.42 * (-q.getY(i) / h); q.setX(i, q.getX(i) * e * 0.8); q.setZ(i, q.getZ(i) * (0.72 + 0.28 * (-q.getY(i) / h))) } g.computeVertexNormals()
      p('piedra', g.translate(s, -1.45, 0), CONCRETO, 0.05); p('piedra', new THREE.BoxGeometry(2.7, 0.45, 6.6).translate(s, -1.5, 0), 0xa09a8e); for (const l of [-W, W]) p('fierro', new THREE.BoxGeometry(1.5, 0.25, 0.7).translate(s, -1.28, l), 0x7a3320)
      for (let y = -2.7; y > base + 1; y -= 1.2) p('piedra', new THREE.BoxGeometry(2.45 * (1 + 0.42 * ((-1.45 - y) / h)) , 0.05, 5.3).translate(s, y, 0), 0x6f6a62)
    }
    for (const [s, l] of [[INICIO, -1], [FIN, 1]]) { const h = D - suelo(s) + 2; p('piedra', new THREE.BoxGeometry(2, h - 1.3, 7.4).translate(s + l * 0.3, -1.3 - (h - 1.3) / 2, 0), 0xa8a297); p('piedra', new THREE.BoxGeometry(0.7, 1.4, 7.4).translate(s + l * 1.1, -1, 0), 0xb0aa9e) }

    // terraplén de balasto a los dos lados, con sus durmientes y rieles
    for (const [a, b] of [[RAMPA_N, INICIO - 1], [FIN + 1, RAMPA_S]]) {
      const n = Math.ceil((b - a) / 4), pos: number[] = [], idx: number[] = []
      for (let i = 0; i <= n; i++) {
        const s = a + ((b - a) * i) / n, q = enEje(s), y = nivel(s) - 0.3
        for (const l of [-1, 1]) { const falda = Math.max(0.5, (y - suelo(s)) * 1.45 + 0.5), e = [l * (2.1 + falda), l * 2.1], x = q.x - q.dz * e[0], z = q.z + q.dx * e[0]; const par = [[x, alturaEn(x, z) - 0.25, z], [q.x - q.dz * e[1], y, q.z + q.dx * e[1]]]; for (const t of l < 0 ? par : par.reverse()) pos.push(...t) }
        if (i) for (let k = 0; k < 3; k++) { const v = i * 4 + k, w = v - 4; idx.push(w, v, w + 1, w + 1, v, v + 1) }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const h = g.toNonIndexed(); h.computeVertexNormals(); pon('lamina', h, BALASTO)
      for (let s = a; s < b; s += lowPower ? 1.3 : 0.65) { const q = enEje(s); pon('piedra', new THREE.BoxGeometry(0.24, 0.2, 2.6).rotateY(Math.atan2(-q.dz, q.dx)).translate(q.x, nivel(s) - 0.27, q.z), 0x6e6354, 0.4) }
    }
    for (let s = RAMPA_N; s < RAMPA_S; s += 6) { const e = Math.min(RAMPA_S, s + 6), a = enEje(s), b = enEje(e), ya = nivel(s), yb = nivel(e), l = Math.hypot(b.x - a.x, b.z - a.z); for (const t of s > INICIO - 6 && s < FIN ? [-0.72, 0.72, -0.42, 0.42] : [-0.72, 0.72]) pon('riel', new THREE.BoxGeometry(l + 0.05, 0.16, 0.09).rotateZ(Math.atan2(yb - ya, l)).rotateY(Math.atan2(-(b.z - a.z), b.x - a.x)).translate((a.x + b.x) / 2 - a.dz * t, (ya + yb) / 2 - 0.09, (a.z + b.z) / 2 + a.dx * t), RIEL) }
    cerrar()
  }

  // ---------- Antigua estación
  {
    for (let i = 0; i < ed.n; i++) if ([[1228.5, 213.1], [1238, 190.7]].some(q => Math.hypot(ed.centros[i * 2] - q[0], ed.centros[i * 2 + 1] - q[1]) < 3)) ocultos.add(i)
    const { pon, cerrar } = nuevo('Antigua estación del ferrocarril'); let y0 = -Infinity
    for (const a of [-16, 0, 14, 27]) for (const e of [-6, 0, 9]) y0 = Math.max(y0, alturaEn(...enEstacion(a, e))); y0 += 0.5
    const p = (m: Mat, g: THREE.BufferGeometry, hex: number, varia = 0) => pon(m, g.rotateY(ESTACION.giro).translate(ESTACION.x, y0, ESTACION.z), hex, varia)
    const cubo = (m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, hex: number, varia = 0) => p(m, new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), hex, varia)
    const MURO = 0xece3cc, SILLAR = 0x9c8b6e, TEJA = 0xad2a1f, X0 = -15.5, X1 = 13.5, F = 4.7, ALTO = 4.1, VUELO = 1.75, CUMBRE = 7.9
    const techo = (z: number) => CUMBRE - ((CUMBRE - 3.85) * Math.abs(z)) / (F + VUELO)
    cubo('piedra', (X0 + X1) / 2, -2, 0, X1 - X0, ALTO + 2, 2 * F, MURO)

    /** Caras del edificio: origen a la izquierda, según se ve desde afuera. */
    const cara = (x: number, z: number, giro: number) => {
      const c = (m: Mat, a: number, y: number, w: number, h: number, sale: number, hex: number, varia = 0) => p(m, new THREE.BoxGeometry(w, h, sale + 0.1).translate(a, y + h / 2, (sale - 0.1) / 2).rotateY(giro).translate(x, 0, z), hex, varia)
      /** Zócalo de sillares irregulares. */
      const zocalo = (a: number, b: number, s = 0.12) => { for (let f = 0; f < 3; f++) for (let q = a; q < b - 0.05;) { const w = Math.min(b - q, 0.55 + r() * 0.65); c('piedra', q + w / 2, f * 0.36, w - 0.03, 0.34, s, SILLAR, 0.35); q += w } c('piedra', (a + b) / 2, 1.08, b - a, 0.14, s + 0.07, 0xa99a7d) }
      const dentado = (a: number, lado: number, y: number, h: number, s = 0.12) => { for (let k = 0, q = y; q < y + h - 0.05; k++, q += 0.38) { const w = k % 2 ? 0.38 : 0.62; c('piedra', a + (lado * w) / 2, q, w, 0.36, s, SILLAR, 0.3) } }
      /** Vano con marco de piedra dentada; puerta si llega al piso. */
      const vano = (a: number, w: number, puerta: boolean, hex = 0x1c1917, h = 2.95) => {
        const y = puerta ? 0 : 1.22; if (puerta) c('piedra', a, 0, w + 0.1, 1.25, 0.2, 0x3a3029); c('vidrio', a, y, w, h - y, puerta ? 0.22 : 0.05, hex); dentado(a - w / 2, -1, y, h - y); dentado(a + w / 2, 1, y, h - y); c('piedra', a, h, w + 1.1, 0.42, 0.18, SILLAR, 0.2); c('piedra', a, h + 0.42, w + 0.7, 0.1, 0.22, 0xb0a184)
        if (!puerta) for (let k = -2; k <= 2; k++) c('riel', a + (k * w) / 5.5, y, 0.03, h - y, 0.09, 0x2b2a2a)
      }
      return { c, zocalo, dentado, vano }
    }
    const L = X1 - X0, frente = cara(X0, F, 0), sur = cara(X0, -F, -Math.PI / 2), norte = cara(X1, F, Math.PI / 2), atras = cara(X1, -F, Math.PI)
    // frente a la vía
    frente.zocalo(0, L); for (const [a, s] of [[0, 1], [L, -1]]) frente.dentado(a, s, 1.2, ALTO - 1.2)
    frente.vano(2.3, 1.05, true); frente.vano(4.2, 1.15, false); frente.vano(9.45, 2.5, true, 0x241d19); frente.vano(14.3, 1, true, 0x4a241a); frente.vano(22.9, 0.95, false); frente.vano(24.7, 1, true); frente.vano(26.6, 0.95, false)
    // cuerpo saliente de sillares con dos ventanas
    cubo('piedra', X0 + 18.55, -1, F + 0.55, 6.6, ALTO + 0.9, 1.1, MURO)
    { const b = cara(X0 + 15.25, F + 1.1, 0); b.zocalo(0, 6.6); for (const [a, q] of [[0, 1], [6.6, -1]] as P[]) for (let k = 0; k < 8; k++) b.c('piedra', a + q * 0.55, 1.22 + k * 0.36, 1.1, 0.34, 0.12, SILLAR, 0.3); b.vano(1.95, 1.05, false); b.vano(4.65, 1.05, false); for (const q of [-1, 1]) { const w = cara(q < 0 ? X0 + 15.25 : X0 + 21.85, q < 0 ? F : F + 1.1, (q * Math.PI) / 2); for (let f = 0; f < 11; f++) w.c('piedra', 0.55, f * 0.36, 1.08, 0.34, 0.06, SILLAR, 0.3) } }
    // lados; el poniente no sale en las fotos y es ilustrativo
    sur.zocalo(0, 2 * F); norte.zocalo(0, 2 * F); atras.zocalo(0, L)
    for (const q of [sur, norte]) for (const [a, s] of [[0, 1], [2 * F, -1]]) q.dentado(a, s, 1.2, ALTO - 1.2)
    for (const a of [2.6, 4.7, 6.8]) sur.vano(a, 0.95, false); for (const a of [4, 5.4]) norte.vano(a, 0.9, false); for (const a of [3, 8, 13, 18, 23, 26.5]) atras.vano(a, a === 13 ? 2.2 : 1, a === 13 || a === 23)

    // techo de lámina roja: dos aguas largas y faldones en las cabeceras
    const lamina = (pts: number[][], hex = TEJA) => { const g = new THREE.BufferGeometry(), v: number[] = []; for (let k = 1; k < pts.length - 1; k++) v.push(...pts[0], ...pts[k], ...pts[k + 1]); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); p('lamina', g, hex) }
    const yM = techo(F), yE = 3.85, G = F + VUELO
    for (const s of [-1, 1]) {
      const paso = 1.45; for (let x = X0; x < X1 - 0.01; x += paso) { const b = Math.min(X1, x + paso), t = [0xad2a1f, 0xb02c20, 0xa9291e, 0xb12f1f][(r() * 4) | 0]; lamina([[x, CUMBRE, 0], [x, yE, s * G], [b, yE, s * G], [b, CUMBRE, 0]], s > 0 && x > 1 && x < 4.4 ? 0xad3f22 : t) }
      for (let x = X0 + 0.7; x < X1; x += 0.725) p('lamina', new THREE.BoxGeometry(0.05, 0.05, Math.hypot(G, CUMBRE - yE)).rotateX(s * Math.atan2(CUMBRE - yE, G)).translate(x, (CUMBRE + yE) / 2 + 0.03, (s * G) / 2), 0x952219)
      cubo('piedra', (X0 + X1) / 2, yE - 0.2, s * (G - 0.03), L + 2 * VUELO, 0.2, 0.06, 0xe9e4d8) // tabla blanca del alero
      for (let x = X0 + 0.5; x < X1; x += 1.6) cubo('piedra', x, yE - 0.22, s * (F + VUELO / 2), 0.1, 0.14, VUELO, 0xd9d2c2)
    }
    for (const [x, d] of [[X0, -1], [X1, 1]]) { const e = x + d * VUELO; lamina([[x, yM, -F], [e, yE, -G], [e, yE, G], [x, yM, F]]); for (const s of [-1, 1]) lamina([[x, yM, s * F], [e, yE, s * G], [x, yE, s * G]]); cubo('piedra', e - d * 0.03, yE - 0.2, 0, 0.06, 0.2, 2 * G, 0xe9e4d8) }
    for (const x of [-8, 6]) { cubo('lamina', x, CUMBRE - 0.2, 0, 1, 0.55, 0.8, TEJA); cubo('lamina', x, CUMBRE + 0.35, 0, 1.2, 0.1, 1, 0x8f2018) }

    // frontones con remate mixtilíneo, pilastras y medallón de piedra
    const perfil: P[] = [[4.7, 6.55], [3.9, 6.75], [2.05, 8.15], [2.05, 8.65], [1.35, 8.65], [1.2, 9.05]]
    const fronton = (x: number, afuera: number) => {
      const s = new THREE.Shape(); s.moveTo(-F, 4); s.lineTo(F, 4); perfil.forEach(q => s.lineTo(...q)); s.quadraticCurveTo(0, 9.7, -1.2, 9.05); [...perfil].reverse().slice(1).forEach(([a, b]) => s.lineTo(-a, b)); s.closePath()
      p('piedra', new THREE.ExtrudeGeometry(s, { depth: 0.45, bevelEnabled: false }).translate(0, 0, -0.225).rotateY(Math.PI / 2).translate(x, 0, 0), MURO)
      const borde: P[] = [...perfil, [0.65, 9.33], [0, 9.43]]; for (const l of [-1, 1]) for (let k = 1; k < borde.length; k++) { const [a, b] = borde[k - 1], [c, d] = borde[k], q = Math.hypot(c - a, d - b); p('piedra', new THREE.BoxGeometry(0.75, 0.24, q + 0.16).rotateX(Math.atan2(-(d - b), l * (c - a)) + (l * (c - a) < 0 ? Math.PI : 0)).translate(x, (b + d) / 2, (l * (a + c)) / 2), SILLAR, 0.15) }
      for (const l of [-1, 1]) { for (let k = 0; k < 6; k++) cubo('piedra', x, 4.9 + k * 0.33, l * (F - 0.35), 0.85, 0.31, 0.9, SILLAR, 0.3); cubo('piedra', x, 6.88, l * (F - 0.35), 1.05, 0.2, 1.1, 0xb0a184) }
      const o = x + afuera * 0.25; p('piedra', new THREE.TorusGeometry(0.62, 0.17, 8, 20).scale(0.8, 1.15, 1).rotateY(Math.PI / 2).translate(o, 7.45, 0), SILLAR); p('piedra', new THREE.CylinderGeometry(0.5, 0.5, 0.1, 20).rotateZ(Math.PI / 2).scale(1, 1.15, 0.8).translate(o, 7.45, 0), 0x6e5d45)
      p('piedra', new THREE.SphereGeometry(0.3, 10, 8).scale(0.4, 1.3, 0.9).translate(o + afuera * 0.08, 7.45, 0), 0x8d7b5d); cubo('piedra', o, 6.05, 0, 0.12, 0.3, 2, 0x6e6250)
    }
    fronton(X0, -1); fronton(X1, 1)

    // cobertizo con el arco de piedra, al norte
    const XA = 26.6, HA = 5.7, RA = 2.05, YA = 2.6, ZA = F + 0.2
    {
      const s = new THREE.Shape(); s.moveTo(-ZA, 0); s.lineTo(-ZA, 4.9); s.lineTo(-2.2, HA + 0.5); s.lineTo(2.2, HA + 0.5); s.lineTo(ZA, 4.9); s.lineTo(ZA, 0); s.lineTo(RA, 0); s.lineTo(RA, YA); s.absarc(0, YA, RA, 0, Math.PI, false); s.lineTo(-RA, 0); s.closePath()
      p('piedra', new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -0.45).rotateY(Math.PI / 2).translate(XA, 0, 0), MURO)
      for (let k = 0; k < 17; k++) { const a = ((k + 0.5) / 17) * Math.PI, h = k % 2 ? 0.6 : 0.42; p('piedra', new THREE.BoxGeometry(1.06, h, 0.41).translate(0, RA + h / 2 - 0.02, 0).rotateX(a - Math.PI / 2).translate(XA, YA, 0), SILLAR, 0.3) }
      for (const l of [-1, 1]) {
        for (let f = 0; f < 7; f++) { const e = f < 6 ? (6 - f) * 0.07 : 0.1; cubo('piedra', XA, f * 0.38, l * (RA + (ZA - RA) / 2), 1.5 + e, 0.36, ZA - RA + 0.1 + e, SILLAR, 0.3) } // machones de base ancha
        for (let f = 0; f < 8; f++) cubo('piedra', XA - 0.1, 2.66 + f * 0.36, l * (ZA - 0.4), 1.3, 0.34, f % 2 ? 1 : 0.75, SILLAR, 0.3)
        cubo('piedra', XA - 0.1, 5.5, l * (ZA - 0.4), 1.5, 0.2, 1.2, 0xb0a184); p('piedra', new THREE.BoxGeometry(1.15, 0.22, Math.hypot(ZA - 2.2, 1.3)).rotateX(l * Math.atan2(1.3, ZA - 2.2)).translate(XA, 5.6, (l * (ZA + 2.2)) / 2), 0xa99a7d)
      }
      cubo('piedra', XA, HA + 0.44, 0, 1.15, 0.2, 4.5, 0xa99a7d)
      for (const s of [-1, 1]) { lamina([[X1, 5.1, 0], [X1, yE + 0.1, s * (ZA + 0.5)], [XA - 0.4, yE + 0.1, s * (ZA + 0.5)], [XA - 0.4, 5.1, 0]], 0x8c3a28); cubo('piedra', (X1 + XA) / 2, yE - 0.12, s * (ZA + 0.3), XA - X1, 0.22, 0.14, 0x6a5442) }
      for (let x = X1 + 1.5; x < XA - 0.5; x += 1.6) cubo('piedra', x, yE - 0.05, 0, 0.12, 0.2, 2 * ZA, 0x6a5442)
    }

    // andén de concreto con filo amarillo
    cubo('piedra', -1, -1.8, 0.4, 66, 1.78, 19.4, 0xa9a398); cubo('piedra', -1, -0.25, 10, 66, 0.27, 0.35, 0xd3a42a); for (let x = -32; x < 32; x += 4) cubo('piedra', x, -0.02, 7.9, 0.05, 0.025, 4.2, 0x827c72)
    // tinaco blanco de techo cónico y postes de telégrafo
    p('piedra', new THREE.CylinderGeometry(0.75, 0.8, 1.9, 16).translate(-23, 0.95, 2), 0xe9e6dc); p('piedra', new THREE.ConeGeometry(1, 0.6, 16).translate(-23, 2.2, 2), 0x9c8066)
    for (const x of [-30, 31]) { p('piedra', new THREE.CylinderGeometry(0.1, 0.15, 9, 8).translate(x, 4, -7.5), 0x4f4338); cubo('piedra', x, 7.9, -7.5, 0.12, 0.14, 2.4, 0x4f4338) }
    // vía del andén, que se une a la principal en las puntas (en las fotos se ven dos vías)
    const lado = (a: number) => 12.6 + 6.6 * Math.max(0, Math.min(1, (Math.abs(a) - 38) / 42)) ** 1.5, alt = (q: P) => alturaEn(...q) + 0.16
    for (let a = -80; a < 80; a += lowPower ? 1.3 : 0.65) { const q = enEstacion(a, lado(a)); pon('piedra', new THREE.BoxGeometry(0.24, 0.18, 2.5).rotateY(ESTACION.giro).translate(q[0], alt(q) + 0.05, q[1]), 0x8a8379, 0.3) }
    { const pos: number[] = [], idx: number[] = []; for (let i = 0; i <= 40; i++) { const a = -80 + i * 4; for (const e of [-2.1, 2.1]) { const q = enEstacion(a, lado(a) + e); pos.push(q[0], alt(q), q[1]) } if (i) { const v = i * 2; idx.push(v - 2, v - 1, v, v, v - 1, v + 1) } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { g.setIndex(idx.reverse()); g.computeVertexNormals() } pon('lamina', g, BALASTO) }
    for (let a = -80; a < 80; a += 4) for (const e of [-0.72, 0.72]) { const q = enEstacion(a, lado(a) + e), t = enEstacion(a + 4, lado(a + 4) + e), l = Math.hypot(t[0] - q[0], t[1] - q[1]); pon('riel', new THREE.BoxGeometry(l + 0.04, 0.15, 0.09).rotateZ(Math.atan2(alt(t) - alt(q), l)).rotateY(Math.atan2(-(t[1] - q[1]), t[0] - q[0])).translate((q[0] + t[0]) / 2, (alt(q) + alt(t)) / 2 + 0.2, (q[1] + t[1]) / 2), RIEL) }
    cerrar()
  }
  return grupo
}
