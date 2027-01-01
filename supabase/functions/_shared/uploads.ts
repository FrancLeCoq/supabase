// ================================================================
//  _shared/uploads.ts — videos que Telegram ne laisse pas le bot relire (plus de 20 Mo) et
//  GIF convertis : deposes par la page d'envoi dans l'espace prive "uploads" de Supabase,
//  effaces apres publication (cron uploads-cleanup -> fonction upload).
//  Dans un media, "|up:ID" designe le fichier depose : "video:ID_TELEGRAM|up:7".
//  Les autres videos y sont copiees au moment de publier ("|cp:ID"), pour que tous les
//  reseaux les telechargent a la meme adresse (share).
// ================================================================
import { tfetch } from './ai.ts'
import { db, tg } from './publish.ts'

export const UP_MAX = 50   // Mo, limite de Supabase gratuit
// kind nw : media d'une actu, text = numero du brouillon (draft.ts).
export interface Upload { id: number; kind: 'post' | 'nw'; text: string; media: string; gif: boolean; done: boolean; link: string }

const BUCKET = 'uploads', file = (id: number) => id + '.mp4'
async function storage(path: string, method: string, body?: unknown, extra: Record<string, string> = {}, ms = 20000): Promise<Response | null> {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  try {
    const raw = body instanceof ArrayBuffer
    const res = await tfetch(Deno.env.get('SUPABASE_URL') + '/storage/v1/object/' + path, { method, headers: { apikey: key, Authorization: 'Bearer ' + key, ...(body ? { 'Content-Type': raw ? 'video/mp4' : 'application/json' } : {}), ...extra }, ...(body ? { body: raw ? body : JSON.stringify(body) } : {}) }, ms)
    if (res.ok) return res
    if (method !== 'HEAD') console.error('uploads', method, path.split('/')[0], res.status, (await res.text()).slice(0, 200))
  } catch (e) { console.error('uploads exception', String(e)) }
  return null
}
const signed = async (res: Response | null, key: string) => { const url = String((await res?.json().catch(() => null))?.[key] || ''); return url ? Deno.env.get('SUPABASE_URL') + '/storage/v1' + url : '' }

// Lien de depot, valable 2 h pour ce seul fichier ; un nouvel essai remplace le precedent.
export const uploadLink = async (id: number) => signed(await storage('upload/sign/' + BUCKET + '/' + file(id), 'POST', {}, { 'x-upsert': 'true' }), 'url')
// Lien de lecture pour les reseaux, valable 2 h (le fichier, lui, est efface apres 1 h).
export const readLink = async (id: number) => signed(await storage('sign/' + BUCKET + '/' + file(id), 'POST', { expiresIn: 7200 }), 'signedURL')
// Poids du fichier en Mo, 0 s'il n'est pas arrive.
export async function storedMb(id: number): Promise<number> {
  const res = await storage('authenticated/' + BUCKET + '/' + file(id), 'HEAD')
  return (Number(res?.headers.get('content-length')) || 0) / 1048576
}
export const readFile = async (id: number): Promise<Blob | null> => await (await storage('authenticated/' + BUCKET + '/' + file(id), 'GET', undefined, {}, 60000))?.blob().catch(() => null) ?? null
export const saveFile = async (id: number, bytes: Uint8Array) => !!await storage(BUCKET + '/' + file(id), 'POST', bytes.buffer as ArrayBuffer, { 'x-upsert': 'true' }, 60000)
// Photo du NAS (hot-wings) : gardee jusqu'a sa minute, tiree au sort. Un seul fichier par creneau.
export const holdPhoto = async (name: string, bytes: Uint8Array) => !!await storage(BUCKET + '/' + name + '.jpg', 'POST', bytes.slice().buffer, { 'Content-Type': 'image/jpeg', 'x-upsert': 'true' })
export async function heldPhoto(name: string): Promise<Uint8Array | null> {
  const data = await (await storage('authenticated/' + BUCKET + '/' + name + '.jpg', 'GET'))?.arrayBuffer().catch(() => null)
  return data ? new Uint8Array(data) : null
}
export const dropPhoto = (name: string) => storage(BUCKET, 'DELETE', { prefixes: [name + '.jpg'] })
export async function removeFiles(ids: number[]): Promise<void> {
  if (ids.length && await storage(BUCKET, 'DELETE', { prefixes: ids.map(file) })) await db('uploads?id=in.(' + ids.join(',') + ')', { method: 'DELETE' })
}

const rows = async (res: Response | null): Promise<Upload[]> => res ? await res.json() : []
export const getUpload = async (id: number): Promise<Upload | undefined> => (await rows(await db('uploads?id=eq.' + id)))[0]
export const addUpload = async (u: Omit<Upload, 'id' | 'done' | 'link'> & { done?: boolean; keep_until?: string }): Promise<Upload | undefined> => (await rows(await db('uploads', { method: 'POST', body: JSON.stringify(u) }, 'return=representation')))[0]
export const patchUpload = async (filter: string, body: unknown): Promise<Upload | undefined> => (await rows(await db('uploads?' + filter, { method: 'PATCH', body: JSON.stringify(body) }, 'return=representation')))[0]
// Encore une heure, le temps que tous les reseaux relisent le fichier.
export const inAnHour = () => ({ keep_until: new Date(Date.now() + 3600000).toISOString() })
export const uploadOf = (fileId: string) => Number(fileId.match(/\|(?:up|cp):(\d+)$/)?.[1]) || 0

// Juste avant de publier sur plusieurs reseaux : une seule copie, une seule adresse. Chacun telecharge la video de son cote ;
// a la meme adresse, le cache de Supabase sert les suivants, sur un quota gratuit a part. Rend le media a donner aux reseaux.
// Copie impossible : le media est rendu tel quel, et chaque reseau passe par le relais de la fonction threads.
export async function share(token: string, media: string): Promise<string> {
  let id = uploadOf(media), out = media
  try {
    if (!id) {
      const f = media.match(/^(?:video|animation):([^|]+)/)?.[1], found = f ? await tg(token, 'getFile', { file_id: f }) : null
      if (!found?.file_path) return media
      const res = await tfetch('https://api.telegram.org/file/bot' + token + '/' + found.file_path, {}, 60000), bytes = res.ok ? await res.arrayBuffer() : null
      const u = bytes?.byteLength ? await addUpload({ kind: 'post', text: '', media, gif: false, done: true, ...inAnHour() }) : undefined
      if (!u) return media
      if (!await storage(BUCKET + '/' + file(u.id), 'POST', bytes, { 'cache-control': 'max-age=3600' }, 60000)) { await removeFiles([u.id]); return media }
      id = u.id; out = media + '|cp:' + id
    }
    const link = await readLink(id)
    if (link) await patchUpload('id=eq.' + id, { link, ...inAnHour() })
  } catch (_) { console.error('uploads: copie de la video impossible') }   // l'erreur contiendrait le token du bot
  return out
}
