// ================================================================
//  _shared/uploads.ts — videos que Telegram ne laisse pas le bot relire (plus de 20 Mo) et
//  GIF convertis : deposes par la page d'envoi dans l'espace prive "uploads" de Supabase,
//  effaces apres publication (cron uploads-cleanup -> fonction upload).
//  Dans un media, "|up:ID" designe le fichier depose : "video:ID_TELEGRAM|up:7".
// ================================================================
import { tfetch } from './ai.ts'
import { db } from './publish.ts'

export const UP_MAX = 50   // Mo, limite de Supabase gratuit
export interface Upload { id: number; kind: 'post' | 'postp'; text: string; media: string; gif: boolean; done: boolean }

const BUCKET = 'uploads', file = (id: number) => id + '.mp4'
async function storage(path: string, method: string, body?: unknown, extra: Record<string, string> = {}, ms = 20000): Promise<Response | null> {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  try {
    const res = await tfetch(Deno.env.get('SUPABASE_URL') + '/storage/v1/object/' + path, { method, headers: { apikey: key, Authorization: 'Bearer ' + key, ...(body ? { 'Content-Type': 'application/json' } : {}), ...extra }, ...(body ? { body: JSON.stringify(body) } : {}) }, ms)
    if (res.ok) return res
    if (method !== 'HEAD') console.error('uploads', method, path.split('/')[0], res.status, (await res.text()).slice(0, 200))
  } catch (e) { console.error('uploads exception', String(e)) }
  return null
}
const signed = async (res: Response | null, key: string) => { const url = String((await res?.json().catch(() => null))?.[key] || ''); return url ? Deno.env.get('SUPABASE_URL') + '/storage/v1' + url : '' }

// Lien de depot, valable 2 h pour ce seul fichier ; un nouvel essai remplace le precedent.
export const uploadLink = async (id: number) => signed(await storage('upload/sign/' + BUCKET + '/' + file(id), 'POST', {}, { 'x-upsert': 'true' }), 'url')
// Lien de lecture pour les reseaux, valable 1 h.
export const readLink = async (id: number) => signed(await storage('sign/' + BUCKET + '/' + file(id), 'POST', { expiresIn: 3600 }), 'signedURL')
// Poids du fichier en Mo, 0 s'il n'est pas arrive.
export async function storedMb(id: number): Promise<number> {
  const res = await storage('authenticated/' + BUCKET + '/' + file(id), 'HEAD')
  return (Number(res?.headers.get('content-length')) || 0) / 1048576
}
export const readFile = async (id: number): Promise<Blob | null> => await (await storage('authenticated/' + BUCKET + '/' + file(id), 'GET', undefined, {}, 60000))?.blob().catch(() => null) ?? null
export async function removeFiles(ids: number[]): Promise<void> {
  if (ids.length && await storage(BUCKET, 'DELETE', { prefixes: ids.map(file) })) await db('uploads?id=in.(' + ids.join(',') + ')', { method: 'DELETE' })
}

const rows = async (res: Response | null): Promise<Upload[]> => res ? await res.json() : []
export const getUpload = async (id: number): Promise<Upload | undefined> => (await rows(await db('uploads?id=eq.' + id)))[0]
export const addUpload = async (u: Omit<Upload, 'id' | 'done'>): Promise<Upload | undefined> => (await rows(await db('uploads', { method: 'POST', body: JSON.stringify(u) }, 'return=representation')))[0]
export const patchUpload = async (filter: string, body: unknown): Promise<Upload | undefined> => (await rows(await db('uploads?' + filter, { method: 'PATCH', body: JSON.stringify(body) }, 'return=representation')))[0]
// Encore une heure, le temps que tous les reseaux relisent le fichier.
export const inAnHour = () => ({ keep_until: new Date(Date.now() + 3600000).toISOString() })
export const uploadOf = (fileId: string) => Number(fileId.match(/\|up:(\d+)$/)?.[1]) || 0
