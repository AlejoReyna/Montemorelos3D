import * as THREE from 'three'
import { bin, json, parchar, texUrl, textura, type AlturaEn, type Meta } from './comun'
import { Rejilla } from './instancias'
import { sinBanqueta } from './loma'

export type Linea = { tipo: number; nombre: string; pts: [number, number][] }
export type Ancla = { name: string; x: number; y: number; z: number; dx: number; dz: number }

// 1 troncal, 2 secundaria, 3 residencial, 4 servicio, 5 terracería, 6 andador, 7 tren, 8 río, 9 arroyo
export const ANCHO = [0, 14, 10.5, 7.5, 5, 4, 2.4, 3.4, 15, 3.2]
const BANQUETA = 2.2

export async function leerLineas(): Promise<Linea[]> {
  const [lb, nombres] = await Promise.all([bin('lineas.bin'), json<string[]>('nombres_lineas.json')])
  const n = new Uint32Array(lb, 0, 1)[0], cuenta = new Uint16Array(lb, 4, n), tipos = new Uint8Array(lb, 4 + 2 * n, n)
  let off = 4 + 3 * n; if (off % 2) off++
  const xy = new Int16Array(lb, off), out: Linea[] = []
  let q = 0
  for (let l = 0; l < n; l++) {
    const crudos: [number, number][] = []
    for (let s = 0; s < cuenta[l]; s++) crudos.push([xy[(q + s) * 2] / 4, xy[(q + s) * 2 + 1] / 4])
    q += cuenta[l]
    if (crudos.length < 2) continue
    const pts: [number, number][] = [] // densificar para seguir el relieve
    for (let s = 0; s < crudos.length - 1; s++) {
      const [ax, az] = crudos[s], [bx, bz] = crudos[s + 1], pasos = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 9))
      for (let t = 0; t < pasos; t++) pts.push([ax + ((bx - ax) * t) / pasos, az + ((bz - az) * t) / pasos])
    }
    pts.push(crudos[crudos.length - 1])
    out.push({ tipo: tipos[l], nombre: nombres[l], pts })
  }
  return out
}

/** Marca el derecho de vía para saber qué muros dan a la calle. */
export function rejillaCalles(meta: Meta, lineas: Linea[]) {
  const r = new Rejilla(...meta.extension, 3)
  for (const l of lineas) if (l.tipo >= 1 && l.tipo <= 4) for (const [x, z] of l.pts) r.marcar(x, z, ANCHO[l.tipo] / 2 + 7)
  return r
}

class Cinta {
  p: number[] = []; u: number[] = []; i: number[] = []
  /** Franja a lo largo de una línea. aV = metros a lo ancho, metros a lo largo, tipo, medio ancho. */
  tira(pts: [number, number][], w: number, alza: number, tipo: number, alturaEn: AlturaEn, tapas: boolean) {
    let run = 0
    const inicio = this.p.length / 3
    pts.forEach(([x, z], s) => {
      const [px, pz] = pts[Math.max(0, s - 1)], [qx, qz] = pts[Math.min(pts.length - 1, s + 1)]
      if (s) run += Math.hypot(x - px, z - pz)
      let dx = qx - px, dz = qz - pz; const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len
      const cy = alturaEn(x, z)
      for (const m of [-w, 0, w]) {
        const ex = x + dz * m, ez = z - dx * m
        this.p.push(ex, Math.max(alturaEn(ex, ez), m ? cy - 0.35 : cy) + alza, ez); this.u.push(m, run, tipo, w)
      }
      if (s) { const b = inicio + s * 3; for (const k of [0, 1]) this.i.push(b - 3 + k, b + k, b - 2 + k, b - 2 + k, b + k, b + 1 + k) }
    })
    if (tapas) for (const [k, r] of [[0, 0], [pts.length - 1, run]]) { // extremos redondos: cierran esquinas y cruces
      const [x, z] = pts[k], c = this.p.length / 3
      this.p.push(x, alturaEn(x, z) + alza, z); this.u.push(0, r, tipo + 0.25, w)
      for (let a = 0; a <= 10; a++) {
        const t = (a / 10) * Math.PI * 2, ex = x + Math.cos(t) * w, ez = z + Math.sin(t) * w
        this.p.push(ex, alturaEn(ex, ez) + alza, ez); this.u.push(w, r, tipo + 0.25, w)
        if (a) this.i.push(c, c + a + 1, c + a)
      }
    }
  }
  malla(mat: THREE.Material) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aV', new THREE.Float32BufferAttribute(this.u, 4))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(this.p.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
    g.setIndex(this.i)
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m
  }
}

export async function crearCalles(lineas: Linea[], alturaEn: AlturaEn, habitado: Rejilla) {
  const via = new Cinta(), banqueta = new Cinta(), agua = new Cinta()
  const anclas: Ancla[] = [], arbolitos: { x: number; z: number }[] = []
  for (const l of lineas) {
    const k = l.tipo, w = ANCHO[k] / 2
    if (k >= 8) { agua.tira(l.pts, w, 0.25, k, alturaEn, false); continue }
    via.tira(l.pts, w, 0.24 + (7 - k) * 0.02, k, alturaEn, k <= 4)
    // banquetas solo donde hay casas
    if (k >= 1 && k <= 4) {
      let tramo: [number, number][] = []
      const cerrar = () => { if (tramo.length > 1) banqueta.tira(tramo, w + BANQUETA, 0.16, k, alturaEn, true); tramo = [] }
      for (const p of l.pts) { if (habitado.en(p[0], p[1]) >= 3 && !sinBanqueta(p[0], p[1])) tramo.push(p); else cerrar() }
      cerrar()
    }
    let run = 0, ultimo = -1e9
    for (let s = 1; s < l.pts.length; s++) {
      const [ax, az] = l.pts[s - 1], [x, z] = l.pts[s], seg = Math.hypot(x - ax, z - az) || 1, dx = (x - ax) / seg, dz = (z - az) / seg
      run += seg
      if ((k === 2 || k === 3) && Math.hypot(x, z) < 2200 && Math.floor(run / 14) !== Math.floor((run - seg) / 14)) {
        for (const lado of [-1, 1]) {
          const r = Math.sin(x * 12.9898 + z * 78.233 + lado) * 43758.5453
          if (r - Math.floor(r) < 0.42) arbolitos.push({ x: x + lado * dz * (w + 1.5), z: z - lado * dx * (w + 1.5) })
        }
      }
      if (k <= 4 && l.nombre && run - ultimo > 260 && run > 45) { anclas.push({ name: l.nombre, x, y: alturaEn(x, z) + 1.5, z, dx, dz }); ultimo = run }
    }
  }

  const asfalto = await textura(texUrl('asphalt_color.webp'), { srgb: false })
  const comunV = { vPars: 'attribute vec4 aV; varying vec4 vV;', vMain: 'vV = aV;' }
  const matVia = parchar(new THREE.MeshStandardMaterial({ roughness: 0.93, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), {
    clave: 'via', ...comunV, uniforms: { uAsfalto: { value: asfalto } },
    fPars: /* glsl */`uniform sampler2D uAsfalto; varying vec4 vV;
      // raya pintada con borde suave a cualquier distancia
      float raya(float d, float medio, float an) { return (1.0 - smoothstep(medio - an * 0.5, medio + an * 0.5, abs(d))) * min(1.0, medio * 2.0 / max(an, 0.001)); }`,
    color: /* glsl */`{
      float k = floor(vV.z), tapa = step(0.1, fract(vV.z)); vec2 wp = vMundo.xz;
      float n = texture2D(uRuido, wp / 47.0).r, m = texture2D(uRuido, wp / 7.0).g, an = fwidth(vV.x), orilla = abs(vV.x) / vV.w;
      vec3 col;
      if (k < 4.5) {
        float grano = texture2D(uAsfalto, wp / 3.1).g / 0.34;
        col = mix(vec3(0.150, 0.150, 0.155), vec3(0.235, 0.228, 0.215), clamp(n * 0.7 + (k - 1.0) * 0.16, 0.0, 1.0));
        col *= mix(1.0, clamp(grano, 0.55, 1.5), 0.45);
        // parches más oscuros, rodada gastada y polvo en la orilla
        col *= 1.0 - 0.2 * smoothstep(0.62, 0.7, m) * step(0.5, texture2D(uRuido, wp / 90.0).g);
        col = mix(col, vec3(0.36, 0.32, 0.26), smoothstep(0.72, 1.0, orilla) * (0.35 + 0.4 * m) * (1.0 - tapa));
        float p = 0.0; vec3 pintura = vec3(0.78);
        if (tapa < 0.5) {
          if (k < 1.5) {
            p = raya(abs(vV.x) - 0.14, 0.06, an) + raya(abs(vV.x) - vV.w + 0.9, 0.07, an); 
            float carril = raya(abs(vV.x) - vV.w * 0.5, 0.06, an) * step(fract(vV.y / 9.0), 0.45);
            pintura = abs(vV.x) < 0.6 ? vec3(0.86, 0.60, 0.08) : vec3(0.78); p = max(p, carril);
          } else if (k < 2.5) { p = raya(vV.x, 0.07, an) * step(fract(vV.y / 7.0), 0.5); pintura = vec3(0.86, 0.60, 0.08); }
          col = mix(col, pintura, clamp(p, 0.0, 1.0) * (0.55 + 0.35 * n));
        }
      } else if (k < 5.5) {
        col = mix(vec3(0.50, 0.40, 0.27), vec3(0.62, 0.53, 0.39), m) * (0.85 + 0.3 * n);
        if (smoothstep(0.55, 1.0, orilla) > m) discard;
      } else if (k < 6.5) {
        vec2 loseta = abs(fract(vV.xy / 0.8) - 0.5); float a2 = fwidth(vV.y / 0.8);
        col = vec3(0.60, 0.55, 0.46) * (0.88 + 0.24 * m) * (1.0 - 0.25 * (1.0 - smoothstep(0.42, 0.5, 1.0 - max(loseta.x, loseta.y))) * step(a2, 0.4));
      } else {
        col = vec3(0.33, 0.29, 0.25) * (0.75 + 0.5 * m);
        float durmiente = step(fract(vV.y / 0.65), 0.38) * step(abs(vV.x), 1.25); col = mix(col, vec3(0.16, 0.12, 0.09), durmiente * step(fwidth(vV.y / 0.65), 0.5));
        col = mix(col, vec3(0.42, 0.36, 0.32), clamp(raya(abs(vV.x) - 0.72, 0.05, an), 0.0, 1.0));
        if (orilla > 0.8 + m * 0.3) discard;
      }
      diffuseColor.rgb = col;
    }`,
    // lámparas: charcos de luz cálida cada 32 m, más juntos en avenidas
    emisivo: /* glsl */`{
      float k = floor(vV.z);
      if (k < 4.5) {
        float paso = k < 2.5 ? 26.0 : 38.0, a = (fract(vV.y / paso) - 0.5) * paso, lado = mod(floor(vV.y / paso), 2.0) * 2.0 - 1.0;
        float d2 = a * a + pow(vV.x - lado * vV.w * 0.7, 2.0), lejos = smoothstep(500.0, 2600.0, vFogDepth);
        float luz = mix(exp(-d2 / 62.0), 0.3, lejos);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.56, 0.22) * luz * uNoche * (k < 2.5 ? 4.2 : 2.7) * mix(0.42, 1.0, smoothstep(50.0, 320.0, vFogDepth));
      }
    }`,
  })
  const matBanqueta = parchar(new THREE.MeshStandardMaterial({ roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), {
    clave: 'banqueta', ...comunV, fPars: 'varying vec4 vV;',
    color: /* glsl */`{
      vec2 wp = vMundo.xz; float m = texture2D(uRuido, wp / 9.0).g, n = texture2D(uRuido, wp / 61.0).r;
      vec3 col = mix(vec3(0.44, 0.42, 0.38), vec3(0.60, 0.57, 0.51), n * 0.6 + m * 0.4);
      float t = fract(vV.z) > 0.1 ? 0.0 : 1.0, an = fwidth(vV.y / 1.5);
      col *= 1.0 - 0.22 * t * (1.0 - smoothstep(0.02, 0.02 + an, abs(fract(vV.y / 1.5) - 0.5))) * (1.0 - smoothstep(0.1, 0.5, an));
      float guarnicion = 1.0 - smoothstep(0.0, 0.2, abs(abs(vV.x) - (vV.w - ${BANQUETA.toFixed(1)})) - 0.12);
      col = mix(col, vec3(0.66, 0.64, 0.6), guarnicion * t);
      diffuseColor.rgb = col;
    }`,
  })
  const matAgua = parchar(new THREE.MeshStandardMaterial({ roughness: 0.14, metalness: 0, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), {
    clave: 'agua', ...comunV, fPars: 'varying vec4 vV;',
    color: /* glsl */`{
      vec2 wp = vMundo.xz; float n = texture2D(uRuido, wp / 71.0).r, m = texture2D(uRuido, wp / 17.0).g;
      float orilla = abs(vV.x) / vV.w + (n - 0.5) * 0.9 + (m - 0.5) * 0.35;
      float hondo = 1.0 - smoothstep(0.1, 0.8, orilla);
      diffuseColor.rgb = mix(vec3(0.22, 0.27, 0.19), vec3(0.055, 0.15, 0.15), hondo);
      diffuseColor.a = 1.0 - smoothstep(0.55, 0.85, orilla);
    }`,
    normal: /* glsl */`{
      vec2 q = vMundo.xz / 9.0;
      vec4 a = texture2D(uRuido, q + uTiempo * vec2(0.02, 0.011)), b = texture2D(uRuido, q * 1.7 - uTiempo * vec2(0.013, 0.021));
      vec3 nm = normalize(vec3((a.r - b.g) * 0.32, 1.0, (a.g - b.r) * 0.32));
      normal = normalize((viewMatrix * vec4(nm, 0.0)).xyz);
    }`,
  })
  const mVia = via.malla(matVia), mBanqueta = banqueta.malla(matBanqueta), mAgua = agua.malla(matAgua)
  mBanqueta.renderOrder = 1; mVia.renderOrder = 2; mAgua.renderOrder = 1
  return { calles: [mBanqueta, mVia], agua: mAgua, anclas, arbolitos }
}
