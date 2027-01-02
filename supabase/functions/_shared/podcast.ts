// ================================================================
//  _shared/podcast.ts — table podcasts et ses fichiers (espace public « podcasts » de Supabase).
//  Les etapes sont dans la fonction podcast, les boutons du owner dans bot-handler/podcast.ts.
// ================================================================
import { tfetch } from './ai.ts'
import { db } from './publish.ts'

export type Kind = 'morning' | 'midday' | 'evening' | 'special'
export interface Side { title: string; summary: string; script: string; audio: string; seconds: number; photo: string; topics: string[] }
export interface Podcast { id: number; kind: Kind; status: string; subject: string; target: number; facts: string; fr: Partial<Side>; en: Partial<Side>; note: string; tries: number; claimed_at: string | null; publish_at: string | null; created_at: string; sent: { chat: number; ids: number[] }[] | null; nets: number | null; clip: string | null }
export const POINTS: Record<Exclude<Kind, 'special'>, { at: string; fr: string; en: string }> = {
  morning: { at: '08:00', fr: 'Point du matin', en: 'Morning brief' },
  midday: { at: '12:00', fr: 'Point de midi', en: 'Midday brief' },
  evening: { at: '18:30', fr: 'Point du soir', en: 'Evening brief' },
}
// Voix de Google. Francis est toujours Achird (choix du owner) ; celle de Pauline se choisit dans /podcast, Auto. La premiere par defaut.
export const MAN = 'Achird', WOMEN = ['Despina', 'Laomedeia', 'Kore', 'Aoede']
// Ou partent les podcasts en plus du site. bit : sa place dans le reglage « nets » (ajouter a la fin, jamais au milieu). home : langue du message.
// net : un reseau, qui recoit la video de l'episode, en francais (podcast/clip.ts).
export const PLACES: { bit: number; name: string; threadId: number; home: 'fr' | 'en'; net?: 'threads' | 'facebook' | 'x' }[] = [
  { bit: 1, name: '💬 General', threadId: 0, home: 'en' }, { bit: 2, name: '🇫🇷 French Coop', threadId: 2290, home: 'fr' }, { bit: 4, name: '🌍 World Roost', threadId: 1489, home: 'en' },
  { bit: 8, name: '🧵 Threads', threadId: 0, home: 'fr', net: 'threads' }, { bit: 16, name: '📘 Facebook', threadId: 0, home: 'fr', net: 'facebook' }, { bit: 32, name: '𝕏', threadId: 0, home: 'fr', net: 'x' },
]
export const EVERYWHERE = PLACES.reduce((n, x) => n | x.bit, 0), NETS = PLACES.reduce((n, x) => x.net ? n | x.bit : n, 0)
// Reglages du owner (bot_setting, « pod_… ») : points actifs, duree moyenne et maximale en secondes, canaux, voix de Pauline (duo).
export const DAILY = Object.keys(POINTS) as Exclude<Kind, 'special'>[]
const BASE = { points: 7, avg: 90, max: 120, nets: 1, duo: 0 }, STEP = 15
export type Settings = typeof BASE
// Un son de plus de 2 min 30 demanderait plus de calcul que Supabase n'en offre par execution.
const LIMITS: Record<keyof Settings, [number, number]> = { points: [0, 7], avg: [45, 135], max: [60, 150], nets: [0, EVERYWHERE], duo: [0, WOMEN.length - 1] }
const fits = (k: keyof Settings, n: unknown) => Number.isInteger(n) && (n as number) >= LIMITS[k][0] && (n as number) <= LIMITS[k][1] && (!/avg|max/.test(k) || (n as number) % STEP === 0)
export async function podSettings(): Promise<Settings> {
  const res = await db('bot_setting?key=like.pod_*&select=key,value'), s = { ...BASE }
  for (const r of res ? await res.json() : []) { const k = String(r.key).slice(4) as keyof Settings; if (k in BASE && fits(k, r.value)) s[k] = r.value }
  return { ...s, avg: Math.min(s.avg, s.max - STEP) }
}
export async function savePod(k: keyof Settings, n: number): Promise<boolean> {
  return fits(k, n) && !!await db('bot_setting?on_conflict=key', { method: 'POST', body: JSON.stringify({ key: 'pod_' + k, value: n, updated_at: new Date().toISOString() }) }, 'resolution=merge-duplicates,return=minimal')
}
// La moyenne reste 15 s sous le maximum : l'une pousse l'autre.
export async function longer(s: Settings, k: 'avg' | 'max', more: boolean): Promise<void> {
  const n = s[k] + (more ? STEP : -STEP); if (!await savePod(k, n)) return
  if (k === 'avg' && n > s.max - STEP) await savePod('max', n + STEP)
  if (k === 'max' && n < s.avg + STEP) await savePod('avg', n - STEP)
}
// Durees proposees pour un podcast du owner, en secondes, jingles compris ; et le maximum regle, s'il est plus long.
export const TARGETS = [60, 90, 120], targets = (s: Settings) => s.max > 120 ? [...TARGETS, s.max] : TARGETS
// Mots du script francais pour tenir la duree (environ 180 mots par minute, 7 s de musique seule).
export const wordsFor = (target: number) => Math.round((target - 7) * 3 / 5) * 5
export const wordsMost = (longest: number) => Math.round((longest - 7) * 2.8 / 5) * 5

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
export const filesOf = (p: Podcast) => [p.fr.audio, p.en.audio, p.fr.photo, p.en.photo, p.clip?.endsWith('.mp4') ? p.clip : undefined]
