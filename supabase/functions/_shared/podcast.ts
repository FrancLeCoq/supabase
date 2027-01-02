// ================================================================
//  _shared/podcast.ts — table podcasts et ses fichiers (espace public « podcasts » de Supabase).
//  Les etapes sont dans la fonction podcast, les boutons du owner dans bot-handler/podcast.ts.
// ================================================================
import { tfetch } from './ai.ts'
import { db } from './publish.ts'

export type Daily = 'morning' | 'midday' | 'evening'
export type Kind = Daily | 'special'
export interface Side { title: string; summary: string; script: string; audio: string; seconds: number; photo: string; topics: string[] }
export interface Podcast { id: number; kind: Kind; status: string; subject: string; target: number; facts: string; fr: Partial<Side>; en: Partial<Side>; note: string; tries: number; claimed_at: string | null; publish_at: string | null; created_at: string; sent: { chat: number; ids: number[] }[] | null; nets: number | null; clip: string | null; tall: string | null }
// Le matin et le soir remplacent le bonjour et la bonne nuit du General ; les trois sortent a l'heure pile.
export const POINTS: Record<Daily, { at: string; fr: string; en: string }> = {
  morning: { at: '07:00', fr: 'Point du matin', en: 'Morning brief' },
  midday: { at: '14:00', fr: 'Point de la mi-journée', en: 'Midday brief' },
  evening: { at: '22:30', fr: 'Point du soir', en: 'Evening brief' },
}
// Voix de Google. Francis est toujours Achird ; celle de Pauline se choisit dans /podcast, Auto : Aoede par defaut (choix du owner).
export const MAN = 'Achird', WOMEN = ['Aoede', 'Despina', 'Laomedeia', 'Kore']
// Ou partent les podcasts en plus du site. bit : sa place dans le reglage « nets » (ajouter a la fin, jamais au milieu). home : langue du message.
// net : un reseau, qui recoit la video de l'episode, en francais (podcast/clip.ts) ; tall : video verticale.
export const PLACES: { bit: number; name: string; threadId: number; home: 'fr' | 'en'; net?: 'threads' | 'facebook' | 'x' | 'instagram' | 'tiktok'; tall?: boolean }[] = [
  { bit: 1, name: '💬 General', threadId: 0, home: 'en' }, { bit: 2, name: '🇫🇷 French Coop', threadId: 2290, home: 'fr' }, { bit: 4, name: '🌍 World Roost', threadId: 1489, home: 'en' },
  { bit: 8, name: '🧵 Threads', threadId: 0, home: 'fr', net: 'threads' }, { bit: 16, name: '📘 Facebook', threadId: 0, home: 'fr', net: 'facebook' }, { bit: 32, name: '𝕏', threadId: 0, home: 'fr', net: 'x' },
  { bit: 64, name: '📸 Instagram', threadId: 0, home: 'fr', net: 'instagram', tall: true }, { bit: 128, name: '🎵 TikTok', threadId: 0, home: 'fr', net: 'tiktok', tall: true },
]
export const EVERYWHERE = PLACES.reduce((n, x) => n | x.bit, 0), NETS = PLACES.reduce((n, x) => x.net ? n | x.bit : n, 0), TALL = PLACES.reduce((n, x) => x.tall ? n | x.bit : n, 0)
// Reglages du owner (bot_setting) : pour chaque point du jour, « pod_<point>_on|avg|max|nets » (actif, duree moyenne et maximale en secondes, canaux) ; « pod_duo » : voix de Pauline.
export const DAILY = Object.keys(POINTS) as Daily[]
export interface Slot { on: number; avg: number; max: number; nets: number }
export interface Settings { slots: Record<Daily, Slot>; duo: number }
// Le matin et le soir vont partout ou le owner les a demandes ; la mi-journee reste sur le site et Telegram.
const STEP = 15, FIRST: Record<Daily, Slot> = { morning: { on: 1, avg: 90, max: 120, nets: 1 | NETS }, midday: { on: 1, avg: 90, max: 120, nets: 1 }, evening: { on: 1, avg: 90, max: 120, nets: 1 | NETS } }
// Un son de plus de 2 min 30 demanderait plus de calcul que Supabase n'en offre par execution.
const LIMITS: Record<keyof Slot | 'duo', [number, number]> = { on: [0, 1], avg: [45, 135], max: [60, 150], nets: [0, EVERYWHERE], duo: [0, WOMEN.length - 1] }
const fits = (k: keyof typeof LIMITS, n: unknown) => Number.isInteger(n) && (n as number) >= LIMITS[k][0] && (n as number) <= LIMITS[k][1] && (!/avg|max/.test(k) || (n as number) % STEP === 0)
export async function podSettings(): Promise<Settings> {
  const res = await db('bot_setting?key=like.pod_*&select=key,value'), s: Settings = { slots: { morning: { ...FIRST.morning }, midday: { ...FIRST.midday }, evening: { ...FIRST.evening } }, duo: 0 }
  for (const r of res ? await res.json() : []) {
    const [, kind, k] = String(r.key).split('_') as [string, Daily, keyof Slot]
    if (r.key === 'pod_duo') { if (fits('duo', r.value)) s.duo = r.value } else if (kind in FIRST && k in FIRST.morning && fits(k, r.value)) s.slots[kind][k] = r.value
  }
  for (const k of DAILY) s.slots[k].avg = Math.min(s.slots[k].avg, s.slots[k].max - STEP)
  return s
}
const save = async (key: string, value: number) => !!await db('bot_setting?on_conflict=key', { method: 'POST', body: JSON.stringify({ key, value, updated_at: new Date().toISOString() }) }, 'resolution=merge-duplicates,return=minimal')
export const saveDuo = async (n: number) => fits('duo', n) && await save('pod_duo', n)
export const saveSlot = async (kind: Daily, k: keyof Slot, n: number) => fits(k, n) && await save('pod_' + kind + '_' + k, n)
// La moyenne reste 15 s sous le maximum : l'une pousse l'autre.
export async function longer(s: Settings, kind: Daily, k: 'avg' | 'max', more: boolean): Promise<void> {
  const now = s.slots[kind], n = now[k] + (more ? STEP : -STEP); if (!await saveSlot(kind, k, n)) return
  if (k === 'avg' && n > now.max - STEP) await saveSlot(kind, 'max', n + STEP)
  if (k === 'max' && n < now.avg + STEP) await saveSlot(kind, 'avg', n - STEP)
}
// Durees proposees pour un podcast du owner, en secondes, generique compris.
export const TARGETS = [60, 90, 120, 150]
// Duree a ne pas depasser.
export const longestOf = (p: { kind: Kind; target: number }, s: Settings) => p.kind === 'special' ? Math.max(120, p.target) : Math.max(s.slots[p.kind].max, p.target)
// Mots du script francais pour tenir la duree : environ 3 par seconde pour une conversation (7 s de musique seule), un peu plus pour un point du jour (15 s, et 32 mots d'ouverture et de fin).
export const wordsFor = (target: number, news = false) => news ? Math.round(((target - 15) * 3.15 - 32) / 5) * 5 : Math.round((target - 7) * 3 / 5) * 5
export const wordsMost = (longest: number, news = false) => news ? Math.round(((longest - 15) * 3 - 32) / 5) * 5 : Math.round((longest - 7) * 2.8 / 5) * 5
// Gardes sur le site : trois jours pour l'actu, deux mois pour un podcast du owner.
export const KEPT = { news: 72, special: 60 * 24 }   // heures
export const onSite = (now = Date.now()) => { const t = (h: number) => new Date(now - h * 3600000).toISOString(); return 'status=eq.ready&or=' + encodeURIComponent('(publish_at.gte.' + t(KEPT.news) + ',and(kind.eq.special,publish_at.gte.' + t(KEPT.special) + '))') }

const rows = async (res: Response | null): Promise<Podcast[]> => res ? await res.json() : []
export const podcasts = async (filter: string): Promise<Podcast[]> => rows(await db('podcasts?' + filter))
export const getPodcast = async (id: number): Promise<Podcast | undefined> => (await podcasts('id=eq.' + id))[0]
export const addPodcast = async (p: Partial<Podcast>): Promise<Podcast | undefined> => (await rows(await db('podcasts', { method: 'POST', body: JSON.stringify(p) }, 'return=representation')))[0]
export const patchPodcast = async (filter: string, body: Partial<Podcast>): Promise<Podcast | undefined> => (await rows(await db('podcasts?' + filter, { method: 'PATCH', body: JSON.stringify(body) }, 'return=representation')))[0]

const BUCKET = '/storage/v1/object/', base = () => Deno.env.get('SUPABASE_URL') || ''
const auth = () => { const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''; return { apikey: key, Authorization: 'Bearer ' + key } }
export const fileUrl = (name?: string) => name ? base() + BUCKET + 'public/podcasts/' + name : ''
const TYPES = { mp3: 'audio/mpeg', jpg: 'image/jpeg', mp4: 'video/mp4' }
// Le nom porte une part tiree au sort : un podcast pas encore valide ne se devine pas.
export async function keepFile(id: number, lang: string, ext: keyof typeof TYPES, bytes: Uint8Array): Promise<string> {
  const name = id + '-' + lang + '-' + crypto.randomUUID().slice(0, 8) + '.' + ext
  const res = await tfetch(base() + BUCKET + 'podcasts/' + name, { method: 'POST', headers: { ...auth(), 'Content-Type': TYPES[ext], 'cache-control': 'max-age=31536000' }, body: bytes.slice().buffer }, 40000).catch(() => null)
  if (!res?.ok) { console.error('podcasts depot', res?.status, (await res?.text().catch(() => '') || '').slice(0, 200)); return '' }
  await res.body?.cancel()
  return name
}
export async function dropFiles(names: (string | undefined)[]): Promise<boolean> {
  const prefixes = names.filter(Boolean); if (!prefixes.length) return true
  const res = await tfetch(base() + BUCKET + 'podcasts', { method: 'DELETE', headers: { ...auth(), 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes }) }).catch(() => null)
  await res?.body?.cancel()
  return !!res?.ok
}
export const filesOf = (p: Podcast) => [p.fr.audio, p.en.audio, p.fr.photo, p.en.photo, ...films(p)]
export const films = (p: Podcast) => [p.clip, p.tall].filter((f) => f?.endsWith('.mp4')) as string[]
