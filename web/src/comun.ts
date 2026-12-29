import * as THREE from 'three'

// Escena en metros locales: origen en Plaza Zaragoza, +X al este, -Z al norte, +Y arriba.
export type Meta = {
  origen: [number, number]; kx: number; ky: number; extension: [number, number, number, number]
  terreno: { nx: number; nz: number; celda: number; min: number; max: number }
  edificios: { n: number; vertices: number }
  arboles: { bosque: number; huerta: number }
}
export type Entorno = { sierra: { radio: number; n: number; min: number; max: number } }
export type AlturaEn = (x: number, z: number) => number

export const BASE = import.meta.env.BASE_URL
export const url = (f: string) => `${BASE}escena/${f}`
export const texUrl = (f: string) => `${BASE}texturas/${f}`
export const params = new URLSearchParams(location.search)
export const isPhone = window.matchMedia('(max-width: 640px)').matches
export const lowPower = params.has('sombras') ? false : isPhone || (navigator.hardwareConcurrency ?? 8) <= 4
export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

export const bin = async (f: string) => (await fetch(url(f))).arrayBuffer()
export const json = async <T>(f: string): Promise<T> => (await fetch(url(f))).json()

export function mulberry(seed: number) {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
/** Ruido determinista 0..1 a partir de un entero. */
export const azar = (n: number, k = 0) => {
  let h = Math.imul(n ^ (k * 0x9e3779b1), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export function tint(geo: THREE.BufferGeometry, hex: number) {
  const g = geo.index ? geo.toNonIndexed() : geo
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
  const col = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  return g
}

// ---------- Ruido repetible que comparten todos los materiales ----------
function ruidoRepetible(size: number) {
  const data = new Uint8Array(size * size * 4)
  const capa = (celdas: number, octavas: number, seed: number) => {
    const out = new Float32Array(size * size)
    let amp = 1, tot = 0
    for (let o = 0; o < octavas; o++, celdas *= 2, amp *= 0.5) {
      const r = mulberry(seed + o * 17), g = Float32Array.from({ length: celdas * celdas }, r)
      for (let y = 0; y < size; y++) {
        const fy = (y / size) * celdas, j = Math.floor(fy), ty = fy - j, sy = ty * ty * (3 - 2 * ty), j1 = (j + 1) % celdas
        for (let x = 0; x < size; x++) {
          const fx = (x / size) * celdas, i = Math.floor(fx), tx = fx - i, sx = tx * tx * (3 - 2 * tx), i1 = (i + 1) % celdas
          const a = g[j * celdas + i], b = g[j * celdas + i1], c = g[j1 * celdas + i], d = g[j1 * celdas + i1]
          out[y * size + x] += amp * ((a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy)
        }
      }
      tot += amp
    }
    let lo = Infinity, hi = -Infinity
    for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v }
    return out.map(v => (v - lo) / (hi - lo) * tot / tot)
  }
  const capas = [capa(4, 5, 3), capa(9, 4, 41), capa(32, 2, 77), capa(128, 1, 99)]
  capas.forEach((c, k) => c.forEach((v, i) => { data[i * 4 + k] = v * 255 }))
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true
  return t
}

/** Uniformes vivos que comparten los materiales de la escena. */
export const uni = {
  uNoche: { value: 0 },
  uTiempo: { value: 0 },
  uAire: { value: 1 }, // 1 desde el aire, 0 a pie
  uRuido: { value: ruidoRepetible(256) as THREE.Texture },
}

// Bruma exponencial: deja ver la sierra a 30 km y separa los planos de la ciudad.
THREE.ShaderChunk.fog_fragment = /* glsl */`
#ifdef USE_FOG
  float fogFactor = min(0.95, 1.0 - exp(-fogDensity * vFogDepth));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif`

type Parche = {
  clave: string
  uniforms?: Record<string, THREE.IUniform>
  vPars?: string; vMain?: string
  fPars?: string; color?: string; rugosidad?: string; normal?: string; emisivo?: string
}
/** Añade código a un material estándar conservando luces, sombras y bruma de Three.js. */
export function parchar<M extends THREE.Material>(mat: M, p: Parche): M {
  mat.customProgramCacheKey = () => p.clave
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uni, p.uniforms)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vMundo;\n${p.vPars ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vMundo = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vMundo = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif
        ${p.vMain ?? ''}`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vMundo;
        uniform sampler2D uRuido; uniform float uNoche; uniform float uTiempo; uniform float uAire;
        float hash1(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        ${p.fPars ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${p.color ?? ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${p.rugosidad ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${p.normal ?? ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${p.emisivo ?? ''}`)
  }
  return mat
}

/** Carga una textura de public/texturas o de public/escena. */
export async function textura(ruta: string, { srgb = true, repetir = true, aniso = 8 } = {}) {
  const t = await new THREE.TextureLoader().loadAsync(ruta)
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  if (repetir) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = lowPower ? Math.min(4, aniso) : aniso
  return t
}
