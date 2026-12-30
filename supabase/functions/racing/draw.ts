// ================================================================
//  racing/draw.ts — ce que partagent les visuels F1 et MotoGP : fond, titre, formes. Le moteur et le texte : _shared/draw.ts.
//  Tout fait 1080 de large.
// ================================================================
import { FLAGS } from '../_shared/assets.ts'
import { DARK, esc, mix, r1, write } from '../_shared/draw.ts'
import { watermark } from '../_shared/watermark.ts'

export { clean, DARK, esc, INK, mix, on, r1, renderSvg, widthOf, write } from '../_shared/draw.ts'
export const W = 1080, PAD = 36
export const SOFT = '#A9B4C6'
export const accentOf = (isF1: boolean) => isF1 ? '#FF1E0F' : '#FF5A00'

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

// Fond, bandes de vitesse, damier, titre, et le filigrane de Francis sous le contenu. top : la ou commence le contenu.
export function sheet(o: { h: number; isF1: boolean; sport: string; title: string; note?: string; defs?: string }, body: string): string {
  const a = accentOf(o.isF1), H = Math.round(o.h + 50)
  const sport = write(PAD + 26, 112, o.sport, { size: o.isF1 ? 118 : 84, face: 'title' }), x = PAD + 26 + sport.width + 34
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>`
    + '<clipPath id="rond"><circle cx="256" cy="256" r="256"/></clipPath>'
    + `<linearGradient id="fond" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mix(DARK, a, 0.16)}"/><stop offset=".45" stop-color="${DARK}"/><stop offset="1" stop-color="${mix(DARK, '#22304D', 0.55)}"/></linearGradient>`
    + `<linearGradient id="fuite" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="1" stop-color="#FFFFFF" stop-opacity=".2"/></linearGradient>${o.defs || ''}</defs>`
    + `<rect width="${W}" height="${H}" fill="url(#fond)"/>`
    + `<path d="M760 0h70L${830 - H * 0.36} ${H}h-70ZM900 0h26L${926 - H * 0.36} ${H}h-26Z" fill="#FFFFFF" fill-opacity=".025"/>`
    + `<g transform="skewX(-14)"><path d="${checkers(866, 0, 11, 5, 28)}" fill="url(#fuite)"/></g>`
    + slant(PAD - 6, 30, 22, 96, a, 12) + sport.svg
    + write(x, o.note ? 76 : 98, o.title.toUpperCase(), { size: 50, face: 'title', max: W - PAD - x }).svg
    + (o.note ? write(x + 2, 116, o.note, { size: 30, fill: SOFT, max: W - PAD - x }).svg : '')
    + body + watermark(W, H, 66, 9) + '</svg>'
}
