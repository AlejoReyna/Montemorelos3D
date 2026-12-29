import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { azar, bin, lowPower, parchar, texUrl, textura, tint, type AlturaEn, type Meta } from './comun'
import { texturasFachada } from './fachadas'
import { Mosaico, type Punto, type Rejilla } from './instancias'

export type Datos = {
  n: number; conteo: Uint16Array; alto: Uint16Array; est: Uint8Array; fuente: Uint8Array; xy: Int16Array; inicio: Uint32Array; uso: Uint8Array
  centros: Float32Array; bases: Float32Array; cajas: Float32Array
}

export async function leerEdificios(meta: Meta, alturaEn: AlturaEn): Promise<Datos> {
  const [eb, ub] = await Promise.all([bin('edificios.bin'), bin('usos.bin')])
  const n = new Uint32Array(eb, 0, 1)[0]
  const conteo = new Uint16Array(eb, 4, n), alto = new Uint16Array(eb, 4 + 2 * n, n)
  const est = new Uint8Array(eb, 4 + 4 * n, n), fuente = new Uint8Array(eb, 4 + 5 * n, n)
  let off = 4 + 6 * n
  if ((2 * n) % 4) off += 4 - ((2 * n) % 4)
  const xy = new Int16Array(eb, off, meta.edificios.vertices * 2)
  const inicio = new Uint32Array(n), centros = new Float32Array(n * 2), bases = new Float32Array(n), cajas = new Float32Array(n * 4)
  let c = 0
  for (let b = 0; b < n; b++) {
    inicio[b] = c
    let cx = 0, cz = 0, piso = Infinity, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
    for (let k = 0; k < conteo[b]; k++, c++) {
      const x = xy[c * 2] / 4, z = xy[c * 2 + 1] / 4
      cx += x; cz += z; piso = Math.min(piso, alturaEn(x, z))
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z)
    }
    centros[b * 2] = cx / conteo[b]; centros[b * 2 + 1] = cz / conteo[b]; bases[b] = piso
    cajas.set([x0, z0, x1, z1], b * 4)
  }
  return { n, conteo, alto, est, fuente, xy, inicio, centros, bases, cajas, uso: new Uint8Array(ub) }
}

/** Dice si un punto cae dentro de una huella, o a menos de `margen` metros de su muro. */
export function dentroDeEdificio(d: Datos, x: number, z: number, margen = 0) {
  for (let b = 0; b < d.n; b++) {
    const c = b * 4
    if (x < d.cajas[c] - margen || z < d.cajas[c + 1] - margen || x > d.cajas[c + 2] + margen || z > d.cajas[c + 3] + margen) continue
    const i0 = d.inicio[b], n = d.conteo[b]
    let dentro = false
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = d.xy[(i0 + i) * 2] / 4, az = d.xy[(i0 + i) * 2 + 1] / 4, bx = d.xy[(i0 + j) * 2] / 4, bz = d.xy[(i0 + j) * 2 + 1] / 4
      if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) dentro = !dentro
      const ex = bx - ax, ez = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)))
      if (margen && Math.hypot(x - ax - ex * t, z - az - ez * t) < margen) return true
    }
    if (dentro) return true
  }
  return false
}

// Tipos de muro que entiende el sombreador
const MURO = { liso: 0, casa: 1, lado: 2, comercio: 3, edificio: 4, nave: 5, naveFrente: 6, tienda: 7, tiendaLado: 8, escuela: 9, escuelaLado: 10, salud: 11, templo: 12, gobierno: 13 }
// Códigos de usos.bin (pipeline/make_usos.py)
const USO = { tienda: 1, escuela: 2, salud: 3, templo: 4, temploSinCruz: 5, gobierno: 6 }
const PINTURA: Record<number, string[]> = {
  [USO.tienda]: ['#f1efe9', '#e9e4d8', '#f6f5f1'], [USO.escuela]: ['#f3ead2', '#ece6d6', '#f5f1e6', '#e6dcc0'], [USO.salud]: ['#f6f7f6', '#eaf0f0', '#f2efe6'],
  [USO.templo]: ['#f2e6cc', '#f7f2e6', '#e6cfa2', '#e2d2b4'], [USO.temploSinCruz]: ['#f4efe2', '#ece4d2', '#f7f5ee'], [USO.gobierno]: ['#ead9b8', '#e6cdb0', '#f0e8d8'],
}
const TECHO = { concreto: 0, rojo: 1, blanco: 2, lamina: 3, teja: 4 }

// Pinturas de fachada (estilo, no dato). La primera mitad es la más común.
const CASA = ['#f3ead8', '#f7f3ea', '#ecdcc0', '#e9cfa0', '#e2b77c', '#f0e2b8', '#dfa98a', '#c97f5e', '#cfdcd0', '#b9cfd6', '#e7c1b4', '#d9d6cc', '#efe9dc', '#e8d9c4',
  '#f5f0e4', '#d8a24a', '#7fa8a0', '#b5564a', '#e6dfd2', '#c9b08c']
const EDIF = ['#ece7dc', '#d9d5cb', '#e2d3b8', '#cfd3d3', '#d8b48f', '#f2efe8']
const NAVE = ['#d5d9da', '#e6e5df', '#b9c3c8', '#c8cdc9', '#a9bccb']
const TECHOS: [number, number, string[]][] = [ // tipo, peso acumulado, tonos
  [TECHO.concreto, 0.36, ['#b9b3a7', '#a8a297', '#c9c3b6', '#9d978d']],
  [TECHO.blanco, 0.62, ['#eceae2', '#dfddd6', '#f3f2ec']],
  [TECHO.rojo, 0.89, ['#b4573c', '#a64a33', '#c26a49', '#96442f']],
  [TECHO.lamina, 0.965, ['#c3c9cc', '#a6b2b8', '#b7a99a']],
  [TECHO.teja, 1, ['#d98a5c', '#cf7a4e']],
]

const VANO = 3.2, PISO = 3.0, LADO = 600

export async function crearEdificios(d: Datos, calles: Rejilla, comercios: Rejilla, ocultos: Set<number>) {
  const grupo = new THREE.Group(), techos = new THREE.Group()
  const hex = (l: string[]) => l.map(h => new THREE.Color(h))
  const pal = { casa: hex(CASA), edif: hex(EDIF), nave: hex(NAVE), uso: Object.fromEntries(Object.entries(PINTURA).map(([k, l]) => [k, hex(l)])) as Record<number, THREE.Color[]>, techo: TECHOS.map(t => hex(t[2])) }

  // 1. Repartir por cuadros para descartar lo que no se ve
  const cuadros = new Map<string, number[]>()
  for (let b = 0; b < d.n; b++) {
    if (ocultos.has(b)) continue
    const k = `${Math.floor(d.centros[b * 2] / LADO)},${Math.floor(d.centros[b * 2 + 1] / LADO)}`
    const c = cuadros.get(k); if (c) c.push(b); else cuadros.set(k, [b])
  }

  const celdas = texturasFachada(lowPower ? 128 : 256)
  const [estuco, teja] = await Promise.all([
    textura(texUrl('plaster_color.webp'), { srgb: false }), textura(texUrl('terracotta_color.webp')),
  ])

  const matMuro = parchar(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: lowPower ? THREE.DoubleSide : THREE.FrontSide, shadowSide: THREE.DoubleSide }), {
    clave: 'muro',
    uniforms: {
      uCelC: { value: celdas.color }, uCelD: { value: celdas.datos }, uEstuco: { value: estuco },
      uAcentos: { value: hex(['#1f5c8c', '#b3402e', '#2f7a52', '#d98a1f', '#6b4a35', '#e9e6de', '#3a3f45', '#c9a24a']) },
    },
    vPars: 'attribute vec4 aF; attribute vec3 aG; varying vec4 vF; varying vec3 vG;',
    vMain: 'vF = aF; vG = aG;',
    fPars: /* glsl */`
      uniform highp sampler2DArray uCelC, uCelD; uniform sampler2D uEstuco; uniform vec3 uAcentos[8];
      varying vec4 vF; varying vec3 vG;
      vec4 datoCelda;
      float celdaDe(vec2 c, float s, float tipo, float nb, float np) {
        nb = floor(nb + 0.5); np = floor(np + 0.5); // al interpolarse pierden exactitud y la comparación de pisos salía moteada
        float r = hash1(vec3(c + 0.5, s * 91.7 + 1.0)), estilo = 1.0 + floor(fract(s * 7.31) * 2.99);
        if (tipo < 0.5) return 0.0;
        if (tipo > 6.5) {
          bool acceso = c.x == floor(nb * 0.5);
          if (tipo < 8.5) return c.y == 0.0 && tipo < 7.5 && (acceso || r < 0.18) ? 17.0 : (c.y == np - 1.0 ? 16.0 : 0.0);
          if (tipo < 10.5) return c.y == 0.0 && acceso && tipo < 9.5 ? 7.0 : (r < 0.88 ? 18.0 : 0.0);
          if (tipo < 11.5) return c.y == 0.0 && acceso ? 15.0 : (r < 0.85 ? 21.0 : 0.0);
          if (tipo < 12.5) return c.y > 0.5 ? 0.0 : (acceso ? 20.0 : (mod(c.x, 2.0) < 0.5 ? 19.0 : 0.0));
          return c.y < 0.5 && nb > 2.5 ? 22.0 : (r < 0.9 ? 23.0 : 0.0);
        }
        if (tipo < 1.5 || (tipo < 3.5 && tipo > 2.5)) {
          bool comercio = tipo > 2.5;
          if (c.y > 0.5) return r < 0.8 ? estilo : (r < 0.88 ? 4.0 : 0.0);
          if (comercio) return r < 0.62 ? 9.0 : 8.0;
          float puerta = floor(fract(s * 3.17) * nb);
          if (c.x == puerta) return fract(s * 5.7) < 0.45 ? 5.0 : 6.0;
          if (nb > 2.5 && c.x == mod(puerta + 1.0, nb) && fract(s * 11.3) < 0.5) return 7.0;
          return r < 0.78 ? estilo : 0.0;
        }
        if (tipo < 2.5) return r < 0.16 ? 1.0 : (r < 0.27 ? 4.0 : 0.0);
        if (tipo < 4.5) return c.y < 0.5 ? (r < 0.55 ? 15.0 : 11.0) : (fract(s * 7.31) < 0.42 ? 10.0 : 11.0);
        if (tipo > 5.5 && c.y < 0.5) return r < 0.34 ? 13.0 : 12.0;
        return c.y == np - 1.0 && c.y > 0.5 && r < 0.6 ? 14.0 : 12.0;
      }`,
    color: /* glsl */`{
      float y = vF.y * ${PISO.toFixed(1)}, tipo = floor(vF.w + 0.5);
      bool nave = tipo > 4.5 && tipo < 6.5;
      vec3 muro = diffuseColor.rgb;
      vec2 c = floor(vF.xy), f = vF.xy - c;
      vec2 dx = dFdx(vF.xy), dy = dFdy(vF.xy);
      bool dentro = vF.x >= 0.0 && vF.x < vG.x && vF.y >= 0.0 && vF.y < vG.y;
      float capa = dentro ? celdaDe(c, vF.z, tipo, vG.x, vG.y) : (nave ? 12.0 : 0.0);
      vec4 t = textureGrad(uCelC, vec3(dentro ? f : vec2(f.x, 0.98), capa), dx, dy);
      datoCelda = textureGrad(uCelD, vec3(dentro ? f : vec2(f.x, 0.98), capa), dx, dy);

      // estuco, escurrimientos y zoclo
      vec2 q = vec2(vF.x * ${VANO.toFixed(1)}, vMundo.y);
      float grano = texture2D(uEstuco, q / 2.7).g / 0.72;
      float mancha = texture2D(uRuido, vec2(q.x / 5.0 + vF.z * 7.0, vMundo.y / 23.0)).g;
      float nube = texture2D(uRuido, q / 31.0 + vF.z).r;
      if (!nave) {
        muro *= mix(1.0, grano, 0.55) * (0.9 + 0.2 * nube);
        muro *= 1.0 - 0.2 * smoothstep(0.55, 0.85, mancha) * smoothstep(vG.z - 2.4, vG.z, y);
        if (fract(vF.z * 13.7) > 0.62 && y < 0.85) muro *= vec3(0.62, 0.58, 0.56);
      }
      vec3 acento = uAcentos[int(fract(vF.z * 17.9) * 7.99)];
      vec3 col = t.rgb * mix(vec3(1.0), muro, t.a);
      col = mix(col, t.rgb * acento, datoCelda.b);
      // oscurecimiento hacia el suelo y bajo el pretil
      col *= mix(0.66, 1.0, smoothstep(-0.3, 2.6, y));
      diffuseColor.rgb = col;
    }`,
    rugosidad: 'roughnessFactor = mix(0.12, 1.0, datoCelda.g);',
    emisivo: /* glsl */`{
      float r = hash1(vec3(floor(vF.xy) + 3.5, vF.z * 53.0 + 9.0));
      vec3 luz = mix(vec3(1.0, 0.62, 0.27), vec3(1.0, 0.82, 0.58), fract(r * 37.0));
      float prendida = step(r, floor(vF.w + 0.5) == 3.0 && vF.y < 1.0 ? 0.75 : 0.4);
      totalEmissiveRadiance += luz * datoCelda.r * prendida * uNoche * (0.75 + 0.6 * fract(r * 91.0));
      float y = max(0.0, vF.y * 3.0);
      float tw = floor(vF.w + 0.5); if (tw > 0.5 && tw != 2.0 && tw != 5.0 && tw != 8.0 && tw != 10.0) totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.58, 0.28) * exp(-y / 3.2) * uNoche * 0.34;
    }`,
  })

  const matTecho = parchar(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide }), {
    clave: 'techo',
    uniforms: { uTeja: { value: teja } },
    vPars: 'attribute vec4 aF; varying vec4 vF;', vMain: 'vF = aF;',
    fPars: 'uniform sampler2D uTeja; varying vec4 vF;',
    color: /* glsl */`{
      float tipo = floor(vF.w + 0.5); vec2 p = vF.xy;
      vec4 n1 = texture2D(uRuido, p / 19.0 + vF.z * 9.0), n2 = texture2D(uRuido, p / 4.1 + vF.z * 5.0);
      vec3 col = diffuseColor.rgb;
      if (tipo < 2.5) {
        float mugre = smoothstep(0.45, 0.8, n1.g * 0.7 + n2.r * 0.3);
        col *= 0.93 + 0.14 * n2.b + 0.1 * (n1.r - 0.5);
        col = mix(col, col * (tipo > 1.5 ? vec3(0.76, 0.74, 0.7) : vec3(0.66, 0.64, 0.62)), mugre * (tipo > 0.5 ? 0.5 : 0.75));
        // el impermeabilizante gastado deja ver el concreto
        if (tipo > 0.5) col = mix(col, vec3(0.5, 0.47, 0.42), smoothstep(0.72, 0.86, n1.b * 0.35 + n2.g * 0.65) * 0.55);
        float junta = abs(fract(p.y / 1.1) - 0.5), an = fwidth(p.y / 1.1);
        col *= 1.0 - 0.09 * (1.0 - smoothstep(0.02, 0.02 + an * 1.5, junta)) * step(0.5, tipo) * (1.0 - smoothstep(0.1, 0.5, an));
      } else if (tipo < 3.5) {
        float an = fwidth(p.y / 0.32), costilla = sin(p.y / 0.32 * 6.2832) * (1.0 - smoothstep(0.2, 0.6, an));
        col *= 1.0 + 0.2 * costilla + 0.12 * (n1.r - 0.5);
        float hoja = abs(fract(p.x / 6.0) - 0.5); col *= 1.0 - 0.16 * (1.0 - smoothstep(0.004, 0.02, hoja)) * (1.0 - smoothstep(0.05, 0.3, fwidth(p.x / 6.0)));
        col = mix(col, vec3(0.36, 0.17, 0.08), smoothstep(0.66, 0.9, n1.g) * 0.45 * step(fract(vF.z * 5.3), 0.35));
      } else {
        col = texture2D(uTeja, p / 3.4).rgb * 1.25 * (0.85 + 0.3 * n1.r);
      }
      diffuseColor.rgb = col;
    }`,
    rugosidad: 'if (abs(vF.w - 3.0) < 0.5) { roughnessFactor = 0.42; }',
  })

  // 2. Geometría
  const muros: THREE.Mesh[] = [], losas: THREE.Mesh[] = []
  const tinacos: Punto[] = [], cuartos: Punto[] = [], clima: Punto[] = [], cruces: Punto[] = []
  const tonoTinaco = hex(['#1d2022', '#1d2022', '#26292b', '#d9cfb8', '#c8c2b4'])
  const c = new THREE.Color()

  for (const lista of cuadros.values()) {
    let aristas = 0
    for (const b of lista) aristas += d.conteo[b]
    const caras = lowPower ? 1 : 3 // muro, canto del pretil y cara interior
    const nv = aristas * 4 * caras
    const P = new Float32Array(nv * 3), Nn = new Int8Array(nv * 4), Co = new Uint8Array(nv * 4), F = new Float32Array(nv * 4), G = new Float32Array(nv * 3)
    const I = new Uint32Array(aristas * 6 * caras), dueno = new Uint32Array(aristas * 2 * caras)
    const tP = new Float32Array(aristas * 3), tC = new Uint8Array(aristas * 4), tF = new Float32Array(aristas * 4), tI: number[] = [], tDueno: number[] = []
    let v = 0, t = 0, tv = 0
    const quad = (b: number, pts: number[], nx: number, ny: number, nz: number, uv: number[], seed: number, tipo: number, nb: number, np: number, alto: number, r: number, g: number, bl: number) => {
      for (let k = 0; k < 4; k++) {
        const o = v + k
        P[o * 3] = pts[k * 3]; P[o * 3 + 1] = pts[k * 3 + 1]; P[o * 3 + 2] = pts[k * 3 + 2]
        Nn[o * 4] = nx * 127; Nn[o * 4 + 1] = ny * 127; Nn[o * 4 + 2] = nz * 127
        Co[o * 4] = r; Co[o * 4 + 1] = g; Co[o * 4 + 2] = bl; Co[o * 4 + 3] = 255
        F[o * 4] = uv[k * 2]; F[o * 4 + 1] = uv[k * 2 + 1]; F[o * 4 + 2] = seed; F[o * 4 + 3] = tipo
        G[o * 3] = nb; G[o * 3 + 1] = np; G[o * 3 + 2] = alto
      }
      I.set([v, v + 1, v + 2, v, v + 2, v + 3], t * 3); dueno[t] = dueno[t + 1] = b
      v += 4; t += 2
    }

    for (const b of lista) {
      const m = d.conteo[b], s0 = d.inicio[b], h = d.alto[b] / 10, piso = d.bases[b], top = piso + h, seed = azar(b, 1)
      const anillo: THREE.Vector2[] = []
      for (let k = 0; k < m; k++) anillo.push(new THREE.Vector2(d.xy[(s0 + k) * 2] / 4, d.xy[(s0 + k) * 2 + 1] / 4))
      let area = 0, largo = 0, ang = 0
      for (let k = 0; k < m; k++) {
        const a = anillo[k], e = anillo[(k + 1) % m]; area += a.x * e.y - e.x * a.y
        const l = Math.hypot(e.x - a.x, e.y - a.y); if (l > largo) { largo = l; ang = Math.atan2(e.y - a.y, e.x - a.x) }
      }
      area = Math.abs(area) / 2
      const uso = d.uso[b], publico = uso > USO.tienda
      // una huella grande y baja es nave o tienda, no un edificio de oficinas
      const clase = uso === USO.tienda || (!publico && area > 750 && h < Math.sqrt(area) * 0.35) ? 'nave' : h >= 8.5 ? 'edif' : 'casa'
      const pals = uso ? pal.uso[uso] : pal[clase]; c.copy(pals[Math.floor(azar(b, 2) * pals.length)]).convertLinearToSRGB()
      if (clase === 'casa' && !uso && azar(b, 3) < 0.4) c.lerp(new THREE.Color('#f7f3ea').convertLinearToSRGB(), 0.5)
      c.convertSRGBToLinear()
      const cr = Math.round(c.r * 255), cg = Math.round(c.g * 255), cb = Math.round(c.b * 255)
      const pretil = clase === 'nave' ? 0.35 : clase === 'edif' ? 1.05 : area < 25 ? 0.12 : 0.3 + azar(b, 4) * 0.6
      const np = Math.max(1, Math.floor((h + 0.35) / PISO))

      // pretil: esquinas a inglete
      const gros = Math.min(0.2, Math.sqrt(area) * 0.03), dentro: THREE.Vector2[] = []
      for (let k = 0; k < m; k++) {
        const p0 = anillo[(k + m - 1) % m], p1 = anillo[k], p2 = anillo[(k + 1) % m]
        const l1 = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1, l2 = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1
        const ax = -(p1.y - p0.y) / l1, az = (p1.x - p0.x) / l1, bx = -(p2.y - p1.y) / l2, bz = (p2.x - p1.x) / l2
        const f = gros / Math.max(0.35, 1 + ax * bx + az * bz)
        dentro.push(new THREE.Vector2(p1.x - (ax + bx) * f, p1.y - (az + bz) * f))
      }

      let portada: [number, number, number] = [0, 0, 0], mejor = -1
      for (let k = 0; k < m; k++) {
        const a = anillo[k], e = anillo[(k + 1) % m], dx = e.x - a.x, dz = e.y - a.y, L = Math.hypot(dx, dz) || 1
        const nx = -dz / L, nz = dx / L, mx = (a.x + e.x) / 2, mz = (a.y + e.y) / 2
        const frente = calles.en(mx + nx * 3, mz + nz * 3) > 0
        const negocio = frente && comercios.en(mx + nx * 2, mz + nz * 2) > 0
        const tipo = uso === USO.tienda ? (frente ? MURO.tienda : MURO.tiendaLado) : uso === USO.escuela ? (frente ? MURO.escuela : MURO.escuelaLado)
          : publico && !frente ? MURO.lado : uso === USO.salud ? MURO.salud : uso === USO.gobierno ? MURO.gobierno : publico ? MURO.templo
          : clase === 'nave' ? (frente ? MURO.naveFrente : MURO.nave) : clase === 'edif' ? MURO.edificio
          : negocio ? MURO.comercio : frente ? MURO.casa : MURO.lado
        const merito = L + (frente ? 1000 : 0)
        if (merito > mejor) { mejor = merito; portada = [mx - nx * 0.15, mz - nz * 0.15, Math.atan2(nx, nz)] }
        const nb = L < 2.4 ? 0 : Math.max(1, Math.floor(L / VANO)), esc = nb === 1 ? Math.min(VANO, L) : VANO
        const mg = (L / esc - nb) / 2, u0 = -mg, u1 = nb + mg
        const y0 = piso - 1.2, y1 = top + pretil
        quad(b, [a.x, y0, a.y, e.x, y0, e.y, e.x, y1, e.y, a.x, y1, a.y], nx, 0, nz,
          [u0, -1.2 / PISO, u1, -1.2 / PISO, u1, (h + pretil) / PISO, u0, (h + pretil) / PISO], seed, tipo, nb, np, h + pretil, cr, cg, cb)
        if (caras === 3) {
          const ai = dentro[k], ei = dentro[(k + 1) % m], w = 20 / PISO
          quad(b, [a.x, y1, a.y, e.x, y1, e.y, ei.x, y1, ei.y, ai.x, y1, ai.y], 0, 1, 0, [0, w, L / VANO, w, L / VANO, w, 0, w], seed, 0, 0, 0, 99, cr, cg, cb)
          quad(b, [ei.x, top - 0.02, ei.y, ai.x, top - 0.02, ai.y, ai.x, y1, ai.y, ei.x, y1, ei.y], -nx, 0, -nz, [0, 0.55, L / VANO, 0.55, L / VANO, 0.9, 0, 0.9], seed, 0, 0, 0, 99, cr * 0.94, cg * 0.94, cb * 0.94)
        }
      }

      // techo
      const rt = azar(b, 5)
      let it = clase === 'nave' ? 3 : clase === 'edif' ? (rt < 0.5 ? 0 : 1) : TECHOS.findIndex(q => rt < q[1])
      if (TECHOS[it][0] === TECHO.teja && (area > 320 || h > 7)) it = 2
      const tonos = pal.techo[it], ct = tonos[Math.floor(azar(b, 6) * tonos.length)], co = Math.cos(ang), si = Math.sin(ang), tv0 = tv
      for (const p of anillo) {
        tP[tv * 3] = p.x; tP[tv * 3 + 1] = top; tP[tv * 3 + 2] = p.y
        tC[tv * 4] = ct.r * 255; tC[tv * 4 + 1] = ct.g * 255; tC[tv * 4 + 2] = ct.b * 255; tC[tv * 4 + 3] = 255
        const rx = p.x - d.centros[b * 2], rz = p.y - d.centros[b * 2 + 1]
        tF[tv * 4] = -rx * si + rz * co; tF[tv * 4 + 1] = rx * co + rz * si; tF[tv * 4 + 2] = azar(b, 7); tF[tv * 4 + 3] = TECHOS[it][0]
        tv++
      }
      for (const q of THREE.ShapeUtils.triangulateShape(anillo, [])) { tI.push(tv0 + q[0], tv0 + q[2], tv0 + q[1]); tDueno.push(b) }

      // detalles de azotea (ilustrativos)
      const cx = d.centros[b * 2], cz = d.centros[b * 2 + 1]
      const sitio = (k: number, f: number) => {
        const p = anillo[Math.floor(azar(b, k) * m)], x = cx + (p.x - cx) * f, z = cz + (p.y - cz) * f
        return dentroDe(anillo, x, z) ? { x, y: top, z, giro: -ang } : null
      }
      if (uso === USO.templo) {
        // la cruz va al centro del muro más largo que da a la calle; si ninguno da, al del muro más largo
        const [x, z, giro] = portada; cruces.push({ x, y: top + pretil, z, giro })
      } else if (clase === 'casa' && !uso && area > 38) {
        if (azar(b, 8) < 0.6) { const s = sitio(9, 0.6); if (s) tinacos.push({ ...s, sx: 0.9 + azar(b, 10) * 0.3, color: tonoTinaco[Math.floor(azar(b, 11) * 5)] }) }
        if (azar(b, 12) < 0.42) { const s = sitio(13, 0.45); if (s) clima.push(s) }
        if (area > 95 && azar(b, 14) < 0.2) { const s = sitio(15, 0.35); if (s) cuartos.push({ ...s, sx: 0.85 + azar(b, 16) * 0.5, sy: 1, sz: 0.85 + azar(b, 17) * 0.5, color: c.clone() }) }
      } else if (clase !== 'casa') {
        for (let k = 0; k < Math.min(6, area / 260); k++) { const s = sitio(20 + k * 2, 0.25 + azar(b, 21 + k * 2) * 0.45); if (s) clima.push({ ...s, sx: 1.9, sy: 1.5, sz: 1.9 }) }
      }
    }

    const mg = new THREE.BufferGeometry()
    mg.setAttribute('position', new THREE.BufferAttribute(P, 3)); mg.setAttribute('normal', new THREE.BufferAttribute(Nn, 4, true))
    mg.setAttribute('color', new THREE.BufferAttribute(Co, 4, true)); mg.setAttribute('aF', new THREE.BufferAttribute(F, 4)); mg.setAttribute('aG', new THREE.BufferAttribute(G, 3))
    mg.setIndex(new THREE.BufferAttribute(I, 1)); mg.computeBoundingSphere()
    const mm = new THREE.Mesh(mg, matMuro); mm.castShadow = mm.receiveShadow = true; mm.userData.dueno = dueno; grupo.add(mm); muros.push(mm)
    const tg = new THREE.BufferGeometry()
    tg.setAttribute('position', new THREE.BufferAttribute(tP, 3)); tg.setAttribute('color', new THREE.BufferAttribute(tC, 4, true)); tg.setAttribute('aF', new THREE.BufferAttribute(tF, 4))
    tg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(tP.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
    tg.setIndex(tI); tg.computeBoundingSphere()
    const tm = new THREE.Mesh(tg, matTecho); tm.castShadow = tm.receiveShadow = true; tm.userData.dueno = Uint32Array.from(tDueno); techos.add(tm); losas.push(tm)
  }
  grupo.add(techos)

  // 3. Azoteas
  const liso = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })
  const cil = (r0: number, r1: number, h: number, y: number, hexa: number) => tint(new THREE.CylinderGeometry(r0, r1, h, 12).translate(0, y, 0), hexa)
  const tinaco = mergeGeometries([cil(0.55, 0.55, 1.0, 0.85, 0xffffff), cil(0.58, 0.58, 0.07, 0.6, 0xdddddd), cil(0.58, 0.58, 0.07, 1.05, 0xdddddd), cil(0.24, 0.55, 0.28, 1.49, 0xf4f4f4), cil(0.2, 0.2, 0.1, 1.66, 0xcccccc),
    tint(new THREE.BoxGeometry(1.2, 0.36, 1.2).translate(0, 0.18, 0), 0xffffff)])!
  const cuarto = mergeGeometries([tint(new THREE.BoxGeometry(2.6, 2.3, 2.4).translate(0, 1.15, 0), 0xf2f2f2), tint(new THREE.BoxGeometry(2.9, 0.14, 2.7).translate(0, 2.37, 0), 0xb8b4aa), tint(new THREE.BoxGeometry(0.8, 1.9, 0.06).translate(0.3, 0.95, 1.21), 0x5b4a3c)])!
  const mini = mergeGeometries([tint(new THREE.BoxGeometry(0.95, 0.66, 0.4).translate(0, 0.45, 0), 0xe9e9e6), tint(new THREE.CylinderGeometry(0.25, 0.25, 0.02, 12).rotateX(Math.PI / 2).translate(-0.14, 0.45, 0.21), 0x3a3d40), tint(new THREE.BoxGeometry(0.9, 0.12, 0.34).translate(0, 0.06, 0), 0x77736b)])!
  const cruz = mergeGeometries([tint(new THREE.BoxGeometry(1.5, 0.5, 0.3).translate(0, 0.25, 0), 0xe9e2d2), tint(new THREE.BoxGeometry(0.16, 2.2, 0.16).translate(0, 1.5, 0), 0x3a3230), tint(new THREE.BoxGeometry(1.15, 0.16, 0.16).translate(0, 1.95, 0), 0x3a3230)])!
  const cerca = lowPower ? 380 : 900
  const azotea = [
    new Mosaico(tinacos, [{ geo: tinaco, hasta: cerca, sombra: !lowPower }], liso, 300),
    new Mosaico(cuartos, [{ geo: cuarto, hasta: cerca * 2, sombra: !lowPower }], liso, 300),
    new Mosaico(cruces, [{ geo: cruz, hasta: cerca * 2, sombra: !lowPower }], liso, 300),
    new Mosaico(clima, [{ geo: mini, hasta: cerca * 0.8, sombra: !lowPower }], liso, 300),
  ]
  for (const a of azotea) grupo.add(a.grupo)
  return { grupo, techos, tocables: [...muros, ...losas], azotea }
}

function dentroDe(anillo: THREE.Vector2[], x: number, z: number) {
  let r = false
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const a = anillo[i], b = anillo[j]
    if (a.y > z !== b.y > z && x < ((b.x - a.x) * (z - a.y)) / (b.y - a.y) + a.x) r = !r
  }
  return r
}
