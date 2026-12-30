import * as THREE from 'three'
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { lowPower, mulberry, parchar, tint, uni, type AlturaEn } from './comun'
import type { Datos } from './edificios'
import { reservado } from './instancias'
import { ALTO, BARDA, CENTRO, ORILLA, PLAZA, POLIGONO, RELLANO, TERRAZA, TRAMO1, TRAMO2, aLocal, aMundo, corregirAvenida, distancia, enCalle, faroles } from './loma'
import { figura } from './morelos'

// Mirador del Monumento a Morelos, hecho a mano a partir de fotografías. El acomodo sale de una foto aérea ajustada
// contra Avenida Monumento y las huellas de los edificios; las medidas son aproximadas, salvo la altura publicada de la estatua.
// Marco local del grupo: +X al sur, +Z al poniente, y = 0 en el piso de la plaza.

type P2 = [number, number]
type V3 = [number, number, number]
type Geo = THREE.BufferGeometry
type Luz = [number, number, number, number?] // la cuarta cifra es la fuerza; sin ella es un farol
const PISO = 0.3 // el pavimento va al ras de la calle, sobre el terreno
const COLOR = { blanco: 0xf1efe8, cafe: 0x5a2f22, teja: 0x8d3f2c, amarillo: 0xd9a23c, ocre: 0xb98431, cemento: 0xb9b2a4, claro: 0xd3ccbd, gris: 0x8e8a82, azotea: 0x9b968c, madera: 0x4b2a1c, negro: 0x17181a, azul: 0x2c5f94,
  pasto: 0x6f7d3b, seto: 0x4d6b2b, sombra: 0x201d1c, bugambilia: 0xc2347f }

// ---------- Piezas ----------
const caja = (w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) => new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z)
const cilindro = (r0: number, r1: number, h: number, x: number, y: number, z: number, lados = 8) => new THREE.CylinderGeometry(r1, r0, h, lados).translate(x, y + h / 2, z)
/** Planta levantada entre dos alturas. */
const losa = (p: P2[], y0: number, y1: number, hueco?: P2[]) => {
  const s = new THREE.Shape(p.map(([u, v]) => new THREE.Vector2(u, -v))); if (hueco) s.holes.push(new THREE.Path(hueco.map(([u, v]) => new THREE.Vector2(u, -v))))
  return new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y0, 0)
}
/** Muro entre dos puntos, con base y corona que pueden ir inclinadas. */
function muro(a: P2, b: P2, grueso: number, ya: P2, yb: P2) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L * grueso / 2, nz = (b[0] - a[0]) / L * grueso / 2
  const v = (p: P2, y: number, s: number) => [p[0] + nx * s, y, p[1] + nz * s]
  const e = [v(a, ya[0], -1), v(b, yb[0], -1), v(b, yb[0], 1), v(a, ya[0], 1), v(a, ya[1], -1), v(b, yb[1], -1), v(b, yb[1], 1), v(a, ya[1], 1)], pos: number[] = []
  for (const [i, j, k, l] of [[4, 7, 6, 5], [0, 4, 5, 1], [2, 6, 7, 3], [1, 5, 6, 2], [3, 7, 4, 0]]) for (const q of [i, j, k, i, k, l]) pos.push(...e[q])
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g
}
const arco = (w: number, h: number, prof: number, x: number, y: number, z: number) => {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); s.lineTo(-w / 2, 0)
  return new THREE.ExtrudeGeometry(s, { depth: prof, bevelEnabled: false, curveSegments: 9 }).translate(x, y, z)
}
const giro = (g: Geo, ry: number, x: number, y: number, z: number) => g.rotateY(ry).translate(x, y, z)
/** Mata redonda e irregular, más oscura abajo. */
function mata(r: number, x: number, y: number, z: number, seed: number, alto = 0.8) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, 2).deleteAttribute('normal').deleteAttribute('uv')), p = g.attributes.position, q = mulberry(seed), f = [q() * 6, q() * 6, q() * 6]
  for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), k = r * (0.92 + 0.13 * Math.sin(a * 3.1 + f[0]) * Math.sin(c * 2.7 + f[1]) + 0.1 * Math.sin(b * 4.3 + f[2]) + (q() - 0.5) * 0.16); p.setXYZ(i, a * k, b * k * alto, c * k) }
  g.computeVertexNormals(); return g.translate(x, y, z).toNonIndexed()
}
const partir = (a: P2, b: P2, paso: number) => { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / paso)); return Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n] as P2) }

/** Junta geometrías con color por vértice para dibujarlas en una sola llamada. */
class Obra {
  private pilas = new Map<THREE.Material, Geo[]>()
  constructor(private luces: Luz[]) {}
  pon(m: THREE.Material, g: Geo, hex: number = 0xffffff) { const p = this.pilas.get(m), t = tint(g, hex); if (p) p.push(t); else this.pilas.set(m, [t]); return this }
  /** aLuz: cuánta luz de los faroles llega a cada vértice; se suma de noche. */
  cerrar(grupo: THREE.Group) {
    for (const [m, l] of this.pilas) {
      const g = mergeGeometries(l)!, p = g.attributes.position, n = g.attributes.normal, a = new Float32Array(p.count)
      for (let i = 0; i < p.count; i++) {
        let s = 0; const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
        for (const [lx, ly, lz, f = 1] of this.luces) {
          const dx = lx - x, dz = lz - z, dy = ly - y; if (Math.abs(dx) > 11 || Math.abs(dz) > 11) continue
          const d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2) + 0.01, cara = (dx * n.getX(i) + dy * n.getY(i) + dz * n.getZ(i)) / d
          s += Math.max(0.12, cara * 0.75 + 0.25) / (1 + d2 / 3.2) * Math.max(0, 1 - d2 / 121) * f
        }
        a[i] = Math.min(1.6, s * 1.15)
      }
      g.setAttribute('aLuz', new THREE.BufferAttribute(a, 1))
      const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; grupo.add(o)
    }
  }
}

// ---------- Materiales ----------
const LUZ = { vPars: 'attribute float aLuz; varying float vLuz;', vMain: 'vLuz = aLuz;', fPars: 'varying float vLuz;', emisivo: 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.83, 0.6) * vLuz * uNoche;' }
function materiales() {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, ...o })
  const pintado = parchar(std({}), { clave: 'mirador-pintado', ...LUZ,
    color: /* glsl */`{ float n = texture2D(uRuido, vMundo.xz / 6.0 + vMundo.y / 9.0).g, e = texture2D(uRuido, vec2((vMundo.x + vMundo.z) / 1.7, vMundo.y / 14.0)).b; diffuseColor.rgb *= 0.86 + 0.15 * n + 0.09 * e; }` })
  // mampostería: piedras irregulares con junta clara, como la barda del frente
  const piedra = parchar(std({ roughness: 0.95 }), { clave: 'mirador-piedra', ...LUZ,
    fPars: /* glsl */`varying float vLuz;
      vec3 piedras(vec2 p) { vec2 c = floor(p), f = p - c; float a = 9.0, b = 9.0, id = 0.0;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)); float h = hash1(vec3(c + o, 3.0)), k = hash1(vec3(c + o, 7.0));
          vec2 r = o + 0.5 + (vec2(h, k) - 0.5) * 0.75 - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = h; } else if (d < b) b = d; }
        return vec3(sqrt(b) - sqrt(a), id, 0.0); }`,
    color: /* glsl */`{
      vec3 nm = normalize(cross(dFdx(vMundo), dFdy(vMundo))); vec2 q = abs(nm.y) > 0.7 ? vMundo.xz : vec2(abs(nm.x) > abs(nm.z) ? vMundo.z : vMundo.x, vMundo.y);
      vec3 s = piedras(q * 2.7); float cerca = exp(-vFogDepth / 110.0);
      vec3 col = diffuseColor.rgb * mix(1.0, 0.72 + 0.5 * s.y, cerca) * (0.86 + 0.22 * texture2D(uRuido, q / 5.0).g);
      col = mix(col, diffuseColor.rgb * 1.18, (1.0 - smoothstep(0.03, 0.12, s.x)) * cerca); diffuseColor.rgb = col;
    }` })
  // concreto colado: juntas de cimbra cada metro, escurrimientos y manchas
  const concreto = parchar(std({ roughness: 0.92 }), { clave: 'mirador-concreto', ...LUZ,
    color: /* glsl */`{
      float an = fwidth(vMundo.y), junta = 1.0 - smoothstep(0.012, 0.03 + an, abs(fract(vMundo.y / 1.02) - 0.5) * 1.02);
      float m = texture2D(uRuido, vec2(vMundo.x + vMundo.z, vMundo.y) / 5.5).r, e = texture2D(uRuido, vec2((vMundo.x - vMundo.z) / 1.9, vMundo.y / 21.0)).b, t = texture2D(uRuido, vec2(vMundo.z + vMundo.x * 0.5, vMundo.y) / 0.9).b;
      diffuseColor.rgb *= (0.78 + 0.26 * m + 0.16 * e) * (0.93 + 0.12 * t) * (1.0 - 0.2 * junta * exp(-vFogDepth / 260.0));
    }` })
  const piso = parchar(std({ roughness: 0.93 }), { clave: 'mirador-piso', uniforms: faroles,
    fPars: 'uniform sampler2D uFarMapa; uniform vec4 uFarCaja;',
    color: /* glsl */`{
      vec2 p = vMundo.xz; float n = texture2D(uRuido, p / 19.0).r, m = texture2D(uRuido, p / 3.1).g, an = fwidth(p.x) + fwidth(p.y);
      vec2 j = abs(fract(p / 3.2) - 0.5) * 3.2; float junta = (1.0 - smoothstep(0.015, 0.03 + an, 1.6 - max(j.x, j.y))) * (1.0 - smoothstep(0.05, 0.6, an));
      diffuseColor.rgb *= (0.82 + 0.2 * n + 0.1 * m) * (1.0 - 0.3 * junta) * (1.0 - 0.13 * smoothstep(0.55, 0.75, texture2D(uRuido, p / 8.0 + 0.4).g));
    }`,
    emisivo: 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.83, 0.6) * texture2D(uFarMapa, (vMundo.xz - uFarCaja.xy) / uFarCaja.zw).r * uNoche;' })
  const hoja = parchar(std({ roughness: 1 }), { clave: 'mirador-hoja', ...LUZ,
    color: /* glsl */`{ vec3 q = vMundo * 2.1; vec2 b = vec2(vMundo.x + vMundo.z * 0.6, vMundo.y + vMundo.z * 0.5); float n = texture2D(uRuido, q.xz + q.y * 0.7).b * 0.5 + texture2D(uRuido, vec2(q.x - q.z, q.y * 1.6) * 0.8).a * 0.5, c = exp(-vFogDepth / 160.0);
      diffuseColor.rgb *= mix(0.95, 0.3 + 1.4 * n, c);
      // de cerca, el borde se recorta en hojas para que no se vea la bola
      float canto = abs(dot(normalize(vNormal), normalize(vViewPosition))); if (canto < 0.8 * texture2D(uRuido, b * 1.9).b * c - 0.08) discard; }`,
    normal: /* glsl */`{ vec3 q = vMundo * 1.3; normal = normalize(normal + (vec3(texture2D(uRuido, q.xz).b, texture2D(uRuido, q.zy + 0.3).b, texture2D(uRuido, q.xy + 0.6).b) - 0.5) * 1.1 * exp(-vFogDepth / 120.0)); }` })
  const palma = parchar(std({ side: THREE.DoubleSide, roughness: 0.8 }), { clave: 'mirador-palma' })
  const vidrio = parchar(new THREE.MeshStandardMaterial({ color: 0xd8dcd6, roughness: 0.3 }), { clave: 'mirador-vidrio', emisivo: 'totalEmissiveRadiance += vec3(1.0, 0.88, 0.66) * 2.6 * uNoche;' })
  const hierro = new THREE.MeshStandardMaterial({ color: COLOR.negro, roughness: 0.5, metalness: 0.35 })
  const tela = parchar(std({ side: THREE.DoubleSide, roughness: 0.75 }), { clave: 'mirador-bandera',
    vPars: 'uniform float uTiempo;', vMain: '', emisivo: 'totalEmissiveRadiance += diffuseColor.rgb * 0.28 * uNoche;' })
  // la tela ondea más lejos del asta
  const previo = tela.onBeforeCompile
  tela.onBeforeCompile = (sh, r) => { previo.call(tela, sh, r); sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    { float l = -position.x; transformed.z += sin(l * 1.7 - uTiempo * 2.6 + position.y * 0.5) * 0.17 * l * 0.6; transformed.y += sin(l * 1.1 - uTiempo * 1.9) * 0.05 * l; }`) }
  return { pintado, piedra, concreto, piso, hoja, palma, vidrio, hierro, tela }
}
export type MatMirador = ReturnType<typeof materiales>

// ---------- Letrero de la base, trazado con líneas ----------
const TRAZOS: Record<string, number[][]> = {
  1: [[0.12, 0.84, 0.32, 1, 0.32, 0]], 7: [[0, 1, 0.62, 1, 0.2, 0]], 6: [[0.56, 0.92, 0.3, 1, 0.06, 0.72, 0, 0.3, 0.14, 0.03, 0.44, 0, 0.62, 0.2, 0.58, 0.46, 0.32, 0.56, 0.06, 0.42]],
  5: [[0.58, 1, 0.1, 1, 0.04, 0.56, 0.36, 0.62, 0.6, 0.42, 0.56, 0.12, 0.3, 0, 0, 0.1]], 8: [[0.32, 0.54, 0.08, 0.7, 0.12, 0.94, 0.32, 1, 0.52, 0.94, 0.56, 0.7, 0.32, 0.54, 0.02, 0.32, 0.06, 0.07, 0.32, 0, 0.58, 0.07, 0.62, 0.32, 0.32, 0.54]],
  M: [[0, 0, 0.04, 1, 0.4, 0.3, 0.76, 1, 0.8, 0]], O: [[0.33, 1, 0.08, 0.84, 0, 0.5, 0.08, 0.16, 0.33, 0, 0.58, 0.16, 0.66, 0.5, 0.58, 0.84, 0.33, 1]], R: [[0, 0, 0, 1, 0.42, 1, 0.58, 0.86, 0.56, 0.62, 0.38, 0.5, 0, 0.5], [0.34, 0.5, 0.62, 0]],
  E: [[0.54, 1, 0, 1, 0, 0, 0.56, 0], [0, 0.52, 0.42, 0.52]], L: [[0, 1, 0, 0, 0.52, 0]], S: [[0.56, 0.88, 0.32, 1, 0.08, 0.9, 0.06, 0.66, 0.3, 0.53, 0.56, 0.4, 0.58, 0.14, 0.32, 0, 0.02, 0.12]],
}
function letrero(texto: string, x: number, y: number, alto: number, avance: number, cara: (x: number, y: number) => V3) {
  const g = 0.07, pos: number[] = []
  ;[...texto].forEach((c, i) => {
    for (const t of TRAZOS[c]) for (let k = 0; k + 3 < t.length; k += 2) {
      const ax = x + i * avance + t[k] * alto * 0.95, ay = y + t[k + 1] * alto, bx = x + i * avance + t[k + 2] * alto * 0.95, by = y + t[k + 3] * alto, L = Math.hypot(bx - ax, by - ay) || 1, ex = (bx - ax) / L * g / 2, ey = (by - ay) / L * g / 2
      const q = [cara(ax - ex + ey, ay - ey - ex), cara(bx + ex + ey, by + ey - ex), cara(bx + ex - ey, by + ey + ex), cara(ax - ex - ey, ay - ey + ex)]
      for (const n of [0, 1, 2, 0, 2, 3]) pos.push(...q[n])
    }
  })
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.computeVertexNormals(); return o
}

function palmera() {
  const partes: Geo[] = [], r = mulberry(21), hoja = (g: Geo, c: number) => partes.push(tint(g, c))
  // tronco con anillos y falda de hojas secas; la copa mide lo mismo en todas y el tronco se estira
  hoja(new THREE.CylinderGeometry(0.13, 0.2, 1, 7, 1, true).translate(0, 0.5, 0), 0x8a7a66)
  const abanico = (largo: number, caida: number, az: number, c: number) => {
    const pos: number[] = [], N = 9, base = new THREE.Vector3(0.5 * largo, 0, 0)
    for (let k = 0; k < N; k++) {
      const a0 = (k / N - 0.5) * 2.5, a1 = ((k + 1) / N - 0.5) * 2.5, am = (a0 + a1) / 2, R = largo * 0.62 * (0.82 + 0.18 * Math.cos(am)), p = (a: number, q: number, y: number) => [base.x + Math.cos(a) * q, y - q * q * 0.16, Math.sin(a) * q]
      pos.push(...p(am, 0, 0), ...p(a0, R * 0.62, 0.03), ...p(am, R, -0.1), ...p(am, 0, 0), ...p(am, R, -0.1), ...p(a1, R * 0.62, 0.03))
    }
    pos.push(0, 0, -0.03, base.x, 0, 0, 0, 0, 0.03)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals()
    // la normal apunta hacia afuera de la copa para que se vea redonda
    hoja(g.rotateZ(caida).rotateY(az), c)
  }
  for (let k = 0; k < 32; k++) { const f = k / 32; abanico(1.12 + r() * 0.22, 1.3 - f * 2.15 + (r() - 0.5) * 0.3, k * 2.399 + r() * 0.3, [0x55703a, 0x647d3f, 0x465f30, 0x728848][k % 4]) }
  for (let k = 0; k < 14; k++) abanico(0.88 + r() * 0.16, -1.2 - r() * 0.3, k * 2.399, [0x8d7650, 0x7b6645, 0xa08a62][k % 3])
  const tronco = partes.shift()!, copa = mergeGeometries(partes)!, n = copa.attributes.normal, p = copa.attributes.position, v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) { v.set(p.getX(i), p.getY(i) * 0.8 + 0.5, p.getZ(i)).normalize(); n.setXYZ(i, v.x, v.y, v.z) }
  return { tronco, copa }
}

function farol() {
  const g: Geo[] = [cilindro(0.11, 0.07, 0.1, 0, 0, 0, 6), cilindro(0.05, 0.05, 0.08, 0, 0.1, 0, 5), new THREE.CylinderGeometry(0.03, 0.26, 0.17, 4).rotateY(Math.PI / 4).translate(0, 0.62, 0), cilindro(0.035, 0.01, 0.12, 0, 0.69, 0, 5)]
  for (const a of [-1, 1]) for (const b of [-1, 1]) g.push(new THREE.BoxGeometry(0.03, 0.38, 0.03).rotateZ(-a * 0.16).rotateX(b * 0.16).translate(a * 0.13, 0.36, b * 0.13))
  return { marco: mergeGeometries(g.map(q => tint(q, 0xffffff)))!, vidrio: new THREE.CylinderGeometry(0.2, 0.12, 0.36, 4, 1).rotateY(Math.PI / 4).translate(0, 0.36, 0) }
}

function auto(c: number) {
  const g: Geo[] = [], p = (q: Geo, h: number) => g.push(tint(q, h))
  p(caja(1.75, 0.55, 4.3, 0, 0.62, 0), c); p(new ConvexGeometry([[-0.82, 0.88, -1.9], [0.82, 0.88, -1.9], [-0.82, 0.88, 1], [0.82, 0.88, 1], [-0.68, 1.5, -1.5], [0.68, 1.5, -1.5], [-0.68, 1.5, 0.2], [0.68, 1.5, 0.2]].map(v => new THREE.Vector3(...v as V3))), 0x1d2429)
  p(caja(1.3, 0.05, 1.6, 0, 1.51, -0.65), c); p(caja(1.6, 0.14, 0.06, 0, 0.72, 2.16), 0xdedbd0); p(caja(1.6, 0.14, 0.06, 0, 0.72, -2.16), 0x8a1c17)
  for (const a of [-1, 1]) for (const b of [-1.35, 1.35]) p(new THREE.CylinderGeometry(0.33, 0.33, 0.22, 10).rotateZ(Math.PI / 2).translate(a * 0.78, 0.33, b), 0x15161a)
  return g
}

/**
 * Coloca el mirador sobre la loma: oculta las huellas que reemplaza, corrige la calle, despeja árboles y devuelve el grupo.
 * `punta` es el punto donde va el letrero del lugar.
 */
export function mirador(ed: Datos, lineas: { tipo: number; nombre: string; pts: P2[] }[], alturaEn: AlturaEn, ocultos: Set<number>) {
  const grupo = new THREE.Group(), m = materiales(), sub = (nombre: string, notas: string[]) => { const g = new THREE.Group(); g.name = nombre; g.userData.ficha = notas; grupo.add(g); return g }
  grupo.position.set(CENTRO.x, PLAZA + PISO, CENTRO.z); grupo.rotation.y = -Math.PI / 2
  /** Terreno en coordenadas del grupo. */
  const suelo = (u: number, v: number) => alturaEn(...aMundo(u, v)) - PLAZA - PISO
  corregirAvenida(lineas)
  const cercaDeTramo = (t: [V3, V3], u: number, v: number) => { const [a, b] = t, ex = b[0] - a[0], ey = b[1] - a[1], k = Math.min(1, Math.max(0, ((u - a[0]) * ex + (v - a[1]) * ey) / (ex * ex + ey * ey))); return Math.hypot(u - a[0] - ex * k, v - a[1] - ey * k) }
  const ocupa = (u: number, v: number, holgura: number) => distancia(POLIGONO, u, v) < holgura || distancia(TERRAZA, u, v) < holgura || distancia(RELLANO, u, v) < holgura || cercaDeTramo(TRAMO1, u, v) < 2 + holgura || cercaDeTramo(TRAMO2, u, v) < 2 + holgura
  reservado.push((x, z) => { const [u, v] = aLocal(x, z); return Math.abs(u) < 70 && Math.abs(v) < 70 && (ocupa(u, v, 2.5) || (u > 6 && distancia([...ORILLA, [6, -8], [14, 14]], u, v) < 1)) })
  for (let b = 0; b < ed.n; b++) {
    const [u, v] = aLocal(ed.centros[b * 2], ed.centros[b * 2 + 1])
    if (Math.abs(u) < 70 && Math.abs(v) < 70 && ocupa(u, v, 3)) { ocultos.add(b); ed.cajas.set([0, 0, -9, -9], b * 4) } // sin caja no estorba al caminar
  }

  const luces: Luz[] = [], barrotes: V3[] = [], plaza = new Obra(luces), P = (g: Geo, c: number) => plaza.pon(m.pintado, g, c), S = (g: Geo, c = 0xb3a58c) => plaza.pon(m.piedra, g, c), V = (g: Geo, c: number) => plaza.pon(m.hoja, g, c)
  /** Poste blanco con remate café; con farol si se pide. */
  const poste = (u: number, v: number, y0: number, alto: number, luz = true, w = 0.46) => {
    const pie = y0 - 0.3, h = alto + 0.3
    P(caja(w, h, w, u, pie + h / 2, v), COLOR.blanco); P(caja(w * 1.3, 0.09, w * 1.3, u, y0 + alto + 0.045, v), COLOR.cafe); P(caja(w * 1.62, 0.13, w * 1.62, u, y0 + alto + 0.155, v), COLOR.cafe)
    if (luz) luces.push([u, y0 + alto + 0.58, v])
  }
  /** Herrería: dos largueros y barrotes que siguen la pendiente. */
  const reja = (a: P2, b: P2, ya: number, yb: number, alto = 0.95) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.round(L / (lowPower ? 0.24 : 0.15)))
    for (const y of [0.1, alto]) P(muro(a, b, 0.045, [ya + y - 0.04, ya + y], [yb + y - 0.04, yb + y]), COLOR.negro)
    for (let i = 1; i < n; i++) { const t = i / n; barrotes.push([a[0] + (b[0] - a[0]) * t, ya + (yb - ya) * t + 0.08, a[1] + (b[1] - a[1]) * t]) }
  }

  // ---------- Plaza ----------
  plaza.pon(m.piso, losa(POLIGONO, -1.2, 0), COLOR.claro)
  BARDA.forEach((b, i) => {
    const fuera = i < 2 ? 1.1 : 2.7
    if (i) { const a = BARDA[i - 1]; S(muro(a, b, 0.42, [-3.4, 0.12], [-3.4, 0.12]), 0xb9ab90); reja(a, b, 0.12, 0.12) }
    P(caja(0.5, fuera + 1.55, 0.5, b[0], (1.55 - fuera) / 2, b[1]), COLOR.blanco); poste(b[0], b[1], 0, 1.55, true, 0.5)
  })
  for (const [i, a] of BARDA.entries()) if (i > 3 && i < BARDA.length - 2 && i % 3 === 1) { // bancas de madera pegadas a la reja
    const b = BARDA[i + 1], an = Math.atan2(b[0] - a[0], b[1] - a[1]) - Math.PI / 2, x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, nx = -(b[1] - a[1]) / 2.7, nz = (b[0] - a[0]) / 2.7
    for (const g of [caja(1.7, 0.07, 0.42, 0, 0.45, 0), caja(1.7, 0.4, 0.06, 0, 0.72, 0.22), caja(0.08, 0.45, 0.4, -0.65, 0.22, 0), caja(0.08, 0.45, 0.4, 0.65, 0.22, 0)]) P(giro(g, an, x + nx * 0.7, 0, z - nz * 0.7), COLOR.madera)
  }
  // orilla de la calle: barda baja con postes, andador de escalones pintados y guarnición amarilla
  ORILLA.forEach((b, i) => {
    const y = Math.max(suelo(b[0], b[1]) + PISO, -6)
    if (i) { const a = ORILLA[i - 1], ya = Math.max(suelo(a[0], a[1]) + PISO, -6); S(muro(a, b, 0.3, [ya - 2.6, ya + 0.45], [y - 2.6, y + 0.45])) }
    poste(b[0], b[1], y, 1.35, i % 2 === 0, 0.42)
  })
  const andador = ORILLA.slice(1, -3)
  for (let i = 1; i < andador.length; i++) for (const [u, v] of partir(andador[i - 1], andador[i], 0.9).slice(1)) {
    const [au, av] = andador[i - 1], [bu, bv] = andador[i], L = Math.hypot(bu - au, bv - av), nu = (bv - av) / L, nv = -(bu - au) / L, y = suelo(u + nu * 1.2, v + nv * 1.2) + PISO + 0.06
    P(caja(1.7, 0.1, 0.13, u + nu * 1.25, y, v + nv * 1.25, Math.atan2(-nv, nu)), COLOR.blanco)
  }
  const guarnicion = (l: P2[], c: number, dy = 0.07) => { for (let i = 1; i < l.length; i++) for (const [a, b] of partir(l[i - 1], l[i], 3).slice(1).map((q, k, s) => [k ? s[k - 1] : l[i - 1], q])) P(muro(a, b, 0.18, [suelo(...a) + 0.1, suelo(...a) + PISO + dy], [suelo(...b) + 0.1, suelo(...b) + PISO + dy]), c) }
  guarnicion([[22.7, 9.4], [21.8, 3.4], [19.8, -2.2], [17.2, -6.6], [13.9, -9.6], [9.4, -11.8], [5.6, -13.6], [2.7, -16.6], [0.8, -22], [-0.6, -28], [-2.6, -34]], COLOR.amarillo, 0.1)
  guarnicion([[-13.9, -21], [-13.8, -28], [-12.2, -36]], COLOR.amarillo, 0.1)
  // camellón con pasto entre la guarnición y el andador
  const camellon: P2[] = [[16.6, -7.4], [13.9, -9.6], [9.4, -11.8], [5.6, -13.6], [2.7, -16.6], [0.8, -22], [-0.6, -28], [-2.6, -34], [-1.6, -36.6], [1.6, -31.2], [4, -26.4], [5.8, -22.8], [7.4, -18.4], [9.2, -15.4], [11.6, -13], [15.2, -9.4]]
  plaza.pon(m.pintado, losa(camellon, 0.0, 0.07), COLOR.pasto)
  for (let i = 0; i < 9; i++) { const t = i / 8, u = 1.4 + t * 9.6, v = -28.6 + t * 15.4 + Math.sin(t * 3) * 1.4; V(mata(0.75, u, 0.4, v, i + 3, 0.62), i % 3 ? COLOR.seto : 0x5f7a30) }

  // asta: círculo, base triangular escalonada, estela y bandera
  const AX = -10.7, AZ = 0.2
  P(new THREE.RingGeometry(2.62, 2.8, 48).rotateX(-Math.PI / 2).translate(AX, 0.03, AZ), COLOR.blanco)
  for (const [r, y] of [[2.2, 0.16], [1.75, 0.32], [1.3, 0.48]]) P(new THREE.CylinderGeometry(r, r, 0.16, 3).translate(AX, y - 0.08, AZ), COLOR.blanco)
  P(cilindro(0.085, 0.05, 12, AX, 0.4, AZ + 0.35, 10), 0xe9e9e4); P(new THREE.SphereGeometry(0.13, 8, 6).translate(AX, 12.5, AZ + 0.35), 0xc9a13b)
  for (const [y, h, c] of [[0.48, 0.7, COLOR.azul], [1.18, 1.1, COLOR.blanco], [2.28, 0.95, COLOR.azul]]) P(caja(0.72, h, 0.3, AX + 0.15, y + h / 2, AZ - 0.35), c)

  // estatua y su base
  const gm = sub('Monumento a Morelos', ['Escultura de Efrén Ordóñez, inaugurada el 22 de diciembre de 1969.', 'Alturas publicadas: 12 m la escultura y 15 m el monumento.', 'Forma aproximada, hecha a partir de fotografías.']), mon = new Obra(luces)
  const BA = 2.8, BF = 2.6, TA = 2.2, TF = 1.95, HB = 3
  const tronco = new ConvexGeometry([[-BA, 0, -BF], [BA, 0, -BF], [BA, 0, BF], [-BA, 0, BF], [-TA, HB, -TF], [TA, HB, -TF], [TA, HB, TF], [-TA, HB, TF]].map(v => new THREE.Vector3(...v as V3)))
  mon.pon(m.pintado, tronco, COLOR.blanco); mon.pon(m.pintado, caja(TA * 2, 0.05, TF * 2, 0, HB + 0.02, 0), 0x4a4744)
  const cara = (x: number, y: number): V3 => [x, y, BF + (TF - BF) * y / HB + 0.02]
  mon.pon(m.pintado, letrero('1765', -1.92, 2.18, 0.6, 0.345 * 1.02, cara), COLOR.negro); mon.pon(m.pintado, letrero('1815', 0.95, 2.18, 0.6, 0.345 * 1.02, cara), COLOR.negro)
  mon.pon(m.pintado, letrero('MORELOS', -1.5, 1.42, 0.62, 0.46, cara), COLOR.negro)
  mon.pon(m.pintado, caja(3.6, 0.15, 0.04, 0.12, 1.2, cara(0, 1.2)[2]), COLOR.negro)
  for (const g of figura()) mon.pon(m.concreto, g.geo.translate(0, HB + 0.04, 0), g.color)
  // reflectores en los cuatro postes que rodean la base
  for (const [u, v] of [[-3.7, 3.6], [3.9, 3.4], [4.1, -2.6], [-4, -3.2]]) { poste(u, v, 0, 2, false, 0.4); P(giro(caja(0.42, 0.26, 0.2, 0, 0, 0).rotateX(-0.6), Math.atan2(-u, -v), u, 2.42, v), COLOR.negro); luces.push([u, 2.9, v, 1.1], [u * 1.25, 6, v * 1.3, 4.5], [u * 1.2, 10.5, v * 1.3, 4], [u * 1.1, 14.5, v * 1.2, 2.4]) }

  luces.push([-5, 12.6, 4.6, 5], [-5, 15.4, 4, 4])

  // jardinera triangular con sus árboles, cajones azules y letrero en el piso
  const jardin: P2[] = [[-18.6, 2.6], [-16.4, 3.2], [-14, -3.8], [-15.8, -5.6], [-21.5, -5.4], [-20.4, -1]]
  P(losa(jardin, 0, 0.16), COLOR.cemento); P(losa(jardin.map(([u, v]) => [-17.4 + (u + 17.4) * 0.92, -1.6 + (v + 1.6) * 0.92] as P2), 0.1, 0.2), COLOR.pasto)
  for (const [u, v, r, k] of [[-19, -3.9, 1.7, 1], [-17, -4.4, 1.5, 2], [-18, -2.5, 1.3, 3]]) { V(mata(r, u, 2.3 + r * 0.4, v, k + 30, 0.86), [0x46632a, 0x527031, 0x3f5b27][k - 1]); P(cilindro(0.13, 0.09, 1.9, u, 0.1, v, 6), 0x6b5946) }
  P(losa([[-16.2, -5.8], [-15.7, -12.4], [-12.3, -11.2], [-12.8, -5.9]], 0, 0.025), COLOR.blanco); P(losa([[-15.9, -6.2], [-15.5, -11.9], [-12.6, -10.9], [-13.1, -6.2]], 0.01, 0.04), COLOR.azul)
  P(losa([[-18.4, 4.8], [-17.6, 3.5], [-16.1, 4.3], [-16.8, 5.6]], 0, 0.03), COLOR.blanco); P(losa([[-18.1, 4.75], [-17.5, 3.85], [-16.4, 4.4], [-16.9, 5.25]], 0.01, 0.045), COLOR.azul)
  for (let k = 0; k < 6; k++) P(caja(4.6, 0.02, 0.1, -11.6, 0.015, -14.2 - k * 2.9, 0.12), COLOR.amarillo)

  // ---------- Kiosco de seis lados y salón ----------
  const KU = -27.4, KV = -9.9, hex = (r: number): P2[] => Array.from({ length: 6 }, (_, k) => { const a = k * Math.PI / 3 + 0.12; return [KU + Math.cos(a) * r, KV + Math.sin(a) * r] })
  P(losa(hex(3), -0.2, 3), COLOR.blanco); P(losa(hex(3.16), 2.72, 2.94), COLOR.cafe); P(losa(hex(3.02), 2.9, 3.3, hex(2.66)), COLOR.blanco); P(losa(hex(2.7), 2.95, 3.02), COLOR.azotea)
  hex(3).forEach((a, k) => { // vanos al frente
    const b = hex(3)[(k + 1) % 6], x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, an = Math.atan2(x - KU, z - KV); if (z < KV - 0.6) return
    P(giro(arco(1.15, 2.15, 0.06, 0, 0, 0), an, x, 0, z), COLOR.cafe); P(giro(arco(0.9, 1.98, 0.09, 0, 0, 0), an, x, 0, z), COLOR.sombra)
  })
  const KF = KV + 3.4
  for (let k = 0; k < 3; k++) P(caja(1.8, 0.16, 0.9 - k * 0.28, KU + 0.3, 0.08 + k * 0.16, KF + 0.9 - k * 0.14), COLOR.blanco)
  for (const x of [-2.4, -1, 1.6, 3]) { P(caja(0.12, 2.3, 0.12, KU + x, 1.15, KF + 0.7), COLOR.teja); P(caja(0.1, 0.1, 1.6, KU + x, 2.3, KF + 0.1), COLOR.teja) }
  P(caja(5.6, 0.14, 0.12, KU + 0.3, 2.36, KF + 0.7), COLOR.teja); for (const x of [-1.7, 2.3]) P(caja(1.4, 0.08, 0.08, KU + x, 0.95, KF + 0.7), COLOR.teja)
  {
    const W = 14.6, D = 4.4, ry = -Math.atan2(-8.4, -13) + Math.PI, cx = -42.6, cz = -9.9, en = (g: Geo, c: number) => P(giro(g, ry, cx, 0, cz), c)
    en(caja(W, 3.2, D, 0, 1.4, 0), COLOR.blanco); en(caja(W + 0.3, 0.2, D + 0.3, 0, 2.95, 0), COLOR.cafe)
    for (const s of [-1, 1]) { en(caja(W, 0.36, 0.2, 0, 3.2, s * (D / 2 - 0.1)), COLOR.blanco); en(caja(0.2, 0.36, D, s * (W / 2 - 0.1), 3.2, 0), COLOR.blanco) }
    en(caja(W - 0.3, 0.05, D - 0.3, 0, 3.06, 0), COLOR.azotea)
    for (let k = 0; k < 4; k++) { en(caja(1.3, 1.2, 0.06, -5.2 + k * 3.5, 1.5, D / 2 + 0.01), COLOR.cafe); en(caja(1.08, 0.98, 0.08, -5.2 + k * 3.5, 1.5, D / 2 + 0.01), COLOR.sombra) }
    en(caja(0.08, 2.2, 1.5, W / 2 + 0.01, 1.1, 0), COLOR.madera)
    const pergola = (x0: number, z0: number, w: number, d: number) => {
      for (const a of [0, w]) for (const b of [0, d]) en(caja(0.16, 2.5, 0.16, x0 + a, 1.25, z0 + b), COLOR.cafe)
      for (const b of [0, d]) en(caja(w + 0.6, 0.16, 0.12, x0 + w / 2, 2.55, z0 + b), COLOR.cafe)
      for (let a = 0; a <= w + 0.01; a += 0.42) en(caja(0.09, 0.12, d + 0.7, x0 + a, 2.68, z0 + d / 2), COLOR.cafe)
    }
    pergola(W / 2 + 0.2, -D / 2 + 0.2, 2.6, D - 0.4); pergola(-W / 2 + 0.4, D / 2 + 0.2, 4.6, 2.4)
  }
  // el cerro cortado detrás de la plaza se detiene con un muro bajo
  for (const l of [[[-14.4, -19.6], [-16.5, -15.4], [-21, -13.2], [-24.6, -13.4]], [[-53.6, -11.6], [-49, -17.6], [-41, -13.4]]] as P2[][]) for (let i = 1; i < l.length; i++) S(muro(l[i - 1], l[i], 0.4, [-0.6, 0.75], [-0.6, 0.75]))

  // ---------- Escalinata ----------
  const tramo = ([a, b]: [V3, V3], ancho: number) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, n = Math.round((b[2] - a[2]) / 0.175), an = Math.atan2(dx, dz)
    for (let k = 0; k < n; k++) { const s = (k + 0.5) / n * L, y = a[2] + (b[2] - a[2]) * (k + 1) / n; P(caja(ancho, 0.5, L / n + 0.02, a[0] + dx * s, y - 0.26, a[1] + dz * s, an), COLOR.ocre); P(caja(ancho, 0.03, L / n, a[0] + dx * s, y, a[1] + dz * s, an), COLOR.amarillo) }
    for (const l of [-1, 1]) {
      const o = ancho / 2 + 0.26, q = (s: number): P2 => [a[0] + dx * s - dz * o * l, a[1] + dz * s + dx * o * l], y = (s: number) => a[2] + (b[2] - a[2]) * s / L, m2 = Math.round(L / 2.35)
      S(muro(q(-0.2), q(L + 0.2), 0.34, [y(0) - 1.6, y(0) + 0.42], [y(L) - 1.8, y(L) + 0.42]), 0xa99c86)
      for (let k = 0; k <= m2; k++) { const s = k / m2 * L, [u, v] = q(s); poste(u, v, y(s) - 0.4, 1.75); if (k) { const s0 = (k - 1) / m2 * L; reja(q(s0 + 0.25), q(s - 0.25), y(s0 + 0.25) + 0.42, y(s - 0.25) + 0.42, 0.8) } }
    }
  }
  tramo(TRAMO1, 2.5); tramo(TRAMO2, 2.4)
  plaza.pon(m.piso, losa(RELLANO, 3.2, 3.8), COLOR.claro)
  const orla = (l: P2[], y: number, abajo: number, cada: number, cerrado = false, tono = 0xb3a58c, luz = true) => {
    const p = cerrado ? [...l, l[0]] : l
    for (let i = 1; i < p.length; i++) S(muro(p[i - 1], p[i], 0.36, [y - abajo, y + 0.18], [y - abajo, y + 0.18]), tono)
    for (let i = 1; i < p.length; i++) { const t = partir(p[i - 1], p[i], cada); t.forEach((q, k) => { if (k || i === 1) poste(q[0], q[1], y, 1.3, luz); if (k) reja(t[k - 1], q, y + 0.18, y + 0.18, 0.92) }) }
  }
  orla([[-33.7, -13.7], [-29.7, -13.9], [-25.4, -14.6], [-25.2, -17.4], [-28.3, -21.4]], 3.8, 4.2, 2.6, false, 0xc4b89f)
  orla([[-37.8, -13.4], [-38.3, -15.2], [-36.4, -17.6], [-34.6, -20.2]], 3.8, 1.6, 2.6)
  plaza.pon(m.piso, losa(TERRAZA, ALTO - 0.6, ALTO), COLOR.claro); plaza.pon(m.piso, losa([[-43.6, -28.4], [-45.9, -26.8], [-48.2, -32.8], [-48.6, -39.4], [-45, -39.4], [-44, -33]], 10.2, 10.82), COLOR.claro)
  orla([[-44.2, -33], [-38.4, -29.6]], ALTO, 2.6, 2.4); orla([[-34, -31.8], [-33, -36.2], [-32.5, -39.4], [-33, -44.5], [-36.6, -50]], ALTO, 2.8, 2.6)
  { // balcón curvo entre los dos postes del frente, con la losa café
    const media = Array.from({ length: 13 }, (_, k) => { const t = k / 12 * Math.PI, a = Math.cos(t) * 2.35, b = Math.sin(t) * 1.5; return [-36.2 + 0.894 * a + 0.447 * b, -30.7 - 0.447 * a + 0.894 * b] as P2 })
    P(losa(media, ALTO - 0.34, ALTO - 0.02), COLOR.cafe); P(losa(media, ALTO - 0.02, ALTO + 0.03), COLOR.cemento)
    for (let k = 1; k < media.length; k++) reja(media[k - 1], media[k], ALTO, ALTO, 1.05)
  }
  for (const [u, v] of partir([-55.5, -46], [-76, -66.5], 3.4)) poste(u, v, suelo(u, v) + 0.1, 1.5, false, 0.42)

  // ---------- Capilla: mira al surponiente ----------
  {
    const g = sub('Capilla del mirador', ['Modelo aproximado, hecho a partir de una fotografía aérea.']), o = new Obra(luces), F = ALTO + 0.7, th = 0.576, W = 8.35, D = 9.4, H = 4.2
    const en = (q: Geo, c: number) => o.pon(m.pintado, giro(q, th, -43.75, F, -43.2), c)
    for (const x of [-2.4, 1.5]) { const q = new THREE.Vector3(x, 2.5, 0.42).applyAxisAngle(new THREE.Vector3(0, 1, 0), th); en(caja(0.1, 0.1, 0.4, x, 2.06, 0.2), COLOR.negro); luces.push([-43.75 + q.x, F + q.y, -43.2 + q.z]) }
    luces.push([-41, F + 5.5, -37, 3], [-47.5, F + 6, -40, 3], [-54, F + 4, -47, 2])
    en(caja(W + 1.7, 0.75, D + 1.4, 0, -0.36, -D / 2 + 0.2), COLOR.teja); en(caja(5, 0.5, 0.5, -0.4, -0.45, 1.15), COLOR.teja); en(caja(5.6, 0.26, 0.5, -0.4, -0.57, 1.6), COLOR.teja)
    en(caja(W, H, D, 0, H / 2, -D / 2), COLOR.blanco); en(caja(W + 0.26, 0.22, D + 0.26, 0, H - 0.1, -D / 2), COLOR.cafe); en(caja(W, 0.4, 0.3, 0, H + 0.2, -0.15), COLOR.blanco)
    en(caja(0.3, 0.4, D, -W / 2 + 0.15, H + 0.2, -D / 2), COLOR.blanco); en(caja(0.3, 0.4, D, W / 2 - 0.15, H + 0.2, -D / 2), COLOR.blanco); en(caja(W, 0.4, 0.3, 0, H + 0.2, -D + 0.15), COLOR.blanco)
    en(arco(2.6, 3.35, 0.14, -0.44, 0, 0), COLOR.cafe); en(arco(2.24, 3.17, 0.18, -0.44, 0, 0), COLOR.blanco); en(arco(1.92, 3.0, 0.22, -0.44, 0, 0), COLOR.cafe); en(arco(1.6, 2.82, 0.25, -0.44, 0, 0), COLOR.madera); en(caja(0.05, 2.7, 0.04, -0.44, 1.35, 0.26), COLOR.sombra)
    en(caja(1.35, 1.15, 0.08, 2.5, 3, 0.02), COLOR.cafe); en(caja(1.1, 0.9, 0.12, 2.5, 3, 0.02), COLOR.sombra)
    for (const z of [-2.6, -6.4]) { en(arco(1.1, 2, 0.1, 0, 0, 0).rotateY(-Math.PI / 2).translate(-W / 2, 1.2, z), COLOR.cafe); en(arco(0.8, 1.8, 0.14, 0, 0, 0).rotateY(-Math.PI / 2).translate(-W / 2, 1.28, z), COLOR.sombra) }
    { // espadaña con su campana
      const s = new THREE.Shape(); s.moveTo(-1.1, 0); s.lineTo(1.1, 0); s.lineTo(1.1, 1.65); s.absarc(0, 1.65, 1.1, 0, Math.PI, false); s.lineTo(-1.1, 0)
      const h = new THREE.Path(); h.moveTo(-0.42, 0.7); h.lineTo(0.42, 0.7); h.lineTo(0.42, 1.55); h.absarc(0, 1.55, 0.42, 0, Math.PI, false); h.lineTo(-0.42, 0.7); s.holes.push(h)
      en(new THREE.ExtrudeGeometry(s, { depth: 0.55, bevelEnabled: false, curveSegments: 10 }).translate(-0.7, H, -0.55), COLOR.blanco); en(new THREE.CylinderGeometry(0.1, 0.3, 0.46, 9).translate(-0.7, H + 1.32, -0.28), 0x5a4a2a)
    }
    en(new THREE.CylinderGeometry(1.95, 1.95, 1.75, 8).translate(-2, H + 0.85, -4.6), COLOR.blanco); en(new THREE.CylinderGeometry(2.1, 2.1, 0.18, 8).translate(-2, H + 1.76, -4.6), COLOR.cafe)
    en(new THREE.SphereGeometry(1.86, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(-2, H + 1.82, -4.6), COLOR.blanco); en(caja(0.07, 0.75, 0.07, -2, H + 4, -4.6), COLOR.negro); en(caja(0.42, 0.07, 0.07, -2, H + 4.12, -4.6), COLOR.negro)
    o.cerrar(g)
  }
  // ---------- Cruz blanca con el Cristo calado ----------
  {
    const g = sub('Cruz del mirador', ['Modelo aproximado, hecho a partir de fotografías.', 'La altura, unos 7.5 m, está estimada en la foto aérea.']), o = new Obra(luces), s = new THREE.Shape()
    s.moveTo(-0.6, 0); s.lineTo(0.6, 0); s.lineTo(0.6, 4.3); s.quadraticCurveTo(0.66, 5.32, 1.5, 5.34); s.quadraticCurveTo(2.08, 5.3, 2.2, 4.62); s.lineTo(2.45, 4.66); s.lineTo(2.4, 6.6); s.quadraticCurveTo(2.12, 6.02, 1.45, 6.02); s.quadraticCurveTo(0.62, 6.04, 0.62, 6.5); s.quadraticCurveTo(0.64, 6.9, 1.02, 6.95); s.lineTo(0.98, 7.5)
    s.lineTo(-0.98, 7.5); s.lineTo(-1.02, 6.95); s.quadraticCurveTo(-0.64, 6.9, -0.62, 6.5); s.quadraticCurveTo(-0.62, 6.04, -1.45, 6.02); s.quadraticCurveTo(-2.12, 6.02, -2.4, 6.6); s.lineTo(-2.45, 4.66); s.lineTo(-2.2, 4.62); s.quadraticCurveTo(-2.08, 5.3, -1.5, 5.34); s.quadraticCurveTo(-0.66, 5.32, -0.6, 4.3); s.lineTo(-0.6, 0)
    s.holes.push(new THREE.Path([[-0.3, 5.36], [0.32, 5.36], [0.17, 4.5], [0.2, 3.9], [0.07, 2.9], [0.13, 1.9], [0, 1.2], [-0.09, 1.9], [-0.13, 2.9], [-0.1, 3.9], [-0.17, 4.5]].map(q => new THREE.Vector2(...q as P2))))
    const en = (q: Geo, c: number) => o.pon(m.pintado, giro(q, 0.24, -39.2, ALTO + 0.9, -41.3), c), vara = (x0: number, y0: number, x1: number, y1: number, r: number) => { const L = Math.hypot(x1 - x0, y1 - y0); en(new THREE.CylinderGeometry(r, r, L, 6).rotateZ(Math.atan2(-(x1 - x0), y1 - y0)).translate((x0 + x1) / 2, (y0 + y1) / 2, 0.42), 0x4a3524) }
    en(new THREE.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.4), COLOR.blanco); en(caja(2.4, 0.95, 1.8, 0, -0.45, 0), COLOR.claro)
    vara(-2.1, 5.72, -0.35, 5.5, 0.05); vara(0.38, 5.48, 2.05, 5.76, 0.05); en(new THREE.IcosahedronGeometry(0.15, 1).translate(-0.1, 5.68, 0.44), 0x4a3524); vara(-0.1, 3.9, 0.05, 2.6, 0.05); vara(0.05, 2.6, -0.02, 1.3, 0.05)
    luces.push([-38.4, ALTO + 1.6, -38.6, 1.2], [-40.8, ALTO + 1.6, -39.4, 1.2], [-39, ALTO + 5, -37.4, 2.5], [-40, ALTO + 8, -37.6, 2]); o.cerrar(g)
  }

  // ---------- Vegetación ----------
  const r = mulberry(8), matas = (l: P2[], n: number, radio: number, ancho: number, tonos: number[]) => { for (let k = 0; k < n; k++) {
    const i = Math.floor(r() * (l.length - 1)), t = r(), u = l[i][0] + (l[i + 1][0] - l[i][0]) * t + (r() - 0.5) * ancho, v = l[i][1] + (l[i + 1][1] - l[i][1]) * t + (r() - 0.5) * ancho, q = radio * (0.6 + r() * 0.8); if (enCalle(u, v, 1.4)) continue
    V(mata(q, u, suelo(u, v) + q * 0.35, v, Math.floor(r() * 1e6), 0.75), tonos[Math.floor(r() * tonos.length)]) } }
  const monte = [0x5b6b34, 0x6d7a3e, 0x4b5f2c, 0x7a7d45]
  matas(BARDA.map(([u, v]) => [u + (u > 8 ? 2.4 : 0), v + 2.6] as P2), 46, 0.8, 3, monte)
  matas([[-31.4, -25.4], [-37, -23], [-43, -23.4]], 16, 0.7, 1.4, monte); matas([[-31, -28.2], [-36.4, -28.2], [-32, -33]], 18, 0.8, 1.8, monte)
  for (const [u, v] of [[-34.4, -24.6], [-31.2, -27], [-36.8, -29.4], [-24.6, -15.6], [-38, -23.2], [-31.4, -31.4]]) { // bugambilias: verde salpicado de flor
    V(mata(0.75, u, suelo(u, v) + 0.45, v, 77, 0.8), 0x55702f); for (let k = 0; k < 9; k++) { const a = r() * 6.28, h = 0.2 + r() * 0.75, d = 0.75 * Math.sqrt(1 - (h - 0.45) ** 2); V(mata(0.16 + r() * 0.12, u + Math.cos(a) * d, suelo(u, v) + 0.1 + h, v + Math.sin(a) * d, k), k % 3 ? COLOR.bugambilia : 0xd45a95) } }
  matas([[-24, -16], [-23, -24], [-28, -32]], 14, 0.8, 5, monte); matas([[-39.5, -16], [-44, -20], [-49, -26]], 24, 0.9, 5, monte); matas([[-13.6, -30], [-15.6, -20], [-22, -14.6]], 9, 0.7, 1, [...monte, 0x7a3340])
  plaza.cerrar(sub('Mirador del Monumento a Morelos', ['Plaza, escalinata y barda aproximadas, hechas a partir de fotografías.']))
  mon.cerrar(gm)

  // piezas repetidas
  const gp = grupo.children.find(o => o.name.startsWith('Mirador'))! as THREE.Group, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Vector3(), T = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0)
  const instanciar = (geo: Geo, mat: THREE.Material, n: number, pose: (i: number) => void, sombra = true) => { const o = new THREE.InstancedMesh(geo, mat, n); for (let i = 0; i < n; i++) { Q.identity(); E.set(1, 1, 1); pose(i); o.setMatrixAt(i, M.compose(T, Q, E)) } o.castShadow = sombra; o.receiveShadow = true; o.computeBoundingSphere(); gp.add(o); return o }
  const focos = luces.filter(l => l.length === 3) as V3[], f = farol()
  instanciar(f.marco, m.hierro, focos.length, i => T.set(focos[i][0], focos[i][1] - 0.36, focos[i][2])); instanciar(f.vidrio, m.vidrio, focos.length, i => T.set(focos[i][0], focos[i][1] - 0.36, focos[i][2]), false)
  const cerca = new THREE.LOD(), bar = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.014, 0.014, 0.85, 4, 1, true).translate(0, 0.425, 0), m.hierro, barrotes.length)
  barrotes.forEach((b, i) => bar.setMatrixAt(i, M.makeTranslation(...b))); bar.computeBoundingSphere(); bar.castShadow = !lowPower
  cerca.name = gp.name; cerca.userData.ficha = gp.userData.ficha; cerca.position.set(-22, 5, -8); bar.position.set(22, -5, 8); cerca.addLevel(bar, 0); cerca.addLevel(new THREE.Object3D(), lowPower ? 130 : 260); gp.add(cerca) // los barrotes solo se dibujan de cerca
  const PALMAS: V3[] = [[-25.8, 5.4, 5.2], [-31, 4.2, 5], [-36, 2.7, 4.8], [-46.5, -4.4, 5.4], [-12.8, 7.3, 5.8], [-7.4, 6.9, 4.6], [-20.7, -16.4, 6.2], [-13.8, -13.6, 5.6], [-15, -24, 6], [-3.9, 6.9, 4.7], [4.9, 5.2, 5], [-6.4, -5.2, 3.9], [4.6, -6.4, 4.6], [11.6, -13.6, 5.2], [3, -29.4, 6.2], [-13, -33, 5.8], [8.4, 2.4, 4.4], [-41, 0, 4.9]]
  const p = palmera(), rp = mulberry(5), pose = PALMAS.map(() => [rp() * 6.28, 0.9 + rp() * 0.25, (rp() - 0.5) * 0.07, (rp() - 0.5) * 0.07])
  const eu = new THREE.Euler()
  instanciar(p.tronco, m.palma, PALMAS.length, i => { T.set(PALMAS[i][0], -0.1, PALMAS[i][1]); Q.setFromEuler(eu.set(pose[i][2], 0, pose[i][3])); E.set(pose[i][1], PALMAS[i][2], pose[i][1]) })
  instanciar(p.copa, m.palma, PALMAS.length, i => { const h = PALMAS[i][2]; T.set(PALMAS[i][0] - Math.sin(pose[i][3]) * h, h - 0.12, PALMAS[i][1] + Math.sin(pose[i][2]) * h); Q.setFromAxisAngle(Y, pose[i][0]); E.setScalar(pose[i][1]) })
  { // autos en los cajones
    const g: Geo[] = []; for (const [u, v, c] of [[-11.6, -15.6, 0x23262b], [-11.4, -18.6, 0xb9bdc0], [-11.2, -24.4, 0x5b1d24]]) for (const q of auto(c)) g.push(q.rotateY(Math.PI / 2 + 0.12).translate(u, 0.02, v))
    const a = mergeGeometries(g)!; a.setAttribute('aLuz', new THREE.BufferAttribute(new Float32Array(a.attributes.position.count).fill(0.12), 1)); const o = new THREE.Mesh(a, m.pintado); o.castShadow = o.receiveShadow = true; gp.add(o)
  }
  { // bandera: tela con el escudo simplificado a una mancha de color, no un dibujo del escudo
    const g = new THREE.PlaneGeometry(4.6, 2.65, 36, 20).translate(-2.3, 0, 0), q = g.attributes.position, c = new Float32Array(q.count * 3), k = new THREE.Color()
    for (let i = 0; i < q.count; i++) {
      const x = -q.getX(i), y = q.getY(i), d = Math.hypot(x - 2.3, y); k.set(x < 1.54 ? 0x0b6b3c : x > 3.06 ? 0xc01b2c : 0xf4f2ec)
      if (d < 0.42) k.set(y > -0.12 ? 0x7b5a35 : 0x55794a)
      c.set([k.r, k.g, k.b], i * 3); q.setY(i, y - x * x * 0.075 - x * 0.05)
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals()
    const o = new THREE.Mesh(g, m.tela); o.position.set(AX - 0.08, 11, AZ + 0.35); o.castShadow = true; o.receiveShadow = true; gp.add(o)
  }
  // halo de cada farol: se ve desde lejos y solo de noche
  {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(focos.flat(), 3))
    const h = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNoche: uni.uNoche, alto: { value: window.innerHeight } },
      vertexShader: 'uniform float alto; varying float d; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); d = -p.z; gl_Position = projectionMatrix * p; gl_PointSize = clamp(1.5 * alto * projectionMatrix[1][1] / d, 2.0, 90.0); }',
      fragmentShader: 'uniform float uNoche; varying float d; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.8, 0.52) * pow(max(0.0, 1.0 - r), 2.6) * uNoche * mix(0.42, 0.95, smoothstep(40.0, 700.0, d)), 1.0); }' }))
    h.renderOrder = 4; h.raycast = () => {}; gp.add(h)
  }
  // mapa de luz de los faroles para el pavimento y el terreno
  {
    const [x0, z0] = aMundo(-62, 24), x1 = aMundo(0, -62)[0], z1 = aMundo(30, 0)[1], nx = 128, nz = 128, d = new Uint8Array(nx * nz)
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const [u, v] = aLocal(x0 + (x1 - x0) * (i + 0.5) / nx, z0 + (z1 - z0) * (j + 0.5) / nz), y = suelo(u, v); let s = 0
      for (const [lu, ly, lv] of focos) { const q = (lu - u) ** 2 + (lv - v) ** 2; if (q > 150) continue; const dy = ly - y; if (dy > 6 || dy < -1) continue; s += 1 / (1 + (q + dy * dy) / 4.5) * (1 - q / 150) }
      d[j * nx + i] = Math.min(255, s * 190)
    }
    const t = new THREE.DataTexture(d, nx, nz, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true
    faroles.uFarMapa.value = t; faroles.uFarCaja.value.set(x0, z0, x1 - x0, z1 - z0)
  }
  grupo.updateMatrixWorld()
  return { grupo, punta: grupo.localToWorld(new THREE.Vector3(-0.4, 16, 0)) }
}
