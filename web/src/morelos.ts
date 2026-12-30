import * as THREE from 'three'
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js'

// Figura de Morelos en facetas grandes, como el concreto colado del original. Mide 12 m de los pies al puño.
// +X es la derecha de quien la mira, +Z hacia el frente, y = 0 en la planta de los pies.
type V3 = [number, number, number]
type Aro = V3[]
const TONO = { saco: 0x8b8882, cara: 0x96938c, camisa: 0x9a9790, pantalon: 0x8f8c86, sombra: 0x55524e, vivo: 0x6a6762, hierro: 0x2b2422, libro: 0x7b7873 }

const casco = (p: V3[]) => new ConvexGeometry(p.map(v => new THREE.Vector3(...v)))
/** Une secciones con el mismo número de puntos; las caras quedan planas. Los aros van en contra del reloj vistos desde arriba. */
function piel(aros: Aro[]) {
  const pos: number[] = [], n = aros[0].length, tri = (a: V3, b: V3, c: V3) => pos.push(...a, ...b, ...c)
  for (let k = 1; k < aros.length; k++) for (let i = 0; i < n; i++) { const a = aros[k - 1][i], b = aros[k - 1][(i + 1) % n], c = aros[k][(i + 1) % n], d = aros[k][i]; tri(a, b, c); tri(a, c, d) }
  const tapa = (r: Aro, arriba: boolean) => { const c = r.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n, s[2] + p[2] / n] as V3, [0, 0, 0] as V3); for (let i = 0; i < n; i++) { const a = r[i], b = r[(i + 1) % n]; if (arriba) tri(a, b, c); else tri(b, a, c) } }
  tapa(aros[0], false); tapa(aros[aros.length - 1], true)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g
}
/** Aro horizontal a partir de puntos [x, z]. */
const aro = (y: number, p: [number, number][]): Aro => p.map(([x, z]) => [x, y, z])

export function figura(): { geo: THREE.BufferGeometry; color: number }[] {
  const s: { geo: THREE.BufferGeometry; color: number }[] = [], pon = (geo: THREE.BufferGeometry, color: number) => s.push({ geo, color })

  // piernas: la izquierda va un paso adelante
  const pata = (y: number, x0: number, x1: number, z0: number, z1: number, f = 0.22): Aro => aro(y, [[x0 + f, z1], [x1 - f, z1], [x1, z1 - f], [x1, z0 + f], [x1 - f, z0], [x0 + f, z0], [x0, z0 + f], [x0, z1 - f]])
  pon(piel([pata(0.55, -1.8, -1.12, -0.42, 0.42), pata(0.95, -1.76, -1.14, -0.4, 0.36), pata(3.1, -1.8, -0.88, -0.5, 0.5), pata(5.25, -1.66, -0.12, -0.62, 0.72, 0.3)]), TONO.pantalon)
  pon(piel([pata(0.55, 0.28, 0.98, 0.42, 1.28), pata(0.95, 0.3, 0.96, 0.44, 1.2), pata(3.1, 0.02, 0.98, 0.02, 1.06), pata(5.25, -0.4, 0.98, -0.62, 0.76, 0.3)]), TONO.pantalon)
  pon(casco([[-1.86, 0, -0.5], [-1.06, 0, -0.5], [-1.9, 0, 0.7], [-1.62, 0, 1.12], [-1.2, 0, 1.12], [-1, 0, 0.7], [-1.62, 0.3, 1.08], [-1.2, 0.3, 1.08], [-1.82, 0.74, 0.42], [-1.1, 0.74, 0.42], [-1.8, 0.74, -0.44], [-1.1, 0.74, -0.44]]), TONO.pantalon)
  pon(casco([[0.24, 0, 0.34], [1.02, 0, 0.34], [0.2, 0, 1.6], [0.44, 0, 2.02], [0.9, 0, 2.02], [1.1, 0, 1.6], [0.44, 0.3, 1.98], [0.9, 0.3, 1.98], [0.26, 0.74, 1.3], [1, 0.74, 1.3], [0.28, 0.74, 0.4], [1, 0.74, 0.4]]), TONO.pantalon)
  pon(piel([pata(5.1, -1.6, 0.96, -0.66, 0.78, 0.35), pata(5.78, -1.5, 0.92, -0.66, 0.84, 0.35)]), TONO.pantalon)

  // camisa: frente plano que se abomba en el pecho
  pon(piel([aro(5.72, [[-0.9, 0.92], [0.56, 0.92], [0.9, 0.3], [0.8, -0.6], [-1.3, -0.6], [-1.4, 0.3]]), aro(5.86, [[-0.92, 0.94], [0.58, 0.94], [0.9, 0.3], [0.8, -0.6], [-1.3, -0.6], [-1.4, 0.3]]),
    aro(7.6, [[-1, 1.1], [0.5, 1.1], [0.9, 0.3], [0.8, -0.6], [-1.3, -0.6], [-1.4, 0.3]]), aro(8.7, [[-0.96, 0.86], [0.16, 0.86], [0.6, 0.2], [0.4, -0.5], [-1.2, -0.5], [-1.3, 0.2]]), aro(9.12, [[-0.86, 0.52], [-0.08, 0.52], [0.1, 0.1], [0, -0.42], [-0.95, -0.42], [-1.02, 0.1]])]), TONO.camisa)
  pon(casco([[-0.92, 5.7, 0.9], [0.56, 5.7, 0.9], [-0.92, 5.78, 0.97], [0.56, 5.78, 0.97], [-0.92, 5.7, 0.5], [0.56, 5.7, 0.5], [-0.92, 5.78, 0.5], [0.56, 5.78, 0.5]]), TONO.vivo)

  // saco abierto: dos delanteros y la espalda, con vuelo hacia el ruedo
  pon(piel([
    aro(3.08, [[-2.1, 0.28], [-1.74, 1.06], [-0.9, 1.2], [-0.92, 0.8], [-1.35, -0.6], [-2, -1.06]]),
    aro(5.8, [[-1.93, 0.22], [-1.54, 1.02], [-0.8, 1.16], [-0.82, 0.78], [-1.2, -0.5], [-1.8, -0.9]]),
    aro(7.7, [[-1.84, 0.16], [-1.46, 1.06], [-0.8, 1.26], [-0.84, 0.88], [-1.1, -0.5], [-1.66, -0.86]]),
    aro(8.6, [[-1.72, 0.12], [-1.38, 0.86], [-0.9, 1.0], [-0.9, 0.66], [-1, -0.45], [-1.5, -0.74]]),
    aro(9.14, [[-1.3, 0.08], [-1.14, 0.5], [-0.96, 0.6], [-0.92, 0.36], [-0.95, -0.4], [-1.15, -0.56]])]), TONO.saco)
  pon(piel([
    aro(3.2, [[0.56, 1.16], [1.02, 1.04], [1.2, 0.34], [1.05, -1.06], [0.4, -0.6], [0.56, 0.74]]),
    aro(5.8, [[0.5, 1.14], [0.94, 1.0], [1.14, 0.28], [1.0, -0.9], [0.4, -0.5], [0.5, 0.74]]),
    aro(7.7, [[0.44, 1.24], [0.88, 1.02], [1.12, 0.22], [0.98, -0.84], [0.4, -0.5], [0.42, 0.86]]),
    aro(8.45, [[0.24, 1.0], [0.72, 0.8], [1.02, 0.16], [0.86, -0.7], [0.3, -0.45], [0.24, 0.66]]),
    aro(9.1, [[-0.02, 0.58], [0.24, 0.46], [0.36, 0.08], [0.24, -0.5], [0, -0.4], [-0.04, 0.34]])]), TONO.saco)
  pon(piel([
    aro(3.12, [[-1.9, -0.9], [-1.3, -0.56], [0.4, -0.56], [0.98, -0.9], [0.3, -1.3], [-1.2, -1.3]]), aro(5.8, [[-1.72, -0.8], [-1.2, -0.46], [0.4, -0.46], [0.94, -0.8], [0.2, -1.06], [-1, -1.06]]),
    aro(7.8, [[-1.6, -0.76], [-1.1, -0.42], [0.4, -0.42], [0.92, -0.74], [0.2, -1.02], [-1, -1.02]]), aro(9.0, [[-1.2, -0.5], [-0.95, -0.3], [0.05, -0.3], [0.34, -0.48], [0, -0.7], [-0.9, -0.7]])]), TONO.saco)
  // vivos de las solapas: la línea oscura que baja del cuello
  for (const l of [[[-0.93, 9.1, 0.6], [-0.86, 7.7, 1.22], [-0.8, 5.8, 1.14], [-0.88, 3.1, 1.18]], [[0, 9.05, 0.6], [0.4, 7.9, 1.18], [0.47, 5.8, 1.1], [0.53, 3.22, 1.12]]] as V3[][])
    for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]], d = 0.03; pon(casco([a, b].flatMap(([x, y, z]) => [[x - d, y, z + 0.035], [x + d, y, z + 0.035], [x - d, y, z - 0.12], [x + d, y, z - 0.12]] as V3[])), TONO.vivo) }

  // brazo izquierdo caído y mano que sostiene el libro
  pon(piel([aro(5.6, [[0.98, 0.95], [1.4, 0.88], [1.56, 0.45], [1.42, -0.08], [1.0, -0.1], [0.86, 0.4]]), aro(6.4, [[0.94, 0.86], [1.34, 0.8], [1.5, 0.36], [1.36, -0.22], [0.96, -0.24], [0.8, 0.32]]), aro(7.4, [[0.84, 0.74], [1.18, 0.66], [1.36, 0.2], [1.22, -0.42], [0.84, -0.44], [0.7, 0.2]]), aro(8.2, [[0.7, 0.62], [1.02, 0.52], [1.2, 0.1], [1.08, -0.5], [0.7, -0.54], [0.5, 0.1]]), aro(8.62, [[0.42, 0.42], [0.72, 0.36], [0.86, 0.06], [0.76, -0.4], [0.42, -0.42], [0.3, 0.06]])]), TONO.saco)
  pon(casco([[0.98, 5.62, 0.86], [1.42, 5.62, 0.8], [1.02, 5.62, 0.12], [1.42, 5.62, 0.1], [1.0, 5.1, 1.06], [1.62, 5.16, 1.06], [2.0, 4.86, 0.96], [2.02, 4.7, 0.5], [1.1, 4.8, 0.3], [1.7, 5.0, 0.4]]), TONO.cara)
  {
    const g = new THREE.BoxGeometry(1.62, 1.24, 0.14), g2 = g.clone(), h = new THREE.BoxGeometry(1.5, 1.12, 0.3)
    for (const [q, z, c] of [[g, 0.24, TONO.libro], [g2, -0.18, TONO.libro], [h, 0.03, TONO.sombra]] as [THREE.BufferGeometry, number, number][]) pon(q.translate(0, 0, z).rotateY(-0.16).rotateZ(-0.03).translate(1.5, 4.36, 0.66), c)
  }

  // brazo derecho en alto: secciones inclinadas del hombro a la muñeca
  const seccion = (bx: number, by: number, ax: number, ay: number, z: number, g: number): Aro => { // de la orilla baja a la alta, con espesor g
    const p = (t: number, dz: number): V3 => [bx + (ax - bx) * t, by + (ay - by) * t, z + dz]
    return [p(0, 0), p(0.25, -g), p(0.75, -g), p(1, 0), p(0.75, g), p(0.25, g)]
  }
  const brazo = piel([seccion(-1.1, 7.5, -0.7, 9.0, 0.05, 0.55), seccion(-1.74, 7.72, -1.12, 9.16, 0.06, 0.62), seccion(-2.36, 8.36, -1.6, 9.52, 0.1, 0.56), seccion(-2.68, 9.2, -1.86, 9.9, 0.16, 0.5), seccion(-2.76, 10.2, -1.98, 10.36, 0.2, 0.4), seccion(-2.7, 10.95, -2.12, 10.98, 0.22, 0.3)])
  pon(brazo, TONO.saco)
  // puño: palma y cuatro dedos doblados al frente
  pon(casco([[-2.76, 10.9, 0], [-2.1, 10.92, 0], [-2.7, 10.9, 0.45], [-2.12, 10.92, 0.45], [-2.94, 11.3, -0.12], [-1.96, 11.3, -0.12], [-2.92, 11.86, -0.08], [-2.0, 11.9, -0.08], [-2.84, 11.94, 0.36], [-2.06, 11.98, 0.36], [-2.94, 11.3, 0.4], [-1.96, 11.3, 0.42]]), TONO.cara)
  for (let k = 0; k < 4; k++) { const x = -2.82 + k * 0.235, y = 11.4 + k * 0.03; pon(casco([[x, y - 0.06, 0.3], [x + 0.2, y - 0.06, 0.3], [x, y + 0.5, 0.26], [x + 0.2, y + 0.5, 0.26], [x + 0.02, y + 0.02, 0.64], [x + 0.18, y + 0.02, 0.64], [x + 0.02, y + 0.42, 0.6], [x + 0.18, y + 0.42, 0.6]]), TONO.cara) }
  pon(casco([[-2.14, 11.12, 0.3], [-2.0, 11.3, 0.34], [-2.5, 11.3, 0.66], [-2.42, 11.12, 0.62], [-2.5, 11.36, 0.5], [-2.05, 11.42, 0.4]]), TONO.cara)
  // cadena rota
  for (let k = 0; k < 7; k++) {
    const y = 11.46 - k * 0.37, x = -2.96 - Math.sin(k * 0.55) * 0.16, L = 0.46, A = 0.25, e = 0.06, g: THREE.BufferGeometry[] = [new THREE.BoxGeometry(e, L, e).translate(-A / 2, 0, 0), new THREE.BoxGeometry(e, L, e).translate(A / 2, 0, 0), new THREE.BoxGeometry(A, e, e).translate(0, L / 2, 0)]
    if (k < 6) g.push(new THREE.BoxGeometry(A, e, e).translate(0, -L / 2, 0)) // el último eslabón está abierto
    for (const q of g) pon(q.rotateY(k % 2 ? 1.25 : 0.25).rotateZ(k % 2 ? 0.1 : -0.16).translate(x, y, 0.3), TONO.hierro)
  }

  // cuello y cabeza, que voltea un poco hacia su izquierda; la frente lleva el paliacate
  pon(piel([aro(8.9, [[-0.86, 0.3], [-0.5, 0.5], [-0.12, 0.3], [-0.1, -0.3], [-0.5, -0.46], [-0.9, -0.3]]), aro(9.55, [[-0.78, 0.26], [-0.46, 0.42], [-0.14, 0.26], [-0.12, -0.26], [-0.46, -0.4], [-0.8, -0.26]])]), TONO.cara)
  const cab: { geo: THREE.BufferGeometry; color: number }[] = []
  cab.push({ color: TONO.cara, geo: piel([
    aro(0.0, [[-0.16, 0.5], [0.16, 0.5], [0.32, 0.26], [0.34, -0.2], [0.16, -0.36], [-0.16, -0.36], [-0.34, -0.2], [-0.32, 0.26]]),
    aro(0.3, [[-0.24, 0.6], [0.24, 0.6], [0.47, 0.28], [0.5, -0.26], [0.24, -0.52], [-0.24, -0.52], [-0.5, -0.26], [-0.47, 0.28]]),
    aro(0.62, [[-0.27, 0.58], [0.27, 0.58], [0.52, 0.26], [0.55, -0.3], [0.27, -0.6], [-0.27, -0.6], [-0.55, -0.3], [-0.52, 0.26]]),
    aro(0.88, [[-0.28, 0.6], [0.28, 0.6], [0.54, 0.26], [0.57, -0.3], [0.28, -0.62], [-0.28, -0.62], [-0.57, -0.3], [-0.54, 0.26]])]) })
  cab.push({ color: TONO.saco, geo: piel([
    aro(0.84, [[-0.31, 0.66], [0.31, 0.66], [0.59, 0.3], [0.61, -0.32], [0.3, -0.67], [-0.3, -0.67], [-0.61, -0.32], [-0.59, 0.3]]),
    aro(1.1, [[-0.29, 0.58], [0.29, 0.58], [0.55, 0.25], [0.56, -0.3], [0.28, -0.6], [-0.28, -0.6], [-0.56, -0.3], [-0.55, 0.25]]),
    aro(1.3, [[-0.18, 0.32], [0.18, 0.32], [0.34, 0.14], [0.34, -0.2], [0.18, -0.38], [-0.18, -0.38], [-0.34, -0.2], [-0.34, 0.14]])]) })
  cab.push({ color: TONO.cara, geo: casco([[-0.07, 0.78, 0.58], [0.07, 0.78, 0.58], [-0.13, 0.44, 0.58], [0.13, 0.44, 0.58], [0, 0.48, 0.82], [0, 0.72, 0.68]]) }) // nariz
  for (const l of [-1, 1]) {
    cab.push({ color: TONO.sombra, geo: casco([[l * 0.12, 0.68, 0.595], [l * 0.36, 0.66, 0.5], [l * 0.12, 0.6, 0.59], [l * 0.36, 0.59, 0.49], [l * 0.24, 0.64, 0.5], [l * 0.24, 0.64, 0.57]]) }) // cuenca del ojo
    cab.push({ color: TONO.cara, geo: casco([[l * 0.08, 0.74, 0.56], [l * 0.42, 0.72, 0.42], [l * 0.08, 0.8, 0.66], [l * 0.42, 0.78, 0.5], [l * 0.08, 0.84, 0.58], [l * 0.42, 0.82, 0.42]]) }) // ceja
  }
  cab.push({ color: TONO.sombra, geo: casco([[-0.17, 0.27, 0.6], [0.17, 0.27, 0.6], [-0.17, 0.31, 0.61], [0.17, 0.31, 0.61], [0, 0.29, 0.635], [0, 0.29, 0.5]]) }) // boca
  cab.push({ color: TONO.cara, geo: casco([[-0.15, 0.18, 0.55], [0.15, 0.18, 0.55], [0, 0.22, 0.66], [-0.12, 0.02, 0.5], [0.12, 0.02, 0.5], [0, 0.08, 0.6]]) }) // mentón
  for (const c of cab) pon(c.geo.rotateX(-0.04).rotateY(0.26).translate(-0.46, 9.2, 0.12), c.color)
  return s
}
