import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { lowPower, mulberry, type AlturaEn } from './comun'
import type { Linea } from './calles'
import type { Datos } from './edificios'
import { cercaDeEstacion, estacion, viaDeEstacion } from './estacion'

/**
 * Puente Negro, y la antigua estación que se modela en estacion.ts. El trazo de la vía es de OpenStreetMap; la forma, los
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

export const viaSinArboles = (x: number, z: number) => {
  if (cercaDeEstacion(x, z)) return true
  if (x < 700 || x > 1140 || z < 390 || z > 920) return false
  const { s, d } = metro(x, z); return s > RAMPA_N && s < RAMPA_S && d < 7
}
/** Quita la vía al ras del suelo donde ahora van el terraplén, el puente o la vía de la estación. */
export const cortarVia = (lineas: Linea[]) => lineas.flatMap(l => {
  if (l.tipo !== 7) return [l]
  const partes: Linea[] = []; let pts: P[] = []
  // se subdivide cada dos metros para que el corte quede justo donde empieza el modelo
  const finos = l.pts.flatMap((p, i) => { if (!i) return [p]; const o = l.pts[i - 1], n = Math.max(1, Math.ceil(Math.hypot(p[0] - o[0], p[1] - o[1]) / 2)); return Array.from({ length: n }, (_, k): P => [o[0] + ((p[0] - o[0]) * (k + 1)) / n, o[1] + ((p[1] - o[1]) * (k + 1)) / n]) })
  if (!l.pts.some(p => viaDeEstacion(...p) || metro(...p).d < 6) && !finos.some(p => viaDeEstacion(...p))) return [l]
  for (const p of finos) { const { s, d } = metro(...p); if (viaDeEstacion(...p) || (d < 6 && s > RAMPA_N + 1 && s < RAMPA_S - 1)) { if (pts.length > 1) partes.push({ ...l, pts }); pts = [] } else pts.push(p) }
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

  grupo.add(estacion(ed, alturaEn, ocultos))
  return grupo
}
