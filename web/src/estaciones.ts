import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js'
import { lowPower, mulberry, parchar, tint, type AlturaEn } from './comun'
import type { Datos } from './edificios'

/**
 * Las dos centrales de autobuses de Querétaro y Calderón. Plantas: huellas de Microsoft y Google Open Buildings. Alturas, columnas,
 * tótem y fachadas: estimadas con fotografías que mandó Alexis Reyna (referencia, no incluidas en el repositorio), calculando desde
 * dónde se tomó cada una. Los nombres van en letra sencilla: no se copian logotipos ni el diseño de los autobuses.
 */
type P = [number, number]
type Mat = 'pintura' | 'vidrio' | 'cristal' | 'metal' | 'luz' | 'piso' | 'raya' | 'hoja' | 'letrero'

// Escuadra de cada estación: origen, giro y el piso. X corre de izquierda a derecha visto desde la calle, +Z sale hacia ella.
const SENDA = { o: [-608.25, -6] as P, giro: Math.atan2(-31, 5.25) }
const NORESTE = { o: [-617, -21.75] as P, giro: Math.atan2(5.75, 16.5) }
// Pavimento de cada manzana, hasta la orilla del arroyo de las calles
const PISO_SENDA: P[] = [[-622.6, -10.1], [-600, -17.3], [-586.6, -21.5], [-575.5, -24.6], [-570.3, -2], [-566.5, 10], [-571, 22.5], [-578.6, 26], [-603.2, 34.4], [-609.2, 33.6]]
const PISO_NORESTE: P[] = [[-625.4, -16.2], [-572, -33.2], [-573, -38], [-615.4, -42], [-620, -43.2], [-626.6, -47.5], [-633, -46.6]]
const LOCAL: P[] = [[-581, 0.25], [-571.25, -2], [-576, -22], [-585.75, -19.75]]

const AZUL = 0x22327c, GRIS = 0xcdceca, PANEL = 0xccd3da, AMARILLO = 0xe0aa1c, CONCRETO = 0xb3afa5, ROJO = 0x9e3c32

export function estaciones(ed: Datos, alturaEn: AlturaEn, ocultos: Set<number>) {
  const grupo = new THREE.Group(); grupo.name = 'Centrales de autobuses'
  prepararHuellas(ed, ocultos)

  // ---------- Letreros: un solo lienzo
  const LADO = 1024, lienzo = document.createElement('canvas'); lienzo.width = lienzo.height = LADO
  const k = lienzo.getContext('2d')!; let lx = 0, ly = 0, alto = 0
  const plano = (w: number, h: number, ppm: number, pinta: (k: CanvasRenderingContext2D) => void) => {
    const a = Math.ceil(w * ppm), b = Math.ceil(h * ppm); if (lx + a > LADO) { lx = 0; ly += alto + 4; alto = 0 }
    k.save(); k.translate(lx, ly); k.scale(a / w, b / h); k.textAlign = 'center'; k.textBaseline = 'middle'; pinta(k); k.restore()
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv
    for (let i = 0; i < 4; i++) uv.setXY(i, (lx + uv.getX(i) * a) / LADO, 1 - (ly + (1 - uv.getY(i)) * b) / LADO)
    lx += a + 4; alto = Math.max(alto, b); return g
  }
  const letra = (t: string, x: number, y: number, tam: number, ancho: number, tinta: string) => { k.font = `700 ${tam}px "Helvetica Neue", Arial, sans-serif`; k.fillStyle = tinta; k.fillText(t, x, y, ancho) }

  const focos: THREE.Vector4[] = [] // lámparas: posición y alcance
  const mats = materiales(focos, lienzo)

  /** Junta las piezas de una estación por material para dibujarla en pocas llamadas. */
  const obra = (nombre: string, ficha: string[], base: { o: P; giro: number }, y: number) => {
    const partes: Partial<Record<Mat, THREE.BufferGeometry[]>> = {}
    const pon = (m: Mat, g: THREE.BufferGeometry, hex = 0xffffff) => { (partes[m] ??= []).push(m === 'letrero' ? g.toNonIndexed() : tint(g, hex)) }
    const co = Math.cos(base.giro), si = Math.sin(base.giro)
    const mundo = (x: number, z: number): P => [base.o[0] + x * co + z * si, base.o[1] - x * si + z * co]
    const lleva = (g: THREE.BufferGeometry) => g.rotateY(base.giro).translate(base.o[0], y, base.o[1])
    const caja = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, hex: number, m: Mat = 'pintura') => pon(m, lleva(new THREE.BoxGeometry(Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0)).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)), hex)
    const poste = (x: number, z: number, y0: number, y1: number, r: number, hex: number, lados = 12, m: Mat = 'pintura') => pon(m, lleva(new THREE.CylinderGeometry(r, r, y1 - y0, lados).translate(x, (y0 + y1) / 2, z)), hex)
    /** Barra delgada entre dos puntos. */
    const barra = (a: number[], b: number[], r: number, hex: number, m: Mat = 'metal') => {
      const p = new THREE.Vector3(...a as [number, number, number]), q = new THREE.Vector3(...b as [number, number, number]), d = q.clone().sub(p), l = d.length()
      pon(m, lleva(new THREE.CylinderGeometry(r, r, l, 4).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2)), hex)
    }
    /** Letrero sobre un muro que mira a +Z (giro 0), +X (1), -Z (2) o -X (3). */
    const letrero = (g: THREE.BufferGeometry, x: number, yc: number, z: number, lado = 0) => pon('letrero', lleva(g.rotateY((lado * Math.PI) / 2).translate(x, yc, z)))
    /** Superficie que sigue el terreno; con canto > 0 es una banqueta con guarnición pintada. */
    const losa = (poly: P[], alza: number, hex: number, m: Mat = 'piso', canto = 0, filo = AMARILLO) => {
      const s = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)))
      const tapa = new TessellateModifier(5, 5).modify(new THREE.ShapeGeometry(s).toNonIndexed()).rotateX(-Math.PI / 2), p = tapa.attributes.position
      for (let i = 0; i < p.count; i++) p.setY(i, alturaEn(p.getX(i), p.getZ(i)) + alza)
      tapa.computeVertexNormals(); pon(m, tapa, hex)
      if (!canto) return
      const n = poly.length, giroPos = poly.reduce((a, q, i) => a + q[0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * q[1], 0) > 0 ? 1 : -1
      for (let i = 0; i < n; i++) {
        const a = poly[i], b = poly[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 0.05) continue
        const ya = alturaEn(...a) + alza, yb = alturaEn(...b) + alza, nx = (-dz / l) * giroPos * 0.2, nz = (dx / l) * giroPos * 0.2, g = new THREE.BufferGeometry()
        const v = [a[0], ya - canto, a[1], b[0], yb - canto, b[1], b[0], yb + 0.012, b[1], a[0], ya + 0.012, a[1]], w = [a[0], ya + 0.012, a[1], b[0], yb + 0.012, b[1], b[0] + nx, yb + 0.012, b[1] + nz, a[0] + nx, ya + 0.012, a[1] + nz]
        g.setAttribute('position', new THREE.Float32BufferAttribute([...v, ...w], 3)); g.setIndex(giroPos > 0 ? [0, 2, 1, 0, 3, 2, 4, 6, 5, 4, 7, 6] : [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]); g.computeVertexNormals(); pon('raya', g, filo)
      }
    }
    const cerrar = () => {
      const g = new THREE.Group(); g.name = nombre; g.userData.ficha = ficha
      for (const [m, gs] of Object.entries(partes) as [Mat, THREE.BufferGeometry[]][]) {
        const o = new THREE.Mesh(mergeGeometries(gs)!, mats[m]); o.castShadow = !['piso', 'raya', 'luz', 'letrero'].includes(m); o.receiveShadow = true; if (m === 'piso') o.renderOrder = 1; if (m === 'raya') o.renderOrder = 3; g.add(o)
      }
      grupo.add(g)
    }
    return { pon, caja, poste, barra, letrero, losa, mundo, cerrar, y, giro: base.giro }
  }
  type Obra = ReturnType<typeof obra>

  /** Cancel de aluminio: vidrio con manguetes; `hojas` divide a lo ancho y `mitad` agrega el travesaño de las puertas. */
  const cancel = (q: Obra, x0: number, x1: number, y0: number, y1: number, z: number, hojas: number, marco = 0x2b2d30, mitad = 0) => {
    q.caja(x0, x1, y0, y1, z - 0.12, z + 0.02, 0x27343d, 'vidrio')
    for (let i = 0; i <= hojas; i++) { const x = x0 + ((x1 - x0) * i) / hojas; q.caja(x - 0.035, x + 0.035, y0, y1, z - 0.02, z + 0.05, marco) }
    for (const h of [y0 + 0.03, y1 - 0.03, ...(mitad ? [mitad] : [])]) q.caja(x0, x1, h - 0.035, h + 0.035, z - 0.02, z + 0.05, marco)
  }

  // ---------- Central Senda
  {
    const piso = Math.max(alturaEn(-608, -6), alturaEn(-603, 25), alturaEn(-590, 22), alturaEn(-594, -2)) + 0.43
    const q = obra('Central de Autobuses Senda', ['Calle Querétaro, esquina con Calderón.', 'Planta: Microsoft ML Buildings. Alturas y fachada estimadas con fotos, sin medidas publicadas.'], SENDA, piso)
    const L = 31.4, X = 26.4, Z = -1.5 // largo, inicio de la esquina, muro remetido bajo el faldón
    const w = (ps: P[]) => ps.map(([x, z]) => q.mundo(x, z))

    q.losa(PISO_SENDA, 0.27, CONCRETO)
    // banqueta con la punta del tótem, la isleta del poste amarillo y la rampa de la esquina
    q.losa(w([[-6.8, -5], [-7.4, 4.5], [-6.4, 8.6], [-3.8, 11], [-0.9, 10.6], [1.6, 8], [3.4, 4.9], [5.6, 3], [8.2, 3], [9, 5], [10.3, 6.6], [12, 7.2], [14.4, 6.5], [15.8, 4.7], [17, 3], [26.4, 3], [27.4, 4.7], [29.7, 4.8], [31.6, 4], [33.4, 2.4], [34.2, 0.2], [34.2, -13], [31, -13], [31, -1.8], [1.2, -1.8], [1.2, -5]]), 0.42, 0xbdb9ae, 'piso', 0.17)
    for (const x of [6.4, 18.4, 21.3, 24.2]) q.losa(w([[x, 3], [x + 0.4, 3], [x + 1.9, 6.2], [x + 1.5, 6.2]]), 0.41, AMARILLO, 'raya', 0.16)
    q.losa(w([[30.2, 4.95], [31.9, 4.3], [32.5, 5.5], [30.8, 6.2]]), 0.3, 0x3a6ea8, 'raya')

    // cuerpos y azotea
    q.caja(6.3, X, -0.6, 4.62, Z, -11.2, 0xa9abab); q.caja(1.4, 6.3, -0.6, 4.62, Z, -8.6, 0xd2d4d4); q.caja(X, L - 0.1, -0.6, 4.62, -0.35, -11.2, 0xcfd2d3)
    q.caja(0.1, X, 4.6, 4.7, -0.1, -8.6, 0xc6c4bd); q.caja(6.3, L - 0.1, 4.6, 4.7, -0.1, -13, 0xc6c4bd)
    // faldón de paneles metálicos con sus juntas
    q.caja(0, X, 3.7, 5.1, -0.22, 0, PANEL, 'metal'); q.caja(0, 0.22, 3.7, 5.1, -0.22, -8.6, PANEL, 'metal'); q.caja(0, X, 3.6, 3.72, -0.05, Z, 0xd8caac); q.caja(0.05, 1.4, 3.6, 3.72, Z, -8.6, 0xd8caac)
    for (let i = 1; i < 11; i++) q.caja((X * i) / 11 - 0.02, (X * i) / 11 + 0.02, 3.7, 5.1, -0.1, 0.012, 0x7d858d)
    for (const z of [-2.2, -4.4, -6.6]) q.caja(-0.012, 0.1, 3.7, 5.1, z - 0.02, z + 0.02, 0x7d858d)
    q.caja(5.5, 6.7, 3.66, 5.14, -0.1, 0.4, 0xd5dbe1, 'metal'); q.poste(6.7, 0.1, 3.66, 5.14, 0.3, 0xd5dbe1, 16, 'metal')
    // muro remetido: franja gris, línea roja y cancelería
    q.caja(1.4, X, 2.66, 3.6, Z, Z + 0.04, 0x86847f); q.caja(1.4, X, 2.5, 2.66, Z, Z + 0.1, ROJO); q.caja(1.4, X, 0, 0.56, Z, Z + 0.05, 0x93918b)
    const V: [number, number, number][] = [[2.4, 3.3, 1], [5.6, 6.4, 1], [9.45, 14.1, 3], [16.55, 23.05, 4]]
    for (const [a, b, n] of V) cancel(q, a, b, 0.56, 2.46, Z + 0.06, n)
    for (const [a, b] of [[1.4, 2.4], [6.4, 7.95], [8.75, 9.45]]) q.caja(a, b, 0.56, 2.5, Z, Z + 0.05, 0xb7bec8)
    for (const [a, b, n] of [[3.35, 5.55, 2], [14.15, 16.5, 2], [23.1, 25.2, 2]]) { q.caja(a, b, 0, 2.5, Z, Z + 0.09, ROJO); cancel(q, a + 0.16, b - 0.16, 0.02, 2.24, Z + 0.12, n, 0xe4e5e2, 1.05) }
    cancel(q, 7.98, 8.72, 0.02, 2.4, Z + 0.06, 1, 0xd9dad7, 1.05)
    // esquina: faldón más alto entre dos cilindros
    q.caja(X, L, 3.45, 5.5, -0.45, 0.06, PANEL, 'metal'); q.caja(L - 0.42, L + 0.06, 3.45, 5.5, 0, -4.1, PANEL, 'metal'); q.caja(X, X + 0.3, 3.45, 5.5, 0, -4.1, PANEL, 'metal')
    for (let i = 1; i < 5; i++) { const x = X + 0.35 + ((L - X - 0.7) * i) / 5; q.caja(x - 0.018, x + 0.018, 3.45, 5.5, -0.1, 0.072, 0x7d858d) }
    for (const z of [-1.4, -2.7]) q.caja(L, L + 0.072, 3.45, 5.5, z - 0.018, z + 0.018, 0x7d858d)
    cancel(q, X + 0.4, L - 0.55, 1.1, 3.3, -0.33, 2); q.caja(X, X + 0.05, 0.9, 2.5, -0.5, Z, 0x27343d, 'vidrio')
    q.caja(L - 0.12, L - 0.02, 1.1, 3.3, -0.75, -2.35, 0x27343d, 'vidrio'); for (const z of [-0.75, -2.35]) q.caja(L - 0.12, L + 0.02, 1.1, 3.3, z - 0.04, z + 0.04, 0x2b2d30)
    for (const [x, r] of [[X + 0.1, 0.34], [L - 0.15, 0.43]]) { q.poste(x, -0.05, -0.5, 3.45, r, 0xc3c9cd, 20); q.poste(x, -0.05, 3.45, 5.72, r + 0.04, 0xb9c1c8, 20, 'metal') }
    // reflectores, equipos y la antena de celosía
    for (const x of [1.8, 9.2, 11.4, 18, 25]) { q.caja(x - 0.2, x + 0.2, 5.12, 5.42, -0.55, -0.25, 0x3a3430); q.caja(x - 0.04, x + 0.04, 4.65, 5.15, -0.45, -0.37, 0x55524e) }
    for (const [x, z] of [[8, -5], [13.5, -8], [19, -5.5], [28.5, -7]] as P[]) { q.caja(x - 0.9, x + 0.9, 4.8, 5.75, z - 0.7, z + 0.7, 0xb9bab7, 'metal'); q.poste(x, z, 5.75, 5.85, 0.45, 0x54585a) }
    for (let i = 0; i < 18; i++) {
      const y0 = 4.65 + i * 0.95, y1 = y0 + 0.95, tono = Math.floor(i / 3) % 2 ? 0xe9e9e5 : 0xb23a2e, e = [0, 1, 2].map(j => [10 + Math.cos(j * 2.094) * 0.27, -6 + Math.sin(j * 2.094) * 0.27])
      e.forEach((a, j) => { const b = e[(j + 1) % 3]; q.barra([a[0], y0, a[1]], [a[0], y1, a[1]], 0.035, tono); q.barra([a[0], y1, a[1]], [b[0], y1, b[1]], 0.02, tono); if (!lowPower) q.barra([a[0], y0, a[1]], [b[0], y1, b[1]], 0.018, tono) })
    }

    // tótem de anuncios: el nombre arriba y los paneles que en la foto no se leen, solo con su color
    {
      const x = -3, z0 = -0.95, z1 = 2.35
      for (const z of [z0, z1]) q.poste(x, z, -0.5, 13.5, 0.18, 0xd9dcdc)
      q.caja(x - 0.16, x + 0.16, 5.8, 13.4, z0 + 0.2, z1 - 0.2, 0xb9bcbd)
      const cartel = plano(2.9, 7.6, 70, c => {
        const franja = (y: number, h: number, hex: string) => { c.fillStyle = '#8d9091'; c.fillRect(0, y, 2.9, h); c.fillStyle = hex; c.fillRect(0.04, y + 0.03, 2.82, h - 0.06) }
        franja(0, 2.4, '#2b211f'); letra('SENDA', 1.45, 1.05, 0.82, 2.5, '#f3ece2'); letra('CENTRAL DE AUTOBUSES', 1.45, 1.75, 0.24, 2.5, '#e39a52')
        franja(2.4, 1.3, '#cf7a3c'); franja(3.7, 1.3, '#dfe3e3'); franja(5, 1.3, '#27a1a6'); franja(6.3, 1.3, '#cdab3f')
      })
      q.letrero(cartel.clone(), x + 0.175, 9.6, (z0 + z1) / 2, 1); q.letrero(cartel, x - 0.175, 9.6, (z0 + z1) / 2, 3)
    }
    // poste amarillo con dos reflectores, sobre la isleta
    q.caja(11.7, 12.3, -0.1, 0.4, 4.2, 4.8, 0xd9a21c); q.poste(12, 4.5, 0, 8.7, 0.12, 0xe3ae1f, 10); for (const s of [-1, 1]) { q.caja(12 + s * 0.35 - 0.25, 12 + s * 0.35 + 0.25, 8.65, 8.95, 4.3, 4.75, 0x3b3733); q.caja(12 + s * 0.35 - 0.2, 12 + s * 0.35 + 0.2, 8.62, 8.66, 4.35, 4.7, 0xffffff, 'luz') }
    focos.push(new THREE.Vector4(...punto(q, 12, 5.5, 1.2), 11))
    for (const x of [4.5, 15, 25]) { q.caja(x - 0.5, x + 0.5, 3.57, 3.61, -0.9, -0.7, 0xffffff, 'luz'); focos.push(new THREE.Vector4(...punto(q, x, -0.4, 1.6), 6.5)) }

    // costado de los locales, con su pasillo techado (la foto no dice dónde se tomó: ubicación inferida)
    q.caja(6.3, L, 2.95, 3.4, -11.2, -13.1, 0xe4e2db); q.losa(w([[6.3, -11], [L, -11], [L, -13.6], [6.3, -13.6]]), 0.41, 0xc3beb2, 'piso', 0.15)
    for (let i = 0; i < 8; i++) { const a = 6.7 + i * 3.08; if (i % 3 === 1) q.caja(a, a + 2.7, 0, 2.7, -11.2, -11.27, 0x27343d, 'vidrio'); else { q.caja(a, a + 2.7, 0, 2.7, -11.2, -11.27, 0xb9bbb8, 'metal'); for (let h = 0.2; h < 2.7; h += 0.3) q.caja(a, a + 2.7, h, h + 0.03, -11.27, -11.29, 0x8b8e8d) } }
    q.caja(0.3, 6.3, -0.6, 5.9, -8.62, -16.4, 0xe3e5e4); for (const h of [4.3, 5.2]) { q.caja(6.28, 6.32, h, h + 0.05, -8.7, -16.4, 0xb6b9b8); q.caja(0.3, 6.3, h, h + 0.05, -16.38, -16.42, 0xb6b9b8) }
    q.caja(6.3, 6.4, 0, 0.62, -13.2, -16.4, 0x8d2a26); q.caja(6.3, 6.4, 0, 1.4, -16, -16.4, 0x8d2a26); q.caja(6.28, 6.36, 0.62, 2.7, -13.25, -16, 0x27343d, 'vidrio'); q.caja(6.3, 6.42, 0.62, 2.7, -14.65, -14.72, 0xdedfdc); q.caja(6.3, 7.1, 2.72, 3.12, -13.3, -16.3, 0x8d2a26)
    // cajones con sus topes negros
    for (let i = 0; i < 8; i++) { const x = 8.6 + i * 2.75; q.losa(w([[x - 0.06, -13.8], [x + 0.06, -13.8], [x + 0.06, -19], [x - 0.06, -19]]), 0.285, 0xd9a92a, 'raya'); if (i < 7) q.caja(x + 0.5, x + 2.2, -0.16, 0, -14.6, -14.85, 0x1c1c1e) }
    q.poste(24, -20.4, -0.2, 7.6, 0.09, 0x4a3b32, 8); for (const s of [-1, 1]) { q.caja(24, 24 + s * 1.3, 7.45, 7.52, -20.43, -20.37, 0x3a3634); q.caja(24 + s * 1.3 - 0.25, 24 + s * 1.3 + 0.25, 7.38, 7.5, -20.6, -20.2, 0x26282b); q.caja(24 + s * 1.3 - 0.2, 24 + s * 1.3 + 0.2, 7.34, 7.38, -20.55, -20.25, 0xffffff, 'luz') }
    focos.push(new THREE.Vector4(...punto(q, 24, -19, 0.5), 10))
    // local blanco de caja, sobre su huella
    {
      const [a, b, c, d] = LOCAL, y = alturaEn(-578.5, -10.9) + 0.3, s = new THREE.Shape(LOCAL.map(([x, z]) => new THREE.Vector2(x, -z)))
      q.pon('pintura', new THREE.ExtrudeGeometry(s, { depth: 6.5, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y - 0.6, 0), 0xe5e7e6)
      const filo = (p: P, r: P, h: number, t: number, hex: number, m: Mat, f0 = 0, f1 = 1) => { const dx = r[0] - p[0], dz = r[1] - p[1], l = Math.hypot(dx, dz) * (f1 - f0), f = (f0 + f1) / 2; q.pon(m, new THREE.BoxGeometry(l + 0.04, t, 0.08).rotateY(Math.atan2(-dz, dx)).translate(p[0] + dx * f, y + h, p[1] + dz * f), hex) }
      for (const [p, r] of [[a, b], [b, c], [c, d], [d, a]] as [P, P][]) for (const h of [4.1, 5.1]) filo(p, r, h, 0.05, 0xb3b7b6, 'pintura')
      filo(d, a, 1.4, 2.5, 0x27343d, 'vidrio', 0.12, 0.38)
    }

    autobus(q, 36.4, 5.4, Math.PI / 2 + 0.13, 0xb9bcc0, 0x55606b)
    coche(q, 10, -17.2, 0, 0xe9e9e7); coche(q, 18.3, -17, 0.03, 0x234a9e); coche(q, 21, -17.3, Math.PI, 0xa9acae); coche(q, 28.4, -24, 1.4, 0xe9e9e7); coche(q, 25.6, -24.8, 1.45, 0x2a2c31)
    q.cerrar()
  }

  // ---------- Autobuses del Noreste
  {
    const piso = Math.max(alturaEn(-617, -22), alturaEn(-631, -37), alturaEn(-601, -28), alturaEn(-603, -37)) + 0.3
    const q = obra('Transportes del Norte (Autobuses del Noreste)', ['Al lado de Senda. Sus letreros dicen Noreste, Ómnibus de México y OMEX.', 'Planta: Google Open Buildings. Alturas y columnas estimadas con fotos, sin medidas publicadas.'], NORESTE, piso)
    const w = (ps: P[]) => ps.map(([x, z]) => q.mundo(x, z))
    q.losa(PISO_NORESTE, 0.27, 0xb7b3a9)

    // edificio en L: local bajo al frente, cuerpo principal y el ala que entra bajo el techo
    const muro = (x0: number, x1: number, y1: number, z0: number, z1: number) => {
      q.caja(x0, x1, -0.6, y1, z0, z1, GRIS); q.caja(x0 - 0.03, x1 + 0.03, -0.6, 0.95, z0 + 0.03, z1 - 0.03, AZUL); q.caja(x0 - 0.035, x1 + 0.035, 1.03, 1.1, z0 + 0.035, z1 - 0.035, AZUL)
      q.caja(x0 + 0.2, x1 - 0.2, y1 - 0.02, y1 + 0.01, z0 - 0.2, z1 + 0.2, 0xbdbab2)
    }
    muro(-9, 0, 4.5, -3.6, -19); muro(-9, 0, 3.1, 0, -3.6); muro(0, 5.1, 3.9, -9, -19); q.caja(4.8, 5.12, 3.9, 4.75, -11.2, -16, GRIS); q.caja(0, 5.1, 3.9, 4.05, -9, -9.25, GRIS)
    q.caja(-9.1, 0.1, 2.35, 3.2, 0.12, -0.2, 0xc9cbc6) // cenefa del local bajo
    cancel(q, -6.9, -4.6, 0.35, 2.15, 0.06, 2, 0xe4e5e2); cancel(q, -4.1, -2, 0.02, 2.2, 0.06, 2, 0xe4e5e2, 1.05); cancel(q, 1.1, 4.1, 0.75, 2.5, -8.94, 2, 0xc9cbc8)
    const costado = (x: number, z0: number, z1: number, y0: number, y1: number) => { q.caja(x, x + 0.07, y0, y1, z0, z1, 0x27343d, 'vidrio'); for (const z of [z0, (z0 + z1) / 2, z1]) q.caja(x, x + 0.1, y0, y1, z - 0.035, z + 0.035, 0xdcdedb); for (const h of [y0, y1]) q.caja(x, x + 0.1, h - 0.035, h + 0.035, z0, z1, 0xdcdedb) }
    costado(0, -2.6, -3.9, 0.75, 2.4); costado(0, -5.2, -7.8, 0.02, 2.35); costado(5.1, -10.6, -13, 0.75, 2.5); costado(5.1, -15.2, -17.4, 0.75, 2.5)

    // techo de andenes: faldón claro, estructura azul por debajo y cinco columnas
    const A = -0.5, B = 17.7, F = 1, G = -10.6, C = 4.75, T = 6.25
    q.caja(A, B, C, T, F - 0.16, F, 0xcdd0d1); q.caja(A, B, C, T, G, G + 0.16, 0xcdd0d1); q.caja(A, A + 0.16, C, T, F, G, 0xcdd0d1); q.caja(B - 0.16, B, C, T, F, G, 0xcdd0d1)
    q.caja(A + 0.1, B - 0.1, 5.88, 5.96, F - 0.1, G + 0.1, 0x9fa6ad, 'metal'); q.caja(A + 0.1, B - 0.1, 5.84, 5.88, F - 0.1, G + 0.1, 0x3b404c)
    const acero = 0x1d2849
    for (const z of [0.4, -3.2, -6.8, -10]) { for (const y of [4.86, 5.62]) q.caja(A + 0.2, B - 0.2, y, y + 0.09, z - 0.05, z + 0.05, acero, 'metal'); const n = lowPower ? 8 : 16; for (let i = 0; i < n; i++) { const a = A + 0.3 + ((B - A - 0.6) * i) / n, b = A + 0.3 + ((B - A - 0.6) * (i + 1)) / n; q.barra([a, i % 2 ? 5.65 : 4.9, z], [b, i % 2 ? 4.9 : 5.65, z], 0.045, acero) } }
    for (let i = 0; i <= 11; i++) { const x = A + 0.4 + ((B - A - 0.8) * i) / 11; q.caja(x - 0.06, x + 0.06, 5.68, 5.84, F - 0.2, G + 0.2, acero, 'metal') }
    const columna = (x: number, z: number, h = 0.3) => { q.caja(x - h, x + h, -0.4, C + 0.15, z - h, z + h, 0xcccec9); q.caja(x - h - 0.02, x + h + 0.02, -0.4, 1.25, z - h - 0.02, z + h + 0.02, AZUL); q.caja(x - h - 0.02, x + h + 0.02, 1.37, 1.44, z - h - 0.02, z + h + 0.02, AZUL) }
    columna(0.15, -0.35, 0.35); columna(16.9, -0.6, 0.36); columna(16.9, -9.6); columna(11.4, -9.6); columna(5.1, -9.6)
    for (const [x, z] of [[3, -4], [8, -2.6], [8, -7.6], [14.4, -2.6], [14.4, -7.6]] as P[]) q.caja(x - 0.6, x + 0.6, 4.72, 4.8, z - 0.12, z + 0.12, 0xffffff, 'luz')
    for (const [x, z] of [[3, -4.5], [8.5, -5], [14.5, -5]] as P[]) focos.push(new THREE.Vector4(...punto(q, x, z, 1.8), 6.5))
    // nombres en letra sencilla, al frente y al costado oriente
    const nombre = (t: string, ancho: number, tam: number) => plano(ancho, 0.8, 90, () => letra(t, ancho / 2, 0.42, tam, ancho - 0.1, '#2b39a6'))
    const NOMBRES: [string, number, number, number][] = [['NORESTE', 3.1, 0.62, 3], ['ÓMNIBUS DE MÉXICO', 5.2, 0.52, 9.2], ['OMEX', 2, 0.62, 15.6]]
    for (const [t, a, tam, x] of NOMBRES) { const g = nombre(t, a, tam); q.letrero(g.clone(), x, 5.55, F + 0.02); q.letrero(g.scale(0.72, 0.8, 1), B + 0.02, 5.55, F - 0.4 - ((x - 1) / 16.6) * 11, 1) }

    // isletas con guarnición, rayas del paso y autobuses
    q.losa(w([[16.1, 0.9], [17.7, 0.9], [17.7, -11], [16.1, -11]]), 0.42, 0xb9b5aa, 'piso', 0.16); q.losa(w([[10.6, -3], [12.2, -3], [12.2, -11], [10.6, -11]]), 0.42, 0xb9b5aa, 'piso', 0.16)
    for (let i = 0; i < 19; i++) { const x = 0.2 + i * 1.02; q.losa(w([[x, 1.3], [x + 0.5, 1.3], [x + 0.85, 3], [x + 0.35, 3]]), 0.285, i % 2 ? 0xd9a45c : 0xd98a3c, 'raya') }
    autobus(q, 8, -9, 0, 0xd3cfc4, 0x9a8f7a); autobus(q, 14.3, -8.8, 0.06, 0x9aa6b8, 0x33507f)
    coche(q, -3.5, 5.6, Math.PI / 2, 0xf0f0ee, true); coche(q, 3.6, 5.4, Math.PI / 2 + 0.03, 0xf0f0ee, true)
    const orilla = (t: number, d: number): P => [18.5 + t * 0.909 - d * 0.416, -13.8 + t * 0.416 + d * 0.909] // la orilla norte va sesgada respecto al techo
    for (const [t, c] of [[3.2, 0x9c2323], [6, 0x2b2d31], [8.8, 0x33404f], [11.6, 0x2b2d31], [17.2, 0xb9bcc0], [20, 0xe9e9e7]]) coche(q, ...orilla(t, 4.2), -0.43, c)
    // árboles al fondo del estacionamiento (ilustrativos)
    const r = mulberry(19)
    for (const [d, t] of [[4.4, 1.8], [10, 2.2], [15.5, 1.9], [21.5, 1.7]]) {
      const [x, z] = orilla(d, 0.7)
      q.poste(x, z, -0.4, 2.8, 0.14, 0x6b5846, 7)
      for (let i = 0; i < (lowPower ? 5 : 8); i++) { const g = new THREE.IcosahedronGeometry(t * (0.5 + r() * 0.25), lowPower ? 1 : 2), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const f = 0.84 + 0.3 * Math.abs(Math.sin(p.getX(j) * 7 + p.getY(j) * 5 + p.getZ(j) * 6)); p.setXYZ(j, p.getX(j) * f, p.getY(j) * f * 0.9, p.getZ(j) * f) } g.computeVertexNormals(); const [mx, mz] = q.mundo(x + (r() - 0.5) * t * 1.5, z + (r() - 0.5) * t * 1.5); q.pon('hoja', g.translate(mx, q.y + 3 + t * (0.2 + r() * 0.9), mz), [0x4f7033, 0x5b7c3a, 0x46662e][i % 3]) }
    }
    q.cerrar()
  }
  return { grupo }
}
type Pieza = { pon: (m: Mat, g: THREE.BufferGeometry, hex?: number) => void; mundo: (x: number, z: number) => P; y: number; giro: number }
const punto = (q: Pieza, x: number, z: number, h: number): [number, number, number] => { const [a, b] = q.mundo(x, z); return [a, q.y + h, b] }

/** Autobús foráneo genérico de 12.5 m, sin marca. Con giro 0 mira hacia +Z de la escuadra. */
function autobus(q: Pieza, x: number, z: number, giro: number, claro: number, franja: number) {
  const [mx, mz] = q.mundo(x, z), pon = (m: Mat, g: THREE.BufferGeometry, hex: number) => q.pon(m, g.rotateY(giro + q.giro).translate(mx, q.y - 0.12, mz), hex)
  const s = new THREE.Shape(), F = 6.2 // perfil de costado: x hacia el frente
  s.moveTo(-F, 0.45); s.lineTo(F - 0.25, 0.45); s.quadraticCurveTo(F, 0.5, F, 0.9); s.lineTo(F - 0.1, 1.5); s.quadraticCurveTo(F - 0.3, 3, F - 0.9, 3.5); s.lineTo(-F + 0.15, 3.55); s.quadraticCurveTo(-F, 3.5, -F, 3.2); s.closePath()
  pon('metal', new THREE.ExtrudeGeometry(s, { depth: 2.5, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -1.25).rotateY(-Math.PI / 2), claro)
  const v = new THREE.Shape(); v.moveTo(F + 0.02, 1.52); v.quadraticCurveTo(F - 0.2, 2.95, F - 0.78, 3.42); v.lineTo(F - 0.95, 3.3); v.lineTo(F - 0.35, 1.5); v.closePath()
  pon('cristal', new THREE.ExtrudeGeometry(v, { depth: 2.3, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -1.15).rotateY(-Math.PI / 2), 0x1f2a32)
  pon('cristal', new THREE.BoxGeometry(2.54, 1.05, 10.3).translate(0, 2.55, -0.45), 0x1f2a32); pon('metal', new THREE.BoxGeometry(2.53, 0.5, 11.6).translate(0, 1.2, -0.2), franja)
  pon('metal', new THREE.BoxGeometry(1.7, 0.22, 3).translate(0, 3.62, -1.4), claro); pon('pintura', new THREE.BoxGeometry(2.3, 0.22, 0.1).translate(0, 0.55, F - 0.02), 0x2c2e31)
  for (const a of [-1.13, 1.13]) {
    for (const b of [3.7, -3.2, -4.5]) { pon('pintura', new THREE.CylinderGeometry(0.5, 0.5, 0.3, 14).rotateZ(Math.PI / 2).translate(a, 0.5, b), 0x17181a); pon('metal', new THREE.CylinderGeometry(0.24, 0.24, 0.32, 10).rotateZ(Math.PI / 2).translate(a, 0.5, b), 0xb9bcbf) }
    pon('metal', new THREE.BoxGeometry(0.16, 0.62, 0.22).translate(a * 1.28, 2.5, F + 0.02), 0x2a2c2f); pon('metal', new THREE.BoxGeometry(0.34, 0.05, 0.05).translate(a * 1.16, 2.85, F - 0.2), 0x2a2c2f); pon('luz', new THREE.BoxGeometry(0.42, 0.16, 0.06).translate(a * 0.78, 0.92, F + 0.0), 0xe9ecec)
  }
}

/** Coche genérico; el de sitio lleva franja verde. */
function coche(q: Pieza, x: number, z: number, giro: number, hex: number, taxi = false) {
  const [mx, mz] = q.mundo(x, z), pon = (m: Mat, g: THREE.BufferGeometry, c: number) => q.pon(m, g.rotateY(giro + q.giro).translate(mx, q.y - 0.12, mz), c)
  const s = new THREE.Shape(); s.moveTo(-2.15, 0.35); s.lineTo(2.1, 0.35); s.quadraticCurveTo(2.2, 0.6, 2.05, 0.75); s.lineTo(1.1, 0.95); s.lineTo(-1.75, 1.02); s.lineTo(-2.2, 0.92); s.closePath()
  pon('metal', new THREE.ExtrudeGeometry(s, { depth: 1.7, bevelEnabled: false, curveSegments: 3 }).translate(0, 0, -0.85).rotateY(-Math.PI / 2), hex)
  const c = new THREE.Shape(); c.moveTo(1.15, 0.92); c.lineTo(0.45, 1.44); c.lineTo(-1, 1.46); c.lineTo(-1.75, 0.98); c.closePath()
  pon('cristal', new THREE.ExtrudeGeometry(c, { depth: 1.5, bevelEnabled: false }).translate(0, 0, -0.75).rotateY(-Math.PI / 2), 0x1f2a32); pon('metal', new THREE.BoxGeometry(1.4, 0.05, 1.4).translate(0, 1.47, -0.3), hex)
  if (taxi) { pon('pintura', new THREE.BoxGeometry(1.74, 0.16, 3.6).translate(0, 0.78, -0.1), 0x2f7d46); pon('pintura', new THREE.BoxGeometry(0.5, 0.16, 0.2).translate(0, 1.57, -0.2), 0xe8c33a) }
  for (const a of [-0.78, 0.78]) for (const b of [-1.35, 1.35]) pon('pintura', new THREE.CylinderGeometry(0.32, 0.32, 0.2, 10).rotateZ(Math.PI / 2).translate(a, 0.32, b), 0x17181a)
}

function materiales(focos: THREE.Vector4[], lienzo: HTMLCanvasElement): Record<Mat, THREE.Material> {
  const M = (roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness, ...extra })
  const t = new THREE.CanvasTexture(lienzo); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  // de noche cada lámpara baña lo que tiene cerca
  const uniforms = { uFocos: { value: focos } }, fPars = 'uniform vec4 uFocos[8]; float bano() { float s = 0.0; for (int i = 0; i < 8; i++) { vec3 d = vMundo - uFocos[i].xyz; s += exp(-dot(d, d) / (uFocos[i].w * uFocos[i].w)); } return min(s, 1.3); }'
  const luz = (f: string) => `totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.84, 0.62) * uNoche * (0.05 + ${f} * bano());`
  const M8 = <T extends THREE.Material>(m: T, clave: string, f: string, color = '') => parchar(m, { clave: `est-${clave}`, uniforms, fPars, color, emisivo: luz(f) })
  const offset = (n: number) => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n })
  return {
    pintura: M8(M(0.86), 'pintura', '0.62'),
    metal: M8(M(0.42, { metalness: 0.2 }), 'metal', '0.5'),
    hoja: M8(M(0.95), 'hoja', '0.3', 'diffuseColor.rgb *= 0.6 + 0.8 * texture2D(uRuido, vMundo.xy / 3.1 + vMundo.z / 4.7).g;'),
    // concreto con juntas cada 3 m y manchas de aceite
    piso: M8(M(0.93, offset(2)), 'piso', '0.75', /* glsl */`{
      vec2 wp = vMundo.xz, r = vec2(wp.x * 0.944 - wp.y * 0.329, wp.x * 0.329 + wp.y * 0.944) / 3.1; float n = texture2D(uRuido, wp / 23.0).r, m = texture2D(uRuido, wp / 5.3).g;
      diffuseColor.rgb *= 0.84 + 0.2 * n + 0.14 * m; diffuseColor.rgb *= 1.0 - 0.2 * smoothstep(0.64, 0.84, m * 0.6 + texture2D(uRuido, wp / 11.0).b * 0.4);
      vec2 j = abs(fract(r) - 0.5), an = fwidth(r); float lejos = 1.0 - smoothstep(0.06, 0.4, max(an.x, an.y));
      diffuseColor.rgb *= 1.0 - 0.26 * lejos * max(smoothstep(0.492 - an.x, 0.5, j.x), smoothstep(0.492 - an.y, 0.5, j.y));
    }`),
    raya: M8(M(0.9, { side: THREE.DoubleSide, ...offset(5) }), 'raya', '0.7', 'diffuseColor.rgb *= 0.78 + 0.34 * texture2D(uRuido, vMundo.xz / 3.7).g;'),
    vidrio: parchar(M(0.14, { metalness: 0.1 }), { clave: 'est-vidrio', emisivo: 'totalEmissiveRadiance += vec3(1.0, 0.82, 0.56) * uNoche * (0.2 + 0.5 * texture2D(uRuido, vMundo.xz / 9.0 + vMundo.y / 7.0).r);' }),
    cristal: M(0.14, { metalness: 0.1 }), // vidrios de coches y autobuses: de noche quedan apagados
    luz: parchar(M(0.4), { clave: 'est-luz', emisivo: 'totalEmissiveRadiance += vec3(1.0, 0.95, 0.85) * uNoche * 2.4;' }),
    letrero: parchar(new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.55, ...offset(3) }), { clave: 'est-letrero', emisivo: 'totalEmissiveRadiance += diffuseColor.rgb * uNoche * 0.8;' }),
  }
}

/** Quita los edificios genéricos que ocupan las estaciones y deja sus huellas como muros para el modo a pie. */
function prepararHuellas(ed: Datos, ocultos: Set<number>) {
  const cerca = (x: number, z: number) => { let b = -1, bd = 2.5; for (let i = 0; i < ed.n; i++) { const d = Math.hypot(ed.centros[i * 2] - x, ed.centros[i * 2 + 1] - z); if (d < bd) { bd = d; b = i } } if (b >= 0) ocultos.add(b); return b }
  const senda = cerca(-599, 5.2); cerca(-578.5, -10.9)
  const anuncio = cerca(-614.9, -9.6), techo = [cerca(-606.2, -30.8), cerca(-614.1, -27.4)], edificio = cerca(-621.2, -30.2)
  const mover = (b: number, p: P[]) => { // una huella de cuatro lados cambia de lugar; aquí solo sirve para no atravesar muros
    if (b < 0 || ed.conteo[b] !== 4) return
    p.forEach(([x, z], i) => { ed.xy[(ed.inicio[b] + i) * 2] = Math.round(x * 4); ed.xy[(ed.inicio[b] + i) * 2 + 1] = Math.round(z * 4) })
    const xs = p.map(a => a[0]), zs = p.map(a => a[1]); ed.cajas.set([Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], b * 4)
  }
  const nada = (b: number) => { if (b >= 0) ed.cajas.set([0, 0, -9, -9], b * 4) } // bajo el techo de andenes se puede caminar
  if (edificio < 0) { mover(techo[0], [[-617, -21.75], [-625.75, -19], [-631.5, -37], [-623, -39.8]]); mover(anuncio, [[-619.5, -30.5], [-615.25, -31.75], [-618.25, -41.25], [-622.5, -39.9]]) } else { techo.forEach(nada); nada(anuncio) }
  // la caja de Senda cubre las dos manzanas para que no caigan árboles de banqueta en los andenes; el muro sigue siendo su huella
  if (senda >= 0) ed.cajas.set([-632, -46, -571, 33], senda * 4)
}
