import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { parchar, texUrl, textura } from './comun'

// Modelos aproximados hechos a mano: sin medidas publicadas, no cumplen el estándar de monumentos de México 3D.
export async function materialesMonumento() {
  const std = async (n: string, rep: number, extra: THREE.MeshStandardMaterialParameters = {}) => {
    const [map, normalMap, roughnessMap] = await Promise.all([
      textura(texUrl(`${n}_color.webp`)), textura(texUrl(`${n}_normal.webp`), { srgb: false }), textura(texUrl(`${n}_rough.webp`), { srgb: false }),
    ])
    for (const t of [map, normalMap, roughnessMap]) t.repeat.set(rep, rep)
    return new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, ...extra })
  }
  const [cantera, estuco, azulejo, teja] = await Promise.all([
    std('cantera', 2), std('plaster', 3, { color: 0xffe9c4 }), std('azulejo', 4, { roughness: 0.5 }), std('terracotta', 5),
  ])
  const canteraRosa = estuco.clone(), canteraVieja = estuco.clone(), piso = estuco.clone()
  canteraRosa.color.set(0xffd3b4); canteraVieja.color.set(0xd2bb97); piso.color.set(0xfff4e2)
  for (const m of [canteraRosa, canteraVieja]) m.normalScale.set(1.6, 1.6)
  // agua verdosa de la pileta: ondas que corren hacia fuera desde el centro
  const agua = parchar(new THREE.MeshStandardMaterial({ color: 0x6f7f3c, roughness: 0.16, envMapIntensity: 0.3 }), {
    clave: 'pileta', normal: /* glsl */`{
      vec2 q = vMundo.xz; float cerca = exp(-vFogDepth / 90.0);
      vec2 d = texture2D(uRuido, q / 1.9 + uTiempo * vec2(0.05, 0.035)).rg + texture2D(uRuido, q / 1.1 - uTiempo * vec2(0.04, 0.06)).gb - 1.0;
      normal = normalize(normal + (viewMatrix * vec4(d.x, 0.0, d.y, 0.0)).xyz * 0.15 * cerca);
    }`,
  })
  const caida = parchar(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, transparent: true, depthWrite: false, side: THREE.DoubleSide }), {
    clave: 'caida', vPars: 'varying vec2 vHilo;', vMain: 'vHilo = uv;', fPars: 'varying vec2 vHilo;',
    color: /* glsl */`{
      float hilo = texture2D(uRuido, vec2(vHilo.x * 3.0, vMundo.y * 0.11 + uTiempo * 0.55)).b;
      float veta = texture2D(uRuido, vec2(vHilo.x * 9.0, 0.37)).a;
      diffuseColor.a = smoothstep(0.52, 0.86, hilo * 0.62 + veta * 0.42) * 0.62;
    }`,
  })
  return {
    cantera, canteraRosa, canteraVieja, piso, estuco, azulejo, teja, agua, caida,
    chorro: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, transparent: true, opacity: 0.6 }),
    herreria: new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.5, metalness: 0.4 }),
    hierro: new THREE.MeshStandardMaterial({ color: 0x1f3d33, roughness: 0.45, metalness: 0.5 }),
    madera: new THREE.MeshStandardMaterial({ color: 0x4a2b1a, roughness: 0.7 }),
    sombra: new THREE.MeshStandardMaterial({ color: 0x1b1a1f, roughness: 0.9 }),
    vitral: new THREE.MeshStandardMaterial({ color: 0x2c5a7a, roughness: 0.2, emissive: 0xffb45a, emissiveIntensity: 0 }),
    bronce: new THREE.MeshStandardMaterial({ color: 0xa07a36, roughness: 0.35, metalness: 0.8 }),
  }
}
type Mats = Awaited<ReturnType<typeof materialesMonumento>>
const poner = (g: THREE.Group, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, ry = 0) => {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; g.add(o); return o
}
const arco = (w: number, h: number, prof: number) => {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); s.lineTo(-w / 2, 0)
  return new THREE.ExtrudeGeometry(s, { depth: prof, bevelEnabled: false, curveSegments: 10 })
}
const perfil = (pts: [number, number][], lados: number) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), lados)

/** Repite la textura por metro para que no se estire alrededor de un torno. */
function porMetro(g: THREE.BufferGeometry, ancho: number, alto: number) {
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(ancho / 4)), uv.getY(i) * alto / 4)
  return g
}
/** Plato de cantera con borde de hojas: un perfil torneado cuyos gajos se abomban hacia el labio. */
function plato(r: number, alto: number, hojas: number, pie: number) {
  const pts: [number, number][] = [[pie, 0], [pie * 1.12, alto * 0.08], [r * 0.52, alto * 0.24], [r * 0.76, alto * 0.46], [r * 0.9, alto * 0.62], [r * 0.985, alto * 0.72], [r, alto * 0.82], [r * 0.95, alto * 0.93], [r * 0.84, alto], [r * 0.72, alto * 0.97], [r * 0.5, alto * 0.84], [0, alto * 0.8]]
  const g = perfil(pts, hojas * 6), p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = Math.hypot(x, z); if (d < r * 0.4) continue
    const gajo = Math.abs(Math.sin(Math.atan2(z, x) * hojas / 2)), w = Math.min(1, (d / r - 0.4) / 0.5) * (y > alto * 0.965 ? 0.4 : 1)
    const k = 1 + w * (0.1 * Math.sqrt(gajo) - 0.07); p.setXYZ(i, x * k, y - w * alto * 0.12 * (1 - gajo), z * k)
  }
  g.computeVertexNormals(); return porMetro(g, r * 6.28, r + alto)
}
/** Fuste con acanaladuras entre dos platos. */
function fuste(r: number, alto: number, gajos: number) {
  const g = perfil([[r * 1.18, 0], [r * 1.2, alto * 0.1], [r * 0.86, alto * 0.18], [r * 0.8, alto * 0.42], [r * 1.02, alto * 0.5], [r * 1.02, alto * 0.57], [r * 0.84, alto * 0.64], [r * 1.0, alto * 0.86], [r * 1.22, alto]], gajos * 4), p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = 0.95 + 0.09 * Math.abs(Math.sin(Math.atan2(z, x) * gajos / 2)); p.setX(i, x * k); p.setZ(i, z * k) }
  g.computeVertexNormals(); return porMetro(g, r * 6.28, alto)
}
/** Rana sentada, con el hocico hacia +X. */
function rana() {
  const bola = (rx: number, ry: number, rz: number, x: number, y: number, z: number, giro = 0) => new THREE.SphereGeometry(1, 14, 10).scale(rx, ry, rz).rotateZ(giro).translate(x, y, z)
  const partes = [bola(0.36, 0.25, 0.27, 0, 0.34, 0, 0.75), bola(0.24, 0.15, 0.22, 0.24, 0.62, 0, 0.35), new THREE.CylinderGeometry(0.42, 0.46, 0.16, 12).translate(0, 0.02, 0)]
  for (const l of [-1, 1]) partes.push(bola(0.07, 0.07, 0.06, 0.17, 0.76, l * 0.13), bola(0.24, 0.15, 0.12, -0.1, 0.22, l * 0.27, 0.3), bola(0.17, 0.05, 0.09, 0.14, 0.12, l * 0.3), bola(0.06, 0.2, 0.06, 0.26, 0.28, l * 0.17, 0.2))
  return mergeGeometries(partes)!
}
/** Banca de herrería, mirando hacia +Z. */
function banca() {
  const caja = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), ps: THREE.BufferGeometry[] = []
  for (let k = 0; k < 4; k++) ps.push(caja(1.6, 0.03, 0.09, 0, 0.45, -0.18 + k * 0.12))
  for (let k = 0; k < 4; k++) ps.push(caja(1.6, 0.07, 0.025, 0, 0.56 + k * 0.105, -0.25 - k * 0.028, -0.25))
  for (const l of [-0.78, 0.78]) ps.push(caja(0.05, 0.45, 0.05, l, 0.225, 0.18), caja(0.05, 0.92, 0.05, l, 0.46, -0.28, -0.12), caja(0.05, 0.04, 0.48, l, 0.66, -0.04), caja(0.05, 0.24, 0.04, l, 0.55, 0.18))
  return mergeGeometries(ps)!
}

/** Fuente de la Plaza Zaragoza, a partir de una fotografía: tres platos, remate en piña, ranas y pileta redonda. */
export function fuente(m: Mats) {
  const g = new THREE.Group(); g.name = 'Fuente de la Plaza Zaragoza (aproximada)'
  const NIVEL = 0.52
  // explanada y pileta
  poner(g, new THREE.CylinderGeometry(9, 9.1, 0.5, 48), m.piso, 0, -0.11)
  const muro = perfil([[5.55, 0.1], [5.55, 0.68], [5.66, 0.72], [5.76, 0.8], [5.76, 0.93], [5.68, 0.99], [5.2, 0.99], [5.1, 0.93], [5.1, 0.2]], 288), p = muro.attributes.position
  for (let i = 0; i < p.count; i++) { // cenefa de hojas bajo el labio
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (Math.hypot(x, z) < 5.6 || y > 0.95) continue
    const k = 1 + 0.009 * Math.abs(Math.sin(Math.atan2(z, x) * 36)); p.setX(i, x * k); p.setZ(i, z * k)
  }
  muro.computeVertexNormals(); poner(g, porMetro(muro, 35, 2.4), m.canteraRosa)
  poner(g, new THREE.CircleGeometry(5.12, 64).rotateX(-Math.PI / 2), m.agua, 0, NIVEL)
  // cuerpo: basamento, tres platos con sus fustes y la piña
  poner(g, new THREE.CylinderGeometry(0.98, 1.02, 0.28, 8), m.canteraVieja, 0, NIVEL + 0.02, 0, Math.PI / 8)
  poner(g, fuste(0.6, 1.0, 8), m.canteraVieja, 0, NIVEL + 0.12)
  poner(g, plato(1.42, 0.86, 26, 0.55), m.canteraVieja, 0, 1.62)
  poner(g, fuste(0.42, 0.82, 10), m.canteraVieja, 0, 2.32)
  poner(g, plato(0.88, 0.56, 20, 0.42), m.canteraVieja, 0, 3.12)
  poner(g, fuste(0.27, 0.6, 8), m.canteraVieja, 0, 3.58)
  poner(g, plato(0.54, 0.38, 16, 0.27), m.canteraVieja, 0, 4.16)
  poner(g, perfil([[0.26, 0], [0.3, 0.1], [0.21, 0.24], [0.25, 0.34], [0.24, 0.46], [0.16, 0.6], [0.2, 0.68], [0.17, 0.82], [0.07, 0.96], [0, 1.0]], 18), m.canteraVieja, 0, 4.44)
  // agua que cae de cada plato y chorros de las ranas hacia el centro
  const cortina = (r0: number, y0: number, r1: number, y1: number) => {
    const pts: [number, number][] = Array.from({ length: 9 }, (_, k) => { const t = k / 8; return [r0 + (r1 - r0) * Math.sqrt(t), y0 + (y1 - y0) * t] })
    const o = poner(g, perfil(pts, 48), m.caida); o.castShadow = false; o.renderOrder = 3
  }
  cortina(0.2, 5.3, 0.47, 4.52); cortina(0.55, 4.46, 0.72, 3.64); cortina(0.9, 3.58, 1.16, 2.44); cortina(1.45, 2.34, 1.66, NIVEL)
  const ranas: THREE.BufferGeometry[] = [], chorros: THREE.BufferGeometry[] = []
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.2, c = Math.cos(a), s = Math.sin(a)
    ranas.push(rana().scale(1.12, 1.12, 1.12).rotateY(Math.PI - a).translate(c * 4.1, NIVEL - 0.02, s * 4.1))
    const curva = new THREE.QuadraticBezierCurve3(new THREE.Vector3(c * 3.62, NIVEL + 0.74, s * 3.62), new THREE.Vector3(c * 2.7, NIVEL + 1.5, s * 2.7), new THREE.Vector3(c * 1.75, NIVEL, s * 1.75))
    chorros.push(new THREE.TubeGeometry(curva, 14, 0.022, 5))
  }
  poner(g, mergeGeometries(ranas)!, m.canteraVieja)
  const ch = poner(g, mergeGeometries(chorros)!, m.chorro); ch.castShadow = false
  // bancas alrededor, entre los andadores
  const bancas: THREE.BufferGeometry[] = []
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + Math.PI / 8; bancas.push(banca().rotateY(-Math.PI / 2 - a).translate(Math.cos(a) * 8.1, 0.14, Math.sin(a) * 8.1)) }
  poner(g, mergeGeometries(bancas)!, m.herreria)
  return g
}

export function templo(m: Mats) {
  const g = new THREE.Group(); g.name = 'Parroquia San Mateo (aproximado)'
  poner(g, new THREE.BoxGeometry(14, 12, 38), m.estuco, 0, 6, 0)
  poner(g, new THREE.BoxGeometry(14.6, 0.5, 38.6), m.cantera, 0, 12.1, 0)
  const boveda = poner(g, new THREE.CylinderGeometry(6.6, 6.6, 37.6, 24, 1, false, -Math.PI / 2, Math.PI), m.estuco, 0, 12.2, 0)
  boveda.rotation.set(-Math.PI / 2, 0, 0); boveda.scale.set(1, 1, 0.42)
  for (const l of [-1, 1]) for (let k = 0; k < 5; k++) {
    const z = -15 + k * 7
    poner(g, new THREE.BoxGeometry(1.3, 10.5, 1.4), m.cantera, l * 7.5, 5.25, z)
    if (k < 4) { poner(g, arco(1.6, 4, 0.3), m.vitral, l * 7.05 - 0.15 * l, 5.6, z + 3.5, (l * Math.PI) / 2); poner(g, arco(2.1, 4.6, 0.16), m.cantera, l * 6.98, 5.3, z + 3.5, (l * Math.PI) / 2) }
  }
  // portada
  poner(g, new THREE.BoxGeometry(15.4, 14.6, 1.4), m.cantera, 0, 7.3, 19.4)
  const f = new THREE.Shape(); f.moveTo(-7.7, 0); f.lineTo(7.7, 0); f.lineTo(5, 1.2); f.quadraticCurveTo(3.4, 1.6, 2.8, 3); f.lineTo(-2.8, 3); f.quadraticCurveTo(-3.4, 1.6, -5, 1.2); f.lineTo(-7.7, 0)
  poner(g, new THREE.ExtrudeGeometry(f, { depth: 1.4, bevelEnabled: false }), m.cantera, 0, 14.6, 18.7)
  poner(g, arco(4.2, 6.4, 0.5), m.cantera, 1.2, 0, 20.0); poner(g, arco(3, 5.4, 0.56), m.madera, 1.2, 0, 20.0)
  for (const x of [-1.6, 4]) { poner(g, new THREE.CylinderGeometry(0.36, 0.42, 6.6, 12), m.cantera, x, 3.3, 20.6); poner(g, new THREE.BoxGeometry(1, 0.4, 1), m.cantera, x, 6.8, 20.5) }
  poner(g, new THREE.BoxGeometry(7, 0.5, 1.2), m.cantera, 1.2, 7.2, 20.5)
  const roseton = poner(g, new THREE.CylinderGeometry(1.5, 1.5, 0.3, 24), m.vitral, 1.2, 10.4, 20.1); roseton.rotation.x = Math.PI / 2
  poner(g, new THREE.TorusGeometry(1.6, 0.24, 8, 28), m.cantera, 1.2, 10.4, 20.2)
  // torre
  const T = -5.2, Z = 17.6
  poner(g, new THREE.BoxGeometry(5.6, 18, 5.6), m.cantera, T, 9, Z); poner(g, new THREE.BoxGeometry(6.2, 0.5, 6.2), m.cantera, T, 18.2, Z)
  const cuerpo = (y: number, w: number, h: number) => {
    for (const a of [-1, 1]) for (const b of [-1, 1]) poner(g, new THREE.BoxGeometry(w * 0.28, h, w * 0.28), m.cantera, T + a * w * 0.36, y + h / 2, Z + b * w * 0.36)
    poner(g, new THREE.BoxGeometry(w * 0.62, h, w * 0.62), m.sombra, T, y + h / 2, Z); poner(g, new THREE.BoxGeometry(w * 1.1, 0.45, w * 1.1), m.cantera, T, y + h + 0.2, Z)
    for (let k = 0; k < 4; k++) { const r = (k * Math.PI) / 2; poner(g, new THREE.CylinderGeometry(0.2, 0.55, 0.9, 12), m.bronce, T + Math.sin(r) * w * 0.38, y + h * 0.55, Z + Math.cos(r) * w * 0.38) }
  }
  cuerpo(18.4, 5, 4.6); cuerpo(23.4, 4, 3.8)
  poner(g, perfil([[2.05, 0], [2, 0.6], [1.55, 1.6], [0.8, 2.3], [0.35, 2.6], [0.3, 3.3], [0, 3.6]], 16), m.azulejo, T, 27.7, Z)
  const cruz = (x: number, y: number, z: number, s: number) => { poner(g, new THREE.BoxGeometry(0.14 * s, 1.8 * s, 0.14 * s), m.hierro, x, y + 0.9 * s, z); poner(g, new THREE.BoxGeometry(1 * s, 0.14 * s, 0.14 * s), m.hierro, x, y + 1.25 * s, z) }
  cruz(T, 31.2, Z, 1); cruz(0, 17.6, 19.4, 1)
  // cúpula
  poner(g, new THREE.CylinderGeometry(4.7, 4.9, 3.4, 8), m.estuco, 0, 14.6, -9.5, Math.PI / 8)
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; poner(g, arco(1.1, 2.2, 0.2), m.vitral, Math.sin(a) * 4.42, 13.6, -9.5 + Math.cos(a) * 4.42, a) }
  poner(g, new THREE.CylinderGeometry(5.1, 5.1, 0.35, 8), m.cantera, 0, 16.4, -9.5, Math.PI / 8)
  poner(g, perfil([[4.7, 0], [4.55, 1.2], [3.9, 2.6], [2.7, 3.8], [1.2, 4.6], [0.9, 4.7]], 24), m.azulejo, 0, 16.5, -9.5)
  poner(g, new THREE.CylinderGeometry(0.85, 0.95, 1.7, 8), m.cantera, 0, 22, -9.5); poner(g, perfil([[1.1, 0], [0.7, 0.7], [0, 1.1]], 12), m.azulejo, 0, 22.8, -9.5); cruz(0, 23.8, -9.5, 0.8)
  return g
}
