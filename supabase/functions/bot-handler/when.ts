// ================================================================
//  Date et heure ecrites en francais, a l'heure de Paris :
//  "18h30", "demain 9h", "vendredi 20h", "25/12 18h30", "25 decembre a midi", "dans 2h".
// ================================================================
const TZ = 'Europe/Paris', DAY = 86400000
const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre']

// Heure affichee a Paris, rangee dans une date UTC pour calculer dessus.
function wall(t: number): Date {
  const p: Record<string, number> = {}
  for (const { type, value } of new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(t)) p[type] = Number(value)
  return new Date(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute))
}
// Inverse : heure de Paris -> instant reel (heure d'ete comprise).
function instant(w: number): number {
  let t = w
  for (let i = 0; i < 2; i++) t += w - wall(t).getTime()
  return t
}
export function showDate(t: string | number | Date): string {
  const d = wall(new Date(t).getTime()), year = d.getUTCFullYear()
  const f = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', ...(year === wall(Date.now()).getUTCFullYear() ? {} : { year: 'numeric' }) })
  return f.format(d) + ' à ' + d.getUTCHours() + 'h' + String(d.getUTCMinutes()).padStart(2, '0')
}

export function parseWhen(input: string, now = Date.now()): { at: number; error: string } {
  const no = (error: string) => ({ at: 0, error })
  const unclear = 'Je n\'ai pas compris cette date.', past = 'Cette date est déjà passée. Si tu vises l\'an prochain, ajoute l\'année.'
  const check = (at: number) => at < now + 30000 ? no(past) : at > now + 366 * DAY ? no('C\'est dans plus d\'un an, choisis une date plus proche.') : { at, error: '' }
  let s = input.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').replace(/[,.]+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim()

  const rel = s.match(/^dans (?:(\d{1,3}) ?h(?:eures?)?)? ?(?:(\d{1,3}) ?(?:min(?:utes?)?)?)?$/)
  if (rel && (rel[1] || (rel[2] && /min/.test(s)))) return check(now + ((Number(rel[1]) || 0) * 60 + (Number(rel[2]) || 0)) * 60000)

  // L'heure, puis ce qui reste : le jour.
  const time = s.match(/(?<!\d)(\d{1,2}) ?(?:h(?:eures?)?|:) ?(\d{2})?(?!\d)|(?<![a-z-])midi(?![a-z])/)
  if (!time) return no(/\d|demain|aujourd|soir/.test(s) || DAYS.some((d) => s.includes(d)) ? 'Il manque l\'heure.' : unclear)
  const h = time[1] ? Number(time[1]) : 12, m = Number(time[2] || 0)
  if (h > 23 || m > 59) return no('Cette heure n\'existe pas.')
  const next = /(?<![a-z])prochaine?(?![a-z])/.test(s)
  s = (s.slice(0, time.index) + ' ' + s.slice(time.index! + time[0].length)).replace(/(?<![a-z])(le|a|vers|pour|prochain)(?![a-z-])/g, ' ').replace(/\s+/g, ' ').trim()

  const today = wall(now), base = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  const at = (day: number) => instant(day + (h * 60 + m) * 60000)
  if (!s) return check(at(base) >= now + 30000 ? at(base) : at(base + DAY))
  if (/^(aujourd ?hui|ce (matin|midi|soir)|cet apres[- ]midi)$/.test(s)) return check(at(base))
  if (/^demain( (matin|soir|apres[- ]midi))?$/.test(s)) return check(at(base + DAY))
  if (/^apres[- ]demain$/.test(s)) return check(at(base + 2 * DAY))
  const wd = DAYS.indexOf(s)
  if (wd >= 0) {
    const day = base + ((wd - today.getUTCDay() + 7) % 7) * DAY
    return check(at(day) >= now + 30000 && !(next && day === base) ? at(day) : at(day + 7 * DAY))
  }
  // 25/12, 25/12/2026, 25 decembre, jeudi 25 decembre 2026.
  s = s.replace(new RegExp('^(' + DAYS.join('|') + ') '), '')
  const d = s.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d{2}))?$/) || s.match(/^(\d{1,2})(?:er)? ([a-z]{3,9})(?: (\d{4}))?$/)
  if (!d) return no(unclear)
  const month = /^\d/.test(d[2]) ? Number(d[2]) - 1 : MONTHS.findIndex((n) => n.startsWith(d[2]))
  const make = (year: number) => Date.UTC(year, month, Number(d[1]))
  const real = (t: number) => month >= 0 && new Date(t).getUTCMonth() === month && new Date(t).getUTCDate() === Number(d[1])
  let day = make(d[3] ? Number(d[3]) + (d[3].length === 2 ? 2000 : 0) : today.getUTCFullYear())
  // Sans annee : "3/1" ecrit en decembre vise janvier prochain, mais "hier" reste une erreur.
  if (!d[3] && day < base - 180 * DAY) day = make(today.getUTCFullYear() + 1)
  return real(day) ? check(at(day)) : no('Ce jour n\'existe pas.')
}
