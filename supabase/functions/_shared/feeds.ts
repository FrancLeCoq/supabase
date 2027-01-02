// ================================================================
//  _shared/feeds.ts — publications automatiques : rubriques et creneaux.
//    /stop arrete une rubrique (table feed_switch), partout ou
//    seulement sur certaines plateformes ;
//    /focus met un sujet en avant dans une rubrique (table news_focus).
//  Chaque fonction programmee demande « off(cle) » avant de travailler.
//  Base injoignable : tout continue comme d'habitude.
// ================================================================
import { db } from './publish.ts'

// Plateformes, dans l'ordre des cases de /stop. TikTok et YouTube ne recoivent jamais rien d'automatique.
export const PLATFORMS = [{ key: 'tg', name: 'Telegram' }, { key: 'x', name: 'X' }, { key: 'threads', name: 'Threads' }, { key: 'facebook', name: 'Facebook' }, { key: 'instagram', name: 'Instagram' }]
const TELEGRAM = ['tg'], EVERYWHERE = PLATFORMS.map((p) => p.key)
// on : plateformes ou la rubrique publie. Instagram demande une photo : pour la crypto, seulement Morning et Midday.
export interface Feed { key: string; name: string; what: string; on: string[] }
// Meme ordre que les sujets Telegram du groupe.
export const COOP_FEEDS: Feed[] = [
  { key: 'general', name: '💬 General', what: '3 podcasts par jour', on: TELEGRAM },
  { key: 'fr', name: '🇫🇷 French Coop', what: '3 actus par jour', on: EVERYWHERE },
  { key: 'hotwings', name: '🔥 Hot Wings', what: '2 photos par jour', on: TELEGRAM },
  { key: 'world', name: '🌍 World Roost', what: '5 actus par jour', on: EVERYWHERE },
  { key: 'crypto', name: '💲 Crypto Coop', what: '3 actus, 1 hausse et 1 baisse par jour', on: EVERYWHERE },
  { key: 'f1', name: '🏎️ Formula 1', what: 'actu de 14h20', on: TELEGRAM },
  { key: 'motogp', name: '🏍️ MotoGP', what: 'actu de 14h20', on: TELEGRAM },
]
// Golden Rooster. Les sujets alimentes par le NAS s'ajoutent d'eux-memes : « nas:<sujet Telegram> », annonces par feed.py.
export const NAS = 'nas'
export const HOT_FEEDS: Feed[] = [
  { key: 'hotnews', name: '🌶️ Hot News', what: '3 actus par jour', on: TELEGRAM },
  { key: NAS, name: '🖼️ Toutes les images du NAS', what: '1 par heure, de 8h à 22h', on: TELEGRAM },
]
export const nasFeed = (key: string, label: string): Feed => ({ key, name: '🖼️ ' + label, what: '', on: TELEGRAM })

// Creneaux, heure de Paris ; le post part 1 a 15 min plus tard. job : cle ecrite dans automation_sent.
// feeds : rubriques qui le publient (l'actu de 14h20 a deux sports : elle s'arrete si les deux sont arretes). focus : ce creneau suit /focus.
export interface Slot { job: string; time: string; label: string; group: string; feeds: string[]; focus?: boolean }
const slot = (group: string, feeds: string[], focus: boolean, rows: [string, string, string][]): Slot[] => rows.map(([job, time, label]) => ({ job, time, label, group, feeds, focus }))
export const SLOTS: Slot[] = [
  ...slot('🌍 World', ['world'], true, [['world-morning', '08:50', 'Réveil Info'], ['world-eco', '10:40', 'Cocorico Éco'], ['world-midday', '13:25', 'Actu Midi'], ['world-tech', '16:10', 'Cocorico Tech'], ['world-evening', '18:00', 'Le Monde ce Soir']]),
  ...slot('🇫🇷 French Coop', ['fr'], true, [['fr-morning', '11:35', 'Le Coq de Midi'], ['fr-eu', '15:15', 'Le Cocorico Express'], ['fr-evening', '20:45', 'Le Cocorico du Soir']]),
  ...slot('🪙 Crypto', ['crypto'], true, [['franc-gm', '07:55', 'Morning'], ['franc-crypto-midi', '12:30', 'Midday']]),
  ...slot('🪙 Crypto', ['crypto'], false, [['daily-fact-pump-morning', '09:45', 'Dump'], ['daily-fact-pump', '17:05', 'Pump'], ['franc-news', '19:50', 'Evening']]),
  ...slot('🌶️ Hot', ['hotnews'], false, [['hot-morning', '10:10', 'Hot matin'], ['hot-midday', '13:10', 'Hot midi'], ['hot-evening', '20:10', 'Hot soir']]),
  ...slot('🌶️ Hot', ['hotwings'], false, [['hot-wings-noon', '18:55', 'Photo Hot Wings'], ['hot-wings-evening', '21:40', 'Photo du soir']]),
  ...slot('🏁 Racing', ['f1', 'motogp'], true, [['racing-news', '14:20', 'Actu F1 / MotoGP']]),
  // Un point s'arrete dans /podcast, Auto (« pod-<point> ») ; /stop General coupe seulement son envoi dans ce sujet.
  ...slot('🎙️ Podcasts', ['pod-morning'], false, [['podcast-morning', '07:00', 'Matin']]),
  ...slot('🎙️ Podcasts', ['pod-midday'], false, [['podcast-midday', '14:00', 'Mi-journée']]),
  ...slot('🎙️ Podcasts', ['pod-evening'], false, [['podcast-evening', '22:30', 'Soir']]),
]

// -- Interrupteurs ----------------------------------------------
// stopped : arretee partout. nets : sinon, les plateformes ou elle est arretee.
export interface Switch { key: string; label: string | null; stopped: boolean; nets?: string[] }
export async function switches(): Promise<Switch[] | null> {
  const res = await db('feed_switch?select=key,label,stopped,nets')
  return res ? await res.json() : null
}
export const stopped = async () => new Set(((await switches()) || []).filter((s) => s.stopped).map((s) => s.key))
export const off = async (key: string) => (await stopped()).has(key)
// Plateformes ou une rubrique est arretee.
export const cutOn = (f: Feed, s?: Switch) => f.on.filter((p) => s?.stopped || s?.nets?.includes(p))
// Plateformes ou elle publie encore.
export async function openOn(key: string): Promise<Set<string>> {
  const f = COOP_FEEDS.find((x) => x.key === key), s = ((await switches()) || []).find((x) => x.key === key)
  return new Set(f ? f.on.filter((p) => !cutOn(f, s).includes(p)) : [])
}
// Un creneau est arrete quand toutes ses rubriques le sont, partout.
export const slotOff = (s: Slot, list: Set<string>) => s.feeds.every((f) => list.has(f))
// cut : plateformes a arreter, vide pour tout relancer.
export const setSwitches = async (rows: { feed: Feed; cut: string[] }[]): Promise<boolean> => !rows.length || !!await db('feed_switch?on_conflict=key', { method: 'POST',
  body: JSON.stringify(rows.map(({ feed, cut }) => { const all = feed.on.every((p) => cut.includes(p)); return { key: feed.key, stopped: all, nets: all ? [] : cut, updated_at: new Date().toISOString() } })) }, 'resolution=merge-duplicates,return=minimal')
// Copies d'une actu en attente pour les reseaux (5 a 40 min, table social_queue), marquees « rubrique-plateforme ».
export const copyTag = (feed: string, platform: string) => feed + '-' + platform
export async function dropCopies(tags: string[]): Promise<number> {
  const res = tags.length ? await db('social_queue?body->>copy=in.(' + tags.join(',') + ')&select=id', { method: 'DELETE' }, 'return=representation') : null
  return res ? (await res.json()).length : 0
}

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
