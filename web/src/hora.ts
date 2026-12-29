import { solHoy } from './cielo'

const MIN = 300, MAX = 1380
const texto = (m: number) => `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')}`

/** Control de la hora: una naranja recorre la altura real del sol sobre la sierra; de noche sale la luna. */
export function controlHora(lat: number, lng: number, alCambiar: (min: number, alt: number, az: number) => void) {
  const svg = document.getElementById('sol-svg') as unknown as SVGSVGElement
  const barra = document.getElementById('hora') as HTMLInputElement, txt = document.getElementById('hora-txt')!, horas = document.getElementById('sol-horas')!
  const alturas = Array.from({ length: (MAX - MIN) / 10 + 1 }, (_, i) => solHoy(MIN + i * 10, lat, lng).alt)
  const cruce = (sube: boolean) => { for (let m = MIN; m < MAX; m++) { const a = solHoy(m, lat, lng).alt, b = solHoy(m + 1, lat, lng).alt; if (sube ? a < -0.0145 && b >= -0.0145 : a > -0.0145 && b <= -0.0145) return m } return NaN }
  horas.textContent = `Sale ${texto(cruce(true))}, se pone ${texto(cruce(false))}`
  let W = 344, H = 112
  const X = (m: number) => 18 + ((m - MIN) / (MAX - MIN)) * (W - 36), piso = () => H - 42, Y = (alt: number) => piso() - (alt / 1.5) * (H - 58)

  const dibujar = () => {
    const r = svg.getBoundingClientRect(); if (r.width) { W = r.width; H = r.height }
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`)
    const p = piso(), curva = alturas.map((a, i) => `${i ? 'L' : 'M'}${X(MIN + i * 10).toFixed(1)} ${Y(a).toFixed(1)}`).join('')
    const cresta = [0, 9, 4, 14, 8, 19, 11, 16, 6, 12, 5, 8, 3, 6, 2, 4, 1].map((h, i, l) => `L${((i / (l.length - 1)) * W).toFixed(1)} ${(p - h * 0.55).toFixed(1)}`).join('')
    svg.innerHTML = `<defs><linearGradient id="cielo-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0"/><stop offset="1"/></linearGradient></defs>
      <rect width="${W}" height="${p + 2}" fill="url(#cielo-g)"/>
      <g id="sol-estrellas" fill="#fff">${Array.from({ length: 22 }, (_, i) => `<circle cx="${(i * 97.3) % W}" cy="${((i * 41.7) % (p - 14)) + 4}" r="${0.7 + (i % 3) * 0.35}"/>`).join('')}</g>
      <path d="${curva}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2" stroke-dasharray="1 5" stroke-linecap="round"/>
      <g id="sol-astro"></g>
      <path d="M0 ${p}${cresta}L${W} ${H}L0 ${H}Z" fill="var(--cobalto)"/>`
    pintar()
  }
  const mezcla = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`
  const pintar = () => {
    const min = +barra.value, { alt, az } = solHoy(min, lat, lng), g = (alt * 180) / Math.PI
    const lim = (v: number) => Math.min(1, Math.max(0, v)), dia = lim((g + 6) / 14), oro = lim(1 - Math.abs(g - 3) / 16)
    const [a, b] = svg.querySelectorAll('stop')
    if (a) {
      a.setAttribute('stop-color', mezcla([13, 24, 74], [54, 128, 214], dia)); b.setAttribute('stop-color', dia > 0 ? mezcla(dia < 1 ? [58, 52, 110] : [158, 205, 240], [255, 178, 84], oro) : 'rgb(36,48,104)')
      ;(svg.querySelector('#sol-estrellas') as SVGElement).style.opacity = String(1 - dia)
      svg.querySelector('#sol-astro')!.innerHTML = g > -4
        ? `<g transform="translate(${X(min)} ${Y(alt)})"><circle r="13" fill="#ff8a00"/><path d="M-8.500-3a9 9 0 0 1 6-5.500" fill="none" stroke="#ffc72e" stroke-width="2.600" stroke-linecap="round"/><path d="M.5-12c1.500-6.500 7-9 13-8-1 6-6.500 9.500-13 8z" fill="#2f8f4e"/></g>`
        : `<g transform="translate(${X(min)} ${Math.min(piso() * 0.42, 30)})"><circle r="11" fill="#fff6dc"/><circle cx="4" cy="-3" r="2.200" fill="#dccfae"/><circle cx="-3.500" cy="3" r="3" fill="#dccfae"/></g>`
    }
    txt.textContent = texto(min); barra.setAttribute('aria-valuetext', texto(min))
    return { min, alt, az }
  }
  const aplicar = () => { const { min, alt, az } = pintar(); alCambiar(min, alt, az) }
  const poner = (m: number) => { barra.value = String(Math.min(MAX, Math.max(MIN, m))); aplicar() }
  barra.addEventListener('input', aplicar)
  document.getElementById('ahora')!.addEventListener('click', () => { const l = new Date(Date.now() - 6 * 3600000); poner(l.getUTCHours() * 60 + l.getUTCMinutes()) })
  new ResizeObserver(dibujar).observe(svg)
  dibujar()
  return { poner, aplicar, texto: () => texto(+barra.value) }
}
