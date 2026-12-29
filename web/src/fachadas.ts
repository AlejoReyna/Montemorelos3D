import * as THREE from 'three'
import { mulberry } from './comun'

// Cada celda es un vano de 3.2 m por un piso de 3 m. El sombreador reparte celdas enteras en cada muro,
// así ninguna ventana queda cortada. Dos arreglos de texturas:
//   color: rgb = pintura literal, a = cuánto toma el color del muro
//   datos: r = luz de noche, g = rugosidad, b = toma el color de acento, a = libre
export const CELDA = {
  liso: 0, corrediza: 1, reja: 2, moldura: 3, bano: 4, madera: 5, herreria: 6, porton: 7,
  cortina: 8, aparador: 9, oficina: 10, vanos: 11, lamina: 12, portonNave: 13, ventila: 14, lobby: 15,
  franja: 16, accesoTienda: 17, aula: 18, vitral: 19, portada: 20, clinica: 21, arco: 22, balcon: 23,
} as const
const N = 24

export function texturasFachada(lado: number) {
  const color = new Uint8Array(lado * lado * 4 * N), datos = new Uint8Array(lado * lado * 4 * N)
  const lienzo = () => { const c = document.createElement('canvas'); c.width = c.height = lado; return c.getContext('2d', { willReadFrequently: true })! }
  const C = lienzo(), M = lienzo(), D = lienzo()
  const X = (m: number) => (m / 3.2) * lado, Y = (m: number) => ((3 - m) / 3) * lado
  const rnd = mulberry(7)

  /** Rectángulo en metros, medido desde la esquina inferior izquierda de la celda. */
  const caja = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, f: string | CanvasGradient) => {
    g.fillStyle = f; g.fillRect(X(x), Y(y + h), X(w), Y(0) - Y(h))
  }
  const literal = (x: number, y: number, w: number, h: number, f: string | CanvasGradient, rug = 200) => {
    caja(C, x, y, w, h, f); caja(M, x, y, w, h, '#000'); caja(D, x, y, w, h, `rgb(0,${rug},0)`)
  }
  const acento = (x: number, y: number, w: number, h: number, tono = '#fff', rug = 150) => {
    caja(C, x, y, w, h, tono); caja(M, x, y, w, h, '#000'); caja(D, x, y, w, h, `rgb(0,${rug},255)`)
  }
  const relieve = (x: number, y: number, w: number, h: number, a = 0.5) => { // sombra que arroja un elemento saliente
    const s = C.createLinearGradient(0, Y(y), 0, Y(y - h))
    s.addColorStop(0, `rgba(20,16,30,${a})`); s.addColorStop(1, 'rgba(20,16,30,0)')
    caja(C, x, y - h, w, h, s)
  }
  const vidrio = (x: number, y: number, w: number, h: number, luz = 230) => {
    const v = C.createLinearGradient(X(x), Y(y + h), X(x + w * 0.5), Y(y))
    v.addColorStop(0, '#6d8794'); v.addColorStop(0.42, '#3a4d59'); v.addColorStop(0.55, '#4a606c'); v.addColorStop(1, '#1f2b33')
    literal(x, y, w, h, v, 30); caja(D, x, y, w, h, `rgb(${luz},30,0)`)
    const s = C.createLinearGradient(0, Y(y + h), 0, Y(y + h - 0.32))
    s.addColorStop(0, 'rgba(8,10,20,0.7)'); s.addColorStop(1, 'rgba(8,10,20,0)')
    caja(C, x, y + h - 0.32, w, 0.32, s)
    caja(C, x, y, 0.07, h, 'rgba(8,10,20,0.35)')
  }
  const cortinas = (x: number, y: number, w: number, h: number) => {
    for (const [a, b] of [[0, 0.3], [0.72, 0.28]]) { caja(C, x + w * a, y, w * b, h, 'rgba(232,222,204,0.42)'); caja(D, x + w * a, y, w * b, h, 'rgb(150,120,0)') }
  }
  const marco = (x: number, y: number, w: number, h: number, t: number, f: string) => {
    literal(x - t, y - t, w + 2 * t, t, f); literal(x - t, y + h, w + 2 * t, t, f); literal(x - t, y, t, h, f); literal(x + w, y, t, h, f)
  }
  const muro = () => {
    C.fillStyle = '#f2f2f2'; C.fillRect(0, 0, lado, lado); M.fillStyle = '#fff'; M.fillRect(0, 0, lado, lado)
    D.fillStyle = 'rgb(0,235,0)'; D.fillRect(0, 0, lado, lado)
  }
  const ventana = (x: number, y: number, w: number, h: number, hojas = 2, perfil = '#cfd2d2') => {
    vidrio(x, y, w, h); if (rnd() < 0.7) cortinas(x, y, w, h)
    for (let k = 1; k < hojas; k++) literal(x + (w * k) / hojas - 0.025, y, 0.05, h, perfil, 110)
    marco(x, y, w, h, 0.045, perfil)
  }
  const repisa = (x: number, y: number, w: number) => { relieve(x, y - 0.08, w, 0.3, 0.42); caja(C, x, y - 0.08, w, 0.09, '#ffffff') }
  const barrotes = (x: number, y: number, w: number, h: number, paso: number, f: string) => {
    for (let k = x; k <= x + w + 0.001; k += paso) literal(k - 0.014, y, 0.028, h, f, 120)
    for (const j of [0.06, 0.5, 0.94]) literal(x, y + h * j - 0.014, w, 0.028, f, 120)
  }

  const pintar: (() => void)[] = []
  pintar[CELDA.liso] = () => {}
  pintar[CELDA.corrediza] = () => { ventana(0.75, 0.95, 1.7, 1.25); repisa(0.62, 0.95, 1.96) }
  pintar[CELDA.reja] = () => {
    ventana(0.8, 0.9, 1.6, 1.35, 2, '#e9e7e0'); relieve(0.7, 2.42, 1.8, 0.3, 0.3)
    barrotes(0.72, 0.84, 1.76, 1.48, 0.147, '#23272b'); repisa(0.62, 0.86, 1.96)
  }
  pintar[CELDA.moldura] = () => {
    caja(C, 0.72, 0.62, 1.76, 2.0, '#ffffff'); caja(M, 0.72, 0.62, 1.76, 2.0, '#8a8a8a')
    ventana(0.95, 0.85, 1.3, 1.55, 2, '#6b4a33'); literal(0.95, 1.9, 1.3, 0.05, '#6b4a33')
    caja(C, 0.6, 2.6, 2.0, 0.12, '#fff'); relieve(0.6, 2.6, 2.0, 0.24, 0.4); repisa(0.6, 0.72, 2.0)
  }
  pintar[CELDA.bano] = () => { ventana(1.2, 1.65, 0.8, 0.6, 2); repisa(1.12, 1.65, 0.96) }
  pintar[CELDA.madera] = () => {
    caja(C, 0.88, 0, 1.44, 2.5, '#fff'); caja(M, 0.88, 0, 1.44, 2.5, '#9a9a9a')
    const w = C.createLinearGradient(X(1.05), 0, X(2.15), 0); w.addColorStop(0, '#4b2c1b'); w.addColorStop(0.5, '#7a4a2b'); w.addColorStop(1, '#4f2f1d')
    literal(1.05, 0, 1.1, 2.3, w, 140); relieve(1.05, 2.3, 1.1, 0.25, 0.7)
    for (const y of [0.25, 1.25]) for (const x of [1.15, 1.63]) { caja(C, x, y, 0.42, 0.85, 'rgba(0,0,0,0.32)'); caja(C, x + 0.04, y + 0.02, 0.36, 0.8, 'rgba(255,214,170,0.16)') }
    literal(2.0, 1.0, 0.05, 0.14, '#d8b25a', 60); literal(0.8, 0, 1.6, 0.12, '#a9a49a')
  }
  pintar[CELDA.herreria] = () => {
    acento(1.0, 0, 1.2, 2.35, '#dcdcdc', 120); relieve(1.0, 2.35, 1.2, 0.25, 0.65)
    vidrio(1.12, 1.2, 0.96, 0.95, 200); barrotes(1.12, 1.2, 0.96, 0.95, 0.16, '#e6e6e6')
    caja(C, 1.12, 0.2, 0.96, 0.85, 'rgba(0,0,0,0.18)'); literal(0.85, 0, 1.5, 0.1, '#a9a49a')
  }
  pintar[CELDA.porton] = () => {
    acento(0.2, 0, 2.8, 2.45, '#d2d2d2', 130); relieve(0.2, 2.45, 2.8, 0.35, 0.7)
    for (let k = 0.2; k < 3; k += 0.2) { caja(C, k, 0, 0.018, 2.45, 'rgba(0,0,0,0.4)'); caja(C, k + 0.02, 0, 0.05, 2.45, 'rgba(255,255,255,0.35)') }
    caja(C, 1.585, 0, 0.035, 2.45, 'rgba(0,0,0,0.75)'); caja(C, 0.2, 1.2, 2.8, 0.05, 'rgba(0,0,0,0.3)')
  }
  const letrero = (tono: string) => { acento(0.05, 2.45, 3.1, 0.5, tono, 150); relieve(0.05, 2.45, 3.1, 0.35, 0.55); caja(C, 0.5, 2.6, 2.2, 0.2, 'rgba(255,255,255,0.72)') }
  pintar[CELDA.cortina] = () => {
    literal(0.2, 0, 2.8, 2.4, '#b7bcbf', 110)
    for (let k = 0; k < 2.4; k += 0.11) { caja(C, 0.2, k, 2.8, 0.03, 'rgba(0,0,0,0.3)'); caja(C, 0.2, k + 0.05, 2.8, 0.03, 'rgba(255,255,255,0.4)') }
    letrero('#e8e8e8')
  }
  pintar[CELDA.aparador] = () => {
    vidrio(0.2, 0.35, 1.75, 2.0, 255); vidrio(2.05, 0, 0.95, 2.35, 255)
    for (let k = 0; k < 6; k++) caja(C, 0.3 + k * 0.27, 0.38, 0.2, 0.3 + rnd() * 0.7, `hsla(${rnd() * 360},55%,58%,0.55)`)
    marco(0.2, 0.35, 1.75, 2.0, 0.05, '#e3e3e0'); marco(2.05, 0, 0.95, 2.35, 0.05, '#e3e3e0'); literal(0.2, 0, 1.75, 0.3, '#8d8a84')
    letrero('#ffffff')
  }
  pintar[CELDA.oficina] = () => {
    vidrio(0, 0.95, 3.2, 1.45); for (const x of [0.8, 1.6, 2.4, 3.17]) literal(x - 0.03, 0.95, 0.06, 1.45, '#d9dcdc', 100)
    literal(0, 0.95, 3.2, 0.06, '#d9dcdc'); literal(0, 2.36, 3.2, 0.06, '#d9dcdc'); relieve(0, 0.9, 3.2, 0.25, 0.25)
  }
  pintar[CELDA.vanos] = () => { ventana(0.4, 0.85, 1.05, 1.55, 1); ventana(1.75, 0.85, 1.05, 1.55, 1); repisa(0.3, 0.85, 1.25); repisa(1.65, 0.85, 1.25) }
  const costillas = () => { for (let k = 0; k < 3.2; k += 0.2) { caja(C, k, 0, 0.05, 3, 'rgba(0,0,0,0.17)'); caja(C, k + 0.07, 0, 0.06, 3, 'rgba(255,255,255,0.5)') } D.fillStyle = 'rgb(0,120,0)'; D.fillRect(0, 0, lado, lado) }
  pintar[CELDA.lamina] = costillas
  pintar[CELDA.portonNave] = () => {
    costillas(); literal(0.1, 0, 3.0, 2.9, '#87929a', 120)
    for (let k = 0; k < 2.9; k += 0.28) { caja(C, 0.1, k, 3.0, 0.04, 'rgba(0,0,0,0.35)'); caja(C, 0.1, k + 0.05, 3.0, 0.03, 'rgba(255,255,255,0.3)') }
    relieve(0.1, 2.9, 3.0, 0.3, 0.6)
  }
  pintar[CELDA.ventila] = () => { costillas(); vidrio(0.2, 1.5, 2.8, 0.8, 190); for (const x of [0.9, 1.6, 2.3]) literal(x - 0.03, 1.5, 0.06, 0.8, '#d0d4d6'); marco(0.2, 1.5, 2.8, 0.8, 0.05, '#d0d4d6') }
  pintar[CELDA.lobby] = () => { vidrio(0.1, 0.1, 3.0, 2.5, 255); for (const x of [1.1, 2.1]) literal(x - 0.03, 0.1, 0.06, 2.5, '#d9dcdc', 100); marco(0.1, 0.1, 3.0, 2.5, 0.06, '#d9dcdc'); relieve(0, 2.75, 3.2, 0.3, 0.4) }

  // Usos especiales: tienda grande, escuela, templo, salud y gobierno
  const arcoEn = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, f: string | CanvasGradient) => {
    g.fillStyle = f; g.beginPath(); g.moveTo(X(x), Y(y)); g.lineTo(X(x), Y(y + h - w / 2)); g.arc(X(x + w / 2), Y(y + h - w / 2), X(w / 2), Math.PI, 0); g.lineTo(X(x + w), Y(y)); g.closePath(); g.fill()
  }
  const arcada = (x: number, y: number, w: number, h: number, f: string | CanvasGradient, luz = 0, rug = 200) => { arcoEn(C, x, y, w, h, f); arcoEn(M, x, y, w, h, '#000'); arcoEn(D, x, y, w, h, `rgb(${luz},${rug},0)`) }
  pintar[CELDA.franja] = () => { acento(0, 1.55, 3.2, 1.05, '#f4f4f4', 140); caja(C, 0, 1.5, 3.2, 0.06, 'rgba(0,0,0,0.25)'); relieve(0, 1.5, 3.2, 0.25, 0.3) }
  pintar[CELDA.accesoTienda] = () => {
    vidrio(0.1, 0, 3.0, 2.3, 255); for (const x of [0.85, 1.6, 2.35]) literal(x - 0.03, 0, 0.06, 2.3, '#d9dcdc', 100)
    marco(0.1, 0, 3.0, 2.3, 0.06, '#d9dcdc'); acento(0, 2.4, 3.2, 0.5, '#f4f4f4', 140); relieve(0, 2.4, 3.2, 0.4, 0.55)
  }
  pintar[CELDA.aula] = () => {
    acento(0, 0, 3.2, 0.95, '#e2e2e2', 210); ventana(0.25, 1.15, 2.7, 1.2, 4, '#e6e6e2'); barrotes(0.25, 1.15, 2.7, 1.2, 0.3, '#d2d4d2'); repisa(0.15, 1.13, 2.9)
  }
  pintar[CELDA.vitral] = () => {
    arcada(1.05, 0.7, 1.1, 2.1, '#ded6c4'); const v = C.createLinearGradient(0, Y(2.6), 0, Y(0.8))
    v.addColorStop(0, '#3b5f8a'); v.addColorStop(0.35, '#8a4a3a'); v.addColorStop(0.6, '#b08a3c'); v.addColorStop(1, '#2f5a52'); arcada(1.17, 0.82, 0.86, 1.84, v, 235, 40)
    literal(1.58, 0.82, 0.04, 1.8, '#4a443c'); literal(1.17, 1.6, 0.86, 0.04, '#4a443c')
  }
  pintar[CELDA.portada] = () => {
    arcada(0.55, 0, 2.1, 2.9, '#ded6c4'); const w = C.createLinearGradient(X(0.8), 0, X(2.4), 0)
    w.addColorStop(0, '#4b2c1b'); w.addColorStop(0.5, '#7a4a2b'); w.addColorStop(1, '#4f2f1d'); arcada(0.8, 0, 1.6, 2.6, w, 0, 150)
    literal(1.585, 0, 0.03, 2.55, '#2a1710'); for (const y of [0.25, 1.05]) for (const x of [0.92, 1.72]) caja(C, x, y, 0.56, 0.65, 'rgba(0,0,0,0.28)')
  }
  pintar[CELDA.clinica] = () => { ventana(0.3, 1.0, 2.6, 1.25, 3, '#f0f2f2'); acento(0, 0.62, 3.2, 0.14, '#f0f0f0', 150); repisa(0.2, 0.98, 2.8) }
  pintar[CELDA.arco] = () => { arcada(0.35, 0, 2.5, 2.85, '#e6dcc6'); arcada(0.55, 0, 2.1, 2.62, '#3a352f', 70); caja(C, 0.55, 0, 2.1, 0.2, 'rgba(180,170,150,0.35)') }
  pintar[CELDA.balcon] = () => {
    caja(C, 0.85, 0.2, 1.5, 2.4, '#ffffff'); ventana(1.0, 0.25, 1.2, 2.15, 2, '#5b4030'); barrotes(0.8, 0.25, 1.6, 0.85, 0.13, '#23272b')
    caja(C, 0.7, 2.55, 1.8, 0.12, '#fff'); relieve(0.7, 2.55, 1.8, 0.22, 0.4); repisa(0.7, 0.22, 1.8)
  }

  for (let k = 0; k < N; k++) {
    muro(); pintar[k]()
    const c = C.getImageData(0, 0, lado, lado).data, m = M.getImageData(0, 0, lado, lado).data, d = D.getImageData(0, 0, lado, lado).data
    for (let y = 0; y < lado; y++) for (let x = 0; x < lado; x++) {
      const de = ((lado - 1 - y) * lado + x) * 4, a = (k * lado * lado + y * lado + x) * 4 // el renglón 0 de WebGL es el piso
      color[a] = c[de]; color[a + 1] = c[de + 1]; color[a + 2] = c[de + 2]; color[a + 3] = m[de]
      datos[a] = d[de]; datos[a + 1] = d[de + 1]; datos[a + 2] = d[de + 2]; datos[a + 3] = 255
    }
  }
  const arreglo = (px: Uint8Array<ArrayBuffer>, srgb: boolean) => {
    const t = new THREE.DataArrayTexture(px, lado, lado, N)
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter
    t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true
    return t
  }
  return { color: arreglo(color, true), datos: arreglo(datos, false) }
}
