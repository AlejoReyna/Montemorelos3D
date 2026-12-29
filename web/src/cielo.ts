import * as THREE from 'three'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { lowPower, uni } from './comun'

// Posición del sol (aproximación de bajo costo, error menor a 1°). Altura y azimut desde el norte, en radianes.
export function sunPosition(date: Date, lat: number, lng: number) {
  const r = Math.PI / 180, d = date.getTime() / 86400000 - 10957.5
  const g = (357.529 + 0.98560028 * d) * r, q = 280.459 + 0.98564736 * d
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * r, e = (23.439 - 0.00000036 * d) * r
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L))
  const gmst = ((18.697374558 + 24.06570982441908 * d) % 24 + 24) % 24
  const H = (gmst * 15 + lng) * r - ra, la = lat * r
  const alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H))
  const az = Math.atan2(-Math.cos(dec) * Math.sin(H), Math.sin(dec) * Math.cos(la) - Math.cos(dec) * Math.sin(la) * Math.cos(H))
  return { alt, az }
}
/** Sol en Montemorelos hoy, a los minutos locales dados (UTC-6 todo el año). */
export function solHoy(min: number, lat: number, lng: number) {
  const local = new Date(Date.now() - 6 * 3600000)
  return sunPosition(new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) + (min + 360) * 60000), lat, lng)
}

const paso = THREE.MathUtils.smoothstep
const C = (h: number) => new THREE.Color(h)

export function crearCielo(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  const cielo = new Sky(); cielo.scale.setScalar(60000); scene.add(cielo)
  const u = cielo.material.uniforms
  u.mieDirectionalG.value = 0.82
  u.cloudCoverage.value = 0.36; u.cloudDensity.value = 0.42; u.cloudElevation.value = 0.42; u.cloudScale.value = 0.00016

  // Noche: degradado azul con estrellas y un resplandor bajo hacia el horizonte
  const noche = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
    uniforms: { op: { value: 0 }, crep: { value: 0 }, sol: { value: new THREE.Vector3(1, 0, 0) }, luna: { value: new THREE.Vector3(-0.4, 0.5, -0.6).normalize() } },
    vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */`
      uniform float op, crep; uniform vec3 luna, sol; varying vec3 d;
      float h(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      void main() {
        vec3 n = normalize(d); float y = max(n.y, 0.0);
        vec3 c = mix(vec3(0.062, 0.078, 0.165), vec3(0.008, 0.014, 0.052), pow(y, 0.45));
        c += vec3(0.11, 0.06, 0.035) * exp(-y * 9.0);
        vec3 g = floor(n * 210.0); float s = h(g); vec3 f = fract(n * 210.0) - 0.5;
        c += step(0.9955, s) * smoothstep(0.34, 0.0, length(f)) * (0.35 + 0.65 * fract(s * 871.0)) * smoothstep(0.03, 0.3, y) * (1.0 - crep);
        float m = dot(n, luna); c += vec3(1.0, 0.97, 0.88) * smoothstep(0.99975, 0.99985, m) + vec3(0.10, 0.12, 0.2) * pow(max(m, 0.0), 220.0);
        // crepúsculo: naranja hacia el sol, franja rosa del lado contrario y azul arriba
        float lado = dot(normalize(n.xz + 1e-5), normalize(sol.xz + 1e-5)) * 0.5 + 0.5;
        vec3 t = mix(vec3(0.44, 0.37, 0.50), vec3(1.05, 0.50, 0.21), pow(lado, 3.0));
        t = mix(t, mix(vec3(0.33, 0.34, 0.54), vec3(0.62, 0.42, 0.42), pow(lado, 4.0)), smoothstep(0.02, 0.24, y));
        t = mix(t, vec3(0.10, 0.165, 0.37), smoothstep(0.14, 0.8, y));
        t += vec3(1.0, 0.46, 0.16) * (0.35 * pow(max(dot(n, sol), 0.0), 10.0) + 0.5 * pow(max(dot(n, sol), 0.0), 90.0));
        c = mix(c, t, crep);
        gl_FragColor = vec4(c, op);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  noche.scale.setScalar(50000); noche.renderOrder = -1; noche.frustumCulled = false; scene.add(noche)

  const bruma = new THREE.FogExp2(0xcfdde6, 1 / 26000); scene.fog = bruma
  const hemi = new THREE.HemisphereLight(0xdfeaf6, 0x9a8a6c, 1); scene.add(hemi)
  const sol = new THREE.DirectionalLight(0xffeccc, 3)
  sol.castShadow = true
  const lado = lowPower ? 1024 : 4096
  sol.shadow.mapSize.set(lado, lado); sol.shadow.bias = -0.00006; sol.shadow.normalBias = 0.3; sol.shadow.radius = 2
  sol.shadow.autoUpdate = false // la ciudad no se mueve: solo se redibuja al cambiar el sol o la zona
  sol.shadow.camera.near = 10; sol.shadow.camera.far = 7000
  scene.add(sol, sol.target)
  const dir = new THREE.Vector3(0, 1, 0)

  // Reflejos del cielo en vidrios, lámina y agua
  const pmrem = new THREE.PMREMGenerator(renderer), envEsc = new THREE.Scene(), envCielo = new Sky()
  envCielo.scale.setScalar(1000); envCielo.material.uniforms.showSunDisc.value = 0; envEsc.add(envCielo)
  let env: THREE.WebGLRenderTarget | null = null, envAlt = -999
  const reflejar = (altD: number, d: THREE.Vector3) => {
    if (env && Math.abs(altD - envAlt) < 2.2) return
    envAlt = altD
    envCielo.material.uniforms.sunPosition.value.copy(d); envCielo.material.uniforms.rayleigh.value = u.rayleigh.value
    envCielo.visible = altD > -5; envEsc.background = altD > -5 ? null : C(0x0a1230)
    const n = pmrem.fromScene(envEsc, 0.04); scene.environment = n.texture; env?.dispose(); env = n
  }

  const TONO = { crep: C(0x8d7f94), altoCrep: C(0xc2b9dc), dia: C(0xc3d7e4), oro: C(0xefc79c), noche: C(0x10193a), solDia: C(0xffeccf), solOro: C(0xffa257), luna: C(0x93a8ff),
    altoDia: C(0xd6e2f0), altoNoche: C(0x4a5fa8), bajoDia: C(0xa8977a), bajoNoche: C(0x1c1d33) }

  /** Aplica la luz de una hora. Devuelve 0 de día y 1 de noche cerrada. */
  const aplicar = (alt: number, az: number) => {
    const altD = THREE.MathUtils.radToDeg(alt)
    const real = new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt))
    const dia = paso(altD, -7, 9), oro = (1 - paso(altD, 3, 26)) * paso(altD, -9, 2), luces = 1 - paso(altD, -5, 3), crep = paso(altD, -9, -1) * (1 - paso(altD, 2, 9))
    // con el sol muy bajo la sombra se vuelve infinita: se limita a 4°; de noche alumbra la luna
    if (altD > 0.5) { dir.copy(real); dir.y = Math.max(dir.y, 0.07); dir.normalize() } else dir.set(-0.45, 0.62, -0.64).normalize()
    u.sunPosition.value.copy(real); u.rayleigh.value = 1.1 + 1.5 * oro; u.mieCoefficient.value = 0.0035 + 0.004 * oro
    cielo.visible = altD > -9
    const un = (noche.material as THREE.ShaderMaterial).uniforms
    un.op.value = 1 - paso(altD, 1, 8); un.crep.value = paso(altD, -9, -1); un.sol.value.copy(real); noche.visible = altD < 8
    scene.background = cielo.visible ? null : TONO.noche
    bruma.color.copy(TONO.noche).lerp(TONO.dia.clone().lerp(TONO.oro, oro * 0.85), dia).lerp(TONO.crep, crep * 0.85)
    bruma.density = THREE.MathUtils.lerp(1 / 14000, THREE.MathUtils.lerp(1 / 30000, 1 / 19000, oro), dia)
    hemi.color.copy(TONO.altoNoche).lerp(TONO.altoDia, dia); hemi.groundColor.copy(TONO.bajoNoche).lerp(TONO.bajoDia, dia)
    hemi.color.lerp(TONO.altoCrep, crep * 0.7); hemi.intensity = 0.62 - 0.12 * dia + 0.75 * crep
    // con el sol bajo se compensa el ángulo para que techos y calles no queden apagados
    sol.intensity = altD > 0.5 ? 0.3 + Math.min(6.2, 2.3 / Math.sin(Math.max(alt, 0.12))) * paso(altD, -1, 8) : 0.5 - 0.3 * crep
    sol.color.copy(altD > 0.5 ? TONO.solDia.clone().lerp(TONO.solOro, oro * 0.8) : TONO.luna)
    const pleno = paso(altD, 16, 42)
    renderer.toneMappingExposure = 0.94 + 0.16 * luces - 0.1 * pleno
    uni.uNoche.value = luces
    sol.shadow.needsUpdate = true
    reflejar(altD, real); scene.environmentIntensity = 0.2 + 0.14 * dia - 0.12 * pleno
    return luces
  }

  const texel = new THREE.Vector3(), eje = new THREE.Matrix4(), inv = new THREE.Matrix4(), cero = new THREE.Vector3(), arriba = new THREE.Vector3(0, 1, 0)
  let extPrev = 0
  const previo = new THREE.Vector3(Infinity)
  /** La sombra sigue el punto de interés a saltos amplios, alineados a su rejilla para que no parpadee. */
  const seguir = (foco: THREE.Vector3, distancia: number) => {
    const ext = Math.pow(1.25, Math.ceil(Math.log(THREE.MathUtils.clamp(distancia * 1.05, 120, 2400)) / Math.log(1.25)))
    const sc = sol.shadow.camera
    if (ext !== extPrev) { sc.left = sc.bottom = -ext; sc.right = sc.top = ext; sc.updateProjectionMatrix(); extPrev = ext; sol.shadow.needsUpdate = true }
    eje.lookAt(dir, cero, arriba); inv.copy(eje).invert()
    const t = ((2 * ext) / lado) * Math.round(lado / 24)
    texel.copy(foco).applyMatrix4(inv); texel.x = Math.round(texel.x / t) * t; texel.y = Math.round(texel.y / t) * t; texel.applyMatrix4(eje)
    if (texel.distanceToSquared(previo) > 0.01) { previo.copy(texel); sol.shadow.needsUpdate = true }
    sol.target.position.copy(texel); sol.position.copy(texel).addScaledVector(dir, 3500)
  }
  const mover = (cam: THREE.Vector3, dt: number) => { cielo.position.set(cam.x, 0, cam.z); noche.position.copy(cam); u.time.value += dt }
  return { sol, aplicar, seguir, mover }
}
