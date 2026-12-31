// ================================================================
//  site-visit — compte les visites du site web, pour /audience.
//
//  POST { page, langue, jeu?, joue?, nouveau?, de? } -> 204
//    nouveau : premiere visite du jour sur cet appareil (c'est le navigateur qui le sait) ; de : site d'ou il vient.
//  Que des totaux par jour (table audience) : ni cookie, ni adresse IP, ni rien qui designe un visiteur.
//  Seuls les noms connus sont comptes ; les robots et les autres sites ne le sont pas.
// ================================================================
import { db } from '../_shared/publish.ts'

const SITE = 'https://franclecoq.github.io'
const PAGES = ['actu', 'franc', 'jeux', 'nous', 'wallet', 'mentions']
export const GAMES = ['francrun', 'ormuz', 'tamagotchi', 'blast', 'fight', 'solitaire', 'snake', 'eggsponential', 'motus', 'motsmeles', 'hang', 'reflex', 'memory', 'mines', 'eggclicker', 'sudoku', 'mastermind']
const FROM: [RegExp, string][] = [
  [/(^|\.)(t\.co|x\.com|twitter\.com)$/, 'x'], [/(^|\.)(facebook\.com|fb\.me)$/, 'facebook'], [/(^|\.)instagram\.com$/, 'instagram'], [/(^|\.)threads\.(net|com)$/, 'threads'],
  [/(^|\.)tiktok\.com$/, 'tiktok'], [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'], [/(^|\.)(t\.me|telegram\.(org|me)|org\.telegram.*)$/, 'telegram'],
  [/(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|qwant\.com|ecosia\.org|yahoo\.[a-z.]+)$/, 'recherche'],
]
const ROBOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|curl|python|wget/i

// Quelques visites par minute et par appareil suffisent ; l'adresse ne sert qu'ici, en memoire, une minute.
const PER_MINUTE = 40, MAX_ENTRIES = 2000, calls = new Map<string, { at: number; n: number }>()
function tooMany(ip: string): boolean {
  const now = Date.now(), c = calls.get(ip)
  if (calls.size > MAX_ENTRIES) calls.clear()
  if (!c || now - c.at > 60000) { calls.set(ip, { at: now, n: 1 }); return false }
  return ++c.n > PER_MINUTE
}

export function counters(v: any): string[] {
  const known = (list: string[], x: unknown) => typeof x === 'string' && list.includes(x)
  if (known(GAMES, v?.joue)) return ['joue:' + v.joue]   // partie lancee : la page, elle, est deja comptee
  if (!known(PAGES, v?.page)) return []
  const host = String(v.de || '').toLowerCase().slice(0, 100)
  return ['vues', 'page:' + v.page, ...(known(GAMES, v.jeu) ? ['jeu:' + v.jeu] : []), ...(v.nouveau === true
    ? ['visiteurs', 'langue:' + (v.langue === 'en' ? 'en' : 'fr'), 'de:' + (host ? FROM.find(([re]) => re.test(host))?.[1] || 'autre' : 'direct')] : [])]
}

const CORS = { 'Access-Control-Allow-Origin': SITE, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }
const done = (status = 204) => new Response(null, { status, headers: CORS })
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return done()
  if (req.method !== 'POST') return done(405)
  if (req.headers.get('origin') !== SITE || ROBOT.test(req.headers.get('user-agent') || 'bot')) return done(403)
  const body = (await req.text()).slice(0, 500)
  if (tooMany((req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'inconnu')) return done(429)
  let what: string[] = []
  try { what = counters(JSON.parse(body)) } catch { /* illisible */ }
  if (!what.length) return done(400)
  return done(await db('rpc/audience_add', { method: 'POST', body: JSON.stringify({ p_what: what }) }) ? 204 : 503)
})
