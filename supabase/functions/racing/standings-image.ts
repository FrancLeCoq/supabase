// ================================================================
//  racing/standings-image.ts — classements F1 et MotoGP en image.
//    pilotes, course, sprint, qualifs : un podium, puis deux colonnes ; la couleur de l'ecurie remplit la
//      case, donc deux coequipiers se reperent d'un coup d'oeil
//    constructeurs : le leader en grand avec ses deux pilotes, puis une barre de points par ecurie
//  On part du texte EN deja mis en forme ; il reste publie tel quel si l'image echoue.
// ================================================================
import { DARK, mix, on, PAD, r1, renderSvg, sheet, SOFT, W, widthOf, write } from './draw.ts'
import { type Team, teamOf } from './teams.ts'

const NL = String.fromCharCode(10)

// -- Lecture du classement dans le texte EN ----------------------
export type StKind = 'we' | 'course' | 'constructors'
// extra : temps ou ecart, quand la source le donne.
export type Row = { pos: number; name: string; team: string; points: string; sub?: string; extra?: string }
// Retire un préfixe de position en emojis keycap (1️⃣, 🔟, 1️⃣1️⃣…).
const KEYCAP_PREFIX = /^[\s]*(?:[0-9️⃣]|\u{1F51F})+\s*/u
// Vrai si la ligne débute par une position en keycap (ligne de classement).
export function isStandingLine(line: string): boolean {
  return KEYCAP_PREFIX.test(line)
}
function stripKeycap(line: string): string | null {
  const m = line.match(KEYCAP_PREFIX)
  if (!m) return null
  return line.slice(m[0].length).trim()
}
// kind 'we' -> "I. Nom, Écurie - 208p" ; 'course'/qualifs -> "Nom (Écurie)" ;
// 'constructors' -> "Écurie - 512p | Pilote1 & Pilote2".
export function parseStandings(enText: string, kind: StKind): Row[] {
  const rows: Row[] = []
  const lines = (enText || '').split(NL)
  for (const raw of lines) {
    const content = stripKeycap(raw)
    if (!content) continue
    if (kind === 'we') {
      const pm = content.match(/[-–]\s*(\d+)\s*p\b/i)
      const points = pm ? pm[1] : ''
      let rest = pm ? content.slice(0, pm.index).trim() : content
      rest = rest.replace(/[-–]\s*$/, '').trim()
      const ci = rest.lastIndexOf(',')
      const name = ci >= 0 ? rest.slice(0, ci).trim() : rest
      const team = ci >= 0 ? rest.slice(ci + 1).trim() : ''
      if (name) rows.push({ pos: rows.length + 1, name, team, points })
    } else if (kind === 'constructors') {
      const bar = content.indexOf('|')
      const left = (bar >= 0 ? content.slice(0, bar) : content).trim()
      const drivers = bar >= 0 ? content.slice(bar + 1).trim() : ''
      const pm = left.match(/[-–]\s*(\d+)\s*p\b/i)
      const points = pm ? pm[1] : ''
      let name = pm ? left.slice(0, pm.index).trim() : left
      name = name.replace(/[-–]\s*$/, '').trim()
      if (name) rows.push({ pos: rows.length + 1, name, team: name, points, sub: drivers })
    } else {
      const tm = content.match(/\(([^)]+)\)/)
      const team = tm ? tm[1].trim() : ''
      const name = (tm ? content.slice(0, tm.index) : content).trim()
      const extra = tm ? content.slice(tm.index! + tm[0].length).replace(/^[\s\-–—:|]+/, '').trim() : ''
      if (name) rows.push({ pos: rows.length + 1, name, team, points: '', ...(extra && extra.length <= 14 ? { extra } : {}) })
    }
    if (rows.length >= 24) break
  }
  return rows
}

// -- Dessin ------------------------------------------------------
const MEDAL = ['#FFD24A', '#D5DCE6', '#E0955A']
const split = (name: string) => { const [first, ...rest] = name.trim().split(/\s+/); return rest.length ? { first, last: rest.join(' ') } : { first: '', last: first || '' } }
const short = (name: string) => { const { first, last } = split(name); return (first ? first[0] + '. ' : '') + last }
const pts = (n: string) => n ? n + ' pts' : ''

// Casque de profil aux couleurs de l'ecurie : 100 de large, tourne vers la droite.
function helmet(x: number, y: number, size: number, t: Team, flip = false): string {
  const dark = mix(t.main, '#000000', 0.35), glow = mix(t.main, '#FFFFFF', 0.45)
  return `<g transform="translate(${r1(flip ? x + size : x)} ${r1(y)}) scale(${r1(flip ? -size : size) / 100} ${size / 100})">`
    + `<path d="M50 4C22 4 5 24 5 50c0 15 4 27 11 36 2 3 5 4 9 4h34c7 0 11-3 13-9l2-7 13-2c4-1 6-3 7-7 2-9 1-20-3-30C85 16 71 4 50 4Z" fill="${t.main}"/>`
    + `<path d="M16 86c2 3 5 4 9 4h34c7 0 11-3 13-9l2-7H58c-9 0-15 3-21 6-7 4-14 5-21 6Z" fill="${dark}"/>`
    + `<path d="M7 38C16 18 34 9 56 10c10 0 18 3 24 8-9-2-18-2-28 1-17 4-31 12-46 27 0-3 0-5 1-8Z" fill="${t.trim}"/>`
    + `<path d="M93 38 60 36c-8 0-13 5-13 12v2c0 7 5 12 12 12h36c1-8 1-16-2-24Z" fill="#0B0F18"/>`
    + `<path d="M90 41 62 40c-6 0-10 3-10 8h41c-1-3-2-5-3-7Z" fill="#5E7391" fill-opacity=".75"/>`
    + `<path d="M12 50c0-13 6-24 16-31-6 9-9 20-9 32 0 10 2 18 5 25-8-6-12-15-12-26Z" fill="${glow}" fill-opacity=".45"/></g>`
}

// Une marche du podium : le vainqueur est au centre, plus haut.
function step(r: Row, x: number, y: number, w: number, h: number, isF1: boolean, id: string): { svg: string; defs: string } {
  const t = teamOf(r.team, isF1), { first, last } = split(r.name), top = r.pos === 1, whole = first.length > 2, cx = x + w / 2, size = top ? 132 : 104, medal = MEDAL[r.pos - 1], value = r.points ? pts(r.points) : r.extra || ''
  const y0 = y + (top ? 160 : 132)
  return {
    defs: `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(DARK, t.main, 0.72)}"/><stop offset=".55" stop-color="${mix(DARK, t.main, 0.3)}"/><stop offset="1" stop-color="${mix(DARK, t.main, 0.14)}"/></linearGradient>`,
    svg: `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="20" fill="url(#${id})"/><path d="M${r1(x + 2.7)} ${y + h - 10}H${r1(x + w - 2.7)}A20 20 0 0 1 ${r1(x + w - 20)} ${y + h}H${r1(x + 20)}A20 20 0 0 1 ${r1(x + 2.7)} ${y + h - 10}Z" fill="${t.main}"/>`
      + write(x + 20, y + (top ? 112 : 92), String(r.pos), { size: top ? 122 : 96, face: 'title', fill: medal }).svg
      + helmet(x + w - size - 22, y + 18, size, t)
      + (whole ? write(cx, y0 + 24, first, { size: 26, fill: mix(t.main, '#FFFFFF', 0.72), anchor: 'middle', max: w - 40 }).svg : '')
      + write(cx, y0 + (whole ? 68 : 56), (whole ? last : short(r.name)).toUpperCase(), { size: top ? 50 : 42, face: 'title', anchor: 'middle', max: w - 32 }).svg
      + chip(cx, y0 + (whole ? 84 : 76), t, w - 40)
      + (value ? write(cx, y0 + (whole ? 168 : 164), value, { size: top ? 46 : 38, face: 'bold', anchor: 'middle', max: w - 32 }).svg : ''),
  }
}
// Etiquette de l'ecurie : son nom sur sa couleur, borde de son lisere.
function chip(cx: number, y: number, t: Team, max: number): string {
  const size = 25, w = Math.min(max, widthOf(t.name, size, 'bold') + 44)
  return `<rect x="${r1(cx - w / 2)}" y="${y}" width="${r1(w)}" height="36" rx="18" fill="${t.main}"/><circle cx="${r1(cx - w / 2 + 18)}" cy="${y + 18}" r="6" fill="${t.trim}"/>`
    + write(cx + 9, y + 26.5, t.name, { size, face: 'bold', fill: on(t.main), anchor: 'middle', max: w - 40 }).svg
}
function line(r: Row, x: number, y: number, w: number, h: number, isF1: boolean, defs: Map<string, string>): string {
  const t = teamOf(r.team, isF1), id = 'e' + t.main.slice(1), cy = y + h / 2, value = r.points || r.extra || ''
  defs.set(id, `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${mix(DARK, t.main, 0.5)}"/><stop offset=".62" stop-color="${mix(DARK, t.main, 0.17)}"/><stop offset="1" stop-color="${mix(DARK, t.main, 0.1)}"/></linearGradient>`)
  const right = value ? write(x + w - 16, cy + (r.points ? 14 : 10), value, { size: r.points ? 42 : 29, face: 'bold', anchor: 'end', max: 140 }) : { svg: '', width: 0 }
  const room = w - 84 - right.width - 34
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="url(#${id})"/>`
    + `<path d="M${x + 12} ${y}h${58}l-14 ${h}H${x + 12}a12 12 0 0 1-12-12V${y + 12}a12 12 0 0 1 12-12Z" fill="${t.main}"/><path d="M${x + 70} ${y}h7l-14 ${h}h-7Z" fill="${t.trim}"/>`
    + write(x + 32, cy + 13.5, String(r.pos), { size: 40, face: 'title', fill: on(t.main), anchor: 'middle' }).svg
    + write(x + 88, cy - 1, short(r.name).toUpperCase(), { size: 34, face: 'title', max: room }).svg
    + write(x + 88, cy + 25, t.name, { size: 24, fill: mix(t.main, '#FFFFFF', 0.55), max: room }).svg
    + right.svg
}
export function standingsSvg(rows: Row[], sport: string, subtitle: string, isF1: boolean): string {
  const podium = [rows[1], rows[0], rows[2]], rest = rows.slice(3), half = Math.ceil(rest.length / 2)
  const gap = 18, w = (W - PAD * 2 - gap * 2) / 3, defs = new Map<string, string>(), top = 166, tall = rows[0].points || rows.some((r) => r.extra) ? 360 : 300
  let body = ''
  podium.forEach((r, i) => { const low = r.pos === 1 ? 0 : 34, s = step(r, PAD + i * (w + gap), top + low, w, tall - low, isF1, 'p' + r.pos); defs.set('p' + r.pos, s.defs); body += s.svg })
  const y0 = top + tall + 24, h = 78, dy = h + 9, cw = (W - PAD * 2 - gap) / 2
  rest.forEach((r, i) => { body += line(r, PAD + (i < half ? 0 : cw + gap), y0 + (i % half) * dy, cw, h, isF1, defs) })
  return sheet({ h: y0 + half * dy + 26, isF1, sport, title: subtitle, note: rows[0].points ? (isF1 ? 'Drivers' : 'Riders') : '', defs: [...defs.values()].join('') }, body)
}

// -- Constructeurs ----------------------------------------------
function leader(r: Row, y: number, h: number, isF1: boolean): { svg: string; defs: string } {
  const t = teamOf(r.team, isF1), w = W - PAD * 2, ink = on(t.main)
  return {
    defs: `<linearGradient id="chef" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${t.main}"/><stop offset=".42" stop-color="${mix(t.main, DARK, 0.12)}"/><stop offset=".72" stop-color="${mix(t.main, DARK, 0.7)}"/><stop offset="1" stop-color="${mix(t.main, DARK, 0.84)}"/></linearGradient>`,
    svg: `<rect x="${PAD}" y="${y}" width="${w}" height="${h}" rx="22" fill="url(#chef)"/><path d="M${PAD + 148} ${y}h16l-44 ${h}h-16Z" fill="${t.trim}"/>`
      + write(PAD + 62, y + h / 2 + 46, '1', { size: 136, face: 'title', fill: ink, anchor: 'middle' }).svg
      + write(PAD + 186, y + 92, t.name.toUpperCase(), { size: 78, face: 'title', fill: ink, max: 430 }).svg
      + write(PAD + 184, y + 138, r.sub || '', { size: 32, face: 'bold', fill: ink, max: 440, opacity: 0.86 }).svg
      + helmet(W - PAD - 400, y + 28, 118, t) + helmet(W - PAD - 316, y + 52, 118, t)
      + write(W - PAD - 26, y + 104, r.points, { size: 84, face: 'title', anchor: 'end', max: 165 }).svg + write(W - PAD - 30, y + 142, 'PTS', { size: 28, face: 'bold', anchor: 'end', opacity: 0.8 }).svg,
  }
}
export function constructorsSvg(rows: Row[], sport: string, subtitle: string, isF1: boolean): string {
  const defs = new Map<string, string>(), best = Math.max(1, Number(rows[0].points) || 1), top = 166, big = 190, few = rows.length < 8
  const first = leader(rows[0], top, big, isF1); defs.set('chef', first.defs)
  const h = few ? 124 : 96, dy = h + 10, x = PAD, w = W - PAD * 2, y0 = top + big + 16
  let body = first.svg
  rows.slice(1).forEach((r, i) => {
    const t = teamOf(r.team, isF1), id = 'e' + t.main.slice(1), y = y0 + i * dy, points = Number(r.points) || 0, bar = x + 104, full = w - 104 - 24, len = points ? Math.max(10, full * points / best) : 0, by = y + h - 21
    defs.set(id, `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${mix(DARK, t.main, 0.36)}"/><stop offset="1" stop-color="${mix(DARK, t.main, 0.1)}"/></linearGradient>`)
    const name = write(x + 104, y + h / 2 + (few ? 4 : 1), t.name.toUpperCase(), { size: few ? 50 : 42, face: 'title', max: 330 })
    body += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="url(#${id})"/>`
      + `<path d="M${x + 14} ${y}h${66}l-18 ${h}H${x + 14}a14 14 0 0 1-14-14V${y + 14}a14 14 0 0 1 14-14Z" fill="${t.main}"/><path d="M${x + 80} ${y}h8l-18 ${h}h-8Z" fill="${t.trim}"/>`
      + write(x + 36, y + h / 2 + 17, String(r.pos), { size: 50, face: 'title', fill: on(t.main), anchor: 'middle' }).svg + name.svg
      + write(x + 104 + name.width + 22, y + h / 2 + (few ? 2 : 0), r.sub || '', { size: few ? 30 : 27, fill: SOFT, max: w - 104 - name.width - 22 - 190 }).svg
      + write(x + w - 24, y + h / 2 + (few ? 6 : 2), r.points, { size: few ? 54 : 46, face: 'bold', anchor: 'end' }).svg
      + `<rect x="${bar}" y="${by}" width="${full}" height="9" rx="4.5" fill="#FFFFFF" fill-opacity=".09"/>` + (len ? `<rect x="${bar}" y="${by}" width="${r1(len)}" height="9" rx="4.5" fill="${t.main}"/>` : '')
  })
  return sheet({ h: y0 + (rows.length - 1) * dy + 26, isF1, sport, title: subtitle, note: isF1 ? 'Teams' : 'Manufacturers', defs: [...defs.values()].join('') }, body)
}

// -- PNG, ou null si le classement ou le moteur manque ----------
export async function renderStandingsPng(enText: string, kind: StKind, isF1: boolean, sportShort: string, subtitle: string): Promise<Uint8Array | null> {
  try {
    const rows = parseStandings(enText, kind)
    if (rows.length < 3) return null // pas assez de lignes exploitables
    return await renderSvg((kind === 'constructors' ? constructorsSvg : standingsSvg)(rows, sportShort, subtitle, isF1))
  } catch (e) { console.error('renderStandingsPng', String(e)); return null }
}
