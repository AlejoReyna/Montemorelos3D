import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { lowPower, mulberry, type AlturaEn, type Meta } from './comun'
import type { Datos } from './edificios'
import { tender } from './tender'

/**
 * Plaza Paseo Fundadores. Plantas y pasillos del estacionamiento: OpenStreetMap. Colores, fachadas, letreros y alturas: fotografías
 * que mandó Alexis Reyna (referencia, no incluidas en el repositorio). La foto aérea se llevó al plano calculando la posición de la
 * cámara con las esquinas de los edificios; de ahí salen las alturas, el pasillo techado, los camellones de palmas y el anuncio.
 */
type P = [number, number]
type Mat = 'pintura' | 'vidrio' | 'metal' | 'lona' | 'foco'
type Pon = (m: Mat, g: THREE.BufferGeometry, hex: number) => void
type Pinta = (k: CanvasRenderingContext2D, w: number, h: number) => void

const ZONA = [928, -432, 1174, -206]
/** Los pasillos siguen la traza de la plaza, girada grado y medio respecto al norte. */
const eje = (x: number, z: number) => x + 0.025 * (-z - 285)

const NARANJA = 0xc98f5e, LADRILLO = 0xa9714c, CREMA = 0xe2c79c, CORNISA = 0xf1ebdf, CANTERA = 0xd9c092, BLOQUE = 0xa98d70, SALMON = 0xcf9a74
const COPPEL: P[] = [[948.9, -343.5], [970.4, -342.5], [971.7, -368], [977.1, -367.8], [977.7, -380.4], [980.4, -380.2], [981.9, -411.6], [952.3, -413]]
const CINE: P[] = [[988.8, -381.5], [1026.5, -379.3], [1028.8, -417.9], [991.1, -420.1]]
const BODEGA: P[] = [[1031.6, -380.1], [1074.7, -380.8], [1077.2, -455.1], [1051.4, -456], [1051, -445], [1033.8, -445.5]]
const OESTE: P[] = [[1019.2, -343.6], [1052, -346.4], [1054.8, -354], [1054.6, -360.7], [1050.9, -365.1], [1019.8, -366.7]]
const ESTE: P[] = [[1060.8, -347.6], [1088.5, -344.2], [1088.5, -366.1], [1061.9, -367.8], [1059.2, -364]]
const PARISINA: P[] = [[1121.2, -337], [1159.3, -335.7], [1160.5, -369.9], [1121.2, -371.3]]
const REFACCIONES: P[] = [[956.3, -251.1], [975.5, -250.9], [975.7, -287], [956.3, -287.2]]
const PIZZA: P[] = [[1010.4, -248.9], [1022.2, -248.5], [1022.9, -268.4], [1010.9, -268.8]]
/** Centros de las huellas que se reemplazan; la última fila son el pasillo techado, el anuncio y los quioscos, que venían como edificios. */
const HUELLAS: P[] = [[970, -376], [1009, -400], [1053, -415], [1039, -351], [1073, -352], [1136, -354], [966, -269], [1016.5, -258.5], [1056.3, -297.7], [1024, -244], [1030, -393]]

export const enPlaza = (x: number, z: number) => x > 934 && x < 1170 && z > -345 && z < -216
/** Sin árboles medidos donde van palmas, lonas, el anuncio o el paso de peatones. */
export const plazaSinArboles = (x: number, z: number) => {
  if (x < 930 || x > 1172 || z < -384 || z > -206) return false
  const e = x - 0.025 * (-z - 285)
  return (z > -346 && z < -222 && e > 1039 && e < 1074) || (z < -326 && x > 972 && x < 1118) || (x > 1026 && x < 1046 && z > -240)
}

export function plaza(meta: Meta, ed: Datos, alturaEn: AlturaEn, ocultos: Set<number>) {
  const grupo = new THREE.Group(); grupo.name = 'Paseo Fundadores'
  for (const [x, z] of HUELLAS) {
    let b = -1, bd = 7
    for (let i = 0; i < ed.n; i++) { const d = Math.hypot(ed.centros[i * 2] - x, ed.centros[i * 2 + 1] - z); if (d < bd) { bd = d; b = i } }
    if (b < 0) continue
    ocultos.add(b); if (x === 1024 || x === 1056.3) ed.cajas.set([0, 0, -9, -9], b * 4) // bajo la lona y el anuncio se puede caminar
  }
  const partes: Partial<Record<Mat, THREE.BufferGeometry[]>> = {}, color = new THREE.Color()
  const pon: Pon = (m, geo, hex) => {
    const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new Float32Array(n * 3); color.set(hex); g.deleteAttribute('uv')
    for (let i = 0; i < n; i++) color.toArray(c, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); (partes[m] ??= []).push(g)
  }

  // ---------- Letreros: todos en un solo lienzo
  const LADO = lowPower ? 1024 : 2048, lienzo = document.createElement('canvas'); lienzo.width = lienzo.height = LADO
  const kl = lienzo.getContext('2d')!, planos: THREE.BufferGeometry[] = []; let lx = 0, ly = 0, alto = 0
  /** Pinta un letrero de w × h metros y regresa su plano, con el origen al centro. */
  const plano = (w: number, h: number, pinta: Pinta) => {
    const e = (LADO / 2048) * Math.min(64, 1000 / w), a = Math.ceil(w * e), b = Math.ceil(h * e)
    if (lx + a > LADO) { lx = 0; ly += alto + 4; alto = 0 }
    kl.save(); kl.translate(lx, ly); kl.beginPath(); kl.rect(0, 0, a, b); kl.clip(); kl.scale(a / w, b / h); pinta(kl, w, h); kl.restore()
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv
    for (let i = 0; i < 4; i++) uv.setXY(i, (lx + uv.getX(i) * a) / LADO, 1 - (ly + (1 - uv.getY(i)) * b) / LADO)
    lx += a + 4; alto = Math.max(alto, b); return g
  }

  /** Cara de un muro, de izquierda a derecha según se ve desde afuera. */
  const cara = (a: P, b: P, y: number) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], largo = Math.hypot(dx, dz), giro = Math.atan2(-dz, dx)
    const poner = (g: THREE.BufferGeometry) => g.rotateY(giro).translate(a[0], y, a[1])
    const caja = (x: number, w: number, y0: number, h: number, sale: number, hex: number, m: Mat = 'pintura', entra = 0.25) => pon(m, poner(new THREE.BoxGeometry(w, h, sale + entra).translate(x, y0 + h / 2, (sale - entra) / 2)), hex)
    const letrero = (x: number, y0: number, w: number, h: number, sale: number, pinta: Pinta) => { planos.push(poner(plano(w, h, pinta).translate(x, y0 + h / 2, sale + 0.03))) }
    /** Vidriera de piso a dintel con manguetería. */
    const vidriera = (x: number, w: number, h: number, sale = 0.06, marco = 0xd8dad8, y0 = 0.15) => {
      caja(x, w, y0, h, sale, 0x2c3b45, 'vidrio'); const n = Math.max(2, Math.round(w / 1.3))
      for (let k = 0; k <= n; k++) caja(x - w / 2 + (k * w) / n, 0.08, y0, h, sale + 0.05, marco); for (const q of [0, 0.72, 1]) caja(x, w, y0 + q * h - 0.04, 0.08, sale + 0.05, marco)
    }
    /** Remate blanco con canecillos. */
    const cornisa = (x: number, w: number, y0: number, sale: number, dientes = true) => {
      caja(x, w + 0.5, y0, 0.5, sale + 0.2, CORNISA); caja(x, w + 1, y0 + 0.5, 0.42, sale + 0.6, CORNISA); caja(x, w + 1.3, y0 + 0.9, 0.16, sale + 0.75, 0xe2dccf)
      if (dientes) { const n = Math.round(w / 0.9); for (let k = 0; k < n; k++) caja(x - w / 2 + ((k + 0.5) * w) / n, 0.26, y0 + 0.22, 0.28, sale + 0.5, LADRILLO) }
    }
    const pilar = (x: number, w: number, h: number, sale: number, hex = LADRILLO) => { caja(x, w, 0, h, sale, hex); caja(x, w + 0.16, 0, 0.95, sale + 0.1, CANTERA); caja(x, w + 0.24, 0.95, 0.12, sale + 0.15, 0xe8d8b4) }
    /** Vano con arco de medio punto rebajado, hundido en un muro crema. */
    const arco = (x: number, w: number, h: number, sale: number, toldo?: number) => {
      const s = new THREE.Shape(), r = w / 2 - 0.45, sube = 1.35, base = 2.55; s.moveTo(-w / 2, 0); s.lineTo(-w / 2, h); s.lineTo(w / 2, h); s.lineTo(w / 2, 0); s.lineTo(r, 0); s.lineTo(r, base); s.absellipse(0, base, r, sube, 0, Math.PI, false); s.lineTo(-r, 0); s.closePath()
      pon('pintura', poner(new THREE.ExtrudeGeometry(s, { depth: sale - 0.1, bevelEnabled: false, curveSegments: 14 }).translate(x, 0, 0.1)), CREMA)
      const f = new THREE.Shape(); f.moveTo(r + 0.28, base); f.absellipse(0, base, r + 0.28, sube + 0.28, 0, Math.PI, false); f.lineTo(-r, base); f.absellipse(0, base, r, sube, Math.PI, 0, true); f.closePath()
      pon('pintura', poner(new THREE.ExtrudeGeometry(f, { depth: 0.12, bevelEnabled: false, curveSegments: 14 }).translate(x, 0, sale)), 0xf0dfb9)
      vidriera(x, 2 * r, 3.75, 0.14); for (const l of [-1, 1]) caja(x + l * (w / 2 - 0.22), 0.46, 0, 0.95, sale + 0.1, CANTERA)
      if (toldo !== undefined) pon('pintura', poner(new THREE.BoxGeometry(2 * r - 0.1, 0.06, 1.3).rotateX(0.5).translate(x, 2.75, sale + 0.35)), toldo)
    }
    /** Cuerpo de esquina más alto que el resto del muro. */
    const torre = (x: number, w: number, h: number, sale: number, fondo: number, hex = NARANJA) => { caja(x, w, 0, h, sale, hex, 'pintura', fondo); caja(x, w + 0.9, h, 1.05, sale + 0.45, CORNISA, 'pintura', fondo + 0.45); cornisa(x, w, h, sale) }
    return { largo, caja, letrero, vidriera, cornisa, pilar, arco, torre, poner }
  }
  /** Volumen liso con pretil, sin adornos. */
  const cuerpo = (p: P[], h: number, muro: number, techo = 0xd5d3cd) => {
    const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cz = p.reduce((s, q) => s + q[1], 0) / p.length, y = Math.max(alturaEn(cx, cz), ...p.map(q => alturaEn(...q))) + 0.12
    const s = new THREE.Shape(p.map(([x, z]) => new THREE.Vector2(x, -z)))
    pon('pintura', new THREE.ExtrudeGeometry(s, { depth: h + 1.4, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y - 2, 0), muro); pon('pintura', new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).translate(0, y + h - 0.57, 0), techo)
    p.forEach((a, i) => { const c = cara(a, p[(i + 1) % p.length], y); c.caja(c.largo / 2, c.largo, h - 0.7, 0.7, 0, muro); c.caja(c.largo / 2, c.largo + 1.2, -1.8, 1.82, 1, 0xa3a098) }) // pretil y zócalo de banqueta
    return y
  }
  const equipos = (y: number, lista: P[]) => { for (const [x, z] of lista) { pon('metal', new THREE.BoxGeometry(2.4, 1.2, 1.7).translate(x, y + 0.5, z), 0xb4b6b5); pon('metal', new THREE.CylinderGeometry(0.5, 0.5, 0.12, 12).translate(x, y + 1.16, z), 0x55595b) } }
  const texto = (t: string, tinta: string, fuente: string, x: number, y: number, ancho: number, tam: number, sombra = ''): Pinta => k => {
    k.font = `${fuente.replace('$', `${tam}px`)}`; k.textAlign = 'center'; k.textBaseline = 'middle'; if (sombra) { k.fillStyle = sombra; k.fillText(t, x + tam * 0.05, y + tam * 0.06, ancho) } k.fillStyle = tinta; k.fillText(t, x, y, ancho)
  }
  const GRUESA = '900 $ "Arial Black", "Helvetica Neue", Arial, sans-serif', NEGRITA = '700 $ "Helvetica Neue", Arial, sans-serif', FINA = '400 $ "Helvetica Neue", Arial, sans-serif', SERIF = '700 $ Georgia, "Times New Roman", serif'
  const fondo = (hex: string, ...mas: Pinta[]): Pinta => (k, w, h) => { k.fillStyle = hex; k.fillRect(0, 0, w, h); mas.forEach(f => f(k, w, h)) }
  /** Placa oscura de bordes redondos con filete claro. */
  const placa = (t: string, tam: number): Pinta => (k, w, h) => { k.fillStyle = '#4a1d1c'; k.beginPath(); k.roundRect(0.04, 0.04, w - 0.08, h - 0.08, h * 0.42); k.fill(); k.strokeStyle = '#efe6d8'; k.lineWidth = 0.05; k.beginPath(); k.roundRect(0.12, 0.12, w - 0.24, h - 0.24, h * 0.36); k.stroke(); texto(t, '#f4efe6', SERIF, w / 2, h / 2 + 0.02, w - 0.6, tam)(k, w, h) }
  const aurrera: Pinta = (k, w, h) => {
    k.fillStyle = '#12824a'; k.fillRect(0, 0, w, h); k.textBaseline = 'middle'; const t = h * (w / h > 4 ? 0.5 : 0.36); k.font = FINA.replace('$', `${t}px`); const a = k.measureText('Bodega').width; k.font = NEGRITA.replace('$', `${t}px`); const b = k.measureText('Aurrera').width, x = w / 2 - (a + b + t) / 2, y = h * 0.47
    k.fillStyle = '#fff'; k.textAlign = 'left'; k.fillText('Aurrera', x + a, y); k.font = FINA.replace('$', `${t}px`); k.fillText('Bodega', x, y)
    const f = x + a + b + t * 0.25; for (const [s, c] of [[0, '#c8403a'], [1, '#e8c63c']] as [number, string][]) { k.fillStyle = c; k.beginPath(); k.moveTo(f + t * 0.5, y - t * 0.75); k.lineTo(f + (s ? t * 1.05 : -t * 0.05), y + t * 0.1); k.lineTo(f + (s ? t * 1.05 : -t * 0.05), y + t * 0.6); k.lineTo(f + t * 0.5, y - t * 0.15); k.fill() }
  }

  // ---------- Cinépolis
  {
    const y = cuerpo(CINE, 7.6, SALMON), f = cara(CINE[0], CINE[1], y), o = cara(CINE[3], CINE[0], y), L = f.largo
    f.caja(L / 2, L, 3.4, 2.3, 0.05, CREMA); f.caja(L / 2, L, 0, 3.4, 0.08, BLOQUE); f.caja(L / 2, L + 0.2, 5.6, 0.14, 0.2, CORNISA); f.caja(L / 2, L + 0.4, 7.5, 0.35, 0.25, CORNISA)
    for (let k = 1; k < 16; k++) f.caja(L / 2, L, k * 0.21, 0.025, 0.09, 0x8f755b)
    // cuerpo alto de la esquina con el anuncio azul
    f.caja(8.4, 16.8, 0, 3.6, 0.5, BLOQUE, 'pintura', 9); f.caja(8.4, 16.8, 3.6, 2.2, 0.5, CREMA, 'pintura', 9); f.caja(8.4, 17.2, 5.7, 4.3, 1, SALMON, 'pintura', 9.4); f.caja(8.4, 17.9, 9.9, 0.45, 1.35, CORNISA, 'pintura', 9.8)
    f.pilar(16, 1.6, 5.7, 0.8, SALMON)
    const cine = (w: number, h: number): Pinta => fondo('#1c46a6', k => {
      k.save(); k.translate(h * 0.78, h * 0.5); k.scale(h / 3.5, h / 3.5)
      for (let i = 0; i < 5; i++) { k.save(); k.rotate((i * Math.PI * 2) / 5); k.beginPath(); k.moveTo(-0.32, -0.42); k.quadraticCurveTo(-0.2, -0.95, -0.42, -1.4); k.lineTo(0.22, -1.42); k.quadraticCurveTo(0.42, -0.9, 0.3, -0.42); k.closePath(); k.fillStyle = '#e8b65c'; k.fill(); k.strokeStyle = '#5a4526'; k.lineWidth = 0.05; k.stroke(); k.fillStyle = '#4a3a22'; for (let q = 0; q < 5; q++) for (const s of [-0.27, 0.24]) k.fillRect(s, -1.3 + q * 0.19, 0.07, 0.09); k.restore() }
      k.restore(); texto('Cinépolis', '#f7f8fb', GRUESA, w * 0.6, h * 0.53, w * 0.68, h * 0.62, 'rgba(8,18,60,.75)')(k, w, h)
    })
    f.letrero(8.4, 6, 16.2, 3.2, 1.02, cine(16.2, 3.2)); o.letrero(o.largo - 4.7, 6, 8.6, 3.2, 0.42, cine(8.6, 3.2))
    f.caja(6.2, 12.6, 3.55, 0.95, 2.6, 0xf2b61a); f.vidriera(6.4, 10.4, 3.2, 0.62)
    // cartelera con seis películas bajo su tejadillo
    f.caja(22, 6.4, 1.25, 1.75, 0.22, 0x1f1e20); f.caja(22, 7.4, 3.25, 0.12, 1.2, 0x3a2f2a)
    f.letrero(22, 1.45, 5.9, 1.35, 0.23, (k, w, h) => { ['#7c3b3a', '#33536e', '#6b5a35', '#8a3f2b', '#4a6a78', '#5d3f66'].forEach((c, i) => { const x = 0.1 + (i * (w - 0.1)) / 6; k.fillStyle = '#e9e6de'; k.fillRect(x, 0, w / 6 - 0.1, h); k.fillStyle = c; k.fillRect(x + 0.05, 0.05, w / 6 - 0.2, h - 0.3); k.fillStyle = 'rgba(255,235,200,.35)'; k.beginPath(); k.arc(x + w / 12 - 0.05, 0.42, 0.2, 0, 7); k.fill() }) })
    f.caja(30.6, 7.2, 5.6, 2.9, 0.55, SALMON); f.caja(30.6, 7.2, 3.4, 2.3, 0.45, CREMA); f.caja(30.6, 7.8, 8.4, 0.4, 0.9, CORNISA); for (const x of [27.5, 33.7]) f.pilar(x, 1.3, 5.6, 0.7, LADRILLO); f.caja(29.3, 1.2, 0.1, 2.3, 0.14, 0xd7dbe0)
    equipos(y + 7.1, [[1004, -398], [1016, -404], [1009, -410], [1021, -395]]); pon('pintura', new THREE.SphereGeometry(1.5, 16, 8, 0, 7, 0, 1.2).rotateX(0.9).translate(1001, y + 8.4, -404), 0xeeeeea)
    // quiosco de café frente a la esquina
    const q = alturaEn(985.6, -376.5) + 0.12, c = (w: number, h: number, d: number, a: number, b: number, e: number, hex: number) => pon('pintura', new THREE.BoxGeometry(w, h, d).rotateY(0.25).translate(985.6 + a, q + b + h / 2, -376.5 + e), hex)
    c(3.6, 1.1, 2.4, 0, 0, 0, 0xc7a27c); c(3.3, 1.5, 2.1, 0, 1.1, 0, 0x2a2c2e); c(4, 0.55, 2.8, 0, 2.6, 0, 0x3c3f42); planos.push(plano(3, 0.75, fondo('#4b5a2a', (k, w, h) => { for (let i = 0; i < 24; i++) { k.fillStyle = ['#b7c94a', '#7f9440', '#e0d9a0', '#5c7034'][i % 4]; k.fillRect((i * w) / 24, 0, w / 30, h) } })).rotateY(0.25).translate(985.6 + 0.3, q + 0.6, -376.5 + 1.19))
    planos.push(plano(2.6, 0.42, fondo('#3c3f42', texto('coffee tree', '#f1efe8', NEGRITA, 1.3, 0.21, 2.4, 0.34))).rotateY(0.25).translate(985.6 + 0.36, q + 2.87, -376.5 + 1.39))
  }

  // ---------- Bodega Aurrera: antepecho verde y marquesina corrida
  {
    const y = cuerpo(BODEGA, 6.8, 0xdedacb), f = cara(BODEGA[0], BODEGA[1], y), L = f.largo
    f.caja(L / 2, L, 4, 3.3, 0.5, 0x12824a, 'pintura', 0.6); f.caja(L / 2, L + 0.2, 7.25, 0.18, 0.6, 0x0d6a3b, 'pintura', 0.7); f.caja(L / 2, L, 3.55, 0.45, 3.6, 0xdfe2d8); f.caja(L / 2, L, 3.5, 0.1, 3.65, 0x2a9a5c)
    f.caja(L / 2, L, 0, 3.5, 0.06, 0xb9c0b4); for (let k = 0; k <= 8; k++) f.caja(0.4 + (k * (L - 0.8)) / 8, 0.28, 0, 3.6, 3.4, 0xe9ebe4, 'pintura', -3.12)
    f.vidriera(24, 11, 3, 0.12, 0x2f7a4d); f.vidriera(9, 8, 2.4, 0.1); f.vidriera(37, 7, 2.4, 0.1); f.letrero(24, 4.15, 17, 3, 0.51, aurrera)
    equipos(y + 6.3, [[1040, -400], [1052, -396], [1064, -404], [1046, -422], [1060, -430], [1068, -418]])
  }

  // ---------- Dos cuerpos de locales con arcos, cornisas y torres en las esquinas
  {
    const y = cuerpo(OESTE, 6.2, NARANJA), f = cara(OESTE[0], OESTE[1], y), L = f.largo, a = (L - 8.2 - 0.6) / 6
    f.caja(L / 2, L, 0, 6.2, 0.1, CREMA); f.caja(L / 2, L, 4.7, 1.5, 0.45, NARANJA); f.caja(L / 2, L, 4.6, 0.16, 0.6, CORNISA); f.cornisa((L - 8.2) / 2, L - 8.4, 6.1, 0.4, false)
    for (let k = 0; k < 6; k++) {
      const x = 0.6 + (k + 0.5) * a
      if (k === 1 || k === 2) { f.vidriera(x, a - 0.9, 3, 0.12); pon('pintura', f.poner(new THREE.BoxGeometry(a - 0.9, 0.06, 1.3).rotateX(0.5).translate(x, 3.2, 0.7)), 0x2c62a8) } else f.arco(x, a - 0.1, 4.65, 0.45, k === 0 ? 0x2c62a8 : undefined)
    }
    for (const k of [1, 2, 3]) f.pilar(0.6 + k * a, 0.85, 4.7, 0.65)
    f.caja(0.6 + 2 * a, 2 * a, 4.7, 2, 0.6, NARANJA); f.cornisa(0.6 + 2 * a, 2 * a, 6.6, 0.55); f.letrero(0.6 + 2 * a, 5.1, 4.6, 0.95, 0.62, placa('', 0.5))
    // torre de la casa de empeño, con frente al estacionamiento y al pasillo
    const frente = (t: ReturnType<typeof cara>, x: number, w: number, s: number) => {
      t.caja(x, w - 1.4, 3.9, 1.3, s + 0.06, CREMA); t.caja(x, w, 5.2, 0.2, s + 0.25, CORNISA); t.caja(x, w - 1.5, 3, 0.85, s + 0.1, 0x4a1d1c); t.vidriera(x, w - 1.8, 2.85, s + 0.08)
      t.letrero(x, 5.65, w * 0.74, 1, s + 0.05, placa('Préstamo Express', 0.56)); t.letrero(x, 4.2, w * 0.42, 0.68, s + 0.1, placa('EMPEÑO', 0.4)); t.letrero(x, 3.08, w - 1.8, 0.66, s + 0.12, fondo('#4a1d1c', texto('CASA DE EMPEÑO', '#f3ede4', NEGRITA, (w - 1.8) / 2, 0.35, w - 2.4, 0.42)))
      t.letrero(x, 2.05, w - 2, 0.75, s + 0.16, (k, w2, h) => { const r = mulberry(3); k.fillStyle = '#7a2a3a'; k.fillRect(0, 0, w2, h); for (let i = 0; i < 40; i++) { k.fillStyle = ['#e0a040', '#d8d4cc', '#4a6a9a', '#c05048', '#2a2a30'][(r() * 5) | 0]; k.fillRect(r() * w2, r() * h, 0.2 + r() * 0.4, 0.1 + r() * 0.3) } })
      for (const l of [-1, 1]) t.pilar(x + l * (w / 2 - 0.4), 0.9, 7.3, s + 0.2)
    }
    f.torre(L - 4, 8, 7.4, 0.7, 2.5); frente(f, L - 4, 8, 0.7)
    const p = cara(OESTE[1], OESTE[2], y); p.caja(p.largo / 2, p.largo, 0, 7.4, 0.35, NARANJA, 'pintura', 3); p.cornisa(p.largo / 2, p.largo, 7.4, 0.35); frente(p, p.largo / 2, p.largo, 0.35)
    const t = cara(OESTE[2], OESTE[3], y); t.caja(t.largo / 2, t.largo, 3.9, 0.5, 1.6, CREMA); t.pilar(t.largo - 0.5, 1, 6.6, 0.5); t.vidriera(t.largo / 2, t.largo - 2, 2.8)
    equipos(y + 5.7, [[1030, -356], [1040, -358]])
  }
  {
    const y = cuerpo(ESTE, 6.2, NARANJA), f = cara(ESTE[0], ESTE[1], y), L = f.largo, a = 3.75
    f.caja(L / 2, L, 0, 6.2, 0.1, CREMA); f.caja(L / 2, L, 4.7, 1.5, 0.45, NARANJA); f.caja(L / 2, L, 4.6, 0.16, 0.6, CORNISA); f.cornisa(L / 2, L, 6.1, 0.4, false)
    const mayoreo: Pinta = (k, w, h) => {
      k.strokeStyle = '#2a3f8f'; k.lineWidth = 0.13; for (const d of [-0.2, 0.2]) { k.beginPath(); k.moveTo(0.75 + d, h / 2 - 0.55); k.lineTo(0.75 + d * 0.8, h / 2 + 0.55); k.moveTo(0.2, h / 2 + d); k.lineTo(1.3, h / 2 + d * 0.8); k.stroke() } k.fillStyle = '#cf3038'; k.fillRect(0.6, h / 2 - 0.15, 0.3, 0.3)
      texto('plaza', '#2a3f8f', GRUESA, w * 0.62, h * 0.28, w * 0.5, 0.52)(k, w, h); texto('MAYOREO', '#cf3038', GRUESA, w * 0.64, h * 0.7, w * 0.66, 0.6)(k, w, h)
    }
    const frente = (t: ReturnType<typeof cara>, x: number, w: number, s: number) => {
      t.caja(x, w - 1.4, 3.7, 1.5, s + 0.06, CREMA); t.caja(x, w, 5.2, 0.2, s + 0.25, CORNISA); t.vidriera(x, w - 1.8, 3.4, s + 0.08); t.letrero(x, 3.75, Math.min(w - 1.6, 5), 1.35, s + 0.07, mayoreo)
      t.letrero(x, 2.75, w - 2, 0.75, s + 0.16, (k, w2, h) => { const g = k.createLinearGradient(0, 0, w2, 0); g.addColorStop(0, '#c9d24a'); g.addColorStop(0.5, '#e6e08a'); g.addColorStop(1, '#4ab0b8'); k.fillStyle = g; k.fillRect(0, 0, w2, h) })
      for (const l of [-1, 1]) t.pilar(x + l * (w / 2 - 0.4), 0.9, 7.3, s + 0.2)
    }
    f.torre(4, 8, 7.4, 0.7, 2.5); frente(f, 4, 8, 0.7)
    const p = cara(ESTE[4], ESTE[0], y); p.caja(p.largo - 4, 8, 0, 7.4, 0.35, NARANJA, 'pintura', 3); p.cornisa(p.largo - 4, 8, 7.4, 0.35); frente(p, p.largo - 4, 8, 0.35); p.vidriera((p.largo - 8) / 2, p.largo - 10, 2.8); p.pilar(0.6, 1, 6.6, 0.4)
    // Telcel: banda azul sobre tres arcos
    for (let k = 0; k < 3; k++) f.arco(8.4 + (k + 0.5) * a, a - 0.05, 4.65, 0.45); for (const k of [0, 3]) f.pilar(8.4 + k * a, 0.7, 6.1, 0.7)
    f.letrero(8.4 + 1.5 * a, 4.85, 3 * a - 0.8, 1.15, 0.48, fondo('#1d4fa8', texto('telcel', '#fff', 'italic 900 $ "Arial Black", Arial, sans-serif', 8.4, 0.56, 3.4, 0.95)))
    // local de puerta azul y tienda de fachada salmón
    f.vidriera(20.9, 1.9, 2.9, 0.12, 0x2458a8); f.caja(20.9, 2.1, 3.05, 0.5, 0.9, 0x2458a8)
    f.caja(25.1, 5.6, 0, 7, 0.55, 0xdda06a, 'pintura', 5); f.cornisa(25.1, 5.6, 6.9, 0.55); f.caja(25.1, 5, 3.2, 0.55, 1.5, 0xe0703a); f.vidriera(25.1, 4.4, 3, 0.62, 0xe0703a); f.letrero(25.1, 4.5, 4.8, 1.1, 0.57, texto('B Hermanos', '#fbf6ee', NEGRITA, 2.4, 0.55, 4.6, 0.86, 'rgba(120,60,20,.6)')); for (const x of [22.3, 27.7]) f.pilar(x, 0.7, 6.9, 0.8)
    equipos(y + 5.7, [[1072, -355], [1080, -354]])
  }

  // ---------- Coppel, con la torre de la esquina y pilastras en el costado
  {
    const y = cuerpo(COPPEL, 9, CREMA, 0x9a9fa3), f = cara(COPPEL[0], COPPEL[1], y), L = f.largo
    f.caja(L / 2, L, 0, 3.4, 0.1, LADRILLO); f.caja(L / 2, L + 0.3, 8.8, 0.45, 0.3, CORNISA); f.caja(L / 2, L, 3.5, 0.18, 0.4, CORNISA); f.letrero(6.9, 5.1, 13.4, 2.6, 0.06, fondo('#f1cf2b', texto('Coppel', '#1f4f9e', 'italic 900 $ "Arial Black", Arial, sans-serif', 6.4, 1.36, 7, 1.7)))
    for (let k = 0; k < 3; k++) { f.vidriera(2.7 + k * 4.4, 3.2, 2.7, 0.14); f.pilar(0.5 + k * 4.4, 0.8, 3.5, 0.4) }
    f.torre(L - 3.6, 7.4, 8.7, 0.7, 10); f.caja(L - 3.6, 5.6, 4.6, 2.6, 0.78, CREMA); f.caja(L - 3.6, 5, 3.1, 0.9, 1.4, 0xf1c51f); f.vidriera(L - 3.6, 4.8, 2.9, 0.78); for (const l of [-1, 1]) f.pilar(L - 3.6 + l * 3.2, 0.9, 8.6, 0.95)
    for (const i of [1, 3, 5]) {
      const c = cara(COPPEL[i], COPPEL[i + 1], y); c.caja(c.largo / 2, c.largo, 0, 1, 0.12, CANTERA); c.caja(c.largo / 2, c.largo, 4.2, 0.2, 0.25, CORNISA); c.caja(c.largo / 2, c.largo, 8.8, 0.45, 0.3, CORNISA)
      const n = Math.max(1, Math.round(c.largo / 8)); for (let k = 0; k <= n; k++) c.pilar(0.6 + (k * (c.largo - 1.2)) / n, 1.2, 9.2, 0.6); for (let k = 0; k < n; k++) { const x = 0.6 + ((k + 0.5) * (c.largo - 1.2)) / n; c.vidriera(x, Math.min(5, c.largo / n - 2), 3, 0.1); c.caja(x, Math.min(5.4, c.largo / n - 1.7), 5, 2.4, 0.08, NARANJA) }
    }
    equipos(y + 8.5, [[962, -372], [968, -390]])
  }

  // ---------- Parisina, al oriente
  {
    const y = cuerpo(PARISINA, 7.6, CREMA), f = cara(PARISINA[0], PARISINA[1], y), L = f.largo
    f.caja(L / 2, L, 0, 1, 0.12, CANTERA); f.caja(L / 2, L, 3.9, 0.2, 0.3, CORNISA); f.caja(L / 2, L + 0.3, 7.4, 0.4, 0.3, CORNISA)
    f.torre(4.6, 9.2, 8.2, 0.7, 9.2); f.caja(4.6, 9.2, 5.6, 0.2, 0.9, CORNISA); f.vidriera(4.6, 6.4, 3, 0.78); for (let k = 0; k < 8; k++) f.caja(1.1 + k, 0.5, 6.3, 1.4, 0.76, CREMA); for (const x of [0.5, 8.7]) f.pilar(x, 1, 8.1, 0.9)
    f.caja(23, 10.6, 0, 9, 0.7, CREMA, 'pintura', 3); f.caja(23, 11.4, 9, 0.5, 1.1, CORNISA, 'pintura', 3.4); f.caja(23, 7.4, 3.4, 5, 0.82, 0xc92f3c); f.vidriera(23, 6.6, 3.1, 0.78)
    f.letrero(23, 4.6, 6, 2.7, 0.84, (k, w, h) => { k.fillStyle = '#c92f3c'; k.fillRect(0, 0, w, h); k.strokeStyle = '#f7e9e6'; k.lineWidth = 0.1; k.beginPath(); k.ellipse(w / 2, h / 2, w * 0.44, h * 0.42, 0, 0, 7); k.stroke(); texto('Parisina', '#fbf1ee', 'italic 700 $ Georgia, serif', w / 2, h / 2 + 0.04, w * 0.74, 1.15)(k, w, h) })
    for (const x of [13, 33.5]) { f.vidriera(x, 5, 2.7, 0.18); f.caja(x, 5.6, 3, 0.4, 0.5, LADRILLO) }
    const o = cara(PARISINA[3], PARISINA[0], y); for (let k = 0; k <= 4; k++) o.pilar(0.6 + (k * (o.largo - 10)) / 4, 1, 7.4, 0.5); equipos(y + 7.1, [[1136, -354], [1148, -356]])
  }

  // ---------- Refaccionaria de ladrillo rojo: en la foto no se alcanza a leer el nombre
  {
    const y = cuerpo(REFACCIONES, 4.9, 0x9c3f33, 0xf0f0ed); REFACCIONES.forEach((a, i) => { const c = cara(a, REFACCIONES[(i + 1) % 4], y), n = Math.round(c.largo / 7); c.caja(c.largo / 2, c.largo + 0.1, 3.5, 0.16, 0.08, 0xe8e2d8); c.caja(c.largo / 2, c.largo + 0.1, 4.75, 0.2, 0.12, 0xf2f0ea); for (let k = 0; k <= n; k++) c.caja((k * c.largo) / n, 0.35, 0, 4.8, 0.12, 0x8d372c) })
    const f = cara(REFACCIONES[0], REFACCIONES[1], y), L = f.largo; f.caja(L / 2, L, 3.4, 1.7, 0.4, 0xd9663a); f.vidriera(L / 2, L - 5, 3, 0.14); f.caja(L / 2, L, 0, 0.4, 0.2, 0x5c6266)
    const e = cara(REFACCIONES[1], REFACCIONES[2], y); e.caja(4.5, 9, 3.6, 1.3, 0.14, 0xb84a48); equipos(y + 4.4, [[966, -258], [967, -268], [965, -279]])
  }

  // ---------- Little Caesars: caja de vidrio con franjas de lámina
  {
    const y = cuerpo(PIZZA, 5.2, 0xb9b3aa, 0xf0f0ed)
    const marca: Pinta = (k, w, h) => texto('Little Caesars', '#e8622a', 'italic 900 $ Georgia, "Times New Roman", serif', w / 2, h / 2, w, 1.15, 'rgba(60,25,10,.7)')(k, w, h)
    for (const [i, a, b] of [[0, 0, 1], [1, 0, 0.55], [3, 0.45, 1]]) {
      const c = cara(PIZZA[i], PIZZA[(i + 1) % 4], y), x0 = a * c.largo, w = (b - a) * c.largo, x = x0 + w / 2
      c.caja(x, w + 0.4, 2.95, 2.75, 0.35, 0x8f8a86); for (let k = 0; k < 5; k++) c.caja(x, w + 0.6, 3.45 + k * 0.46, 0.26, 0.5, 0xf0eeea); c.caja(x, w + 1.4, 2.85, 0.4, 0.9, 0x9c4a2c); c.vidriera(x, w - 0.5, 2.6, 0.1, 0xe6e6e3)
      const cola = i === 0 ? x0 + 1 : i === 1 ? x0 + w - 1 : x0 + 1; c.caja(cola, 1.7, 3.2, 3, 0.7, 0xe8622a); c.letrero(cola, 3.7, 1.4, 2, 0.72, (k, w2) => { k.fillStyle = '#f4ede2'; k.beginPath(); k.ellipse(w2 / 2, 1.25, 0.42, 0.62, 0, 0, 7); k.fill(); k.fillStyle = '#2c2320'; k.beginPath(); k.arc(w2 / 2, 0.55, 0.3, 0, 7); k.fill(); k.fillStyle = '#e8b98f'; k.beginPath(); k.arc(w2 / 2, 0.66, 0.2, 0, 7); k.fill() })
      if (i !== 3) c.letrero(i ? x0 + (w - 2) / 2 : x0 + 2 + (w - 2) / 2, 3.85, Math.min(w - 2.4, 7.8), 1.3, 0.54, marca)
    }
    const e = cara(PIZZA[1], PIZZA[2], y); for (const x of [14, 17]) e.caja(x, 1.5, 1.2, 2.6, 0.06, 0xb0533a); equipos(y + 4.7, [[1016, -262], [1018, -265]])
  }

  // ---------- Anuncio alto a la entrada, visible por los dos lados
  {
    const x = 1036.6, z = -226, y = alturaEn(x, z), g = 0.02; pon('pintura', new THREE.CylinderGeometry(0.5, 0.62, 8.6, 16).translate(x, y + 3.8, z), 0xe9eae8); pon('pintura', new THREE.CylinderGeometry(0.95, 1.05, 0.5, 16).translate(x, y + 0.2, z), 0xdcdcd8)
    pon('pintura', new THREE.BoxGeometry(0.9, 5.1, 15.6).rotateY(g).translate(x, y + 10.4, z), 0xe7e8e4); pon('metal', new THREE.BoxGeometry(2.2, 0.12, 15.6).rotateY(g).translate(x, y + 7.8, z), 0x9a9e9f)
    const cartel: Pinta = (k, w, h) => { aurrera(k, w, h); k.fillStyle = '#c9b53a'; k.beginPath(); k.moveTo(0, h * 0.55); k.quadraticCurveTo(w * 0.12, h * 0.9, w, h * 0.86); k.lineTo(w, h * 0.93); k.quadraticCurveTo(w * 0.1, h, 0, h * 0.8); k.fill() }
    for (const s of [1, -1]) planos.push(plano(15.3, 4.8, cartel).rotateY((s * Math.PI) / 2 + g).translate(x + s * 0.48, y + 10.4, z))
  }

  // ---------- Pasillo techado: lona ondulada entre dos hileras de postes
  {
    const n = 14, z0 = -234, z1 = -322.5, paso = (z1 - z0) / n, geo = new THREE.PlaneGeometry(1, 1, 8, n * 4), p = geo.attributes.position, xc = (z: number) => eje(1054.6, z)
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, t = (0.5 - p.getY(i)) * n, z = z0 + t * paso, q = Math.abs(Math.sin(Math.PI * t)); p.setXYZ(i, xc(z) + u * (2.9 - 0.45 * q * Math.abs(u)), alturaEn(xc(z), z) + 3.35 - 0.42 * q * Math.abs(u) + 0.25 * (1 - u * u), z) }
    geo.computeVertexNormals(); pon('lona', geo, 0xdccdb2)
    for (let k = 0; k <= n; k++) { const z = z0 + k * paso, x = xc(z), y = alturaEn(x, z); for (const s of [-1, 1]) pon('pintura', new THREE.CylinderGeometry(0.09, 0.11, 3.9, 8).rotateZ(s * -0.05).translate(x + s * 2.75, y + 1.75, z), 0xf2f2ee); pon('pintura', new THREE.BoxGeometry(5.5, 0.09, 0.09).translate(x, y + 3.4, z), 0xf2f2ee) }
  }

  // ---------- Palmas: de abanico en los camellones, datileras frente a los locales
  const r = mulberry(77)
  const palma = (x: number, z: number, h: number, abanico: boolean) => {
    const y = alturaEn(x, z), t = abanico ? 0.2 : 0.27; pon('pintura', new THREE.CylinderGeometry(t * 0.8, t * 1.25, h + 0.6, 7).translate(x, y + h / 2 - 0.3, z), 0x8d7a62)
    const n = lowPower ? 9 : abanico ? 16 : 18
    for (let k = 0; k < n; k++) {
      const l = abanico ? 1.7 : 2.9, g = new THREE.PlaneGeometry(l, abanico ? 1.15 : 0.7, 4, 1).translate(l / 2, 0, 0).rotateX(-Math.PI / 2 + r() - 0.5), q = g.attributes.position, sube = 0.95 - (k / n) * 1.35 + r() * 0.15
      for (let i = 0; i < q.count; i++) { const f = q.getX(i) / l; q.setZ(i, q.getZ(i) * (abanico ? 0.25 + 1.5 * f - 0.9 * f * f : 1.1 - f)); q.setY(i, q.getY(i) - f * f * l * (abanico ? 0.22 : 0.42)) }
      g.computeVertexNormals(); pon('lona', g.rotateZ(sube).rotateY(k * 2.4).translate(x, y + h, z), k % 3 ? 0x5c7f3a : 0x6d8f45)
    }
  }
  for (let k = 0; k < 11; k++) palma(eje(1043.6, -234 - k * 8.4), -234 - k * 8.4, 4.6 + r() * 1.6, true)
  for (let k = 0; k < 12; k++) for (const x of [1064.6, 1069]) { const z = -231 - k * 7.6 - (x > 1066 ? 3.4 : 0); if (z > -322) palma(eje(x, z), z, 4.4 + r() * 2, true) }
  // arbolitos de las islas y del andador del cine
  for (const [x, z, t] of [[1000, -377.6, 1.5], [1018, -376.6, 1.7], [1025, -376.8, 1.1], [1004, -286.8, 1.3], [1012, -286.8, 1.5], [1022, -286.8, 1.4], [1029, -286.8, 1.2], [1084, -282.5, 1.4], [1094, -282.5, 1.2], [1093, -258, 1.8], [1095, -254.5, 1.6], [1104, -282.5, 1.3], [976, -294.2, 1.2], [955, -294.2, 1.3], [1030, -228, 1.4], [1031, -223.5, 1.5], [1090, -337, 1.6], [1079, -342.2, 1.1]]) {
    const y = alturaEn(x, z); pon('pintura', new THREE.CylinderGeometry(0.08, 0.13, 2.2, 6).translate(x, y + 1, z), 0x6d5b49)
    for (let k = 0; k < 9; k++) { const g = new THREE.IcosahedronGeometry(t * (0.45 + r() * 0.25), 1), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const f = 0.88 + 0.24 * Math.abs(Math.sin(q.getX(i) * 9 + q.getY(i) * 7 + q.getZ(i) * 5)); q.setXYZ(i, q.getX(i) * f, q.getY(i) * f, q.getZ(i) * f) } pon('lona', g.translate(x + (r() - 0.5) * t * 1.3, y + 2.1 + t * (0.3 + r() * 0.9), z + (r() - 0.5) * t * 1.3), [0x5a7a38, 0x66873f, 0x4f6e33][k % 3]) }
  }
  for (const x of [1027, 1036, 1046, 1066, 1077]) palma(x, -335.2, 7 + r() * 1.5, false)

  // ---------- Faroles dobles, postes de luz, bancas y botes
  const halos: [number, number, number][] = []
  for (const [x, z] of [[1057, -350], [1056.6, -361], [1054, -372], [1066, -374.5], [1041, -372], [1003, -375.5], [1016, -375.2], [1027, -373], [985, -362], [986, -349]] as P[]) {
    const y = alturaEn(x, z); halos.push([x, z, 9]); pon('pintura', new THREE.CylinderGeometry(0.07, 0.1, 4.2, 8).translate(x, y + 2.1, z), 0x17181a); pon('pintura', new THREE.CylinderGeometry(0.2, 0.28, 0.6, 8).translate(x, y + 0.3, z), 0x17181a)
    for (const s of [-1, 1]) { pon('pintura', new THREE.TorusGeometry(0.48, 0.045, 6, 12, Math.PI).translate(s * 0.48, 4.1, 0).translate(x, y, z), 0x17181a); pon('pintura', new THREE.ConeGeometry(0.27, 0.42, 10).translate(x + s * 0.96, y + 3.98, z), 0x17181a); pon('foco', new THREE.SphereGeometry(0.17, 8, 6).translate(x + s * 0.96, y + 3.72, z), 0xf6ecd2) }
  }
  for (const [x, z] of [[1057.6, -246], [1058.4, -282], [1059.3, -316], [1026.5, -284], [984, -288], [1002, -308], [1090, -246], [1098, -283], [1098, -312], [1136, -311], [950, -300]] as P[]) {
    const y = alturaEn(x, z); halos.push([x, z, 17]); pon('pintura', new THREE.CylinderGeometry(0.08, 0.14, 10, 8).translate(x, y + 5, z), 0x26282b)
    for (const s of [-1, 1]) { pon('pintura', new THREE.BoxGeometry(1.3, 0.09, 0.09).translate(x + s * 0.65, y + 9.9, z), 0x26282b); pon('foco', new THREE.BoxGeometry(0.75, 0.12, 0.35).translate(x + s * 1.35, y + 9.86, z), 0xf4eedd) }
  }
  for (const [x, z, g] of [[999, -376.8, 0], [1012, -376.2, 0], [1021, -375.7, 0], [1058, -356, 1.6], [1048, -375, 0]] as [number, number, number][]) {
    const y = alturaEn(x, z) + 0.12, c = (w: number, h: number, d: number, a: number, b: number, e: number, hex: number) => pon('pintura', new THREE.BoxGeometry(w, h, d).translate(a, b, e).rotateY(g).translate(x, y, z), hex)
    c(1.8, 0.07, 0.5, 0, 0.45, 0, 0x6b4a3c); c(1.8, 0.4, 0.06, 0, 0.75, -0.26, 0x6b4a3c); for (const s of [-0.8, 0.8]) c(0.07, 0.9, 0.55, s, 0.45, 0, 0x2a2624); pon('pintura', new THREE.CylinderGeometry(0.26, 0.22, 0.95, 10).translate(x + 2.2, y + 0.45, z), 0x8d7a76)
  }

  // ---------- Coches estacionados (ilustrativos)
  const { suelo, cajones } = piso(meta, alturaEn); grupo.add(suelo)
  for (const [x, z, lado] of cajones) {
    if (r() > (z < -285 ? 0.55 : 0.2)) continue
    const y = alturaEn(x, z) + 0.12, hex = [0xe9e9e7, 0xe9e9e7, 0xb9bcc0, 0x7d8288, 0x2b2d31, 0x9c2323, 0x33404f, 0xcfcac0][(r() * 8) | 0], alta = r() < 0.35 ? 0.25 : 0, g = lado * 1.5708 - 0.025 + (r() - 0.5) * 0.05
    const techo = new THREE.BoxGeometry(1.55, 0.55 + alta, 2.4), q = techo.attributes.position; for (let i = 0; i < q.count; i++) if (q.getY(i) > 0) q.setXYZ(i, q.getX(i) * 0.84, q.getY(i), q.getZ(i) * 0.7); techo.computeVertexNormals()
    const dx = (r() - 0.5) * 0.3, pieza = (m: Mat, geo: THREE.BufferGeometry, h: number) => pon(m, geo.rotateY(g).translate(x + dx, y, z), h)
    pieza('metal', new THREE.BoxGeometry(1.75, 0.6, 4.3).translate(0, 0.62, 0), hex); pieza('metal', techo.translate(0, 1.18 + alta / 2, 0.2), 0x20272d); pieza('metal', new THREE.BoxGeometry(1.32, 0.05, 1.7).translate(0, 1.47 + alta, 0.2), hex)
    for (const a of [-0.8, 0.8]) for (const b of [-1.35, 1.35]) pieza('pintura', new THREE.CylinderGeometry(0.33, 0.33, 0.2, 10).rotateZ(Math.PI / 2).translate(a, 0.33, b), 0x17181a)
  }

  const M = (roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness, ...extra })
  const vidrio = M(0.2, { emissive: 0xffc47a, emissiveIntensity: 0 }), foco = M(0.4, { emissive: 0xffe2b0, emissiveIntensity: 0 })
  // de noche los faroles bañan los muros con luz cálida
  const bano = { value: new THREE.Color(0) }, pintura = M(0.88)
  pintura.onBeforeCompile = s => { s.uniforms.uBano = bano; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uBano;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * uBano;') }
  const mats: Record<Mat, THREE.Material> = { pintura, vidrio, metal: M(0.42, { metalness: 0.25 }), lona: M(0.85, { side: THREE.DoubleSide }), foco }
  for (const [k, gs] of Object.entries(partes) as [Mat, THREE.BufferGeometry[]][]) { const o = new THREE.Mesh(mergeGeometries(gs)!, mats[k]); o.castShadow = k !== 'foco'; o.receiveShadow = true; grupo.add(o) }
  const t = new THREE.CanvasTexture(lienzo); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16
  const letreros = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0, transparent: true, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2 }); grupo.add(new THREE.Mesh(mergeGeometries(planos)!, letreros))
  // luz de faroles y postes sobre el pavimento
  const c = document.createElement('canvas'), k = c.getContext('2d')!, [X0, Z0, X1, Z1] = ZONA; c.width = (X1 - X0) * 2; c.height = (Z1 - Z0) * 2; k.fillStyle = '#000'; k.fillRect(0, 0, c.width, c.height); k.globalCompositeOperation = 'lighter'
  for (const [x, z, q] of [...halos, [1053, -376, 16], [995, -377, 11]] as [number, number, number][]) { const a = (x - X0) * 2, b = (z - Z0) * 2, g = k.createRadialGradient(a, b, 0, a, b, q * 2); g.addColorStop(0, 'rgba(255,222,170,.75)'); g.addColorStop(0.45, 'rgba(255,206,146,.26)'); g.addColorStop(1, 'rgba(0,0,0,0)'); k.fillStyle = g; k.fillRect(a - q * 2, b - q * 2, q * 4, q * 4) }
  const m = suelo.material; m.emissiveMap = new THREE.CanvasTexture(c); m.emissiveMap.colorSpace = THREE.SRGBColorSpace; m.emissive.set(0xffffff); m.emissiveIntensity = 0
  return { grupo, iluminar: (n: number) => { bano.value.setRGB(1, 0.72, 0.42).multiplyScalar(n * 0.2); vidrio.emissiveIntensity = n * 0.75; foco.emissiveIntensity = n * 3; letreros.emissiveIntensity = n * 0.85; m.emissiveIntensity = n * 0.42 } }
}

/** Estacionamiento: pasillos de OpenStreetMap; camellones y cajones según la foto aérea. Fuera de lo que cubre la foto son ilustrativos. */
function piso(meta: Meta, alturaEn: AlturaEn) {
  const E = lowPower ? 4 : 8.3, [X0, Z0, X1, Z1] = ZONA, c = document.createElement('canvas'); c.width = Math.round((X1 - X0) * E); c.height = Math.round((Z1 - Z0) * E)
  const k = c.getContext('2d')!, r = mulberry(31); k.scale(E, E); k.translate(-X0, -Z0); k.lineJoin = k.lineCap = 'round'
  const pol = (p: P[]) => { k.beginPath(); p.forEach(([x, z], i) => (i ? k.lineTo(x, z) : k.moveTo(x, z))); k.closePath() }
  const llena = (f: string) => { k.fillStyle = f; k.fill() }, traza = (f: string, w: number) => { k.strokeStyle = f; k.lineWidth = w; k.stroke() }
  const manchas = (n: number, cs: string[], t: number) => { k.save(); k.clip(); for (let i = 0; i < n; i++) { k.fillStyle = cs[(r() * cs.length) | 0]; k.beginPath(); k.ellipse(X0 + r() * (X1 - X0), Z0 + r() * (Z1 - Z0), 0.2 + r() * t, 0.2 + r() * t * 0.6, r() * 3, 0, 7); k.fill() } k.restore() }
  const asfalto = (p: P[]) => { pol(p); llena('#85868a'); manchas(2600, ['rgba(108,108,112,.13)', 'rgba(156,156,158,.12)', 'rgba(98,96,96,.1)'], 3.2) }
  asfalto([[929, -341], [931, -217], [1018, -214], [1022, -211], [1106, -207], [1118, -213], [1121, -339], [1090, -343], [1052, -346], [1015, -344], [985, -345], [975, -341]])
  asfalto([[1117, -338], [1174, -336], [1174, -292], [1117, -292]]); asfalto([[1088, -339], [1123, -337], [1123, -412], [1077, -412], [1077, -378], [1088, -372]])
  // banquetas y andadores de concreto entre los edificios
  pol([[946, -346], [946, -340.2], [972.5, -339.2], [975.5, -345], [983, -347], [1015, -347], [1018, -341.9], [1030, -341.6], [1056, -342.6], [1072, -341.6], [1091, -340], [1093, -368], [1079, -372], [1079, -382], [985, -383], [981, -420], [968, -420]]); llena('#aaa79f'); traza('#e2b320', 0.35); manchas(1500, ['rgba(140,136,128,.14)', 'rgba(196,192,184,.14)'], 2.4)
  k.save(); pol([[975, -347], [1092, -340], [1092, -383], [985, -383]]); k.clip(); k.strokeStyle = 'rgba(104,102,98,.4)'; k.lineWidth = 0.09; for (let a = 975; a < 1093; a += 3) { k.beginPath(); k.moveTo(a, -384); k.lineTo(a + 1, -339); k.stroke() } for (let b = -383; b < -339; b += 3) { k.beginPath(); k.moveTo(974, b); k.lineTo(1093, b); k.stroke() }
  for (const [x, z, a] of [[991, -374.5, 8], [1056.5, -371, 7]]) { k.beginPath(); k.arc(x, z, a, 0, 7); traza('rgba(104,102,104,.6)', 1.3) } k.restore()
  pol([[1116, -334.5], [1172, -332.5], [1172, -336.5], [1116, -338]]); llena('#aaa79f'); traza('#e2b320', 0.3)
  // lote de grava frente al cine
  pol([[986, -370.5], [1014, -369.5], [1013.5, -349], [983, -350]]); llena('#8b8e96'); traza('#6f7074', 0.5); pol([[986, -370.5], [1014, -369.5], [1013.5, -349], [983, -350]]); manchas(9000, ['rgba(110,114,124,.5)', 'rgba(168,170,178,.5)', 'rgba(130,128,126,.4)'], 0.35)

  const GUARNICION = '#dda71e'
  const camellon = (p: P[], pasto = '#8f8a52') => { pol(p); llena(pasto); manchas(1800, ['rgba(112,120,62,.35)', 'rgba(170,150,96,.3)', 'rgba(120,104,70,.25)'], 1.1); pol(p); traza(GUARNICION, 0.32) }
  const franja = (x: number, w: number, z0: number, z1: number): P[] => [[eje(x - w / 2, z0), z0], [eje(x - w / 2, z1), z1], [eje(x + w / 2, z1), z1], [eje(x + w / 2, z0), z0]]
  // rayas de los cajones, a los dos lados de cada pasillo
  const cajones: [number, number, number][] = [], ANCHO = 2.65
  const fila = (x: number, lado: number, z0: number, z1: number) => {
    k.beginPath(); for (let z = z0; z >= z1; z -= ANCHO) { const a = eje(x + lado * 3.1, z), b = eje(x + lado * 7.9, z); k.moveTo(a, z); k.lineTo(b, z); if (z - ANCHO >= z1) cajones.push([(a + b) / 2, z - ANCHO / 2, lado]) } traza('rgba(240,240,236,.8)', 0.13)
  }
  for (const [x, l, z0, z1] of [
    [948.5, -1, -297, -326], [948.5, 1, -297, -326], [965, -1, -297, -326], [965, 1, -297, -326], [981.8, -1, -297, -326], [981.8, 1, -297, -326], [1000.6, -1, -289, -326], [1000.6, 1, -289, -326], [1017, -1, -290, -326], [1017, 1, -290, -326], [1033.8, -1, -290, -326], [1033.8, 1, -236, -326], [1033.8, -1, -247, -281],
    [998.6, -1, -246, -284], [1078.2, -1, -238, -326], [1079.2, 1, -285, -325], [1098, -1, -285, -325], [1098, 1, -285, -325], [1116, -1, -285, -325], [1078, 1, -244, -260], [1136, -1, -297, -324], [1136, 1, -297, -324], [1154, -1, -297, -324], [1154, 1, -297, -324],
  ] as [number, number, number, number][]) fila(x, l, z0, z1)
  // camellones de palmas, islas y pasto
  camellon(franja(1043.6, 2.2, -229, -327)); camellon(franja(1066.8, 6.4, -230, -327)); camellon(franja(1054.8, 6.2, -232.5, -324.5), '#a7a18f')
  pol(franja(1054.6, 4.4, -232.5, -324.5)); llena('#b3afa6'); k.fillStyle = '#eceae4'; for (let i = 0; i < 9; i++) k.fillRect(1051.4 + i * 0.75, -231.8, 0.42, 5.2)
  for (const [x, z, w] of [[1008.5, -286.8, 13], [1025.5, -286.8, 13], [1089, -282.5, 15], [1107, -282.5, 12], [973.5, -294.2, 12], [957, -294.2, 12]]) camellon([[x - w / 2, z - 1.1], [x + w / 2, z - 1.1], [x + w / 2, z + 1.1], [x - w / 2, z + 1.1]])
  camellon([[1021, -337.4], [1040, -337.7], [1060, -337.7], [1086, -336.4], [1096, -333.8], [1062, -333.6], [1030, -334.2]], '#6f8a42')
  for (let i = 0; i < 420; i++) { const x = 1026 + r() * 62; k.fillStyle = ['#f3f1ea', '#54752f', '#5f8237'][(r() * 3) | 0]; k.beginPath(); k.arc(x, -335.6 + (r() - 0.5) * 2.6, 0.1 + r() * 0.14, 0, 7); k.fill() }
  camellon([[1091, -262], [1110.5, -262], [1109, -243], [1105, -240.5], [1091, -241]]); camellon([[1027, -231], [1042.6, -230.4], [1043.6, -225], [1038, -220.5], [1027, -221.5]]); camellon([[938, -223], [1024, -220], [1024, -216.5], [938, -219.5]]); camellon([[1066, -226], [1086, -221], [1098, -213], [1072, -212.5], [1062, -217]]); camellon([[1112, -240], [1120, -240], [1120, -211], [1110, -211]])
  // flechas de entrada y salida
  for (const [x, z, s] of [[1048, -246, -1], [1061, -250, 1], [1048, -290, -1], [1061, -296, 1]]) { k.beginPath(); k.moveTo(x, z - s * 1.6); k.lineTo(x, z + s * 0.6); traza('#efeeea', 0.18); k.beginPath(); k.moveTo(x, z + s * 1.7); k.lineTo(x - 0.45, z + s * 0.5); k.lineTo(x + 0.45, z + s * 0.5); llena('#efeeea') }
  return { suelo: tender(meta, alturaEn, ZONA, c), cajones }
}
