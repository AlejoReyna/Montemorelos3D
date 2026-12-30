import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mulberry } from './comun'
import type { Datos } from './edificios'

// Negocios con fachada propia. La huella y la altura son las de los datos; colores, letreros y accesos son ilustrativos.
// Los letreros usan la tipografía del visor, no los logotipos oficiales.

type Pintor = (g: CanvasRenderingContext2D, w: number, h: number) => void
const lienzo = (w: number, h: number, pinta: Pintor, repetir?: [number, number]) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; pinta(c.getContext('2d')!, w, h)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  if (repetir) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / repetir[0], 1 / repetir[1]) } // metros que cubre cada repetición
  return t
}

function materiales() {
  const rnd = mulberry(21)
  const bloque = lienzo(512, 256, (g, w, h) => { // 3.2 x 1.6 m de bloque a soga
    g.fillStyle = '#b9b4a9'; g.fillRect(0, 0, w, h)
    for (let j = 0; j < 8; j++) for (let i = -1; i < 8; i++) {
      const v = 214 + rnd() * 41; g.fillStyle = `rgb(${v},${v},${v * 0.985})`
      g.fillRect((i + (j % 2) / 2) * 64 + 2, j * 32 + 2, 60, 28)
      if (i === -1) g.fillRect((7 + (j % 2) / 2) * 64 + 2, j * 32 + 2, 60, 28)
    }
  }, [3.2, 1.6])
  const lamina = lienzo(256, 64, (g, w, h) => { // panel con junta a cada metro
    const s = g.createLinearGradient(0, 0, w, 0); s.addColorStop(0, '#d4d4d4'); s.addColorStop(0.04, '#ffffff'); s.addColorStop(0.92, '#f2f2f2'); s.addColorStop(1, '#bdbdbd')
    g.fillStyle = s; g.fillRect(0, 0, w, h)
  }, [1, 1])
  const vidrio = lienzo(512, 256, (g, w, h) => { // puertas de 1.2 m con interior iluminado
    const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#6f5b3c'); s.addColorStop(0.45, '#c79a56'); s.addColorStop(1, '#3a3026')
    g.fillStyle = s; g.fillRect(0, 0, w, h)
    for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(255,${210 + rnd() * 40},${150 + rnd() * 60},${0.25 + rnd() * 0.4})`; g.fillRect(rnd() * w, h * (0.1 + rnd() * 0.45), 10 + rnd() * 50, 6 + rnd() * 26) }
    g.fillStyle = 'rgba(120,160,190,0.28)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w * 0.42, 0); g.lineTo(w * 0.2, h); g.lineTo(0, h); g.fill()
    g.fillStyle = '#c9ced1'; for (let k = 0; k <= 4; k++) g.fillRect(k * w / 4 - 5, 0, 10, h)
    g.fillRect(0, 0, w, 9); g.fillRect(0, h * 0.28, w, 7); g.fillRect(0, h - 12, w, 12)
  }, [4.8, 3.2])
  // `luz`: cuánto devuelve de noche el alumbrado del estacionamiento; la portada recibe más que los costados
  const std = ({ luz = 0.06, ...p }: THREE.MeshStandardMaterialParameters & { luz?: number }) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide, emissive: p.color ?? 0xffffff, emissiveMap: p.map ?? null, emissiveIntensity: 0, ...p })
    m.userData.luz = luz; return m
  }
  const verde = { map: lamina, color: 0x1f8a43, roughness: 0.55 }, azul = { map: lamina, color: 0x173a94, roughness: 0.5 }, rojo = { color: 0xd63a2f, roughness: 0.6 }, amarillo = { color: 0xf6c21c, roughness: 0.6 }
  return {
    bloqueArena: std({ map: bloque, color: 0xe6cf9f }), bloqueGris: std({ map: bloque, color: 0x9c978d }), estuco: std({ color: 0xdcc8a6 }),
    verde: std(verde), azul: std(azul), rojo: std(rojo), amarillo: std(amarillo),
    verdeFrente: std({ ...verde, luz: 0.42 }), azulFrente: std({ ...azul, luz: 0.7 }), rojoFrente: std({ ...rojo, luz: 0.4 }), amarilloFrente: std({ ...amarillo, luz: 0.45 }), cafeFrente: std({ color: 0xa9835f, luz: 0.22 }),
    blanco: std({ color: 0xf1f0ea }), techo: std({ map: lamina, color: 0xdfe2e2, roughness: 0.5, luz: 0 }), equipo: std({ color: 0xb9bcbc, luz: 0 }),
    vidrio: std({ map: vidrio, emissiveMap: vidrio, emissive: 0xffd9a0, roughness: 0.18, luz: 0.9 }),
  }
}
type Mats = ReturnType<typeof materiales>

/** Junta las piezas por material para dibujar cada negocio en pocas llamadas. */
class Obra {
  private piezas = new Map<THREE.Material, THREE.BufferGeometry[]>()
  poner(m: THREE.Material, g: THREE.BufferGeometry) { const l = this.piezas.get(m); if (l) l.push(g); else this.piezas.set(m, [g]) }
  cerrar(nombre: string) {
    const o = new THREE.Group(); o.name = nombre
    for (const [m, gs] of this.piezas) { const q = new THREE.Mesh(mergeGeometries(gs)!, m); q.castShadow = q.receiveShadow = true; o.add(q) }
    return o
  }
}
/** Caja con textura en metros, sobre el piso local: x a lo largo de la fachada, z hacia fuera. */
function caja(x: number, y: number, z: number, w: number, h: number, d: number) {
  const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) uv.setXY(i, Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) + d / 2 : p.getX(i) + w / 2, Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) + d / 2 : p.getY(i) + h / 2)
  return g.translate(x + w / 2, y + h / 2, z + d / 2)
}

type Banda = [desde: number, hasta: number, m: THREE.Material]
/** Muros por bandas, remate y techo de una huella. Devuelve la matriz de cada lado para colgarle su fachada. */
function nave(o: Obra, d: Datos, b: number, bandas: Banda[], remate: THREE.Material, techo: THREE.Material) {
  const n = d.conteo[b], i0 = d.inicio[b], base = d.bases[b], alto = d.alto[b] / 10, tope = bandas[bandas.length - 1][1]
  const anillo = Array.from({ length: n }, (_, k) => new THREE.Vector2(d.xy[(i0 + k) * 2] / 4, d.xy[(i0 + k) * 2 + 1] / 4))
  const lados = anillo.map((a, k) => {
    const e = anillo[(k + 1) % n], dx = e.x - a.x, dz = e.y - a.y, L = Math.hypot(dx, dz)
    const M = new THREE.Matrix4().makeRotationY(Math.atan2(-dz, dx)).setPosition(a.x, base, a.y)
    for (const [y0, y1, m] of bandas) {
      const g = new THREE.PlaneGeometry(L, y1 - y0).translate(L / 2, (y0 + y1) / 2, 0), uv = g.attributes.uv
      for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * L, y0 + uv.getY(i) * (y1 - y0))
      o.poner(m, g.applyMatrix4(M))
    }
    o.poner(remate, caja(-0.1, tope - 0.02, -0.3, L + 0.2, 0.14, 0.42).applyMatrix4(M))
    return { M, L, sur: dx / L }
  })
  const losa = new THREE.ShapeGeometry(new THREE.Shape(anillo)), p = losa.attributes.position, uv = losa.attributes.uv
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getY(i))
  o.poner(techo, losa.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2)).translate(0, base + alto, 0))
  return { lados, base, alto, tope, centro: new THREE.Vector3(d.centros[b * 2], base + alto, d.centros[b * 2 + 1]) }
}

/** Letrero de letras sueltas con canto, que se enciende de noche. */
function letrero(texto: Pintor, w: number, h: number, luces: THREE.MeshStandardMaterial[]) {
  const map = lienzo(1024, Math.round(1024 * h / w), texto), g = new THREE.Group()
  const frente = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0, alphaTest: 0.45, roughness: 0.5 }), canto = new THREE.MeshStandardMaterial({ map, color: 0x8a8a8a, alphaTest: 0.45 })
  luces.push(frente)
  for (let k = 0; k < 5; k++) { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), k === 4 ? frente : canto); q.position.z = k * 0.045; g.add(q) }
  return g
}
const FUENTE = "'Gabarito Variable', sans-serif"
const estrella = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  g.beginPath(); for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 - Math.PI / 2 + 0.2, q = k % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) } g.closePath(); g.fill()
}
const colgar = (g: THREE.Group, pieza: THREE.Object3D, M: THREE.Matrix4, x: number, y: number, z: number) => { const s = new THREE.Group(); s.add(pieza); pieza.position.set(x, y, z); s.applyMatrix4(M); s.name = g.name; while (s.children.length) { const c = s.children[0]; s.updateMatrixWorld(true); c.applyMatrix4(s.matrix); g.add(c) } }

function cinepolis(d: Datos, b: number, m: Mats, luces: THREE.MeshStandardMaterial[]) {
  const o = new Obra(), alto = d.alto[b] / 10, tope = alto + 0.7
  const { lados, centro } = nave(o, d, b, [[-1.2, 3.4, m.bloqueGris], [3.4, alto - 1.5, m.estuco], [alto - 1.5, alto - 1.15, m.amarillo], [alto - 1.15, tope, m.azul]], m.blanco, m.techo)
  const F = lados.reduce((a, l) => (l.sur * l.L > a.sur * a.L ? l : a)), en = (mat: THREE.Material, g: THREE.BufferGeometry) => o.poner(mat, g.applyMatrix4(F.M))
  // portada: marco café, panel azul, marquesina amarilla y puertas de vidrio
  en(m.cafeFrente, caja(2.5, 0, 0, 1.6, tope + 1.3, 0.5)); en(m.cafeFrente, caja(21.9, 0, 0, 1.6, tope + 1.3, 0.5)); en(m.cafeFrente, caja(2.5, tope + 0.4, -0.2, 21, 0.9, 0.9))
  en(m.azulFrente, caja(4.1, 4.9, 0, 17.8, tope - 4.5, 0.4)); en(m.amarilloFrente, caja(3.4, 3.75, 0, 19.2, 1.15, 2.4))
  en(m.vidrio, caja(6.2, 0, 0, 13.6, 3.2, 0.3)); en(m.blanco, caja(5.9, 3.2, 0, 14.2, 0.55, 0.45))
  for (const x of [4.1, 19.8]) en(m.bloqueGris, caja(x, 0, 0, 2.1, 3.75, 0.42))
  for (const [x, z] of [[-9, -6], [2, 4], [9, -5]]) o.poner(m.equipo, new THREE.BoxGeometry(3.4, 1.7, 2.4).translate(centro.x + x, centro.y + 0.85, centro.z + z))
  const g = o.cerrar('Cinépolis Paseo Fundadores')
  colgar(g, letrero((q, w, h) => {
    q.fillStyle = '#ffc72e'; estrella(q, h * 0.46, h * 0.5, h * 0.4)
    q.fillStyle = '#ffffff'; q.font = `800 ${h * 0.82}px ${FUENTE}`; q.textBaseline = 'middle'; q.fillText('Cinépolis', h * 0.98, h * 0.56, w - h * 1.02)
  }, 15.4, 3.6, luces), F.M, 13, 7.2, 0.45)
  // carteleras: carteles inventados, sin películas reales
  const cartel = lienzo(1024, 256, (q, w, h) => {
    const T = [['#e4572e', '#2b1a4a'], ['#1fa2a6', '#0b2d3f'], ['#f2b134', '#7a1f2b'], ['#6a4bbc', '#10163a'], ['#8fbf4d', '#1d3a26']], c = w / 5
    T.forEach(([a, z], k) => {
      const s = q.createLinearGradient(0, 0, 0, h); s.addColorStop(0, a); s.addColorStop(1, z); q.fillStyle = '#15171c'; q.fillRect(k * c, 0, c, h); q.fillStyle = s; q.fillRect(k * c + 14, 10, c - 28, h - 20)
      q.fillStyle = 'rgba(255,255,255,0.85)'; q.beginPath(); q.arc(k * c + c * (0.35 + 0.08 * k), h * 0.38, 16 + k * 5, 0, 7); q.fill()
      q.fillStyle = z; q.beginPath(); q.moveTo(k * c + 14, h * 0.72); q.lineTo(k * c + c * 0.45, h * 0.5); q.lineTo(k * c + c - 14, h * 0.74); q.lineTo(k * c + c - 14, h - 10); q.lineTo(k * c + 14, h - 10); q.fill()
      q.fillStyle = '#fff'; q.fillRect(k * c + c * 0.22, h * 0.82, c * 0.56, 9); q.fillRect(k * c + c * 0.32, h * 0.88, c * 0.36, 5)
    })
  })
  const mc = new THREE.MeshStandardMaterial({ map: cartel, emissiveMap: cartel, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.3 }); luces.push(mc)
  colgar(g, new THREE.Mesh(new THREE.PlaneGeometry(9, 2.2), mc), F.M, Math.min(F.L - 5.5, 29.5), 1.95, 0.08)
  return { grupo: g, alto: tope + 1.3, frente: F.M, puerta: 13 }
}

function bodega(d: Datos, b: number, m: Mats, luces: THREE.MeshStandardMaterial[]) {
  const o = new Obra(), alto = d.alto[b] / 10, tope = alto + 0.6
  const { lados, centro } = nave(o, d, b, [[-1.2, 4.3, m.bloqueArena], [4.3, 4.85, m.rojo], [4.85, 5.1, m.verde], [5.1, 5.65, m.amarillo], [5.65, tope, m.verde]], m.verde, m.techo)
  const F = lados.reduce((a, l) => (l.sur * l.L > a.sur * a.L ? l : a)), en = (mat: THREE.Material, g: THREE.BufferGeometry) => o.poner(mat, g.applyMatrix4(F.M)), c = F.L / 2
  // frontón verde sobre el acceso, con pórtico blanco y puertas de vidrio
  en(m.verdeFrente, caja(c - 9.5, 4.4, -0.4, 19, tope - 2.6, 0.9)); en(m.amarilloFrente, caja(c - 9.5, 4.05, -0.4, 19, 0.35, 1.0)); en(m.rojoFrente, caja(c - 9.5, 3.7, -0.4, 19, 0.35, 1.0))
  en(m.vidrio, caja(c - 6, 0, 0, 12, 3.2, 0.3)); en(m.blanco, caja(c - 7, 3.2, 0, 14, 0.4, 3.2))
  for (const x of [-6.8, -0.12, 6.55]) en(m.blanco, caja(c + x, 0, 2.8, 0.25, 3.2, 0.25))
  for (const [x, z] of [[-10, -18], [6, -14], [-6, 8], [9, 12]]) o.poner(m.equipo, new THREE.BoxGeometry(3.2, 1.5, 2.2).translate(centro.x + x, centro.y + 0.75, centro.z + z))
  const g = o.cerrar('Bodega Aurrera')
  colgar(g, letrero((q, w, h) => {
    q.fillStyle = '#ffffff'; q.textBaseline = 'middle'
    q.font = `500 ${h * 0.86}px ${FUENTE}`; q.fillText('Bodega', w * 0.01, h * 0.56, w * 0.36)
    q.font = `800 ${h * 0.86}px ${FUENTE}`; q.fillText('Aurrera', w * 0.385, h * 0.56, w * 0.42)
    // techo a dos aguas, rojo y amarillo
    const x = w * 0.83, a = w * 0.155; q.lineWidth = h * 0.24; q.lineCap = 'butt'
    q.strokeStyle = '#e2382d'; q.beginPath(); q.moveTo(x + a * 0.06, h * 0.92); q.lineTo(x + a * 0.55, h * 0.14); q.stroke()
    q.strokeStyle = '#ffd22e'; q.beginPath(); q.moveTo(x + a * 0.5, h * 0.3); q.lineTo(x + a * 0.93, h * 0.92); q.stroke()
  }, 17, 2.7, luces), F.M, c, tope - 1.2, 0.55)
  const oferta = lienzo(256, 256, (q, w, h) => {
    q.fillStyle = '#ffd22e'; q.fillRect(0, 0, w, h); q.strokeStyle = '#d63a2f'; q.lineWidth = 16; q.strokeRect(8, 8, w - 16, h - 16)
    q.fillStyle = '#d63a2f'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = `800 74px ${FUENTE}`; q.fillText('Ofertas', w / 2, h * 0.38, w - 48); q.fillStyle = '#17652f'; q.font = `700 40px ${FUENTE}`; q.fillText('todos los días', w / 2, h * 0.68, w - 48)
  }), mo = new THREE.MeshStandardMaterial({ map: oferta, roughness: 0.6 })
  for (const x of [c - 9.2, c + 9.2]) if (x > 1.3 && x < F.L - 1.3) colgar(g, new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), mo), F.M, x, 2.1, 0.06)
  return { grupo: g, alto: tope + 1.8, frente: F.M, puerta: c }
}

export type Negocio = { nombre: string; corto: string; pos: THREE.Vector3; lineas: string[] }
/**
 * Arma los negocios con fachada propia. Cinépolis es la nave más cercana a su punto de Overture; Bodega Aurrera, la más
 * grande a menos de 60 m del suyo, porque su punto cae sobre la nave vecina.
 */
export async function crearNegocios(d: Datos, puntos: { cine: [number, number] | null; bodega: [number, number] | null }, alturaEn: (x: number, z: number) => number) {
  await Promise.all([`800 80px ${FUENTE}`, `500 80px ${FUENTE}`].map(f => document.fonts.load(f, 'Cinépolis Aurrera').catch(() => [])))
  const area = (b: number) => { let s = 0; for (let k = 0, n = d.conteo[b], i = d.inicio[b]; k < n; k++) { const p = i + k, q = i + (k + 1) % n; s += d.xy[p * 2] * d.xy[q * 2 + 1] - d.xy[q * 2] * d.xy[p * 2 + 1] } return Math.abs(s) / 32 }
  const lejos = (b: number, [x, z]: [number, number]) => { const c = b * 4; return Math.hypot(Math.max(d.cajas[c] - x, 0, x - d.cajas[c + 2]), Math.max(d.cajas[c + 1] - z, 0, z - d.cajas[c + 3])) }
  const grandes = Array.from({ length: d.n }, (_, b) => b).filter(b => [puntos.cine, puntos.bodega].some(p => p && lejos(b, p) < 90) && area(b) > 500)
  const grupo = new THREE.Group(), ocultos = new Set<number>(), locales = new Set<number>(), luces: THREE.MeshStandardMaterial[] = [], lista: Negocio[] = []
  const m = materiales(); luces.push(...Object.values(m))
  const charco = new THREE.MeshBasicMaterial({ color: 0xffb765, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, map: lienzo(256, 128, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.scale(1, h / (w / 2)); const s = g.createRadialGradient(w / 2, 0, 0, w / 2, 0, w / 2); s.addColorStop(0, '#fff'); s.addColorStop(0.45, '#666'); s.addColorStop(1, '#000'); g.fillStyle = s; g.fillRect(0, 0, w, w)
  }) })
  const sumar = (b: number, corto: string, r: { grupo: THREE.Group; alto: number; frente: THREE.Matrix4; puerta: number }) => {
    // luz que sale por las puertas y se tiende sobre el terreno
    const g = new THREE.PlaneGeometry(26, 13, 26, 13).rotateX(-Math.PI / 2).translate(r.puerta, 0, 6.8).applyMatrix4(r.frente), p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setY(i, alturaEn(p.getX(i), p.getZ(i)) + 0.12)
    const suelo = new THREE.Mesh(g, charco); suelo.raycast = () => {}; r.grupo.add(suelo)
    grupo.add(r.grupo); ocultos.add(b)
    const lineas = ['Fachada ilustrativa sobre la huella y la altura de los datos.', 'Ubicación: Overture Places']; r.grupo.userData.ficha = lineas
    lista.push({ nombre: r.grupo.name, corto, lineas, pos: new THREE.Vector3(d.centros[b * 2], d.bases[b] + r.alto + 2, d.centros[b * 2 + 1]) })
  }
  const pb = puntos.bodega, pc = puntos.cine
  const bBodega = pb ? grandes.filter(b => lejos(b, pb) < 60).sort((p, q) => area(q) - area(p))[0] : undefined
  if (bBodega !== undefined) sumar(bBodega, 'Bodega Aurrera', bodega(d, bBodega, m, luces))
  const bCine = pc ? grandes.filter(b => b !== bBodega && lejos(b, pc) < 60 && area(b) > 900).sort((p, q) => lejos(p, pc) - lejos(q, pc))[0] : undefined
  if (bCine !== undefined) sumar(bCine, 'Cinépolis', cinepolis(d, bCine, m, luces))
  for (const b of grandes) if (!ocultos.has(b)) locales.add(b) // el resto de la plaza comercial son locales, no oficinas
  return { grupo, ocultos, locales, lista, noche: (k: number) => { for (const l of luces) l.emissiveIntensity = k * (l.userData.luz ?? 1.15); charco.opacity = k * 0.5 } }
}
