import * as THREE from 'three'

type Nivel = { geo: THREE.BufferGeometry; hasta: number; sombra?: boolean }
export type Punto = { x: number; y: number; z: number; giro?: number; sx?: number; sy?: number; sz?: number; color?: THREE.Color }

/** Zonas que ocupa un modelo hecho a mano: ahí no se plantan árboles. Cada modelo agrega la suya. */
export const reservado: ((x: number, z: number) => boolean)[] = []

/**
 * Instancias repartidas en cuadros con varios niveles de detalle. Cada cuadro muestra un solo nivel según
 * su distancia a la cámara, y Three.js descarta los que quedan fuera de vista.
 */
export class Mosaico {
  readonly grupo = new THREE.Group()
  private cuadros: { centro: THREE.Vector3; radio: number; mallas: THREE.InstancedMesh[] }[] = []
  private hasta: number[]

  constructor(puntos: Punto[], niveles: Nivel[], material: THREE.Material, lado = 260) {
    this.hasta = niveles.map(n => n.hasta)
    const celdas = new Map<string, Punto[]>()
    for (const p of puntos) {
      if (reservado.some(f => f(p.x, p.z))) continue
      const k = `${Math.floor(p.x / lado)},${Math.floor(p.z / lado)}`
      const c = celdas.get(k); if (c) c.push(p); else celdas.set(k, [p])
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Vector3(), t = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
    const conColor = puntos.some(p => p.color)
    for (const ps of celdas.values()) {
      const matriz = new THREE.InstancedBufferAttribute(new Float32Array(ps.length * 16), 16)
      const color = conColor ? new THREE.InstancedBufferAttribute(new Float32Array(ps.length * 3), 3) : null
      const caja = new THREE.Box3()
      ps.forEach((p, i) => {
        q.setFromAxisAngle(up, p.giro ?? 0); e.set(p.sx ?? 1, p.sy ?? p.sx ?? 1, p.sz ?? p.sx ?? 1)
        m.compose(t.set(p.x, p.y, p.z), q, e).toArray(matriz.array, i * 16)
        caja.expandByPoint(t)
        color?.setXYZ(i, p.color?.r ?? 1, p.color?.g ?? 1, p.color?.b ?? 1)
      })
      const centro = caja.getCenter(new THREE.Vector3()), radio = caja.getSize(t).length() / 2 + 10
      const mallas = niveles.map(n => {
        const im = new THREE.InstancedMesh(n.geo, material, ps.length)
        im.instanceMatrix = matriz; if (color) im.instanceColor = color
        im.boundingSphere = new THREE.Sphere(centro.clone(), radio)
        im.castShadow = !!n.sombra; im.receiveShadow = true; im.visible = false
        this.grupo.add(im); return im
      })
      this.cuadros.push({ centro, radio, mallas })
    }
  }

  actualizar(cam: THREE.Vector3) {
    for (const c of this.cuadros) {
      const d = Math.max(0, cam.distanceTo(c.centro) - c.radio)
      let n = this.hasta.findIndex(h => d < h)
      c.mallas.forEach((m, i) => { m.visible = i === n })
    }
  }
}

/** Rejilla de ocupación para preguntar rápido si un punto está junto a una calle, un negocio o un edificio. */
export class Rejilla {
  private datos: Uint8Array; private nx: number; private nz: number
  constructor(private x0: number, private z0: number, x1: number, z1: number, private celda: number) {
    this.nx = Math.ceil((x1 - x0) / celda); this.nz = Math.ceil((z1 - z0) / celda); this.datos = new Uint8Array(this.nx * this.nz)
  }
  marcar(x: number, z: number, r: number) {
    const i0 = Math.max(0, Math.floor((x - r - this.x0) / this.celda)), i1 = Math.min(this.nx - 1, Math.floor((x + r - this.x0) / this.celda))
    const j0 = Math.max(0, Math.floor((z - r - this.z0) / this.celda)), j1 = Math.min(this.nz - 1, Math.floor((z + r - this.z0) / this.celda))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * this.nx + i; if (this.datos[k] < 255) this.datos[k]++ }
  }
  en(x: number, z: number) {
    const i = Math.floor((x - this.x0) / this.celda), j = Math.floor((z - this.z0) / this.celda)
    return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? 0 : this.datos[j * this.nx + i]
  }
}
