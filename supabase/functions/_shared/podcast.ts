// ================================================================
//  _shared/podcast.ts — table podcasts et ses fichiers (espace public « podcasts » de Supabase).
//  Les etapes sont dans la fonction podcast, les boutons du owner dans bot-handler/podcast.ts.
// ================================================================
import { tfetch } from './ai.ts'
import { db } from './publish.ts'

export type Kind = 'morning' | 'midday' | 'evening' | 'special'
export interface Side { title: string; summary: string; script: string; audio: string; seconds: number; photo: string }
export interface Podcast { id: number; kind: Kind; status: string; subject: string; target: number; facts: string; fr: Partial<Side>; en: Partial<Side>; note: string; tries: number; claimed_at: string | null; publish_at: string | null; created_at: string }
export const POINTS: Record<Exclude<Kind, 'special'>, { at: string; fr: string; en: string }> = {
  morning: { at: '08:00', fr: 'Point du matin', en: 'Morning brief' },
  midday: { at: '12:00', fr: 'Point de midi', en: 'Midday brief' },
  evening: { at: '18:30', fr: 'Point du soir', en: 'Evening brief' },
}
// Durees proposees, en secondes. 1 min 30 par defaut, 2 minutes au plus, jingles compris.
export const TARGETS = [60, 90, 120], LONGEST = 120
// Mots du script francais pour tenir la duree (environ 185 mots par minute, 9 s de jingle).
export const wordsFor = (target: number) => Math.round((Math.min(target, LONGEST) - 9) * 3 / 5) * 5
export const WORDS_MAX = 310

const rows = async (res: Response | null): Promise<Podcast[]> => res ? await res.json() : []
export const podcasts = async (filter: string): Promise<Podcast[]> => rows(await db('podcasts?' + filter))
export const getPodcast = async (id: number): Promise<Podcast | undefined> => (await podcasts('id=eq.' + id))[0]
export const addPodcast = async (p: Partial<Podcast>): Promise<Podcast | undefined> => (await rows(await db('podcasts', { method: 'POST', body: JSON.stringify(p) }, 'return=representation')))[0]
export const patchPodcast = async (filter: string, body: Partial<Podcast>): Promise<Podcast | undefined> => (await rows(await db('podcasts?' + filter, { method: 'PATCH', body: JSON.stringify(body) }, 'return=representation')))[0]

const BUCKET = '/storage/v1/object/', base = () => Deno.env.get('SUPABASE_URL') || ''
const auth = () => { const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''; return { apikey: key, Authorization: 'Bearer ' + key } }
export const fileUrl = (name?: string) => name ? base() + BUCKET + 'public/podcasts/' + name : ''
// Le nom porte une part tiree au sort : un podcast pas encore valide ne se devine pas.
export async function keepFile(id: number, lang: string, ext: 'mp3' | 'jpg', bytes: Uint8Array): Promise<string> {
  const name = id + '-' + lang + '-' + crypto.randomUUID().slice(0, 8) + '.' + ext
  const res = await tfetch(base() + BUCKET + 'podcasts/' + name, { method: 'POST', headers: { ...auth(), 'Content-Type': ext === 'mp3' ? 'audio/mpeg' : 'image/jpeg', 'cache-control': 'max-age=31536000' }, body: bytes.slice().buffer }, 40000).catch(() => null)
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
export const filesOf = (p: Podcast) => [p.fr.audio, p.en.audio, p.fr.photo, p.en.photo]
