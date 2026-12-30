// ================================================================
//  _shared/photo-title.ts — photo d'une actu avec son titre ecrit dessus (fonction photo-title).
//  Au moindre souci, la photo part sans titre : une actu n'attend jamais son image.
// ================================================================
import { stripTags, tfetch } from './ai.ts'
import { type Photo, quietPhoto } from './publish.ts'

// Titre de la photo, dans les deux langues.
export interface Tag { en: string; fr: string }

// « 📷 <a …>Jean Dupont, CC BY-SA 4.0</a> » -> « Photo : Jean Dupont, CC BY-SA 4.0 »
export const creditOf = (credit = '') => { const s = stripTags(credit).replace(/^📷\s*/u, '').trim(); return s ? 'Photo : ' + s : '' }

async function draw(photo: Photo, title: string, credit: string): Promise<{ photo: Photo; status: number }> {
  const file = photo && 'url' in photo && !('bytes' in photo) ? photo.url : '', secret = { 'x-cron-secret': Deno.env.get('CRON_SECRET') || '' }
  try {
    const res = await tfetch(Deno.env.get('SUPABASE_URL') + '/functions/v1/photo-title', photo && 'bytes' in photo
      ? { method: 'POST', headers: { ...secret, 'Content-Type': photo.mime, 'x-title': encodeURIComponent(JSON.stringify({ title, credit })) }, body: photo.bytes as BodyInit }
      : { method: 'POST', headers: { ...secret, 'Content-Type': 'application/json' }, body: JSON.stringify({ file, title, credit }) }, 12000)
    if (res.ok) return { photo: { bytes: new Uint8Array(await res.arrayBuffer()), mime: 'image/png' }, status: 200 }
    await res.body?.cancel()
    return { photo: null, status: res.status }
  } catch (e) { console.error('photo-title', String(e).slice(0, 120)); return { photo: null, status: 0 } }
}
// La photo avec chaque titre demande, dans l'ordre ; null pour un titre vide ou qui n'a pas pu etre ecrit.
// Une photo que le moteur ne lit pas (WebP…) passe d'abord par Telegram, qui la convertit.
export async function titled(token: string, photo: Photo, titles: string[], credit = ''): Promise<Photo[]> {
  const none = titles.map(() => null)
  if (!photo || !titles.some(Boolean) || ('url' in photo && !('bytes' in photo) && /^(video|animation|gif):|^https?:/.test(photo.url))) return none
  const all = (p: Photo) => Promise.all(titles.map((t) => t ? draw(p, t, creditOf(credit)) : { photo: null, status: 0 }))
  let made = await all(photo)
  if ('bytes' in photo && made.some((m) => m.status === 415)) {
    const file = await quietPhoto(token, photo)
    if (file) made = await all({ url: file })
  }
  made.forEach((m, i) => { if (titles[i] && !m.photo) console.error('photo sans titre', m.status, titles[i].slice(0, 60)) })
  return made.map((m) => m.photo)
}
