import { defineConfig } from 'vite'

// base relativa: el visor funciona en GitHub Pages (https://usuario.github.io/montemorelos-3d/) o en cualquier subcarpeta.
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  build: { target: 'es2020', chunkSizeWarningLimit: 1200 },
})
