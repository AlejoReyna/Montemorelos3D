import * as THREE from 'three'
import type { AlturaEn, Meta } from './comun'

/** Tiende un lienzo pintado sobre los mismos triángulos del terreno. zona: oeste, norte, este, sur. */
export function tender(meta: Meta, alturaEn: AlturaEn, [X0, Z0, X1, Z1]: number[], c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16
  const { celda } = meta.terreno, [mx, mz] = meta.extension, i0 = Math.floor((X0 - mx) / celda), i1 = Math.ceil((X1 - mx) / celda), j0 = Math.floor((Z0 - mz) / celda), j1 = Math.ceil((Z1 - mz) / celda)
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], n = i1 - i0 + 1
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const x = mx + i * celda, z = mz + j * celda; pos.push(x, alturaEn(x, z) + 0.09, z); uv.push((x - X0) / (X1 - X0), 1 - (z - Z0) / (Z1 - Z0))
    if (i < i1 && j < j1) { const a = (j - j0) * n + i - i0; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1) }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals()
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
  m.receiveShadow = true; m.renderOrder = 1; return m
}
