// ================================================================
//  _shared/draw.ts — ce que partagent toutes les images dessinees par le bot (classements, calendriers, titre
//  des photos) : moteur SVG -> PNG, texte mesure, couleurs.
//  Best-effort : au moindre souci renderSvg rend null et la publication part sans ce dessin.
// ================================================================
import { initWasm, Resvg } from 'https://esm.sh/@resvg/resvg-wasm@2.6.2'
import { FONTS, LETTERS, WIDTHS } from './assets.ts'

export const INK = '#FFFFFF', DARK = '#090D16'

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

// Photo que le moteur n'a pas su lire : a sa place, le fond uni se voit tout le long du bord du bas (le titre voile celui du haut).
const hollow = (p: Uint8Array, width: number) => { for (let i = p.length / 4 - width; i < p.length / 4; i += 5) if (rgb(DARK).some((v, k) => p[i * 4 + k] !== v)) return false; return true }
// photo : le dessin est pose sur une photo ; null si elle manque a l'image.
export const renderSvg = (svg: string, width = 1440, photo = false) => draw(svg, width, photo, false)
// Les points eux-memes (rouge, vert, bleu, transparence), sans les ranger en PNG : pour la video des podcasts.
export const renderPixels = (svg: string, width: number, photo = false) => draw(svg, width, photo, true)
async function draw(svg: string, width: number, photo: boolean, raw: boolean): Promise<Uint8Array | null> {
  try {
    if (!await engine()) return null
    const image = new Resvg(svg, { background: DARK, fitTo: { mode: 'width', value: width }, font: { fontBuffers: fonts(), defaultFontFamily: 'Barlow Condensed', loadSystemFonts: false } }).render(), pixels = photo || raw ? image.pixels : null
    if (photo && hollow(pixels!, image.width)) { console.error('renderSvg: photo illisible'); return null }
    return raw ? pixels : image.asPng()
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
