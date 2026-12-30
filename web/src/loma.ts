// Loma de la Cruz: relieve fino del mirador del Monumento a Morelos.
// La malla general mide 30 m por celda y está suavizada, así que la loma perdía unos 10 m y no cabía una plaza plana.
// Aquí se recupera la altura de Copernicus GLO-30 sin suavizar y se labran la plaza, las escaleras, la terraza y la calle.

import { DataTexture, RedFormat, Vector4, type Texture } from 'three'

/** Marco local: +u al sur, +v al poniente (hacia donde mira la estatua). Origen en el centro de la estatua, en metros del visor. */
export const CENTRO = { x: 1624, z: 5 }
export const PLAZA = 105.5 // nivel de la plaza sobre el punto más bajo del municipio
export const aMundo = (u: number, v: number): [number, number] => [CENTRO.x - v, CENTRO.z + u]
export const aLocal = (x: number, z: number): [number, number] => [z - CENTRO.z, CENTRO.x - x]

/** Luz de los faroles vista desde arriba: la llena el mirador y la leen su pavimento y el suelo. Caja: x, z, ancho y fondo. */
export const faroles = { uFarMapa: { value: new DataTexture(new Uint8Array(1), 1, 1, RedFormat) as Texture }, uFarCaja: { value: new Vector4(0, 0, 1, 1) } }

type P2 = [number, number]
type P3 = [number, number, number]

// Alturas en decímetros de Copernicus GLO-30 en los nodos de la malla general, con un nodo extra por lado
const I0 = 288, J0 = 222, N = 7, FINO = 1.5, SUB = 30 / FINO
const COPERNICUS = [
  594, 624, 647, 680, 726, 777, 815, 857, 914, 984,
  597, 636, 681, 733, 787, 839, 910, 979, 1051, 1131,
  614, 663, 719, 797, 861, 933, 1024, 1114, 1184, 1181,
  629, 688, 763, 850, 941, 1034, 1136, 1180, 1148, 1067,
  633, 697, 799, 909, 1032, 1124, 1177, 1125, 1045, 954,
  644, 702, 799, 934, 1062, 1107, 1100, 1023, 946, 870,
  672, 714, 791, 925, 1028, 1044, 1001, 917, 844, 786,
  704, 738, 793, 888, 943, 935, 915, 837, 757, 708,
  702, 735, 767, 809, 834, 837, 831, 780, 706, 656,
  682, 708, 719, 734, 742, 763, 754, 718, 662, 615,
]

// ---------- Trazo, medido sobre la fotografía aérea ----------
/** Barda del frente, de norte a sur. */
export const BARDA: P2[] = [[-52.2, -7.2], [-49.6, -4.6], [-47.3, -2.6], [-45.1, -1.3], [-42.8, -0.1], [-40.1, 1.5], [-37.8, 2.8], [-35.2, 4.3], [-32.9, 5.4], [-30.4, 6.7], [-27.8, 7.3], [-25.3, 7.6], [-22.6, 7.9], [-19.8, 8.4],
  [-16.9, 8.8], [-13.9, 8.9], [-10.9, 9], [-8.2, 8.8], [-5.8, 8.5], [-3.3, 8.1], [-0.7, 7.7], [1.9, 7.2], [4.2, 6.5], [6.6, 5.7], [8.8, 4.2], [10.1, 2], [10.7, -0.5], [10.9, -3.2]]
/** Orilla de la calle hacia el sur y el oriente, con postes. */
export const ORILLA: P2[] = [[26.4, 11.4], [25.8, 6], [24.2, 1], [21.8, -3.4], [19, -7.4], [16.2, -10.8], [13.4, -13.4], [11.2, -15.4], [9.5, -18.3], [8.6, -20.8], [7.8, -23.3], [6.9, -25.2], [5.9, -26.9], [4.6, -29.4], [3.3, -32.1], [0.8, -36], [-2.6, -39.6], [-7, -43.2]]
export const POLIGONO: P2[] = [...BARDA, [11.6, -5.2], ...ORILLA.slice(4), [-13.4, -41], [-12.4, -36], [-14.2, -28], [-14.5, -20], [-16.5, -15.6], [-21, -13.4], [-30.6, -13.3], [-30.9, -8.6], [-33.4, -7.4], [-35.4, -9.2], [-48.8, -17.6], [-53.8, -11.4]]
/** Escalinata: [u, v, altura sobre la plaza] al pie y arriba de cada tramo. */
export const TRAMO1: [P3, P3] = [[-32.05, -7.3, 0], [-36.3, -13.6, 3.8]]
export const TRAMO2: [P3, P3] = [[-32.6, -21.9, 3.8], [-45, -28, 10.8]]
export const RELLANO: P2[] = [[-38.3, -15.2], [-37.4, -12.6], [-35.4, -12.6], [-33.6, -13.6], [-29.7, -13.8], [-25.4, -14.5], [-25.2, -17.4], [-28.3, -21.6], [-30.8, -25.4], [-33.6, -24.2], [-34.4, -20], [-36.4, -17.4]]
export const TERRAZA: P2[] = [[-44.2, -33], [-38.4, -29.6], [-34, -31.8], [-33, -36.2], [-32.5, -39.4], [-33, -44.5], [-38.5, -53], [-47, -58], [-56, -53], [-54, -45], [-49, -39.6]]
export const ALTO = 12.4 // terraza de la capilla sobre la plaza
const RAMPA: P3[] = [[-45, -28, 10.8], [-46.6, -33, 11.6], [-46, -38, ALTO]]
/** Avenida Monumento corregida con la foto aérea; el resto conserva el trazo de OpenStreetMap. Alturas sobre la plaza. */
const SUBIDA: P3[] = [[-60, 26, -13.6], [-43, 30, -11.6], [-27, 32, -10.4], [-11, 30, -9], [5, 26.5, -6.9], [11.5, 23.5, -6], [16, 19.5, -5.1], [18.3, 15, -4.3], [18.6, 10, -3.4], [17.6, 4.5, -2.4], [15.8, -0.5, -1.5], [13.6, -4.2, -0.7], [11.6, -6, -0.2]]
const SALIDA: P3[] = [[-11.6, -40.6, 0.1], [-24, -53, 2.3], [-30, -58, 3.4], [-36, -62, 4.5], [-71, -76, 9], [-85, -85, 10.7]]

const suave = (a: number, b: number, t: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k) }
/** Distancia a un polígono: negativa adentro. */
export function distancia(p: P2[], u: number, v: number) {
  let d = Infinity, dentro = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[i], [bx, by] = p[j], ex = bx - ax, ey = by - ay, t = Math.min(1, Math.max(0, ((u - ax) * ex + (v - ay) * ey) / (ex * ex + ey * ey)))
    d = Math.min(d, Math.hypot(u - ax - ex * t, v - ay - ey * t))
    if (ay > v !== by > v && u < (bx - ax) * (v - ay) / (by - ay) + ax) dentro = !dentro
  }
  return dentro ? -d : d
}
/** Punto más cercano de una línea con altura: distancia y altura ahí. */
function cerca(l: P3[], u: number, v: number): [number, number] {
  let d = Infinity, h = 0
  for (let i = 1; i < l.length; i++) {
    const [ax, ay, ah] = l[i - 1], [bx, by, bh] = l[i], ex = bx - ax, ey = by - ay, t = Math.min(1, Math.max(0, ((u - ax) * ex + (v - ay) * ey) / (ex * ex + ey * ey))), q = Math.hypot(u - ax - ex * t, v - ay - ey * t)
    if (q < d) { d = q; h = ah + (bh - ah) * t }
  }
  return [d, h]
}

/** Distancia a la barda del frente, sin contar el resto de la orilla de la plaza. */
function alFrente(u: number, v: number) {
  let d = Infinity
  for (let i = 1; i < BARDA.length; i++) { const [ax, ay] = BARDA[i - 1], ex = BARDA[i][0] - ax, ey = BARDA[i][1] - ay, t = Math.min(1, Math.max(0, ((u - ax) * ex + (v - ay) * ey) / (ex * ex + ey * ey))); d = Math.min(d, Math.hypot(u - ax - ex * t, v - ay - ey * t)) }
  return d
}
/** Dice si un punto cae en el arroyo de la calle corregida. */
export const enCalle = (u: number, v: number, holgura = 0) => cerca(SUBIDA, u, v)[0] < 3.75 + holgura || cerca(SALIDA, u, v)[0] < 3.75 + holgura
/** Altura labrada sobre la plaza. Cada obra corta el cerro con un talud hacia arriba y lo rellena hacia abajo. */
function labrar(u: number, v: number, natural: number) {
  const [s, hs] = cerca(SUBIDA, u, v), [b, hb] = cerca(SALIDA, u, v), acera = u > 6 && v < 12 && distancia([...ORILLA, [11.6, -6], [18.6, 10]], u, v) < 0
  const [e1, h1] = cerca(TRAMO1, u, v), [e2, h2] = cerca(TRAMO2, u, v), [r, hr] = cerca(RAMPA, u, v)
  const plaza = distancia(POLIGONO, u, v), rellano = distancia(RELLANO, u, v), terraza = distancia(TERRAZA, u, v)
  if (s < 4.6 || (acera && plaza > 0)) return hs
  if (plaza < 0.2) return 0
  if (b < 4.6) return hb
  if (e1 < 1.7) return h1 - 0.35
  if (e2 < 1.8) return h2 - 0.35
  if (rellano < 0) return 3.8
  if (r < 1.7) return hr
  if (terraza < 0.2) return ALTO
  let h = natural
  const talud = (d: number, nivel: number, caida: number, baja: number, sube: number) => { h = Math.min(Math.max(h, nivel - caida * Math.min(1, d / 1.2) - Math.max(0, d - 1.2) * baja), nivel + sube * d) }
  talud(terraza, ALTO, 1.6, 1.1, 0.6); talud(r - 1.7, hr, 0.4, 1, 1); talud(e2 - 1.8, h2, 0.9, 1.1, 0.9); talud(rellano, 3.8, 1.2, 1.2, 0.8); talud(e1 - 1.7, h1, 0.6, 1.2, 0.9)
  const frente = alFrente(u, v); if (plaza > 0 && frente < plaza + 0.05) h = Math.min(h, -2.2 * Math.min(1, frente / 1.1) - 0.2 * Math.max(0, frente - 1.1)) // la barda queda a la vista
  talud(plaza, 0, 2.5, 0.75, 1.25); talud(b - 4.6, hb, 0.5, 0.9, 1.15); talud(s - 4.6, hs, 0.4, 0.8, 1.1)
  return h
}

function cubica(x: number, y: number) { // interpolación de Catmull-Rom sobre la ventana de Copernicus; x, y en celdas desde I0, J0
  const w = (t: number) => [-0.5 * t + t * t - 0.5 * t ** 3, 1 - 2.5 * t * t + 1.5 * t ** 3, 0.5 * t + 2 * t * t - 1.5 * t ** 3, -0.5 * t * t + 0.5 * t ** 3]
  const i = Math.min(N - 1, Math.max(0, Math.floor(x))), j = Math.min(N - 1, Math.max(0, Math.floor(y))), a = w(x - i), b = w(y - j)
  let s = 0
  for (let n = 0; n < 4; n++) for (let m = 0; m < 4; m++) s += b[n] * a[m] * COPERNICUS[(j + n) * (N + 3) + i + m]
  return s / 10
}

export type Loma = ReturnType<typeof crearLoma>
/** Malla fina que sustituye 7 × 7 celdas del relieve. En la orilla coincide exactamente con la malla general. */
export function crearLoma(X0: number, Z0: number, general: (x: number, z: number) => number) {
  const x0 = X0 + I0 * 30, z0 = Z0 + J0 * 30, lado = N * 30, n = N * SUB, a = new Float32Array((n + 1) ** 2)
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = x0 + i * FINO, z = z0 + j * FINO, base = general(x, z), orilla = Math.min(i, j, n - i, n - j) * FINO
    const [u, v] = aLocal(x, z), w = suave(0, 42, orilla), natural = base + (cubica(i / SUB, j / SUB) - base) * w
    a[j * (n + 1) + i] = base + (PLAZA + labrar(u, v, natural - PLAZA) - base) * suave(0, 24, orilla)
  }
  const en = (x: number, z: number) => x > x0 && z > z0 && x < x0 + lado && z < z0 + lado
  const alturaEn = (x: number, z: number) => {
    if (!en(x, z)) return general(x, z)
    const fx = (x - x0) / FINO, fz = (z - z0) / FINO, i = Math.min(n - 1, Math.floor(fx)), j = Math.min(n - 1, Math.floor(fz)), tx = fx - i, tz = fz - j, k = j * (n + 1) + i
    const b = a[k + 1], c = a[k + n + 1]
    return tx + tz <= 1 ? a[k] + tx * (b - a[k]) + tz * (c - a[k]) : a[k + n + 2] + (1 - tx) * (c - a[k + n + 2]) + (1 - tz) * (b - a[k + n + 2])
  }
  return {
    alturaEn, n, x0, z0, paso: FINO, alturas: a,
    /** Dice si una celda de la malla general queda sustituida. */
    cubre: (i: number, j: number) => i >= I0 && i < I0 + N && j >= J0 && j < J0 + N,
  }
}

/** En el mirador la calle no lleva banquetas. */
export const sinBanqueta = (x: number, z: number) => { const [u, v] = aLocal(x, z); return u > -70 && u < 34 && v > -80 && v < 36 }

type Trazo = { tipo: number; nombre: string; pts: P2[] }
/** Parte Avenida Monumento en la plaza y corrige su curva con la foto aérea. Se llama antes de dibujar las calles. */
export function corregirAvenida(lineas: Trazo[]) {
  const k = lineas.findIndex(l => l.nombre === 'Avenida Monumento' && l.pts.some(([x, z]) => Math.hypot(x - 1636.4, z - 4.6) < 8)); if (k < 0) return
  const l = lineas[k], enLocal = l.pts.map(([x, z]) => aLocal(x, z)), densificar = (p: P2[]) => {
    const s: P2[] = [p[0]]
    for (let i = 1; i < p.length; i++) { const m = Math.max(1, Math.ceil(Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) / 2.5)); for (let t = 1; t <= m; t++) s.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t / m, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t / m]) }
    return s
  }
  const llega = enLocal.findIndex(([u, v]) => v > 20 && u > -40), sale = enLocal.findIndex(([u, v], i) => i > llega && v < -44 && u < -14); if (llega < 0 || sale < 0) return
  const a = densificar([...enLocal.slice(0, llega), ...SUBIDA.slice(2).map(p => [p[0], p[1]] as P2)]), b = densificar([...SALIDA.slice(0, 1).map(p => [p[0], p[1]] as P2), ...enLocal.slice(sale)])
  lineas.splice(k, 1, { ...l, pts: a.map(p => aMundo(...p)) }, { ...l, pts: b.map(p => aMundo(...p)) })
}
