import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { lowPower, mulberry, type AlturaEn } from './comun'
import type { Datos } from './edificios'
import { mapear, texturaDe, type Acabado } from './texturas'

/**
 * Antigua estación del ferrocarril. La planta es de OpenStreetMap; la forma, los colores y los materiales se tomaron de fotografías que
 * mandó Alexis Reyna (referencia, no incluidas en el repositorio). Las texturas se dibujan por código. El lado poniente es ilustrativo.
 */
type P = [number, number]
type Mat = Acabado | 'fierro' | 'riel' | 'hueco'

const ESTACION = { x: 1228.5, z: 213.1, giro: Math.atan2(0.9, 0.433) }
const co = Math.cos(ESTACION.giro), si = Math.sin(ESTACION.giro)
/** De metros de la estación (a = hacia el norte, e = hacia la vía) a metros del mapa. */
const enEstacion = (a: number, e: number): P => [ESTACION.x + a * co + e * si, ESTACION.z - a * si + e * co]
export const cercaDeEstacion = (x: number, z: number) => {
  if (x < 1190 || x > 1290 || z < 150 || z > 280) return false
  const dx = x - ESTACION.x, dz = z - ESTACION.z, a = dx * co - dz * si, e = dx * si + dz * co; return Math.abs(a) < 36 && e > -8 && e < 23
}

/** Parte de la vía principal que aquí se modela con volumen, en lugar de ir pintada en el suelo. */
export const viaDeEstacion = (x: number, z: number) => { const dx = x - ESTACION.x, dz = z - ESTACION.z; return Math.abs(dx * co - dz * si) < 80 && Math.abs(dx * si + dz * co - 19.2) < 4 }

/** Vano: a = centro desde la orilla izquierda de la cara, w = ancho. */
type Vano = { a: number; w: number; tipo: 'ventana' | 'puerta' | 'abierta'; h?: number }

export function estacion(ed: Datos, alturaEn: AlturaEn, ocultos: Set<number>) {
  for (let i = 0; i < ed.n; i++) if ([[1228.5, 213.1], [1238, 190.7]].some(q => Math.hypot(ed.centros[i * 2] - q[0], ed.centros[i * 2 + 1] - q[1]) < 3)) ocultos.add(i)
  let y0 = -Infinity; for (const a of [-16, 0, 14, 27]) for (const e of [-6, 0, 9]) y0 = Math.max(y0, alturaEn(...enEstacion(a, e))); y0 += 0.5
  const grupo = new THREE.Group(), r = mulberry(1905), color = new THREE.Color(); grupo.name = 'Antigua estación del ferrocarril'

  const M = (tipo: Acabado, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness, ...texturaDe(tipo), ...extra })
  /** Mugre del muro: humedad y salpicadura abajo, y escurrimientos que bajan de los remates. */
  const mugre = (m: THREE.MeshStandardMaterial, fuerza: number) => {
    m.onBeforeCompile = s => {
      s.uniforms.uPiso = { value: y0 }
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAlto; uniform float uPiso;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlto = position.y - uPiso;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlto;').replace('#include <color_fragment>', `#include <color_fragment>
        float nube = texture2D(map, vMapUv * 0.31 + 0.37).b, raya = texture2D(map, vec2(vMapUv.x * 1.3, vMapUv.y * 0.07)).b;
        float bajo = smoothstep(2.1, 0.0, vAlto + (nube - 0.85) * 5.0), alto = smoothstep(6.3, 9.2, vAlto) * smoothstep(0.98, 0.8, raya);
        diffuseColor.rgb *= 0.9 + 0.2 * (texture2D(map, vMapUv * 0.17 + 0.61).g - 0.35);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.66, 0.61, 0.53), clamp(bajo * 0.75 + alto * 0.8, 0.0, 1.0) * ${fuerza.toFixed(2)});`)
    }
    return m
  }
  const mats: Record<Mat, THREE.Material> = {
    sillar: mugre(M('sillar', 0.96), 0.6), aplanado: mugre(M('aplanado', 0.94), 1), lamina: M('lamina', 0.62, { side: THREE.DoubleSide, metalness: 0.1 }), madera: M('madera', 0.8), concreto: M('concreto', 0.95), balasto: M('balasto', 1, { side: THREE.DoubleSide }),
    fierro: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 }), riel: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.6 }), hueco: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
  }
  const texturado = (m: Mat): m is Acabado => m !== 'fierro' && m !== 'riel' && m !== 'hueco'

  const partes: Partial<Record<Mat, THREE.BufferGeometry[]>> = {}
  /** Agrega una pieza en metros de la estación. tinte cambia el color punto por punto; suelta corre la textura al azar. */
  const p = (m: Mat, geo: THREE.BufferGeometry, hex: number, { varia = 0, suelta = false, tinte, mundo = false }: { varia?: number; suelta?: boolean; mundo?: boolean; tinte?: (c: THREE.Color, x: number, y: number, z: number) => void } = {}) => {
    const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new Float32Array(n * 3), q = g.attributes.position, base = new THREE.Color(hex).multiplyScalar(1 + (r() - 0.5) * varia); g.deleteAttribute('uv')
    if (texturado(m)) mapear(g, m, suelta ? r() : 0, suelta ? r() : 0)
    for (let i = 0; i < n; i++) { color.copy(base); tinte?.(color, q.getX(i), q.getY(i), q.getZ(i)); color.toArray(c, i * 3) }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); if (!mundo) g.rotateY(ESTACION.giro).translate(ESTACION.x, y0, ESTACION.z); (partes[m] ??= []).push(g)
  }
  const cubo = (m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, hex: number, varia = 0) => p(m, new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), hex, { varia, suelta: m === 'madera' })
  const PIEDRAS = [0xc4b595, 0xb8a888, 0xcdbf9f, 0xb0a389, 0xbcb096, 0xc6b188], tono = () => PIEDRAS[(r() * PIEDRAS.length) | 0]
  /** Piedra suelta con los cantos matados. */
  const bloque = (w: number, h: number, d: number) => lowPower ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 1, Math.min(0.035, w / 4, h / 4, d / 4))
  const piedra = (g: THREE.BufferGeometry, varia = 0.26) => p('sillar', g, tono(), { varia, suelta: true })
  const roca = (x: number, y: number, z: number, w: number, h: number, d: number) => piedra(bloque(w, h, d).translate(x, y + h / 2, z))

  const MURO = 0xf0e8d5, LABRADA = 0xcabd9f, ROJO = 0xb83227, MADERA = 0x6b3a26, X0 = -15.5, X1 = 13.5, F = 4.7, ALTO = 4.1, VUELO = 1.75, CUMBRE = 7.9, GRUESO = 0.42, ZOCALO = 1.22
  const techo = (z: number) => CUMBRE - ((CUMBRE - 3.85) * Math.abs(z)) / (F + VUELO)

  /** Una cara completa: muro con huecos reales, zócalo, esquinas y marcos de piedra. Origen a la izquierda, según se ve desde afuera. */
  const cara = (x: number, z: number, giro: number, largo: number, vanos: Vano[], { alto = ALTO, esquina = 'dentada' as 'dentada' | 'llena', margen = 0 } = {}) => {
    const poner = (g: THREE.BufferGeometry) => g.rotateY(giro).translate(x, 0, z)
    const c = (m: Mat, a: number, y: number, w: number, h: number, desde: number, hasta: number, hex: number, varia = 0) => p(m, poner(new THREE.BoxGeometry(w, h, hasta - desde).translate(a, y + h / 2, (desde + hasta) / 2)), hex, { varia, suelta: m === 'madera' })
    const s1 = (a: number, y: number, w: number, h: number, sale = 0.12) => { const e = sale + (r() - 0.5) * 0.035; piedra(poner(bloque(w - 0.022, h - 0.022, e + 0.2).translate(a, y + h / 2, (e - 0.2) / 2))) }
    const muro = new THREE.Shape(); muro.moveTo(margen, -2); muro.lineTo(largo - margen, -2); muro.lineTo(largo - margen, alto); muro.lineTo(margen, alto); muro.closePath()
    for (const v of vanos) { const y = v.tipo === 'ventana' ? ZOCALO : 0, h = v.h ?? 2.95, q = new THREE.Path(); q.moveTo(v.a - v.w / 2, y); q.lineTo(v.a - v.w / 2, h); q.lineTo(v.a + v.w / 2, h); q.lineTo(v.a + v.w / 2, y); q.closePath(); muro.holes.push(q) }
    p('aplanado', poner(new THREE.ExtrudeGeometry(muro, { depth: GRUESO, bevelEnabled: false }).translate(0, 0, -GRUESO)), MURO)
    // zócalo de sillares en tres hiladas, guardapolvo claro y moldura, cortados en las puertas
    let tramos: P[] = [[0, largo]]; for (const v of vanos) if (v.tipo !== 'ventana') tramos = tramos.flatMap(([a, b]) => v.a > a && v.a < b ? [[a, v.a - v.w / 2], [v.a + v.w / 2, b]] as P[] : [[a, b]] as P[])
    for (const [a, b] of tramos) {
      for (let f = 0; f < 3; f++) for (let q = a; q < b - 0.02;) { let w = 0.45 + r() * 0.75; if (b - q - w < 0.35) w = b - q; s1(q + w / 2, 0.1 + f * 0.33, w, 0.33); q += w }
      c('aplanado', (a + b) / 2, -0.4, b - a, 0.5, -0.1, 0.17, 0xddd3bf); for (let q = a; q < b - 0.02;) { let w = 1 + r() * 0.7; if (b - q - w < 0.5) w = b - q; p('sillar', poner(bloque(w - 0.012, 0.14, 0.4).translate(q + w / 2, 1.15, -0.0)), LABRADA, { varia: 0.12, suelta: true }); q += w }
    }
    const dentado = (a: number, lado: number, y: number, h: number) => { for (let k = 0, n = Math.round(h / 0.36); k < n; k++) { const w = (k % 2 ? 0.36 : 0.62) + (r() - 0.5) * 0.06; s1(a + (lado * w) / 2, y + (k * h) / n, w, h / n) } }
    if (esquina === 'dentada') { dentado(0, 1, ZOCALO, alto - ZOCALO); dentado(largo, -1, ZOCALO, alto - ZOCALO) }
    else for (const [a, q] of [[0, 1], [largo, -1]] as P[]) for (let k = 0; k < 8; k++) s1(a + q * 0.5, ZOCALO + k * 0.36, 1 + (r() - 0.5) * 0.14, 0.36)
    for (const { a, w, tipo, h = 2.95 } of vanos) {
      dentado(a - w / 2, -1, ZOCALO, h - ZOCALO); dentado(a + w / 2, 1, ZOCALO, h - ZOCALO)
      // dintel de dovelas con la clave más alta, y su goterón
      const n = Math.max(2, Math.round((w + 1.1) / 0.8)), t = (w + 1.1 - 0.36) / 2 / Math.ceil(n / 2); for (const q of [-1, 1]) for (let k = 0; k < Math.ceil(n / 2); k++) s1(a + q * (0.18 + t * (k + 0.5)), h, t, 0.4, 0.16)
      s1(a, h - 0.02, 0.36, 0.56, 0.22); for (const q of [-1, 1]) p('sillar', poner(bloque((w + 0.9) / 2 - 0.2, 0.09, 0.32).translate(a + q * (0.19 + ((w + 0.9) / 2 - 0.2) / 2), h + 0.44, 0.06)), LABRADA, { varia: 0.1, suelta: true })
      const y = tipo === 'ventana' ? ZOCALO : 0, H = h - y, MARCO = tipo === 'ventana' ? 0xa7a89f : MADERA
      for (const q of [-1, 1]) c('madera', a + q * (w / 2 - 0.045), y, 0.09, H, -0.36, -0.24, MARCO, 0.1); c('madera', a, h - 0.09, w, 0.09, -0.36, -0.24, MARCO, 0.1)
      if (tipo === 'ventana') {
        c('sillar', a, y - 0.02, w, 0.06, -0.4, 0.05, LABRADA); c('madera', a, y + H * 0.52, w, 0.06, -0.35, -0.27, MARCO)
        const b = Math.round(w / 0.15); for (let k = 1; k < b; k++) c('fierro', a - w / 2 + (k * w) / b, y + 0.03, 0.022, H - 0.05, -0.17, -0.148, 0x55514c); for (const q of [0.2, 0.8]) c('fierro', a, y + H * q, w, 0.035, -0.18, -0.165, 0x55514c)
      } else {
        const T = 2.3; c('madera', a, T, w, 0.1, -0.36, -0.22, MADERA); c('concreto', a, -0.02, w, 0.06, -0.4, 0.12, 0xa79f90)
        if (tipo === 'puerta') { c('madera', a, 0.04, w - 0.16, T - 0.04, -0.34, -0.29, 0x7d4630, 0.15); for (const q of [0.12, 1.02, 2.08]) c('madera', a, q, w - 0.2, 0.13, -0.3, -0.265, 0x6d3b28); c('fierro', a + w / 2 - 0.2, 1.05, 0.05, 0.16, -0.27, -0.23, 0x2c2a28) }
        else if (w > 2) c('madera', a + w / 2 - 0.42, 0.04, 0.72, T - 0.04, -0.36, -0.31, 0x4d2b1e) // hoja entreabierta
      }
    }
  }
  const L = X1 - X0, V = (tipo: Vano['tipo']) => (a: number, w: number): Vano => ({ a, w, tipo }), ventana = V('ventana'), puerta = V('puerta'), abierta = V('abierta')
  cubo('hueco', (X0 + X1) / 2, -1, 0, L - 2 * GRUESO + 0.02, ALTO + 1, 2 * (F - GRUESO) + 0.02, 0x17130f)
  cara(X0, F, 0, L, [abierta(2.3, 1.05), ventana(4.2, 1.15), abierta(9.45, 2.5), puerta(14.3, 1), ventana(22.9, 0.95), abierta(24.7, 1), ventana(26.6, 0.95)])
  // lados; el poniente no sale en las fotos y es ilustrativo
  cara(X0, -F, -Math.PI / 2, 2 * F, [2.6, 4.7, 6.8].map(a => ventana(a, 0.95)), { margen: 0.02 }); cara(X1, F, Math.PI / 2, 2 * F, [4, 5.4].map(a => ventana(a, 0.85)), { margen: 0.02 })
  cara(X1, -F, Math.PI, L, [ventana(3, 1), ventana(8, 1), puerta(13, 2.2), ventana(18, 1), puerta(23, 1), ventana(26.5, 1)])
  // cuerpo saliente de sillares con dos ventanas
  { const a = X0 + 15.25, S = 1.1; cubo('aplanado', a + 3.3, -1, F + (S - GRUESO) / 2, 6.56, ALTO + 0.9, S - GRUESO, MURO); cubo('hueco', a + 3.3, 0, F + S - GRUESO + 0.005, 6, ALTO - 0.3, 0.03, 0x17130f)
    cara(a, F + S, 0, 6.6, [ventana(1.95, 1.05), ventana(4.65, 1.05)], { alto: 3.95, esquina: 'llena' }); for (const q of [-1, 1]) for (let f = 0; f < 11; f++) for (const [d, w] of f % 2 ? [[0.27, 0.54], [0.82, 0.56]] : [[0.4, 0.8], [0.95, 0.3]]) roca(a + 3.3 + q * 3.3, 0.06 + f * 0.355, F + d, 0.16, 0.335, w - 0.02) }

  // techo de lámina acanalada: dos aguas largas y faldones, con la pintura gastada y óxido en los paños de las fotos
  const azar = (x: number, z: number) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s) }
  const onda = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j; return (azar(i, j) * (1 - a) + azar(i + 1, j) * a) * (1 - b) + (azar(i, j + 1) * (1 - a) + azar(i + 1, j + 1) * a) * b }
  const OXIDO = new THREE.Color(0xc4622a), PALIDO = new THREE.Color(0xc4584a)
  const gastado = (c: THREE.Color, x: number, _y: number, z: number) => {
    const paño = z > 0 ? Math.max(0, 1 - Math.abs(x - 2.6 - (z - 2.4) * 0.45) / 2.1) * THREE.MathUtils.smoothstep(z, 0.2, 1.4) * (1 - THREE.MathUtils.smoothstep(z, 4.2, 5.6)) : 0
    c.lerp(PALIDO, onda(x * 0.5, z * 0.5 + 40) * 0.35).lerp(OXIDO, Math.min(0.85, paño * (0.45 + onda(x * 2.2, z * 0.9)) + Math.max(0, onda(x * 1.3 + 9, z * 0.6) - 0.74) * 1.6)).multiplyScalar(0.86 + onda(x * 1.25, 3.3) * 0.22)
  }
  /** Paño de cuatro esquinas (arriba izquierda, abajo izquierda, abajo derecha, arriba derecha) dividido en cuadros para que el color varíe. */
  const paño = (q: number[][], hex = ROJO, paso = 0.6) => {
    const d = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), n = Math.max(1, Math.ceil(Math.max(d(q[1], q[2]), d(q[0], q[3])) / paso)), m = Math.max(1, Math.ceil(d(q[0], q[1]) / paso)), v: number[] = []
    const en = (i: number, j: number) => [0, 1, 2].map(k => THREE.MathUtils.lerp(THREE.MathUtils.lerp(q[0][k], q[3][k], i / n), THREE.MathUtils.lerp(q[1][k], q[2][k], i / n), j / m))
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const [a, b, c, e] = [en(i, j), en(i, j + 1), en(i + 1, j + 1), en(i + 1, j)]; v.push(...a, ...b, ...c, ...a, ...c, ...e) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); p('lamina', g, hex, { tinte: gastado })
  }
  const yM = techo(F), yE = 3.85, G = F + VUELO, CAIDA = Math.atan2(CUMBRE - yE, G), ALERO = 0xe6e0d2
  for (const s of [-1, 1]) {
    paño([[X0, CUMBRE, 0], [X0, yE, s * G], [X1, yE, s * G], [X1, CUMBRE, 0]])
    cubo('madera', (X0 + X1) / 2, yE - 0.2, s * (G - 0.03), L + 2 * VUELO, 0.2, 0.06, ALERO) // tabla blanca del alero
    for (let x = X0 + 0.5; x < X1; x += 0.8) p('madera', new THREE.BoxGeometry(0.09, 0.15, VUELO + 0.1).rotateX(s * CAIDA).translate(x, techo(F + VUELO / 2) - 0.12, s * (F + VUELO / 2)), 0xcfc6b2, { varia: 0.15, suelta: true })
    // láminas levantadas, como en las fotos
    for (const [x, z] of [[-4.6, 2.3], [3.4, 1.2], [-1.2, 3.6], [8.7, 2.8]]) p('lamina', new THREE.BoxGeometry(0.8, 0.02, 1.7).rotateX(s * (CAIDA - 0.035)).translate(x, techo(z) + 0.06, s * z), ROJO, { tinte: gastado, varia: 0.3 })
  }
  p('lamina', new THREE.CylinderGeometry(0.16, 0.16, L, 10, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate((X0 + X1) / 2, CUMBRE - 0.05, 0), 0xa22d23)
  for (const [x, d] of [[X0, -1], [X1, 1]]) {
    const e = x + d * VUELO; paño([[x, yM, -F], [e, yE, -G], [e, yE, G], [x, yM, F]])
    for (const s of [-1, 1]) { paño([[x, yM, s * F], [x, yE, s * G], [e, yE, s * G], [x, yM, s * F]]); const v = new THREE.Vector3(e - x, yE - yM, s * (G - F)), l = v.length(); p('lamina', new THREE.CylinderGeometry(0.07, 0.07, l, 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize())).translate((x + e) / 2, (yM + yE) / 2 + 0.02, (s * (F + G)) / 2), 0xa22d23) }
    cubo('madera', e - d * 0.03, yE - 0.2, 0, 0.06, 0.2, 2 * G, ALERO); for (let z = -F; z <= F; z += 0.78) p('madera', new THREE.BoxGeometry(VUELO, 0.15, 0.09).rotateZ(-d * Math.atan2(yM - yE, VUELO)).translate(x + (d * VUELO) / 2, (yM + yE) / 2 - 0.12, z), 0xcfc6b2, { varia: 0.15, suelta: true })
  }
  for (const x of [-8, 6]) { cubo('lamina', x, CUMBRE - 0.2, 0, 1, 0.55, 0.8, 0xa22d23); cubo('lamina', x, CUMBRE + 0.35, 0, 1.2, 0.1, 1, 0x8f2820) }

  // frontones con remate mixtilíneo, pilastras y corona de piedra
  const perfil: P[] = [[4.7, 6.55], [3.9, 6.75], [2.05, 8.15], [2.05, 8.65], [1.35, 8.65], [1.2, 9.05]]
  for (const [x, afuera] of [[X0, -1], [X1, 1]]) {
    const s = new THREE.Shape(); s.moveTo(-F, 4); s.lineTo(F, 4); perfil.forEach(q => s.lineTo(...q)); s.quadraticCurveTo(0, 9.7, -1.2, 9.05); [...perfil].reverse().slice(1).forEach(([a, b]) => s.lineTo(-a, b)); s.closePath()
    p('aplanado', new THREE.ExtrudeGeometry(s, { depth: 0.45, bevelEnabled: false }).translate(0, 0, -0.225).rotateY(Math.PI / 2).translate(x, 0, 0), MURO)
    const borde: P[] = [...perfil, [0.65, 9.33], [0, 9.43]]
    for (const l of [-1, 1]) for (let k = 1; k < borde.length; k++) {
      const [a, b] = borde[k - 1], [c, d] = borde[k], q = Math.hypot(c - a, d - b), n = Math.max(1, Math.round(q / 0.8)), giro = Math.atan2(-(d - b), l * (c - a)) + (l * (c - a) < 0 ? Math.PI : 0)
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; p('sillar', bloque(0.75, 0.22, q / n + (n === 1 ? 0.16 : -0.01)).rotateX(giro).translate(x, b + (d - b) * t, l * (a + (c - a) * t)), LABRADA, { varia: 0.2, suelta: true }) }
    }
    for (const l of [-1, 1]) { for (let k = 0; k < 6; k++) roca(x, 4.9 + k * 0.33, l * (F - 0.35), k % 2 ? 0.92 : 0.82, 0.32, k % 2 ? 0.98 : 0.86); p('sillar', bloque(1.05, 0.2, 1.1).translate(x, 6.98, l * (F - 0.35)), LABRADA, { suelta: true }) }
    const o = x + afuera * 0.24, en = (g: THREE.BufferGeometry, hex: number) => p('sillar', g.scale(1, 1.12, 0.86).translate(o, 7.45, 0), hex, { varia: 0.2, suelta: true }); en(new THREE.TorusGeometry(0.56, 0.13, 8, 24).rotateY(Math.PI / 2), 0xa08d6a)
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; en(new THREE.IcosahedronGeometry(k % 2 ? 0.16 : 0.2, 1).scale(0.8, 1, 1).translate(0, Math.sin(a) * 0.6, Math.cos(a) * 0.6), 0x9a8763) }
    p('aplanado', new THREE.CylinderGeometry(0.5, 0.5, 0.06, 24).rotateZ(Math.PI / 2).scale(1, 1.12, 0.86).translate(o, 7.45, 0), 0xb9b2a2); p('sillar', bloque(0.14, 0.26, 2).translate(o, 6.2, 0), 0x6f675a)
  }

  // cobertizo con el arco de piedra, al norte
  const XA = 26.6, HA = 5.7, RA = 2.05, YA = 2.6, ZA = F + 0.2
  {
    const s = new THREE.Shape(); s.moveTo(-ZA, 0); s.lineTo(-ZA, 4.9); s.lineTo(-2.2, HA + 0.5); s.lineTo(2.2, HA + 0.5); s.lineTo(ZA, 4.9); s.lineTo(ZA, 0); s.lineTo(RA, 0); s.lineTo(RA, YA); s.absarc(0, YA, RA, 0, Math.PI, false); s.lineTo(-RA, 0); s.closePath()
    p('aplanado', new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -0.45).rotateY(Math.PI / 2).translate(XA, 0, 0), MURO)
    for (let k = 0; k < 17; k++) { const a = ((k + 0.5) / 17) * Math.PI, h = k % 2 ? 0.6 : 0.42; piedra(bloque(1.06, h, 0.4).translate(0, RA + h / 2 - 0.02, 0).rotateX(a - Math.PI / 2).translate(XA, YA, 0)) }
    for (const l of [-1, 1]) {
      // machones de base ancha, cada hilada con dos o tres piedras cuatrapeadas
      const zc = l * (RA + (ZA - RA) / 2); cubo('aplanado', XA, 0, zc, 1.42, 2.6, ZA - RA, 0xa89b82)
      for (let f = 0; f < 7; f++) { const e = f < 6 ? (6 - f) * 0.07 : 0.1, w = 1.5 + e, d = ZA - RA + 0.1 + e, n = f % 2 ? 3 : 4; for (let k = 0; k < n; k++) { const t = w * ((f + k) % 2 ? 0.38 : 0.62); for (const [x, u] of [[-w / 2 + t / 2, t], [t / 2, w - t]]) roca(XA + x, f * 0.38, zc - d / 2 + ((k + 0.5) * d) / n, u - 0.01, 0.37, d / n - 0.01) } }
      for (let f = 0; f < 8; f++) roca(XA - 0.1, 2.66 + f * 0.355, l * (ZA - 0.4), 1.3, 0.345, f % 2 ? 1 : 0.75)
      p('sillar', bloque(1.5, 0.2, 1.2).translate(XA - 0.1, 5.6, l * (ZA - 0.4)), LABRADA, { suelta: true }); p('sillar', bloque(1.15, 0.22, Math.hypot(ZA - 2.2, 1.3)).rotateX(l * Math.atan2(1.3, ZA - 2.2)).translate(XA, 5.6, (l * (ZA + 2.2)) / 2), LABRADA, { suelta: true })
    }
    p('sillar', bloque(1.15, 0.2, 4.5).translate(XA, HA + 0.54, 0), LABRADA, { suelta: true })
    for (const s of [-1, 1]) { paño([[X1, 5.1, 0], [X1, yE + 0.1, s * (ZA + 0.5)], [XA - 0.4, yE + 0.1, s * (ZA + 0.5)], [XA - 0.4, 5.1, 0]], 0x9a4634); cubo('madera', (X1 + XA) / 2, yE - 0.12, s * (ZA + 0.3), XA - X1, 0.22, 0.14, 0x7a6350) }
    for (let x = X1 + 1.5; x < XA - 0.5; x += 1.3) { cubo('madera', x, yE - 0.05, 0, 0.12, 0.2, 2 * ZA, 0x7a6350, 0.2); for (const s of [-1, 1]) p('madera', new THREE.BoxGeometry(0.09, 0.14, Math.hypot(ZA, 1.1)).rotateX(s * Math.atan2(1.15, ZA + 0.5)).translate(x, 4.4, (s * ZA) / 2), 0x7a6350, { varia: 0.2, suelta: true }) }
  }

  // andén de concreto agrietado con guarnición amarilla despintada
  cubo('concreto', -1, -1.8, 0.4, 66, 1.78, 19.4, 0xb3ab9d); for (let x = -34; x < 32; x += 3) p('concreto', bloque(2.98, 0.3, 0.34).translate(x + 1.5, -0.1, 10), 0xd2a73a, { varia: 0.22, suelta: true, tinte: (c, a, _y, z) => c.lerp(new THREE.Color(0x9d9484), onda(a * 1.7, z * 3) * 0.55) })
  // tinaco blanco de techo cónico y postes de telégrafo
  p('aplanado', new THREE.CylinderGeometry(0.75, 0.8, 1.9, 20).translate(-23, 0.95, 2), 0xeeebe2); p('lamina', new THREE.ConeGeometry(1, 0.6, 20).translate(-23, 2.2, 2), 0x9c8066)
  for (const x of [-30, 31]) { p('madera', new THREE.CylinderGeometry(0.1, 0.15, 9, 10).translate(x, 4, -7.5), 0x5d4e40); cubo('madera', x, 7.9, -7.5, 0.12, 0.14, 2.4, 0x5d4e40); for (const z of [-1.05, -0.5, 0.5, 1.05]) p('hueco', new THREE.CylinderGeometry(0.035, 0.05, 0.14, 8).translate(x, 8.11, -7.5 + z), 0x9fb5ad) }
  // vía del andén, que se une a la principal en las puntas (en las fotos se ven dos vías)
  const lado = (a: number) => 12.6 + 6.6 * Math.max(0, Math.min(1, (Math.abs(a) - 38) / 42)) ** 1.5, alt = (q: P) => alturaEn(...q) + 0.16, mundo = true
  const PRINCIPAL = 19.2 // la vía principal, que afuera de la estación va pintada en el suelo
  for (let a = -80; a < 80; a += lowPower ? 1.3 : 0.65) for (const e of lado(a) < 17.5 ? [lado(a), PRINCIPAL] : [PRINCIPAL]) { const q = enEstacion(a, e); p('concreto', new THREE.BoxGeometry(0.24, 0.18, 2.5).rotateY(ESTACION.giro).translate(q[0], alt(q) + 0.05, q[1]), 0xa09788, { varia: 0.3, suelta: true, mundo }) }
  { const pos: number[] = [], idx: number[] = []; for (let i = 0; i <= 40; i++) { const a = -80 + i * 4; for (const e of [lado(a) - 2.6, PRINCIPAL + 2.6]) { const q = enEstacion(a, e); pos.push(q[0], alt(q), q[1]) } if (i) { const v = i * 2; idx.push(v - 2, v - 1, v, v, v - 1, v + 1) } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { g.setIndex(idx.reverse()); g.computeVertexNormals() } p('balasto', g, 0xb5aea3, { mundo }) }
  for (let a = -80; a < 80; a += 4) for (const v of [lado, () => PRINCIPAL]) for (const e of [-0.72, 0.72]) { const q = enEstacion(a, v(a) + e), t = enEstacion(a + 4, v(a + 4) + e), l = Math.hypot(t[0] - q[0], t[1] - q[1]); p('riel', new THREE.BoxGeometry(l + 0.04, 0.15, 0.09).rotateZ(Math.atan2(alt(t) - alt(q), l)).rotateY(Math.atan2(-(t[1] - q[1]), t[0] - q[0])).translate((q[0] + t[0]) / 2, (alt(q) + alt(t)) / 2 + 0.2, (q[1] + t[1]) / 2), 0x6b5a4e, { mundo }) }

  for (const [k, gs] of Object.entries(partes) as [Mat, THREE.BufferGeometry[]][]) { const o = new THREE.Mesh(mergeGeometries(gs)!, mats[k]); o.name = k; o.castShadow = k !== 'balasto'; o.receiveShadow = true; grupo.add(o) }
  return grupo
}
