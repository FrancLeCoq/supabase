// ================================================================
//  calendar.ts — « Calendrier » de /postauto (F1, MotoGP) : visuel des week-ends restants.
//
//  Donnees : calendrier ouvert sportstimes (F1) et API publique MotoGP.
//  Saison terminee -> saison suivante. Aucun appel IA : les dates et les
//  sprints viennent directement du calendrier.
// ================================================================
import { tfetch } from '../_shared/ai.ts'
import { esc, renderSvg } from './standings-image.ts'

export interface Weekend { round: number; name: string; place: string; start: string; end: string; sprint: boolean }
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
      return { round: i + 1, name: titleCase(String(e.additional_name || e.name)), place: String(e.circuit?.name || ''), start: String(e.date_start).slice(0, 10), end: String(e.date_end).slice(0, 10), sprint: sessions.includes('RAC') ? sessions.includes('SPR') : true }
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
  return { days: sd + '-' + ed, month: sm === em ? MONTHS[em - 1] : MONTHS[sm - 1] + '/' + MONTHS[em - 1] }
}
const cut = (s: string, n: number) => s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s

export function calendarSvg(list: Weekend[], isF1: boolean, year: number): string {
  const cols = list.length > 12 ? 2 : 1
  const perCol = Math.ceil(list.length / cols)
  const colW = 560, rowH = 68, gap = 8, pad = 24, head = 126
  const W = pad * 2 + cols * colW + (cols - 1) * 16, H = head + perCol * (rowH + gap) + 18
  const accent = isF1 ? '#E10600' : '#C8102E'
  const sprints = list.filter((w) => w.sprint).length
  const p = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`,
    `<rect width="${W}" height="${H}" fill="#0B1220"/>`,
    `<rect x="${W / 2 - 30}" y="24" width="60" height="5" rx="2" fill="${accent}"/>`,
    `<text x="${W / 2}" y="70" fill="#FFFFFF" font-size="38" font-weight="700" text-anchor="middle">${isF1 ? 'F1' : 'MotoGP'} ${year}</text>`,
    `<text x="${W / 2}" y="101" fill="#AEB9C9" font-size="20" text-anchor="middle">${list.length} race weekend${list.length > 1 ? 's' : ''} left · ${sprints} sprint${sprints > 1 ? 's' : ''}</text>`,
  ]
  list.forEach((w, i) => {
    const x = pad + Math.floor(i / perCol) * (colW + 16), y = head + (i % perCol) * (rowH + gap), d = dates(w)
    p.push(`<rect x="${x}" y="${y}" width="${colW}" height="${rowH}" rx="12" fill="#121C2E"/>`)
    p.push(`<rect x="${x}" y="${y}" width="6" height="${rowH}" rx="3" fill="${accent}"/>`)
    p.push(`<text x="${x + 62}" y="${y + 32}" fill="#FFFFFF" font-size="22" font-weight="700" text-anchor="middle">${d.days}</text>`)
    p.push(`<text x="${x + 62}" y="${y + 53}" fill="#AEB9C9" font-size="15" text-anchor="middle">${d.month}</text>`)
    p.push(`<text x="${x + 126}" y="${y + 32}" fill="#F8FAFC" font-size="22" font-weight="700">${esc(cut(w.name, 18) + ' GP')}</text>`)
    p.push(`<text x="${x + 126}" y="${y + 53}" fill="#9AA6B8" font-size="15">R${w.round} · ${esc(cut(w.place, 34))}</text>`)
    if (w.sprint) {   // tampon incline
      const cx = x + colW - 66, cy = y + rowH / 2
      p.push(`<g transform="rotate(-9 ${cx} ${cy})"><rect x="${cx - 48}" y="${cy - 16}" width="96" height="32" rx="6" fill="none" stroke="#FFC400" stroke-width="3"/><text x="${cx}" y="${cy + 7}" fill="#FFC400" font-size="19" font-weight="700" text-anchor="middle">SPRINT</text></g>`)
    }
  })
  return p.join('') + '</svg>'
}
export async function renderCalendar(isF1: boolean): Promise<{ png: Uint8Array | null; year: number; list: Weekend[] }> {
  const { year, list } = await remainingWeekends(isF1)
  return { png: list.length ? await renderSvg(calendarSvg(list, isF1, year), 1600) : null, year, list }
}
