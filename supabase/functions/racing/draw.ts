// ================================================================
//  racing/draw.ts — ce que partagent les visuels F1 et MotoGP : moteur SVG -> PNG, texte mesure, fond, titre.
//  Tout fait 1080 de large. Best-effort : au moindre souci renderSvg rend null et le texte part sans image.
// ================================================================
import { initWasm, Resvg } from 'https://esm.sh/@resvg/resvg-wasm@2.6.2'
import { FLAGS, FONTS, LETTERS, WIDTHS } from './assets.ts'

export const W = 1080, PAD = 36
export const INK = '#FFFFFF', SOFT = '#A9B4C6', DARK = '#090D16'
export const accentOf = (isF1: boolean) => isF1 ? '#FF1E0F' : '#FF5A00'

// -- Moteur (charge une fois par instance) -----------------------
let ready: Promise<boolean> | null = null
const engine = () => ready ||= (async () => {
  try {
    const res = await fetch('https://esm.sh/@resvg/resvg-wasm@2.6.2/index_bg.wasm')
    if (!res.ok) throw new Error('HTTP ' + res.status)
    await initWasm(res)
    return true
  } catch (e) { console.error('resvg initWasm', String(e)); ready = null; return false }
})()
let faces: Uint8Array[] | null = null
const fonts = () => faces ||= Object.values(FONTS).map((b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0)))

export async function renderSvg(svg: string, width = 1440): Promise<Uint8Array | null> {
  try {
    if (!await engine()) return null
    return new Resvg(svg, { background: DARK, fitTo: { mode: 'width', value: width }, font: { fontBuffers: fonts(), defaultFontFamily: 'Barlow Condensed', loadSystemFonts: false } }).render().asPng()
  } catch (e) { console.error('renderSvg', String(e)); return null }
}

// -- Texte -------------------------------------------------------
type Face = keyof typeof FONTS
const STYLE: Record<Face, string> = { text: 'font-weight="600"', bold: 'font-weight="700"', title: 'font-weight="800" font-style="italic"' }
const INDEX = new Map([...LETTERS].map((c, i) => [c, i * 2]))
export const esc = (s: string) => (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// Une lettre absente de la police perd son accent, ou disparait (emoji).
export const clean = (s: string) => [...String(s || '').normalize('NFC')].map((c) => INDEX.has(c) ? c : [...c.normalize('NFKD')].filter((d) => INDEX.has(d)).join('')).join('').replace(/\s+/g, ' ').trim()
export const widthOf = (s: string, size: number, face: Face = 'text') => [...s].reduce((n, c) => n + parseInt(WIDTHS[face].slice(INDEX.get(c) ?? 0, (INDEX.get(c) ?? 0) + 2), 36), 0) * size / 1000
interface Look { size: number; face?: Face; fill?: string; anchor?: 'start' | 'middle' | 'end'; max?: number; opacity?: number }
// max : le texte rapetisse pour y tenir (jusqu'a 70 %), puis se coupe. Rend aussi la largeur obtenue.
export function write(x: number, y: number, text: string, o: Look): { svg: string; width: number } {
  const face = o.face || 'text'
  let s = clean(text), size = o.size
  if (o.max) {
    size = Math.max(o.size * 0.7, Math.min(o.size, o.size * o.max / Math.max(1, widthOf(s, o.size, face))))
    if (widthOf(s, size, face) > o.max + 1) { while (s && widthOf(s + '…', size, face) > o.max) s = s.slice(0, -1).trimEnd(); s += '…' }
  }
  return {
    width: widthOf(s, size, face),
    svg: `<text x="${r1(x)}" y="${r1(y)}" font-family="Barlow Condensed" ${STYLE[face]} font-size="${r1(size)}" fill="${o.fill || INK}"${o.anchor ? ` text-anchor="${o.anchor}"` : ''}${o.opacity ? ` opacity="${o.opacity}"` : ''}>${esc(s)}</text>`,
  }
}
export const r1 = (n: number) => Math.round(n * 10) / 10

// -- Couleurs ----------------------------------------------------
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
export const mix = (a: string, b: string, part: number) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * part).toString(16).padStart(2, '0')).join('') }
const light = (hex: string) => { const [r, g, b] = rgb(hex).map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
export const on = (bg: string) => light(bg) > 0.3 ? '#0A0E17' : '#FFFFFF'   // encre lisible sur un aplat

// -- Formes ------------------------------------------------------
// Rectangle penche, comme les bandeaux de la television.
export const slant = (x: number, y: number, w: number, h: number, fill: string, lean = 14) => `<path d="M${r1(x + lean)} ${r1(y)}H${r1(x + w)}L${r1(x + w - lean)} ${r1(y + h)}H${r1(x)}Z" fill="${fill}"/>`
export const flag = (code: string, cx: number, cy: number, r: number) => FLAGS[code]
  ? `<circle cx="${cx}" cy="${cy}" r="${r + 2.5}" fill="#FFFFFF" fill-opacity=".9"/><g transform="translate(${r1(cx - r)} ${r1(cy - r)}) scale(${(r / 256).toFixed(4)})" clip-path="url(#rond)">${FLAGS[code]}</g>` : ''
function checkers(x: number, y: number, cols: number, rows: number, size: number): string {
  let d = ''
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) if ((i + j) % 2 === 0) d += `M${x + i * size} ${y + j * size}h${size}v${size}h-${size}z`
  return d
}

// Fond, bandes de vitesse, damier et titre. top : la ou commence le contenu.
export function sheet(o: { h: number; isF1: boolean; sport: string; title: string; note?: string; defs?: string }, body: string): string {
  const a = accentOf(o.isF1), H = Math.round(o.h)
  const sport = write(PAD + 26, 112, o.sport, { size: o.isF1 ? 118 : 84, face: 'title' }), x = PAD + 26 + sport.width + 34
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>`
    + '<clipPath id="rond"><circle cx="256" cy="256" r="256"/></clipPath>'
    + `<linearGradient id="fond" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mix(DARK, a, 0.16)}"/><stop offset=".45" stop-color="${DARK}"/><stop offset="1" stop-color="${mix(DARK, '#22304D', 0.55)}"/></linearGradient>`
    + `<linearGradient id="fuite" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="1" stop-color="#FFFFFF" stop-opacity=".2"/></linearGradient>${o.defs || ''}</defs>`
    + `<rect width="${W}" height="${H}" fill="url(#fond)"/>`
    + `<path d="M760 0h70L${830 - H * 0.36} ${H}h-70ZM900 0h26L${926 - H * 0.36} ${H}h-26Z" fill="#FFFFFF" fill-opacity=".025"/>`
    + `<g transform="skewX(-14)"><path d="${checkers(866, 0, 11, 5, 28)}" fill="url(#fuite)"/></g>`
    + slant(PAD - 6, 30, 22, 96, a, 12) + sport.svg
    + write(x, o.note ? 76 : 98, o.title.toUpperCase(), { size: 50, face: 'title', max: W - PAD - x }).svg
    + (o.note ? write(x + 2, 116, o.note, { size: 30, fill: SOFT, max: W - PAD - x }).svg : '')
    + body + '</svg>'
}
