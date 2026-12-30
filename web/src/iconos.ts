// Pictogramas de 24 x 24. Los de negocios son rellenos y se usan igual en los filtros y en los puntos del mapa.
export const GRUPO: Record<string, string> = {
  comida: 'M7 3v6a2 2 0 0 0 1.4 1.9V21h2.2V10.900A2 2 0 0 0 12 9V3h-1.300v5h-1V3H8.700v5h-.9V3zM15 3c-1 1.600-1.500 4-1.500 7v3h1.700v8h2.200V3z',
  tiendas: 'M8 8V7a4 4 0 0 1 8 0v1h3l1 13H4L5 8zm2 0h4V7a2 2 0 0 0-4 0z',
  salud: 'M9.500 3h5v6.500H21v5h-6.500V21h-5v-6.500H3v-5h6.500z',
  educacion: 'M12 4 1.500 9 12 14l8-3.800V16h1.800V9zM5.500 12.800V17c1.700 1.700 4 2.500 6.500 2.500s4.800-.8 6.500-2.500v-4.200L12 16z',
  servicios: 'M20.500 7.200 17.300 10.400 13.600 6.700 16.800 3.500a5.500 5.500 0 0 0-7.300 7L3 17l4 4 6.500-6.500a5.500 5.500 0 0 0 7-7.300z',
  hospedaje: 'M2.500 5h2.200v8H12V8h6a3.500 3.500 0 0 1 3.500 3.500V19h-2.200v-3H4.700v3H2.500zM8.300 7.500a2.200 2.200 0 1 1 0 4.400 2.200 2.200 0 0 1 0-4.400z',
  cultura: 'M11 2h2v2h2v2h-2v2.500l5 3.500v9h-4.500v-4a1.500 1.500 0 0 0-3 0v4H6v-9l5-3.500V6H9V4h2z',
  deporte: 'M12 2.500 5 12h3.500L4 18h6.800v3.500h2.400V18H20l-4.500-6H19z',
  gobierno: 'M12 2.500 3 7.500V10h18V7.500zM5 11.500h2.600V17H5zm5.700 0h2.600V17h-2.600zm5.700 0H19V17h-2.600zM3 18.500h18V21H3z',
  bancos: 'M2 6.5A1.5 1.5 0 0 1 3.5 5h17A1.5 1.5 0 0 1 22 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 17.5zM12 8.6a3.4 3.4 0 1 0 0 6.8a3.4 3.4 0 1 0 0-6.8zM5.8 10.8a1.2 1.2 0 1 0 0 2.4a1.2 1.2 0 1 0 0-2.4zM18.2 10.8a1.2 1.2 0 1 0 0 2.4a1.2 1.2 0 1 0 0-2.4z',
}
export const pictograma = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${d}"/></svg>`
