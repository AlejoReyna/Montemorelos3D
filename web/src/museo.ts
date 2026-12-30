import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mulberry } from './comun'

/**
 * Museo Histórico Valle del Pilón, a partir de fotografías de referencia que dio Alexis Reyna (no se incluyen en el repositorio).
 * Largo y fondo salen de la huella de OpenStreetMap; la planta en U, con el patio al noroeste, del mapa de alturas de Google
 * (2023). La altura de cada parte, los vanos y la escalinata se estimaron de las fotos: no hay medidas publicadas.
 * +Z es el frente, +X la derecha de quien sale por la puerta, metros, y = 0 en la terraza.
 */
export const MUSEO = { rumbo: Math.atan2(0.809, 0.588), ancho: 38.4, fondo: 28.8, terraza: 7 }
const ALA = 8, X = MUSEO.ancho / 2, Z = MUSEO.fondo / 2, XI = X - ALA // medio ancho, medio fondo y cara interior de las alas
const H = 9, HC = 8.5, PLANTA = 4.35                                   // alas, cuerpo central y primer piso
const ARCADA = Z - 0.9, MURO = ARCADA - 3.1, GALERIA = 2.6              // frente de la arcada, muro detrás de ella y fondo de las galerías del patio
const PATIO = 1.2                                                      // muro del cuerpo central hacia el patio

type Mat = 'estuco' | 'ladrillo' | 'crema' | 'marco' | 'vidrio' | 'madera' | 'herreria' | 'azotea' | 'adoquin' | 'pasto' | 'hoja' | 'tronco'

export function museo({ estuco }: { estuco: THREE.MeshStandardMaterial }) {
  const partes: Partial<Record<Mat, THREE.BufferGeometry[]>> = {}
  /** Agrega una pieza con la textura repetida por metro, según la cara. */
  const pieza = (m: Mat, geo: THREE.BufferGeometry) => {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2)
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i))
      uv[i * 2] = ax > az && ax > ay ? p.getZ(i) : p.getX(i); uv[i * 2 + 1] = ay > ax && ay > az ? p.getZ(i) : p.getY(i)
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); (partes[m] ??= []).push(g)
  }
  const caja = (m: Mat, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
    pieza(m, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
  /** Lleva una pieza dibujada de frente (+Z) a un muro: centro (x, z) y giro hacia donde mira. */
  const enMuro = (m: Mat, g: THREE.BufferGeometry, x: number, y: number, z: number, giro: number) => pieza(m, g.rotateY(giro).translate(x, y, z))
  const FRENTE = 0, DER = Math.PI / 2, ATRAS = Math.PI, IZQ = -Math.PI / 2

  /** Contorno de vano con arco rebajado. */
  const vano = (s: THREE.Path, w: number, h: number, flecha: number, y = 0) => {
    s.moveTo(-w / 2, y); s.lineTo(w / 2, y); s.lineTo(w / 2, y + h - flecha); s.quadraticCurveTo(0, y + h + flecha, -w / 2, y + h - flecha); s.lineTo(-w / 2, y); return s
  }
  const extruir = (s: THREE.Shape, d: number) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 6 })
  /** Ventana o puerta con su marco de ladrillo dentado. */
  const ventana = (x: number, y: number, z: number, giro: number, o: { w?: number; h?: number; puerta?: boolean } = {}) => {
    const w = o.w ?? 1.15, h = o.h ?? 2.15, r = 0.36
    const s = vano(new THREE.Shape(), w + 2 * r, h + r + (o.puerta ? 0 : 0.28), 0.2, o.puerta ? 0 : -0.28) as THREE.Shape
    s.holes.push(vano(new THREE.Path(), w, h, 0.16, o.puerta ? 0.001 : 0)); enMuro('ladrillo', extruir(s, 0.13), x, y, z, giro)
    for (let k = 0; k < 4; k++) for (const l of [-1, 1]) enMuro('ladrillo', new THREE.BoxGeometry(0.16, 0.26, 0.12).translate(l * (w / 2 + r + 0.07), 0.2 + (k * (h - 0.2)) / 3.4, 0.06), x, y, z, giro)
    enMuro(o.puerta && w > 1.4 ? 'madera' : 'vidrio', new THREE.ShapeGeometry(vano(new THREE.Shape(), w, h, 0.16) as THREE.Shape, 6).translate(0, 0, 0.03), x, y, z, giro)
    const b = (bw: number, bh: number, bx: number, by: number) => enMuro('marco', new THREE.BoxGeometry(bw, bh, 0.06).translate(bx, by, 0.06), x, y, z, giro)
    b(0.07, h, 0, h / 2); for (const l of [-1, 1]) b(0.08, h - 0.1, l * (w / 2 - 0.04), h / 2 - 0.05); for (const q of [0.03, 0.36, 0.7]) b(w, 0.06, 0, h * q)
  }
  /** Esquina dentada de ladrillo. sx, sz: hacia dónde queda el exterior. */
  const esquina = (x: number, z: number, sx: number, sz: number, alto: number) => {
    for (let k = 0, y = 0; y < alto - 0.05; k++, y += 0.32) {
      const a = k % 2 ? 0.62 : 0.4, b = k % 2 ? 0.4 : 0.62, h = Math.min(0.32, alto - y)
      caja('ladrillo', Math.min(x + sx * 0.05, x - sx * a), Math.max(x + sx * 0.05, x - sx * a), y, y + h, Math.min(z + sz * 0.05, z - sz * b), Math.max(z + sz * 0.05, z - sz * b))
    }
  }
  /** Muro de arcos de `n` claros centrado en el origen, visto de frente. */
  const arcada = (largo: number, n: number, y0: number, alto: number, x: number, z: number, giro: number, barandal: boolean) => {
    const paso = largo / n, a = paso * 0.37, arranque = alto * 0.56, sube = alto * 0.22
    const s = new THREE.Shape(); s.moveTo(-largo / 2, 0); s.lineTo(largo / 2, 0); s.lineTo(largo / 2, alto); s.lineTo(-largo / 2, alto)
    for (let k = 0; k < n; k++) {
      const c = -largo / 2 + paso * (k + 0.5), p = new THREE.Path()
      p.moveTo(c - a, 0.001); p.lineTo(c + a, 0.001); p.lineTo(c + a, arranque); p.absellipse(c, arranque, a, sube, 0, Math.PI, false); p.lineTo(c - a, 0.001); s.holes.push(p)
      enMuro('crema', new THREE.BoxGeometry(0.26, 0.42, 0.56).translate(c, arranque + sube + 0.16, -0.22), x, y0, z, giro) // clave
      if (barandal) barrotes(c, 2 * a, x, y0, z, giro)
    }
    enMuro('ladrillo', new THREE.ExtrudeGeometry(s, { depth: 0.45, bevelEnabled: false, curveSegments: 12 }).translate(0, 0, -0.45), x, y0, z, giro)
    for (let k = 0; k <= n; k++) { // impostas
      const w = k % n ? paso - 2 * a : paso / 2 - a, c = -largo / 2 + paso * k + (k === 0 ? w / 2 : k === n ? -w / 2 : 0)
      enMuro('crema', new THREE.BoxGeometry(w + 0.12, 0.16, 0.57).translate(c, arranque, -0.225), x, y0, z, giro)
    }
  }
  const barrotes = (c: number, w: number, x: number, y: number, z: number, giro: number, d = -0.22) => {
    for (const h of [0.12, 0.95]) enMuro('herreria', new THREE.BoxGeometry(w, 0.05, 0.05).translate(c, h, d), x, y, z, giro)
    for (let k = 0.14; k < w; k += 0.16) enMuro('herreria', new THREE.BoxGeometry(0.022, 0.85, 0.022).translate(c - w / 2 + k, 0.53, d), x, y, z, giro)
  }

  // Alas: dos ventanas por piso al frente, siete en el costado y dos atrás
  for (const l of [-1, 1]) {
    const x0 = Math.min(l * XI, l * X), x1 = Math.max(l * XI, l * X), xc = l * (X - ALA / 2)
    caja('estuco', x0, x1, -2.5, H, -Z, Z)
    for (const [y, h] of [[1.0, 2.2], [PLANTA + 1.05, 2.15]]) {
      for (const d of [-1.65, 1.65]) { ventana(xc + d, y, Z, FRENTE, { h }); ventana(xc + d, y, -Z, ATRAS, { h }) }
      for (let k = 0; k < 7; k++) ventana(l * X, y, -Z + 2.3 + (k * (MUSEO.fondo - 4.6)) / 6, l > 0 ? DER : IZQ, { h })
    }
    for (const sz of [-1, 1]) { esquina(l * X, sz * Z, l, sz, H); esquina(l * XI, sz * Z, -l, sz, H) }
    techo(x0, x1, -Z, Z, H)
  }
  /** Cornisa de ladrillo, pretil y azotea. */
  function techo(x0: number, x1: number, z0: number, z1: number, y: number) {
    const v = 0.14
    caja('ladrillo', x0 - v, x1 + v, y, y + 0.16, z1 - 0.3, z1 + v); caja('ladrillo', x0 - v, x1 + v, y, y + 0.16, z0 - v, z0 + 0.3)
    caja('ladrillo', x0 - v, x0 + 0.3, y, y + 0.16, z0 + 0.3, z1 - 0.3); caja('ladrillo', x1 - 0.3, x1 + v, y, y + 0.16, z0 + 0.3, z1 - 0.3)
    caja('azotea', x0 + 0.3, x1 - 0.3, y - 0.1, y + 0.03, z0 + 0.3, z1 - 0.3)
  }

  // Cuerpo central: siete vanos por piso, con la puerta al centro
  caja('estuco', -XI, XI, -2.5, HC, PATIO, MURO); techo(-XI, XI, PATIO - GALERIA, MURO, HC)
  const paso = (2 * XI) / 7
  for (let k = -3; k <= 3; k++) {
    if (k) ventana(k * paso, 0.75, MURO, FRENTE, { h: 2.2 }); else ventana(0, 0, MURO, FRENTE, { w: 1.7, h: 2.9, puerta: true })
    ventana(k * paso, PLANTA + 0.05, MURO, FRENTE, { h: k ? 2.35 : 2.7, w: k ? 1.15 : 1.35, puerta: true })
  }
  // arcada del frente con terraza encima
  arcada(2 * XI, 7, 0, PLANTA, 0, ARCADA, FRENTE, false)
  caja('crema', -XI, XI, PLANTA - 0.14, PLANTA + 0.05, MURO, ARCADA + 0.12); caja('azotea', -XI, XI, -2.5, 0.02, MURO, ARCADA)
  for (let k = 0; k <= 7; k++) {
    const x = THREE.MathUtils.clamp(-XI + k * paso, -XI + 0.3, XI - 0.3)
    caja('ladrillo', x - 0.27, x + 0.27, PLANTA + 0.05, PLANTA + 1.05, ARCADA - 0.5, ARCADA + 0.02); caja('crema', x - 0.32, x + 0.32, PLANTA + 1.05, PLANTA + 1.15, ARCADA - 0.55, ARCADA + 0.07)
    if (k < 7) barrotes(-XI + (k + 0.5) * paso, paso - 0.5, 0, PLANTA + 0.05, ARCADA, FRENTE)
  }

  // Patio: galerías de dos pisos con arcos de ladrillo en los tres lados
  const zg = PATIO - GALERIA, xg = XI - GALERIA, largo = zg + Z - 1.6
  for (const [y, h] of [[0, PLANTA], [PLANTA, HC - PLANTA]]) {
    arcada(2 * xg, 5, y, h, 0, zg, ATRAS, y > 0)
    for (let k = -2; k <= 2; k++) ventana((k * 2 * xg) / 5, y, PATIO, ATRAS, { h: 2.3, puerta: true })
    for (const l of [-1, 1]) {
      const zc = zg - largo / 2
      arcada(largo, 3, y, h, l * xg, zc, l > 0 ? IZQ : DER, y > 0)
      for (let k = -1; k <= 1; k++) ventana(l * XI, y, zc + (k * largo) / 3, l > 0 ? IZQ : DER, { h: 2.3, puerta: true })
      caja('estuco', Math.min(l * xg, l * XI), Math.max(l * xg, l * XI), y, y + h, zg - largo - 0.3, zg - largo)
    }
  }
  caja('crema', -XI, XI, PLANTA - 0.15, PLANTA + 0.02, zg, PATIO)
  for (const l of [-1, 1]) {
    const x0 = Math.min(l * xg, l * XI), x1 = Math.max(l * xg, l * XI)
    caja('crema', x0, x1, PLANTA - 0.15, PLANTA + 0.02, zg - largo, zg); techo(x0, x1, zg - largo, zg + 0.3, HC)
  }
  caja('adoquin', -XI, XI, -2.5, 0.02, -Z - 3, PATIO)
  for (const x of [-5.5, 5.5]) { // faroles
    pieza('herreria', new THREE.CylinderGeometry(0.05, 0.09, 4.2, 8).translate(x, 2.1, -Z + 1.5)); pieza('herreria', new THREE.CylinderGeometry(0.2, 0.24, 0.3, 8).translate(x, 0.15, -Z + 1.5))
    pieza('crema', new THREE.SphereGeometry(0.2, 10, 8).translate(x, 4.35, -Z + 1.5))
  }

  // Terraza con pasto, muro de contención y dos escalinatas: al centro y a la derecha
  const T = Z + MUSEO.terraza, escalon = (x: number, w: number) => {
    for (let k = 0; k < 5; k++) caja('crema', x - w / 2, x + w / 2, -2.5, -0.02 - k * 0.17, T - 1.8 + k * 0.36, T - 1.44 + k * 0.36)
    for (const l of [-1, 1]) caja('estuco', x + l * (w / 2 + 0.15) - 0.15, x + l * (w / 2 + 0.15) + 0.15, -2.5, 0.12, T - 1.9, T + 0.5)
  }
  const sx = X - 3.2
  for (const [a, b] of [[-X, -1.8], [1.8, sx - 1.5], [sx + 1.5, X]]) {
    caja('estuco', a, b, -2.5, 0.0, T - 0.3, T); caja('pasto', a, b, -2.5, -0.04, Z, T - 0.3)
  }
  caja('crema', -1.8, 1.8, -2.5, 0.01, ARCADA, T - 1.8); caja('crema', sx - 1.5, sx + 1.5, -2.5, 0.01, Z, T - 1.8); escalon(0, 3.0); escalon(sx, 2.4)
  caja('estuco', -XI, XI, -2.5, 0.0, ARCADA, Z)
  const r = mulberry(21), bola = (x: number, z: number, t: number) => pieza('hoja', new THREE.IcosahedronGeometry(t, 2).scale(1, 0.85, 1).translate(x, t * 0.7, z))
  for (const [x, t] of [[-3.4, 0.75], [3.4, 0.8], [-9.5, 0.55], [9.8, 0.6]]) bola(x, Z + 2.2, t)

  // Palmas: tronco, falda de hojas secas y corona
  for (const [x, z, h] of [[-X - 5, T + 4, 7.5], [-6, -Z - 8, 12], [3, -Z - 10, 13], [10, -Z - 7, 11.5]]) {
    pieza('tronco', new THREE.CylinderGeometry(0.2, 0.34, h + 1.5, 8).translate(x, h / 2 - 0.75, z)); pieza('tronco', new THREE.ConeGeometry(0.9, 1.9, 9, 1, true).translate(x, h - 0.9, z))
    for (let k = 0; k < 22; k++) {
      const cae = -0.75 + r() * 1.6, hoja = new THREE.PlaneGeometry(1.9, 0.75, 3, 1).translate(0.95, 0, 0).rotateX(-Math.PI / 2 + (r() - 0.5)), p = hoja.attributes.position
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - p.getX(i) ** 2 * 0.13)
      hoja.computeVertexNormals(); pieza('hoja', hoja.rotateZ(cae).rotateY(k * 2.4).translate(x, h, z))
    }
  }

  const plano = (color: number, roughness = 0.9, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra })
  const muroMat = estuco.clone(), cremaMat = estuco.clone(); muroMat.color.set(0xd9c08f); cremaMat.color.set(0xd2c5a9)
  for (const m of [muroMat, cremaMat]) { m.map = null; for (const k of ['normalMap', 'roughnessMap'] as const) { const t = m[k]!.clone(); t.repeat.set(0.33, 0.33); m[k] = t } }
  const mats: Record<Mat, THREE.Material> = {
    estuco: muroMat, crema: cremaMat, vidrio: plano(0x3a4a52, 0.18, { metalness: 0.2 }), ladrillo: plano(0xffffff, 0.92, { map: ladrillos() }), marco: plano(0x4a3022, 0.6), madera: plano(0x5a3420, 0.55), herreria: plano(0x1c1e20, 0.5, { metalness: 0.4 }),
    azotea: plano(0xcfcabd), adoquin: plano(0x8a8580), pasto: plano(0x6f8a45, 1), hoja: plano(0x5c7a38, 0.9, { side: THREE.DoubleSide }), tronco: plano(0x7d6a52, 1, { side: THREE.DoubleSide }),
  }
  const g = new THREE.Group(); g.name = 'Museo Histórico Valle del Pilón (aproximado)'
  for (const [k, gs] of Object.entries(partes) as [Mat, THREE.BufferGeometry[]][]) {
    const o = new THREE.Mesh(mergeGeometries(gs)!, mats[k]); o.castShadow = o.receiveShadow = true; g.add(o)
  }
  g.add(letrero()); return g
}

function letrero() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 64; const x = c.getContext('2d')!
  x.fillStyle = '#2a2320'; x.font = '600 46px Georgia, "Times New Roman", serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('MUSEO HISTÓRICO VALLE DEL PILÓN', 512, 34, 1010)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  // franja clara para que se lea sobre el ladrillo
  const m = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 0.6), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }))
  m.position.set(0, PLANTA - 0.45, ARCADA + 0.04); return m
}

/** Aparejo de ladrillo: 1.2 m por lado, hiladas de 10 cm. */
function ladrillos() {
  const L = 384, c = document.createElement('canvas'); c.width = c.height = L; const x = c.getContext('2d')!, r = mulberry(33), h = L / 12, w = L / 5
  x.fillStyle = '#c9b49c'; x.fillRect(0, 0, L, L)
  for (let j = 0; j < 12; j++) for (let i = -1; i < 5; i++) {
    const semilla = mulberry(j * 31 + ((i + 5) % 5) * 7)(); x.fillStyle = `hsl(${13 + semilla * 7}, ${38 + semilla * 12}%, ${44 + mulberry(j * 13 + ((i + 5) % 5) * 3)() * 14}%)`
    x.fillRect((i + (j % 2) / 2) * w + 2, j * h + 2, w - 4, h - 4)
  }
  for (let k = 0; k < 900; k++) { x.fillStyle = `rgba(${r() < 0.5 ? '40,20,10' : '255,235,215'},0.09)`; x.fillRect(r() * L, r() * L, 3, 2) }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 1.2, 1 / 1.2); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t
}
