// ================================================================
//  _shared/feeds.ts — publications automatiques : rubriques et creneaux.
//    /stop et /stophot arretent une rubrique (table feed_switch) ;
//    /focus met un sujet en avant dans une rubrique (table news_focus).
//  Chaque fonction programmee demande « off(cle) » avant de travailler.
//  Base injoignable : tout continue comme d'habitude.
// ================================================================
import { db } from './publish.ts'

export interface Feed { key: string; name: string; what: string }
// Meme ordre que les sujets Telegram du groupe.
export const COOP_FEEDS: Feed[] = [
  { key: 'general', name: '💬 General', what: 'bonjour et bonne nuit' },
  { key: 'fr', name: '🇫🇷 French Coop', what: '3 actus par jour' },
  { key: 'hotwings', name: '🔥 Hot Wings', what: '2 photos par jour' },
  { key: 'world', name: '🌍 World Roost', what: '5 actus par jour' },
  { key: 'crypto', name: '💲 Crypto Coop', what: '3 actus, 1 hausse et 1 baisse par jour' },
  { key: 'f1', name: '🏎️ Formula 1', what: 'actu de 18h55' },
  { key: 'motogp', name: '🏍️ MotoGP', what: 'actu de 18h55' },
]
// Golden Rooster. Les sujets alimentes par le NAS s'ajoutent d'eux-memes : « nas:<sujet Telegram> », annonces par feed.py.
export const NAS = 'nas'
export const HOT_FEEDS: Feed[] = [
  { key: 'hotnews', name: '🌶️ Hot News', what: '3 actus par jour' },
  { key: NAS, name: '🖼️ Toutes les images du NAS', what: '1 par heure, de 8h à 22h' },
]

// Creneaux, heure de Paris ; le post part 1 a 15 min plus tard. job : cle ecrite dans automation_sent.
// feeds : rubriques qui le publient (l'actu de 18h55 a deux sports : elle s'arrete si les deux sont arretes). focus : ce creneau suit /focus.
export interface Slot { job: string; time: string; label: string; group: string; feeds: string[]; focus?: boolean }
const slot = (group: string, feeds: string[], focus: boolean, rows: [string, string, string][]): Slot[] => rows.map(([job, time, label]) => ({ job, time, label, group, feeds, focus }))
export const SLOTS: Slot[] = [
  ...slot('🌍 World', ['world'], true, [['world-morning', '07:00', 'Réveil Info'], ['world-eco', '10:40', 'Cocorico Éco'], ['world-midday', '13:25', 'Actu Midi'], ['world-tech', '16:10', 'Cocorico Tech'], ['world-evening', '18:00', 'Le Monde ce Soir']]),
  ...slot('🇫🇷 French Coop', ['fr'], true, [['fr-morning', '11:35', 'Le Coq de Midi'], ['fr-eu', '15:15', 'Le Cocorico Express'], ['fr-evening', '20:45', 'Le Cocorico du Soir']]),
  ...slot('🪙 Crypto', ['crypto'], true, [['franc-gm', '07:55', 'Morning'], ['franc-crypto-midi', '12:30', 'Midday']]),
  ...slot('🪙 Crypto', ['crypto'], false, [['daily-fact-pump-morning', '09:45', 'Dump'], ['daily-fact-pump', '17:05', 'Pump'], ['franc-news', '19:50', 'Evening']]),
  ...slot('🌶️ Hot', ['hotnews'], false, [['hot-morning', '10:10', 'Hot matin'], ['hot-midday', '13:10', 'Hot midi'], ['hot-evening', '20:10', 'Hot soir']]),
  ...slot('🌶️ Hot', ['hotwings'], false, [['hot-wings-noon', '14:20', 'Photo Hot Wings'], ['hot-wings-evening', '21:40', 'Photo du soir']]),
  ...slot('🏁 Racing', ['f1', 'motogp'], true, [['racing-news', '18:55', 'Actu F1 / MotoGP']]),
  ...slot('🐓 General', ['general'], false, [['franc-gm-joke', '08:50', 'Bonjour'], ['franc-gn', '22:30', 'GN']]),
]

// -- Interrupteurs ----------------------------------------------
export interface Switch { key: string; label: string | null; stopped: boolean }
export async function switches(): Promise<Switch[] | null> {
  const res = await db('feed_switch?select=key,label,stopped')
  return res ? await res.json() : null
}
export const stopped = async () => new Set(((await switches()) || []).filter((s) => s.stopped).map((s) => s.key))
export const off = async (key: string) => (await stopped()).has(key)
// Un creneau est arrete quand toutes ses rubriques le sont.
export const slotOff = (s: Slot, list: Set<string>) => s.feeds.every((f) => list.has(f))
export const setSwitches = async (keys: string[], stop: boolean): Promise<boolean> => !keys.length || !!await db('feed_switch?on_conflict=key', { method: 'POST',
  body: JSON.stringify(keys.map((key) => ({ key, stopped: stop, updated_at: new Date().toISOString() }))) }, 'resolution=merge-duplicates,return=minimal')

// -- Sujets mis en avant ----------------------------------------
export interface Focus { id: number; area: string; subject: string; until: string | null }
// Rubriques d'actus ou /focus a un sens.
export const FOCUS_AREAS = ['world', 'fr', 'crypto', 'f1', 'motogp']
export const FOREVER = '2100-01-01T00:00:00Z'   // « jusqu'a ce que je l'enleve »
export async function focusList(area = ''): Promise<Focus[]> {
  const res = await db('news_focus?until=gt.' + encodeURIComponent(new Date().toISOString()) + (area ? '&area=eq.' + area : '') + '&select=id,area,subject,until&order=id.desc')
  return res ? await res.json() : []
}
export const focusOn = async (area: string) => (await focusList(area)).slice(0, 3).map((f) => f.subject)
