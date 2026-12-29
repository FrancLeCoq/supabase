// ================================================================
//  calendar.ts — « Calendrier » de /postauto (F1, MotoGP) : visuel des week-ends restants : le prochain
//  en grand, puis les autres avec leur drapeau, et un tampon « SPRINT » en haut a droite du titre quand il y en a un.
//
//  Donnees : calendrier ouvert sportstimes (F1) et API publique MotoGP.
//  Saison terminee -> saison suivante. Aucun appel IA : les dates et les
//  sprints viennent directement du calendrier.
// ================================================================
import { tfetch } from '../_shared/ai.ts'
import { accentOf, DARK, flag, mix, on, PAD, r1, renderSvg, sheet, SOFT, W, write } from './draw.ts'
import { flagOf } from './flags.ts'

export interface Weekend { round: number; name: string; place: string; start: string; end: string; sprint: boolean; iso?: string }
const DAY = 86400000

// Jour LOCAL du circuit (decalage estime par la longitude) : evite de dater
// Las Vegas un dimanche ou Melbourne un samedi.
function localDay(iso: string, lon: number): string {
  return new Date(Date.parse(iso) + Math.round(lon / 15) * 3600000).toISOString().slice(0, 10)
}
async function f1Season(year: number): Promise<Weekend[]> {
  const res = await tfetch('https://raw.githubusercontent.com/sportstimes/f1/main/_db/f1/' + year + '.json', {}, 15000)
  if (!res.ok) { await res.body?.cancel(); return [] }
  return ((await res.json())?.races || []).filter((r: any) => r?.sessions?.gp && !r.canceled).map((r: any, i: number) => {
    const times = Object.values(r.sessions).map(String).sort()
    const lon = Number(r.longitude) || 0
    return { round: Number(r.round) || i + 1, name: String(r.name), place: String(r.location || ''), start: localDay(times[0], lon), end: localDay(String(r.sessions.gp), lon), sprint: !!r.sessions.sprint }
  })
}
const titleCase = (s: string) => s.trim().toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase())
async function gpSeason(year: number): Promise<Weekend[]> {
  const res = await tfetch('https://api.motogp.pulselive.com/motogp/v1/events?seasonYear=' + year, {}, 20000)
  if (!res.ok) { await res.body?.cancel(); return [] }
  return ((await res.json()) || []).filter((e: any) => e?.kind === 'GP' && !/cancel/i.test(String(e.status)))
    .sort((a: any, b: any) => String(a.date_start).localeCompare(String(b.date_start)))
    .map((e: any, i: number) => {
      // Sprint a chaque GP depuis 2023 ; le programme detaille, s'il est publie, fait foi.
      const sessions = (e.broadcasts || []).filter((b: any) => b?.category?.acronym === 'MGP').map((b: any) => b.shortname)
      return { round: i + 1, name: titleCase(String(e.additional_name || e.name)), place: String(e.circuit?.name || ''), iso: String(e.country?.iso || ''), start: String(e.date_start).slice(0, 10), end: String(e.date_end).slice(0, 10), sprint: sessions.includes('RAC') ? sessions.includes('SPR') : true }
    })
}
export async function remainingWeekends(isF1: boolean, now = Date.now()): Promise<{ year: number; list: Weekend[] }> {
  const year = new Date(now).getUTCFullYear()
  for (const y of [year, year + 1]) {
    const list = (await (isF1 ? f1Season(y) : gpSeason(y))).filter((w) => Date.parse(w.end) + DAY > now)
    if (list.length) return { year: y, list }
  }
  return { year, list: [] }
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
function dates(w: Weekend): { days: string; month: string } {
  const [, sm, sd] = w.start.split('-').map(Number), [, em, ed] = w.end.split('-').map(Number)
  return { days: sd + '–' + ed, month: sm === em ? MONTHS[em - 1] : MONTHS[sm - 1] + ' / ' + MONTHS[em - 1] }
}
// « Bahrain Grand Prix (Malaysia) » -> « BAHRAIN GP »
const title = (w: Weekend) => w.name.replace(/\s*(grand prix|\bgp\b).*$/i, '').toUpperCase() + ' GP'

// Tampon encreur « SPRINT », pose de travers en haut a droite du titre. x : son bord gauche ; y : son milieu.
// Les griffures reprennent la couleur du fond : l'encre a l'air de manquer par endroits.
const STAMP = { w: 104, h: 40, ink: '#FFD21F' }
function stamp(x: number, y: number, seed: number, bg: string, scale = 1): string {
  const { w, h, ink } = STAMP, lean = [-9, -6, -11, -7][seed % 4]
  const wear = [[9, 6, 30, 1.6], [20, 31, 26, 1.7], [64, 34, 30, 1.3], [38, 20, 20, 1.1]].map(([dx, dy, len, t], i) => { const go = (dx + seed * 17 + i * 11) % (w - len); return `M${go} ${dy}l${len} ${(i % 2 ? -5 : 4)}v${t}l-${len} ${(i % 2 ? 5 : -4)}z` }).join('')
  return `<g transform="translate(${r1(x)} ${r1(y)}) scale(${scale}) rotate(${lean} ${w / 2} 0) translate(0 ${-h / 2})">`
    + `<rect x="-3" y="-3" width="${w + 6}" height="${h + 6}" rx="9" fill="${bg}"/><rect x="1.8" y="1.8" width="${w - 3.6}" height="${h - 3.6}" rx="6" fill="${ink}" fill-opacity=".13" stroke="${ink}" stroke-width="3.6"/><rect x="6.5" y="6.5" width="${w - 13}" height="${h - 13}" rx="3" fill="none" stroke="${ink}" stroke-width="1.3"/>`
    + write(w / 2, 29.5, 'SPRINT', { size: 28, face: 'title', fill: ink, anchor: 'middle' }).svg + `<path d="${wear}" fill="${bg}" fill-opacity=".8"/></g>`
}

function card(w: Weekend, x: number, y: number, cw: number, h: number, accent: string): string {
  const d = dates(w), bg = '#141C2C', left = x + 170, room = cw - 170 - 16, tw = STAMP.w * 0.86
  const name = write(left, y + 42, title(w), { size: 35, face: 'title', max: room - (w.sprint ? tw - 6 : 0) })
  return `<rect x="${x}" y="${y}" width="${cw}" height="${h}" rx="14" fill="${bg}"/><path d="M${x + 14} ${y}h${88}l-16 ${h}H${x + 14}a14 14 0 0 1-14-14V${y + 14}a14 14 0 0 1 14-14Z" fill="#212C42"/><path d="M${x + 102} ${y}h6l-16 ${h}h-6Z" fill="${accent}"/>`
    + write(x + 47, y + 38, d.days, { size: 35, face: 'title', anchor: 'middle', max: 82 }).svg + write(x + 45, y + 65, d.month, { size: 23, face: 'bold', fill: SOFT, anchor: 'middle', max: 80 }).svg
    + flag(flagOf(w.name, w.place, w.iso), x + 134, y + h / 2, 21) + name.svg
    + write(left - 2, y + 67, w.place, { size: 23, fill: SOFT, max: room - 4 }).svg
    + (w.sprint ? stamp(Math.min(left + name.width + 5, x + cw - tw - 4), y + 12, w.round, bg, 0.86) : '')
}
// Le prochain week-end, en grand.
function next(w: Weekend, y: number, h: number, accent: string): string {
  const x = PAD, cw = W - PAD * 2, d = dates(w), bg = mix(DARK, accent, 0.3), left = x + 390, name = write(left, y + 106, title(w), { size: 74, face: 'title', max: cw - 390 - 40 - (w.sprint ? 122 : 0) })
  return `<rect x="${x}" y="${y}" width="${cw}" height="${h}" rx="22" fill="${bg}"/><path d="M${x + 22} ${y}h${212}l-36 ${h}H${x + 22}a22 22 0 0 1-22-22V${y + 22}a22 22 0 0 1 22-22Z" fill="${accent}"/>`
    + write(x + 108, y + 94, d.days, { size: 74, face: 'title', fill: on(accent), anchor: 'middle', max: 180 }).svg + write(x + 100, y + 139, d.month, { size: 38, face: 'bold', fill: on(accent), anchor: 'middle', max: 170 }).svg
    + flag(flagOf(w.name, w.place, w.iso), x + 304, y + h / 2, 52)
    + write(left + 2, y + 41, 'NEXT RACE', { size: 27, face: 'bold', fill: mix(accent, '#FFFFFF', 0.55) }).svg + name.svg
    + write(left, y + 145, w.place, { size: 33, fill: '#D6DDE8', max: cw - 430 }).svg
    + (w.sprint ? stamp(Math.min(left + name.width + 6, x + cw - STAMP.w * 1.35 - 14), y + 38, w.round, bg, 1.35) : '')
}

export function calendarSvg(list: Weekend[], isF1: boolean, year: number): string {
  const accent = accentOf(isF1), sprints = list.filter((w) => w.sprint).length, rest = list.slice(1), cols = rest.length > 6 ? 2 : 1, rows = Math.ceil(rest.length / cols)
  const top = 168, big = 166, h = 80, dy = h + 11, gap = 18, cw = (W - PAD * 2 - gap * (cols - 1)) / cols, y0 = top + big + 24
  const body = next(list[0], top, big, accent) + rest.map((w, i) => card(w, PAD + Math.floor(i / rows) * (cw + gap), y0 + (i % rows) * dy, cw, h, accent)).join('')
  return sheet({ h: y0 + rows * dy + 20, isF1, sport: isF1 ? 'F1' : 'MotoGP', title: 'Calendar ' + year, note: list.length + ' race weekend' + (list.length > 1 ? 's' : '') + ' left · ' + sprints + ' sprint' + (sprints === 1 ? '' : 's') }, body)
}
export async function renderCalendar(isF1: boolean): Promise<{ png: Uint8Array | null; year: number; list: Weekend[] }> {
  const { year, list } = await remainingWeekends(isF1)
  return { png: list.length ? await renderSvg(calendarSvg(list, isF1, year)) : null, year, list }
}
