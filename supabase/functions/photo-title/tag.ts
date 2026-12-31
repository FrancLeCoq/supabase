// ================================================================
//  photo-title/tag.ts — ce qui s'ecrit sur une photo publiee : son titre en haut a gauche (gyrophare rouge, texte
//  blanc sur un voile sombre ; la traduction en dessous, plus petite et en italique), son auteur en petit en bas a gauche, le filigrane de Francis en bas a droite.
//  La photo n'est jamais coupee.
// ================================================================
import { clean, esc, r1, widthOf, write } from '../_shared/draw.ts'
import { watermark } from '../_shared/watermark.ts'

export interface Size { w: number; h: number }
// Taille lue dans l'en-tete, sans decoder la photo. null : le moteur la dessinerait mal ou pas du tout
// (ni JPEG ni PNG, couleurs d'imprimerie, photo a tourner). Repassee par Telegram, elle devient lisible.
export function sizeOf(b: Uint8Array): Size | null {
  const n = (i: number) => b[i] << 8 | b[i + 1]
  if (b[0] === 0x89 && b[1] === 0x50) return { w: n(16) * 65536 + n(18), h: n(20) * 65536 + n(22) }
  let turned = false
  for (let i = 2; b[0] === 0xff && b[1] === 0xd8 && i + 9 < b.length && b[i] === 0xff;) {
    const m = b[i + 1], end = i + 2 + n(i + 2)
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return turned || b[i + 9] === 4 || !n(i + 5) || !n(i + 7) ? null : { h: n(i + 5), w: n(i + 7) }
    // EXIF : la marque 0x0112 donne le sens de la photo (1 = droite).
    if (m === 0xe1 && b[i + 4] === 0x45 && b[i + 5] === 0x78) {
      const t = i + 10, little = b[t] === 0x49, u = (at: number) => little ? b[at] | b[at + 1] << 8 : n(at), first = t + (little ? u(t + 4) : u(t + 6)), count = u(first)
      for (let k = 0; k < count && first + 2 + k * 12 + 10 < end; k++) if (u(first + 2 + k * 12) === 0x112) turned = u(first + 10 + k * 12) > 1
    }
    i = end
  }
  return null
}

// Coupe le titre en une ou deux lignes de longueurs proches. Les petits mots ne restent pas seuls en bout de ligne.
export function split(text: string, size: number, max: number, face: 'bold' | 'title' = 'bold'): string[] {
  if (widthOf(text, size, face) <= max) return [text]
  const words = text.split(' '), LINK = /^(de|du|des|la|le|les|l'|un|une|à|au|aux|en|et|sur|par|pour|the|a|an|of|to|in|on|and|for|at|by|\d+)$/i
  let best: string[] = [], least = Infinity
  for (let i = 1; i < words.length; i++) {
    const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')], wide = Math.max(...two.map((l) => widthOf(l, size, face)))
    const cost = wide + (LINK.test(words[i - 1]) ? size : 0)
    if (cost < least) { best = two; least = cost }
  }
  return best.length ? best : [text]
}

// Gyrophare, dessine dans un carre de 64.
const SIREN = '<g fill="#FF3B30"><path d="M14 46V34a18 18 0 0 1 36 0v12z"/><rect x="8" y="49" width="48" height="9" rx="3"/></g>'
  + '<path d="M22 42v-8a10 10 0 0 1 10-10" fill="none" stroke="#FFFFFF" stroke-opacity=".85" stroke-width="4" stroke-linecap="round"/>'
  + '<g fill="none" stroke="#FF3B30" stroke-width="5" stroke-linecap="round"><path d="M32 10V4M50 16l4-5M14 16l-4-5M57 32h5M7 32H2"/></g>'

// Dessin complet, la photo comprise. title : le titre, puis sa traduction sur une seconde ligne ; vide : l'auteur et le filigrane seulement. credit : auteur, licence et source.
export function tagSvg(photo: { href: string; w: number; h: number }, title: string, credit = ''): { svg: string; width: number } {
  const k = 1280 / Math.max(photo.w, photo.h), W = Math.round(photo.w * k), H = Math.round(photo.h * k)
  const unit = Math.min(W, H * 1.25), pad = Math.round(unit * 0.04), mark = unit * 0.115, gap = unit * 0.022, [text, under = ''] = title.split('\n').map(clean)
  // L'auteur : tout en bas a gauche, sans jamais passer sous le filigrane, sur un petit fond sombre.
  const small = Math.round(unit * 0.025), foot = H - gap - small * 0.35, author = credit ? write(gap * 1.3, foot, credit, { size: small, max: W - mark - gap * 4, opacity: 0.85 }) : null
  const plate = author ? `<rect x="${r1(gap * 0.7)}" y="${r1(foot - small * 1.08)}" width="${r1(author.width + gap * 1.2)}" height="${r1(small * 1.5)}" rx="${r1(small * 0.35)}" fill="#05070C" fill-opacity=".5"/>` : ''
  let over = ''
  if (text) {
    let size = Math.round(unit * 0.082)
    const icon = () => size * 1.02, room = () => W - pad * 2 - icon() - size * 0.24
    let lines = split(text, size, room())
    while (size > unit * 0.045 && lines.some((l) => widthOf(l, size, 'bold') > room())) { size -= 1; lines = split(text, size, room()) }
    const step = size * 1.04, first = pad + size * 0.86, x = pad + icon() + size * 0.24, last = first + step * (lines.length - 1)
    // La traduction : une ligne, ou deux si la photo est etroite.
    let low = Math.max(size * 0.56, unit * 0.036), more = under ? split(under, low, room(), 'title') : []
    while (low > unit * 0.026 && more.some((l) => widthOf(l, low, 'title') > room())) { low -= 1; more = split(under, low, room(), 'title') }
    const next = last + low * 1.32, veil = Math.min(H, (more.length ? next + low * 1.1 * (more.length - 1) : last) + size * 1.9)
    over = `<rect width="${W}" height="${r1(veil)}" fill="url(#v)"/>`
      + `<g transform="translate(${pad} ${r1(first - size * 0.86)}) scale(${(icon() / 64).toFixed(4)})">${SIREN}</g>`
      + lines.map((l, i) => `<text x="${r1(x)}" y="${r1(first + i * step)}" font-family="Barlow Condensed" font-weight="700" font-size="${size}" fill="#FFFFFF">${esc(l)}</text>`).join('')
      + more.map((l, i) => write(x, next + i * low * 1.1, l, { size: low, face: 'title', opacity: 0.88 }).svg).join('')
  }
  return { width: W, svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`
    + '<defs><linearGradient id="v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05070C" stop-opacity=".9"/><stop offset=".58" stop-color="#05070C" stop-opacity=".6"/><stop offset="1" stop-color="#05070C" stop-opacity="0"/></linearGradient></defs>'
    + `<image xlink:href="${photo.href}" width="${W}" height="${H}" preserveAspectRatio="none"/>` + over + plate + (author?.svg || '') + watermark(W, H, mark, gap) + '</svg>' }
}
