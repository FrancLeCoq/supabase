// ================================================================
//  photo-title/place.ts — ou ecrire le titre : l'endroit qui cache le moins les visages et ce que la photo raconte.
//  Essaie les quatre coins, une a trois lignes, plusieurs tailles, et garde le moins genant. Sans reperes (IA muette) : en haut a gauche.
// ================================================================
import { widthOf } from '../_shared/draw.ts'

// Ce qui doit rester visible, en fractions de la photo. face : un visage ; key : geste ou objet qui fait l'actu ; text : logo ou inscription.
export interface Spot { kind: 'face' | 'key' | 'text'; x: number; y: number; w: number; h: number }
export interface Box { x: number; y: number; w: number; h: number }
// fade : largeur et hauteur du degrade autour du texte, raccourci pour ne pas assombrir un visage voisin.
export interface Place extends Box { top: boolean; left: boolean; size: number; low: number; lines: string[]; more: string[]; indent: number; fade: { side: number; deep: number } }

// Coupe un texte en n lignes de longueurs proches, sans petit mot seul en bout de ligne ni signe en debut de ligne. null : pas assez de mots.
const LINK = /^(de|du|des|la|le|les|l'|un|une|à|au|aux|en|et|sur|par|pour|dans|the|a|an|of|to|in|on|and|for|at|by|[«–-]|\d+)$/i
export function wrap(text: string, n: number, size: number, face: 'bold' | 'title' = 'bold'): string[] | null {
  const words = text.split(' ')
  if (words.length < n) return null
  let best: string[] | null = null, least = Infinity
  const go = (from: number, left: number, made: string[], wide: number, cost: number) => {
    if (wide + cost >= least) return
    if (left === 1) { const last = words.slice(from).join(' '), all = Math.max(wide, widthOf(last, size, face)) + cost; if (all < least) { least = all; best = [...made, last] } return }
    for (let i = from + 1; i <= words.length - left + 1; i++) { const line = words.slice(from, i).join(' '); go(i, left - 1, [...made, line], Math.max(wide, widthOf(line, size, face)), cost + (/^[:;?!»%€$–-]/.test(words[i]) ? size * 9 : LINK.test(words[i - 1]) ? size * 2.5 : 0)) }
  }
  go(0, n, [], 0, 0)
  return best
}
// Lignes inegales : un mot seul entre deux longues lignes se lit mal.
const ragged = (lines: string[], size: number) => lines.length < 2 ? 0 : 1 - Math.min(...lines.map((l) => widthOf(l, size, 'bold'))) / widest(lines, size, 'bold')
const widest = (lines: string[], size: number, face: 'bold' | 'title') => Math.max(0, ...lines.map((l) => widthOf(l, size, face)))

// Part d'un repere cachee par un rectangle, de 0 a 1.
const hidden = (r: Box, s: Box) => Math.max(0, Math.min(r.x + r.w, s.x + s.w) - Math.max(r.x, s.x)) * Math.max(0, Math.min(r.y + r.h, s.y + s.h) - Math.max(r.y, s.y)) / Math.max(1, s.w * s.h)
const grow = (r: Box, by: number): Box => ({ x: r.x - by, y: r.y - by, w: r.w + by * 2, h: r.h + by * 2 })
// touch : gene d'un simple contact ; cover : gene si tout est cache. Un front effleure gene deja, un grand objet beaucoup moins.
const WEIGHT = { face: { touch: 0.9, cover: 6 }, key: { touch: 0.08, cover: 2.2 }, text: { touch: 0.12, cover: 1 } }

// Degrade ample par defaut ; un visage juste a cote, ou juste au-dessus ou au-dessous, l'arrete a son bord.
function fadeOf(b: Box, top: boolean, left: boolean, size: number, near: Box[]) {
  let side = size * 3.2, deep = size * 1.35
  for (const s of near) {
    const dx = left ? s.x - (b.x + b.w) : b.x - (s.x + s.w), dy = top ? s.y - (b.y + b.h) : b.y - (s.y + s.h)
    if (dx >= -size * 0.2 && dy < deep) side = Math.min(side, Math.max(size * 0.8, dx + size * 0.5))
    else if (dy >= -size * 0.2 && dx < side) deep = Math.min(deep, Math.max(size * 0.6, dy + size * 0.3))
  }
  return { side, deep }
}
// room : place a laisser en bas, pour l'auteur (hauteur) et le filigrane (largeur).
export function place(W: number, H: number, text: string, under: string, spots: Spot[], room: { foot: number; mark: number }): Place {
  const unit = Math.min(W, H * 1.25), pad = Math.round(unit * 0.04), marks = spots.map((s) => ({ kind: s.kind, x: s.x * W, y: s.y * H, w: s.w * W, h: s.h * H }))
  let best: Place | null = null, least = Infinity
  for (const scale of [1, 0.92, 0.84, 0.76, 0.68, 0.6, 0.54]) for (const n of [1, 2, 3]) {
    const size = Math.round(unit * 0.082 * scale), indent = size * 1.26, lines = wrap(text, n, size)
    if (!lines) continue
    const wide = widest(lines, size, 'bold'), low = Math.max(size * 0.56, unit * 0.034)
    for (const top of [true, false]) {
      const free = W - pad - (top ? pad : room.mark) - indent
      if (wide > free) continue
      // La traduction suit la largeur du titre ; a defaut, le moins de lignes possible.
      let more: string[] = []
      for (let m = 1; under && m <= 3; m++) { const cut = wrap(under, m, low, 'title'); if (!cut) break; if (widest(cut, low, 'title') <= free) more = cut; if (widest(cut, low, 'title') <= Math.min(free, Math.max(wide * 1.1, unit * 0.3))) break }
      if (under && !more.length) continue
      const w = indent + Math.max(wide, widest(more, low, 'title')), h = size * (0.86 + 1.04 * (n - 1)) + (more.length ? low * (1.32 + 1.1 * (more.length - 1)) : 0) + size * 0.2
      if (h > H * 0.6) continue
      for (const left of [true, false]) {
        const box = { x: left ? pad : W - w - (top ? pad : room.mark), y: top ? pad : H - pad * 0.7 - room.foot - h, w, h }
        // Le texte lui-meme, puis l'ombre qui l'entoure, bien moins genante.
        const tight = grow(box, size * 0.1), shade = grow(box, size * 1.1)
        const cost = marks.reduce((c, s) => { const a = hidden(tight, s), g = WEIGHT[s.kind]; return c + (a > 0.02 ? g.touch : 0) + a * g.cover + hidden(shade, s) * g.cover * 0.07 }, 0)
          + (top ? 0 : 0.1) + (left ? 0 : 0.12) + [0, 0.05, 0.16][n - 1] + ragged(lines, size) * 0.14 + (1 - scale) * 0.9 + Math.max(0, more.length - n) * 0.04
        if (cost < least - 1e-9) { least = cost; best = { ...box, top, left, size, low, lines, more, indent, fade: fadeOf(box, top, left, size, marks.filter((s) => s.kind === 'face')) } }
      }
    }
  }
  // Un mot trop long pour la photo : ecrit en petit, il depasse plutot que de manquer.
  const size = Math.round(unit * 0.045), low = unit * 0.03
  return best || { x: pad, y: pad, w: W - pad * 2, h: size * 2, top: true, left: true, fade: { side: W, deep: size * 1.35 }, size, low, lines: wrap(text, 2, size) || [text], more: under ? wrap(under, 2, low, 'title') || [under] : [], indent: size * 1.26 }
}
