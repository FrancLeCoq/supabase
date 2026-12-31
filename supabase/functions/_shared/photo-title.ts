// ================================================================
//  _shared/photo-title.ts — photo prete a publier : titre de l'actu, auteur et filigrane ecrits dessus (fonction photo-title).
//  Au moindre souci, la photo part telle quelle, l'auteur cite dans le texte : une actu n'attend jamais son image.
// ================================================================
import { stripTags, tfetch } from './ai.ts'
import { type Photo, quietPhoto } from './publish.ts'

// Titre de la photo, dans les deux langues.
export interface Tag { en: string; fr: string }
// Titre dans la langue de l'image, et sa traduction dans l'autre langue sur une seconde ligne : elle est dessinee dessous,
// plus petite et en italique.
const both = (main = '', other = '') => main && other && other !== main ? main + '\n' + other : main
export const frTitle = (t?: Tag | null) => both(t?.fr, t?.en), enTitle = (t?: Tag | null) => both(t?.en, t?.fr)

// « 📷 <a href="https://www.flickr.com/…">Jean Dupont, CC BY-SA 4.0</a> » -> « Photo : Jean Dupont, CC BY-SA 4.0, Flickr ».
// Le lien disparait avec le texte : la source se lit donc sur l'image.
const SITES: Record<string, string> = { 'commons.wikimedia.org': 'Wikimedia Commons', 'flickr.com': 'Flickr' }
export function creditOf(credit = ''): string {
  const s = stripTags(credit).replace(/^📷\s*/u, '').trim(), host = credit.match(/href="https?:\/\/(?:www\.)?([^/"]+)/)?.[1] || '', site = SITES[host] || host
  return s ? 'Photo : ' + s + (site && !s.includes(site) ? ', ' + site : '') : ''
}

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
// La photo avec chaque titre demande, dans l'ordre. Titre '' : l'auteur et le filigrane seulement ; null : version
// inutile. Rend null pour une version inutile, ou qui n'a pas pu etre dessinee.
// Une photo que le moteur ne lit pas (WebP…) passe d'abord par Telegram, qui la convertit.
export async function titled(token: string, photo: Photo, titles: (string | null)[], credit = ''): Promise<Photo[]> {
  const none = titles.map(() => null)
  if (!photo || titles.every((t) => t === null) || ('url' in photo && !('bytes' in photo) && /^(video|animation|gif):|^https?:/.test(photo.url))) return none
  const all = (p: Photo) => Promise.all(titles.map((t) => t !== null ? draw(p, t, creditOf(credit)) : { photo: null, status: 0 }))
  let made = await all(photo)
  if ('bytes' in photo && made.some((m) => m.status === 415)) {
    const file = await quietPhoto(token, photo)
    if (file) made = await all({ url: file })
  }
  made.forEach((m, i) => { if (titles[i] !== null && !m.photo) console.error('photo telle quelle', m.status, titles[i]!.slice(0, 60)) })
  return made.map((m) => m.photo)
}
