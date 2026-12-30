import * as THREE from 'three'
import { crearLoma, faroles, type Loma } from './loma'
import { bin, lowPower, parchar, textura, url, type AlturaEn, type Entorno, type Meta } from './comun'

let loma: Loma | null = null // relieve fino del mirador; lo usan las alturas y la malla del suelo

/** Relieve local: la altura sigue exactamente los triángulos de la malla para que las calles queden al ras. */
export async function cargarRelieve(meta: Meta) {
  const hdm = new Uint16Array(await bin('terreno.bin'))
  const [X0, Z0] = meta.extension, { nx, nz, celda } = meta.terreno
  const H = (i: number, j: number) => hdm[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))] / 10
  const alturaEn: AlturaEn = (x, z) => {
    const fx = (x - X0) / celda, fz = (z - Z0) / celda, i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j
    const b = H(i + 1, j), c = H(i, j + 1)
    if (tx + tz <= 1) { const a = H(i, j); return a + tx * (b - a) + tz * (c - a) }
    const d = H(i + 1, j + 1); return d + (1 - tx) * (c - d) + (1 - tz) * (b - d)
  }
  loma = crearLoma(X0, Z0, alturaEn)
  return { H, alturaEn: loma.alturaEn as AlturaEn }
}

/** Huellas de edificios vistas desde arriba y difuminadas: sombra de contacto (r) y densidad urbana. */
export function hornearHuellas(renderer: THREE.WebGLRenderer, techos: THREE.Object3D[], zona: THREE.Vector4) {
  const [x0, z0, ancho, fondo] = zona.toArray()
  const lado = lowPower ? 2048 : 4096
  const rt = (n: number, mip = false) => new THREE.WebGLRenderTarget(n, n, {
    format: THREE.RedFormat, depthBuffer: false, generateMipmaps: mip,
    minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
  })
  const cam = new THREE.OrthographicCamera(x0, x0 + ancho, -z0, -(z0 + fondo), 1, 4000)
  cam.position.set(0, 2000, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld()
  const blanco = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, fog: false, toneMapped: false })
  const escena = new THREE.Scene(); escena.overrideMaterial = blanco; escena.background = new THREE.Color(0)
  const padres = techos.map(t => t.parent); escena.add(...techos)
  const huella = rt(lado, true)
  const antes = renderer.getRenderTarget(), tm = renderer.toneMapping, sombras = renderer.shadowMap.autoUpdate
  renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.autoUpdate = false
  renderer.setRenderTarget(huella); renderer.render(escena, cam)
  techos.forEach((t, k) => padres[k]?.add(t))

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { t: { value: null }, paso: { value: new THREE.Vector2() } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D t; uniform vec2 paso; varying vec2 vUv;
      void main() { float s = 0.0, w = 0.0;
        for (int i = -7; i <= 7; i++) { float k = exp(-float(i * i) / 18.0); s += texture2D(t, vUv + paso * float(i)).r * k; w += k; }
        gl_FragColor = vec4(vec3(s / w), 1.0); }`,
    depthTest: false, depthWrite: false, toneMapped: false,
  }))
  const esc2 = new THREE.Scene(); esc2.add(quad)
  const cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const u = (quad.material as THREE.ShaderMaterial).uniforms
  const difuminar = (n: number, radio: number, mip: boolean) => {
    const a = rt(n), b = rt(n, mip)
    u.t.value = huella.texture; u.paso.value.set(radio / 7 / ancho, 0); renderer.setRenderTarget(a); renderer.render(esc2, cam2)
    u.t.value = a.texture; u.paso.value.set(0, radio / 7 / fondo); renderer.setRenderTarget(b); renderer.render(esc2, cam2)
    a.dispose(); return b.texture
  }
  const contacto = difuminar(lado, 5.5, true), densidad = difuminar(512, 90, false)
  renderer.setRenderTarget(antes); renderer.toneMapping = tm; renderer.shadowMap.autoUpdate = sombras
  huella.dispose(); quad.geometry.dispose(); blanco.dispose()
  return { contacto, densidad }
}

const REALCE = /* glsl */`
  // Sentinel-2 llega oscuro: se aclara y se recupera el color del campo
  vec3 realzar(vec3 c) {
    float l = dot(c, vec3(0.3, 0.59, 0.11));
    c = mix(vec3(l), c, 1.12) * 2.05;
    return c / (1.0 + max(c.r, max(c.g, c.b)) * 0.42);
  }`

export async function crearSuelo(meta: Meta, entorno: Entorno, H: (i: number, j: number) => number, zona: THREE.Vector4,
  huellas: { contacto: THREE.Texture; densidad: THREE.Texture }) {
  const [X0, Z0, X1, Z1] = meta.extension, { nx, nz, celda } = meta.terreno
  const grupo = new THREE.Group()
  const [s2, parques, sierraCol, sierraAlt] = await Promise.all([
    textura(url('suelo_s2.webp'), { repetir: false }), textura(url('parques.png'), { srgb: false, repetir: false }),
    textura(url('sierra.webp'), { repetir: false }), bin('sierra.bin'),
  ])
  const R = entorno.sierra.radio

  // Municipio: malla de 30 m con faldón para no dejar huecos con el entorno
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = X0 + i * celda, z = Z0 + j * celda
    pos.push(x, H(i, j), z); uv.push((x - X0) / (X1 - X0), 1 - (z - Z0) / (Z1 - Z0))
  }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    if (loma?.cubre(i, j)) continue // ahí va el relieve fino del mirador
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1
    idx.push(a, c, b, b, c, d)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx); g.computeVertexNormals()

  const uMapa = { value: 0 }
  const mat = parchar(new THREE.MeshStandardMaterial({ map: s2, roughness: 1, metalness: 0 }), {
    clave: 'suelo',
    uniforms: {
      uZona: { value: zona }, uContacto: { value: huellas.contacto }, uDensidad: { value: huellas.densidad },
      uParques: { value: parques }, uSierra: { value: sierraCol }, uR: { value: R }, uExt: { value: new THREE.Vector4(X0, Z0, X1, Z1) },
      uMapa, ...faroles,
    },
    emisivo: /* glsl */`{ vec2 f = (vMundo.xz - uFarCaja.xy) / uFarCaja.zw; if (f.x > 0.0 && f.x < 1.0 && f.y > 0.0 && f.y < 1.0) totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.83, 0.6) * texture2D(uFarMapa, f).r * uNoche; }`,
    fPars: `uniform sampler2D uFarMapa; uniform vec4 uFarCaja; uniform vec4 uZona, uExt; uniform sampler2D uContacto, uDensidad, uParques, uSierra; uniform float uR, uMapa; ${REALCE}`,
    color: /* glsl */`{
      vec2 wp = vMundo.xz;
      vec4 na = texture2D(uRuido, wp / 640.0), nb = texture2D(uRuido, wp / 83.0 + 0.37), nc = texture2D(uRuido, wp / 13.0);
      float cerca = exp(-vFogDepth / 1400.0);
      vec3 campo = uMapa > 0.5 ? diffuseColor.rgb : realzar(diffuseColor.rgb);
      float verde = smoothstep(-0.01, 0.05, campo.g - max(campo.r, campo.b));
      // en el borde del municipio se funde con el color del entorno
      vec2 borde = min(wp - uExt.xy, uExt.zw - wp);
      vec3 lejos = realzar(texture2D(uSierra, vec2(wp.x / uR, -wp.y / uR) * 0.5 + 0.5).rgb);
      if (uMapa < 0.5) campo = mix(lejos, campo, smoothstep(0.0, 1300.0, min(borde.x, borde.y)));

      // traspatios y lotes: tierra clara, pasto seco y firmes de concreto
      vec2 q = vec2(wp.x - uZona.x, uZona.w - (wp.y - uZona.y)) / uZona.zw;
      float dentro = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
      float urbano = smoothstep(0.05, 0.2, texture2D(uDensidad, q).r) * dentro * (1.0 - uMapa);
      float pasto = smoothstep(0.42, 0.66, nb.r * 0.65 + na.g * 0.35 + verde * 0.16);
      vec3 tierra = mix(vec3(0.56, 0.47, 0.35), vec3(0.66, 0.60, 0.50), nb.g);
      vec3 hierba = mix(vec3(0.27, 0.34, 0.13), vec3(0.45, 0.43, 0.20), nc.r * 0.6 + na.r * 0.4);
      vec3 lote = mix(tierra, hierba, pasto);
      lote = mix(lote, campo, 0.22);
      vec3 col = mix(campo, lote, urbano);

      // Loma de la Cruz, como en las fotos: pasto seco con matorral y tierra dorada donde el cerro está cortado
      float loma = (1.0 - smoothstep(48.0, 96.0, length(wp - vec2(1640.0, -10.0)) + (nb.r - 0.5) * 34.0)) * (1.0 - uMapa);
      if (loma > 0.0) {
        vec3 seco = mix(vec3(0.33, 0.265, 0.15), vec3(0.50, 0.41, 0.235), nc.r * 0.55 + nb.g * 0.45);
        seco = mix(seco, vec3(0.215, 0.245, 0.10), smoothstep(0.5, 0.72, nb.b * 0.6 + nc.g * 0.4));
        vec3 corte = mix(vec3(0.55, 0.40, 0.215), vec3(0.70, 0.545, 0.33), nc.g * 0.6 + nb.r * 0.4);
        col = mix(col, mix(seco, corte, 1.0 - smoothstep(10.0, 17.0, length(wp - vec2(1652.0, -12.0)) + (nc.r - 0.5) * 9.0)), loma * 0.88);
      }

      float parque = texture2D(uParques, vMapUv).r * (1.0 - uMapa);
      vec3 cesped = mix(vec3(0.20, 0.33, 0.09), vec3(0.34, 0.45, 0.14), nb.r * 0.5 + nc.g * 0.5);
      col = mix(col, cesped, smoothstep(0.35, 0.65, parque + (nc.r - 0.5) * 0.25));

      // grano: matas y terrones que solo se notan de cerca
      float grano = (nc.b - 0.5) * 0.55 + (nb.b - 0.5) * 0.6 + (texture2D(uRuido, wp / 2.6).b - 0.5) * 0.5;
      col *= 1.0 + grano * (0.18 + 0.62 * cerca) * (1.0 - uMapa * 0.7);
      col *= 1.0 - 0.52 * smoothstep(0.02, 0.75, texture2D(uContacto, q).r) * dentro;
      diffuseColor.rgb = col;
    }`,
  })
  const suelo = new THREE.Mesh(g, mat); suelo.receiveShadow = true; suelo.name = 'terreno'; grupo.add(suelo)
  if (loma) {
    const n = loma.n + 1, lp = new Float32Array(n * n * 3), lu = new Float32Array(n * n * 2), li: number[] = []
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = loma.x0 + i * loma.paso, z = loma.z0 + j * loma.paso, k = j * n + i
      lp.set([x, loma.alturas[k], z], k * 3); lu.set([(x - X0) / (X1 - X0), 1 - (z - Z0) / (Z1 - Z0)], k * 2)
      if (i < n - 1 && j < n - 1) li.push(k, k + n, k + 1, k + 1, k + n, k + n + 1)
    }
    const lg = new THREE.BufferGeometry()
    lg.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lg.setAttribute('uv', new THREE.BufferAttribute(lu, 2)); lg.setIndex(li); lg.computeVertexNormals()
    const fino = new THREE.Mesh(lg, mat); fino.receiveShadow = fino.castShadow = true; fino.name = 'loma del mirador'; grupo.add(fino)
  }

  // Entorno: Sierra Madre Oriental y llanura, con la curvatura de la Tierra
  const N = entorno.sierra.n, alt = new Uint16Array(sierraAlt), paso = 2 * R / N
  const sp = new Float32Array(N * N * 3), su = new Float32Array(N * N * 2), si: number[] = []
  const M = 170 // margen: el entorno se hunde bajo el municipio
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, x = -R + (i + 0.5) * paso, z = -R + (j + 0.5) * paso
    let y = alt[k] - meta.terreno.min - (x * x + z * z) / (2 * 7.4e6)
    if (x > X0 + M && x < X1 - M && z > Z0 + M && z < Z1 - M) y -= 90
    else if (x > X0 - 330 && x < X1 + 330 && z > Z0 - 330 && z < Z1 + 330) y -= 6
    sp.set([x, y, z], k * 3); su.set([(i + 0.5) / N, 1 - (j + 0.5) / N], k * 2)
    if (i < N - 1 && j < N - 1) si.push(k, k + N, k + 1, k + 1, k + N, k + N + 1)
  }
  const sg = new THREE.BufferGeometry()
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('uv', new THREE.BufferAttribute(su, 2))
  sg.setIndex(si); sg.computeVertexNormals()
  const sm = parchar(new THREE.MeshStandardMaterial({ map: sierraCol, roughness: 1 }), {
    clave: 'sierra', fPars: REALCE,
    color: /* glsl */`diffuseColor.rgb = realzar(diffuseColor.rgb) * (0.86 + 0.28 * texture2D(uRuido, vMundo.xz / 2300.0).g);`,
  })
  const sierra = new THREE.Mesh(sg, sm); sierra.name = 'sierra'; sierra.frustumCulled = false; grupo.add(sierra)

  // Mapa de usos de suelo como alternativa a la imagen satelital
  let mapa: THREE.Texture | null = null
  const satelite = async (on: boolean) => {
    if (!on && !mapa) mapa = await textura(url('suelo.jpg'), { repetir: false })
    mat.map = on ? s2 : mapa; uMapa.value = on ? 0 : 1
  }
  return { grupo, satelite }
}
