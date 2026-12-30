import * as THREE from 'three'
import { lowPower, mulberry } from './comun'

/** Texturas de color y relieve dibujadas por código, repetibles sin costura. El color de cada pieza lo multiplica el color de sus vértices. */
export type Acabado = 'sillar' | 'aplanado' | 'lamina' | 'madera' | 'concreto' | 'balasto'
type Punto = { h: number; r: number; g: number; b: number }

/** Metros que cubre una repetición de cada textura. */
const MEDIDA: Record<Acabado, number> = { sillar: 1.5, aplanado: 3.6, lamina: 2.4, madera: 1.2, concreto: 4, balasto: 1.6 }
/** Profundidad del relieve, en metros. */
const FONDO: Record<Acabado, number> = { sillar: 0.05, aplanado: 0.012, lamina: 0.018, madera: 0.008, concreto: 0.014, balasto: 0.045 }

const lisa = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Ruido de valor periódico: n celdas por repetición. */
const ruido = (semilla: number) => {
  const r = mulberry(semilla), T = Float32Array.from({ length: 4096 }, () => r())
  const en = (i: number, j: number, n: number, k: number) => T[((((i % n) + n) % n) * 131 + (((j % n) + n) % n) * 977 + k * 389) & 4095]
  const uno = (u: number, v: number, nu: number, nv = nu, k = 0) => {
    const x = u * nu, y = v * nv, i = Math.floor(x), j = Math.floor(y), a = lisa(0, 1, x - i), b = lisa(0, 1, y - j), e = (p: number, q: number) => T[((((p % nu) + nu) % nu) * 131 + (((q % nv) + nv) % nv) * 977 + k * 389) & 4095]
    return (e(i, j) * (1 - a) + e(i + 1, j) * a) * (1 - b) + (e(i, j + 1) * (1 - a) + e(i + 1, j + 1) * a) * b
  }
  const fbm = (u: number, v: number, n: number, octavas: number, k = 0) => { let s = 0, p = 0.5, t = 0; for (let o = 0; o < octavas; o++) { s += p * uno(u, v, n << o, n << o, k + o); t += p; p *= 0.55 } return s / t }
  /** Distancia a las dos semillas más cercanas de un mosaico irregular, y un valor propio de la celda. */
  const celdas = (u: number, v: number, n: number) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9, id = 0
    for (let p = i - 1; p <= i + 1; p++) for (let q = j - 1; q <= j + 1; q++) { const d = Math.hypot(p + en(p, q, n, 1) - x, q + en(p, q, n, 2) - y); if (d < a) { b = a; a = d; id = en(p, q, n, 3) } else if (d < b) b = d }
    return { a, b, id }
  }
  return { uno, fbm, celdas }
}

const pintores: Record<Acabado, (u: number, v: number, R: ReturnType<typeof ruido>) => Punto> = {
  // piedra partida a golpe: planos grandes, aristas y poros, con vetas ocres y manchas de humedad
  sillar: (u, v, R) => {
    const q = u + (R.fbm(u, v, 4, 3, 9) - 0.5) * 0.12, w = v + (R.fbm(u, v, 4, 3, 5) - 0.5) * 0.12, c = R.celdas(q, w, 5), plano = c.id * 0.5 + R.fbm(u, v, 5, 5) * 0.9, arista = lisa(0, 0.14, c.b - c.a), poro = lisa(0.7, 0.82, R.fbm(u, v, 40, 2, 7))
    const h = plano * 0.75 + arista * 0.07 - poro * 0.14, ocre = lisa(0.45, 0.72, R.fbm(u, v, 3, 4, 13)), gris = lisa(0.55, 0.75, R.fbm(u, v, 5, 4, 17)), t = 0.74 + h * 0.3 - (1 - arista) * 0.02 - poro * 0.14 + (R.uno(u, v, 128, 128, 3) - 0.5) * 0.1
    return { h, r: t * (1 + ocre * 0.02 - gris * 0.12), g: t * (0.985 - ocre * 0.02 - gris * 0.1), b: t * (0.97 - ocre * 0.1 - gris * 0.05) }
  },
  // aplanado de cal: grano fino, parches, chorreados y grietas delgadas
  aplanado: (u, v, R) => {
    const q = u + (R.fbm(u, v, 5, 4, 9) - 0.5) * 0.2, w = v + (R.fbm(u, v, 5, 4, 5) - 0.5) * 0.2, c = R.celdas(q, w, 3), grieta = (1 - lisa(0.004, 0.022, c.b - c.a)) * lisa(0.6, 0.72, R.fbm(u, v, 4, 2, 21))
    const mancha = lisa(0.48, 0.76, R.fbm(u, v, 3, 5, 11)), chorro = lisa(0.55, 0.85, R.uno(u, v, 42, 2, 15)) * 0.5 + lisa(0.6, 0.9, R.uno(u, v, 90, 3, 19)) * 0.3, caida = lisa(0.735, 0.75, R.fbm(u, v, 7, 5, 25)), grano = R.uno(u, v, 160, 160, 3) - 0.5
    const h = R.fbm(u, v, 6, 5) * 0.5 + grano * 0.16 - grieta * 0.5 - caida * 0.4, t = 0.985 - mancha * 0.12 - chorro * 0.1 - grieta * 0.28 - caida * 0.16 + grano * 0.045
    return { h, r: t, g: t * (1 - mancha * 0.025 - caida * 0.05), b: t * (1 - mancha * 0.09 - chorro * 0.04 - caida * 0.14) }
  },
  // lámina acanalada: 32 ondas por repetición, traslapes, clavos y óxido
  lamina: (u, v, R) => {
    const onda = 0.5 + 0.5 * Math.cos(u * 32 * Math.PI * 2), hoja = (u * 3) % 1, tras = v % 1, orilla = 1 - lisa(0, 0.012, hoja), corte = 1 - lisa(0, 0.007, tras)
    const cu = ((u * 16) % 1) - 0.5, cv = ((v * 3 + 0.12) % 1) - 0.5, clavo = 1 - lisa(0.05, 0.11, Math.hypot(cu, cv * 5.33)), chorro = Math.abs(cu) < 0.14 && cv < 0 ? lisa(-0.42, 0, cv) * 0.5 : 0
    const oxido = Math.min(1, lisa(0.66, 0.8, R.fbm(u, v, 12, 4, 11)) * 0.35 + chorro * R.uno(u, v, 16, 3, 4) * 0.6 + clavo * 0.35), lavado = R.fbm(u, v, 3, 4, 7) - 0.5, raya = R.uno(u, v, 96, 4, 9) - 0.5
    const t = 0.8 + onda * 0.16 + lavado * 0.1 + raya * 0.1 - orilla * 0.3 - corte * 0.4
    return { h: onda + orilla * 0.25 + clavo * 0.3 - corte * 0.6, r: t * (1 - oxido * 0.35), g: t * (1 - oxido * 0.1), b: t * (1 - oxido * 0.2) }
  },
  // duelas verticales con veta
  madera: (u, v, R) => {
    const k = Math.floor(u * 8), d = u * 8 - k, junta = 1 - lisa(0, 0.07, Math.min(d, 1 - d)), veta = R.uno(u + R.uno(u, v, 8, 3, 5) * 0.02, v, 120, 3, k), fina = R.uno(u, v, 256, 8, 3), t = 0.78 + R.uno(k / 8 + 0.01, 0, 8, 1, 6) * 0.16 + (veta - 0.5) * 0.3 + (fina - 0.5) * 0.14 - junta * 0.5 - lisa(0.62, 0.8, R.fbm(u, v, 4, 4, 9)) * 0.16
    return { h: 0.6 + (veta - 0.5) * 0.4 - junta, r: t, g: t, b: t }
  },
  // concreto viejo: losas de 2 m, grietas, manchas y agregado a la vista
  concreto: (u, v, R) => {
    const ju = Math.abs(((u * 2 + 0.5) % 1) - 0.5), jv = Math.abs(((v * 2 + 0.5) % 1) - 0.5), junta = 1 - lisa(0.004, 0.012, Math.min(ju, jv)), q = u + (R.fbm(u, v, 6, 4, 9) - 0.5) * 0.18, w = v + (R.fbm(u, v, 6, 4, 5) - 0.5) * 0.18, c = R.celdas(q, w, 4), grieta = (1 - lisa(0.004, 0.026, c.b - c.a)) * lisa(0.56, 0.7, R.fbm(u, v, 3, 3, 21))
    const losa = R.uno((Math.floor(u * 2) + 0.01) / 2, (Math.floor(v * 2) + 0.01) / 2, 2, 2, 8) - 0.5, mancha = R.fbm(u, v, 3, 6, 11) - 0.5, grano = R.uno(u, v, 200, 200, 3) - 0.5, piedra = lisa(0.72, 0.8, R.fbm(u, v, 60, 2, 14)), t = 0.88 + losa * 0.1 + mancha * 0.36 + grano * 0.1 - grieta * 0.42 - junta * 0.4 - piedra * 0.09
    return { h: 0.6 + mancha * 0.5 + grano * 0.12 - grieta * 0.6 - junta * 0.7, r: t, g: t * (1 - mancha * 0.03), b: t * (0.99 - Math.max(0, -mancha) * 0.14) }
  },
  // piedra bola suelta entre los rieles
  balasto: (u, v, R) => {
    const c = R.celdas(u + (R.fbm(u, v, 30, 2, 9) - 0.5) * 0.03, v + (R.fbm(u, v, 30, 2, 6) - 0.5) * 0.03, 30), borde = lisa(0, 0.5, c.b - c.a), f = R.fbm(u, v, 40, 2, 5) - 0.5, t = (0.66 + c.id * 0.28 + f * 0.3) * (0.52 + borde * 0.48)
    return { h: borde * (0.55 + c.id * 0.45), r: t * (1 + (c.id > 0.7 ? 0.02 : 0)), g: t * 0.985, b: t * (c.id > 0.7 ? 0.93 : 0.98) }
  },
}

const lado = lowPower ? 256 : 512
export function texturaDe(tipo: Acabado) {
  const R = ruido(41 + tipo.length * 7), n = lado, H = new Float32Array(n * n), px = new Uint8ClampedArray(n * n * 4), rel = new Uint8ClampedArray(n * n * 4)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const p = pintores[tipo]((x + 0.5) / n, 1 - (y + 0.5) / n, R), i = y * n + x; H[i] = p.h; px[i * 4] = p.r * 255; px[i * 4 + 1] = p.g * 255; px[i * 4 + 2] = p.b * 255; px[i * 4 + 3] = 255 }
  const k = (FONDO[tipo] * n) / MEDIDA[tipo] / 2
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const e = (a: number, b: number) => H[((b + n) % n) * n + ((a + n) % n)], dx = -(e(x + 1, y) - e(x - 1, y)) * k, dy = (e(x, y + 1) - e(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4
    rel[i] = (dx / l) * 127.5 + 127.5; rel[i + 1] = (dy / l) * 127.5 + 127.5; rel[i + 2] = (1 / l) * 127.5 + 127.5; rel[i + 3] = 255
  }
  const t = (d: Uint8ClampedArray, srgb: boolean) => {
    const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!, im = g.createImageData(n, n); im.data.set(d); g.putImageData(im, 0, 0)
    const q = new THREE.CanvasTexture(c); q.wrapS = q.wrapT = THREE.RepeatWrapping; q.anisotropy = 16; if (srgb) q.colorSpace = THREE.SRGBColorSpace; return q
  }
  return { map: t(px, true), normalMap: t(rel, false) }
}

/** Coordenadas de textura en metros, proyectadas según hacia dónde mira cada triángulo. dx y dy corren la textura para que dos piezas no salgan iguales. */
export function mapear(g: THREE.BufferGeometry, tipo: Acabado, dx = 0, dy = 0) {
  const p = g.attributes.position, uv = new Float32Array(p.count * 2), m = MEDIDA[tipo], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  g.computeBoundingBox(); const t = g.boundingBox!.getSize(new THREE.Vector3()), acostada = tipo === 'madera' && t.y < Math.max(t.x, t.z) // la veta sigue el largo de la pieza
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c); const nx = Math.abs(b.x), ny = Math.abs(b.y), nz = Math.abs(b.z)
    for (let k = i; k < i + 3; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), [u, v] = ny > nx && ny > nz ? (nx > nz * 1.001 ? [z, x] : [x, z]) : nx > nz ? [z, y] : [x, y]; uv[k * 2] = (acostada ? v : u) / m + dx; uv[k * 2 + 1] = (acostada ? u : v) / m + dy }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g
}
