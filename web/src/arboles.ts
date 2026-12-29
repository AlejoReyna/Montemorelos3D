import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { bin, lowPower, mulberry, parchar, tint, type AlturaEn } from './comun'
import { Mosaico, type Punto } from './instancias'

/** Copa irregular: esferas deformadas con normales redondeadas y color más oscuro abajo y adentro. */
function copa(bolas: [number, number, number, number][], detalle: number, seed: number, aplastar = 0.85) {
  const r = mulberry(seed), partes = bolas.map(([x, y, z, radio]) => {
    const g = mergeVertices(new THREE.IcosahedronGeometry(1, detalle).deleteAttribute('normal').deleteAttribute('uv'))
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) { const k = radio * (0.84 + r() * 0.32); p.setXYZ(i, p.getX(i) * k + x, p.getY(i) * k * aplastar + y, p.getZ(i) * k + z) }
    return g
  })
  const g = mergeGeometries(partes)!, p = g.attributes.position
  g.computeVertexNormals()
  const cy = bolas.reduce((s, b) => s + b[1], 0) / bolas.length, n = g.attributes.normal, c = new Float32Array(p.count * 3), v = new THREE.Vector3()
  g.computeBoundingBox(); const { min, max } = g.boundingBox!
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), (p.getY(i) - cy) * 1.2, p.getZ(i)).normalize()
    n.setXYZ(i, n.getX(i) * 0.45 + v.x * 0.55, n.getY(i) * 0.45 + v.y * 0.55 + 0.12, n.getZ(i) * 0.45 + v.z * 0.55)
    const h = (p.getY(i) - min.y) / (max.y - min.y); c.fill(0.42 + 0.68 * h, i * 3, i * 3 + 3)
  }
  g.normalizeNormals(); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aHoja', new THREE.BufferAttribute(new Float32Array(p.count).fill(1), 1))
  return g.toNonIndexed()
}
const madera = (h: number, r: number, lados = 5) => {
  const g = tint(new THREE.CylinderGeometry(r * 0.62, r, h, lados).translate(0, h / 2, 0), 0x7a6350)
  g.setAttribute('aHoja', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1)); return g
}
function naranjas(n: number, radio: number, y: number) {
  const r = mulberry(5), gs: THREE.BufferGeometry[] = []
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, h = r() * 1.5 - 0.7, k = Math.sqrt(Math.max(0, 1 - h * h * 0.8)) * radio * 1.02
    const g = tint(new THREE.IcosahedronGeometry(0.13, 0).translate(Math.cos(a) * k, y + h * radio * 0.8, Math.sin(a) * k), 0xff7a00)
    g.setAttribute('aHoja', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1)); gs.push(g)
  }
  return mergeGeometries(gs)!
}

export async function crearArboles(alturaEn: AlturaEn, banqueta: { x: number; z: number }[], despejado: (x: number, z: number) => boolean) {
  const ab = await bin('arboles.bin'), [nb, nh] = new Uint32Array(ab, 0, 2), xy = new Int16Array(ab, 8, (nb + nh) * 2)
  const mat = parchar(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), {
    clave: 'arbol',
    vPars: 'attribute float aHoja; varying float vHoja;',
    // el color de la instancia solo tiñe el follaje; tronco y fruta conservan el suyo
    vMain: `vHoja = aHoja;
      #ifdef USE_INSTANCING_COLOR
        if (aHoja < 0.5) vColor.rgb = color.rgb;
      #endif
      if (aHoja > 0.5) { float s = sin(uTiempo * 1.1 + vMundo.x * 0.11 + vMundo.z * 0.07) * 0.045 * max(0.0, transformed.y - 1.5); transformed.x += s; }`,
    fPars: /* glsl */`varying float vHoja;
      float ruido3(vec3 p) {
        vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0.0, 1.0);
        return mix(mix(mix(hash1(i), hash1(i + e.yxx), f.x), mix(hash1(i + e.xyx), hash1(i + e.yyx), f.x), f.y),
                   mix(mix(hash1(i + e.xxy), hash1(i + e.yxy), f.x), mix(hash1(i + e.xyy), hash1(i + e.yyy), f.x), f.y), f.z);
      }`,
    color: /* glsl */`float cercaHoja = vHoja > 0.5 ? exp(-vFogDepth / 240.0) : 0.0;
    // desde el aire, las copas pegadas a la cámara se deshacen para no tapar lo que se mira
    if (uAire > 0.5 && hash1(vec3(gl_FragCoord.xy, 1.0)) > smoothstep(14.0, 34.0, vFogDepth)) discard;
    if (cercaHoja > 0.03) {
      // racimos de hojas; el borde de la copa se recorta para que no se vea la esfera
      float m = ruido3(vMundo * 1.9) * 0.55 + ruido3(vMundo * 8.5) * 0.45;
      diffuseColor.rgb *= mix(1.0, 0.5 + 1.0 * smoothstep(0.28, 0.74, m), cercaHoja);
      float canto = abs(dot(normalize(vNormal), normalize(vViewPosition)));
      if (canto < 0.62 * ruido3(vMundo * 7.5 + 9.0) * smoothstep(0.35, 0.75, cercaHoja)) discard;
    }`,
    normal: lowPower ? '' : /* glsl */`if (cercaHoja > 0.08) {
      vec3 q = vMundo * 3.4;
      normal = normalize(normal + (vec3(ruido3(q), ruido3(q + 17.0), ruido3(q + 41.0)) - 0.5) * 1.7 * cercaHoja);
    }`,
  })
  // uTiempo también se usa en el vértice
  const previo = mat.onBeforeCompile
  mat.onBeforeCompile = (sh, r) => { previo.call(mat, sh, r); sh.vertexShader = sh.vertexShader.replace('varying vec3 vMundo;', 'varying vec3 vMundo; uniform float uTiempo;') }

  const j = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs)!
  // el primer nivel solo se ve de cerca: copa más tupida y tronco redondo
  const bosque = [
    j([copa([[0, 5.0, 0, 2.2], [1.6, 4.2, 0.6, 1.5], [-1.4, 4.4, 0.9, 1.6], [0.2, 4.1, -1.7, 1.5], [-0.5, 6.1, -0.3, 1.4], [0.9, 5.7, -0.9, 1.2], [-0.4, 3.9, 1.7, 1.2]], 4, 1), madera(3.8, 0.24, 9)]),
    j([copa([[0, 5.0, 0, 2.3], [1.5, 4.2, 0.6, 1.6], [-1.3, 4.4, 0.9, 1.7], [0.2, 4.1, -1.6, 1.6], [-0.5, 6.1, -0.3, 1.5]], 1, 1), madera(3.6, 0.3)]),
    j([copa([[0, 4.9, 0, 2.7], [0.6, 4.2, -0.6, 2.2]], 1, 2), madera(3.2, 0.3, 4)]),
    copa([[0, 4.7, 0, 2.9]], 0, 3, 1.0),
  ]
  const naranjo = [
    j([copa([[0, 2.2, 0, 1.55], [0.75, 1.9, 0.4, 1.1], [-0.65, 1.9, -0.5, 1.15], [0, 2.8, -0.1, 1.05], [-0.2, 1.7, 0.8, 0.95]], 3, 4, 0.92), madera(1.2, 0.14, 8), naranjas(34, 1.75, 2.1)]),
    j([copa([[0, 2.2, 0, 1.6], [0.7, 1.9, 0.4, 1.15], [-0.6, 1.9, -0.5, 1.2], [0, 2.8, -0.1, 1.1]], 1, 4, 0.92), madera(1.2, 0.16), naranjas(22, 1.75, 2.1)]),
    copa([[0, 2.1, 0, 1.9]], 1, 5, 0.9), copa([[0, 2.0, 0, 2.0]], 0, 6, 0.9),
  ]
  const calle = [
    j([copa([[0, 4.7, 0, 1.8], [1.15, 4.2, 0.4, 1.2], [-1, 4.3, 0.7, 1.25], [0.1, 4.2, -1.15, 1.2], [0.4, 5.5, 0.3, 1.1]], 4, 7, 0.95), madera(3.6, 0.17, 9)]),
    j([copa([[0, 4.7, 0, 1.9], [1.1, 4.2, 0.4, 1.3], [-0.9, 4.3, 0.7, 1.35], [0.1, 4.2, -1.1, 1.3]], 1, 7, 0.95), madera(3.6, 0.2)]),
    j([copa([[0, 4.5, 0, 2.3]], 1, 8, 0.95), madera(3.0, 0.2, 4)]), copa([[0, 4.4, 0, 2.3]], 0, 9, 0.95),
  ]
  const alcance = lowPower ? [0, 120, 700, 3200] : [60, 360, 1500, 8000]
  const niveles = (gs: THREE.BufferGeometry[]) => gs.map((geo, i) => ({ geo, hasta: alcance[i], sombra: !lowPower && i < 3 }))

  const rand = mulberry(11), tono = (hs: number[]) => new THREE.Color(hs[Math.floor(rand() * hs.length)]).multiplyScalar(0.85 + rand() * 0.3)
  const punto = (x: number, z: number, y: number, a: number, b: number, hs: number[]): Punto => {
    const s = a + rand() * (b - a); return { x, y: y + alturaEn(x, z), z, giro: rand() * 6.283, sx: s, sy: s * (0.88 + rand() * 0.3), sz: s, color: tono(hs) }
  }
  const pb: Punto[] = [], ph: Punto[] = []
  for (let t = 0; t < nb; t++) if (!despejado(xy[t * 2] / 4, xy[t * 2 + 1] / 4)) pb.push(punto(xy[t * 2] / 4, xy[t * 2 + 1] / 4, -0.2, 0.7, 1.45, [0x5f7d3a, 0x4f6e33, 0x6f8642, 0x7c8a4a, 0x55743f]))
  for (let t = nb; t < nb + nh; t++) ph.push(punto(xy[t * 2] / 4, xy[t * 2 + 1] / 4, -0.15, 0.9, 1.15, [0x3f7030, 0x4a7a34, 0x397036]))
  const pc = banqueta.map(p => punto(p.x, p.z, 0.1, 0.72, 1.2, [0x5f8a3c, 0x4e7a34, 0x7a9446, 0x5a8040, 0x6b8f3e, 0x56783a, 0x6f8a48, 0x4a7238, 0x648c44, 0x9a7fc0]))
  const mosaicos = [new Mosaico(pb, niveles(bosque), mat), new Mosaico(ph, niveles(naranjo), mat), new Mosaico(pc, niveles(calle), mat)]
  const grupo = new THREE.Group(); mosaicos.forEach(m => grupo.add(m.grupo))
  return { grupo, mosaicos }
}
