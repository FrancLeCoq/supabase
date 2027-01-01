// ================================================================
//  photo-title — ecrit le titre d'une actu et l'auteur sur sa photo, et y pose le filigrane (dessin : tag.ts). A part, car le dessin prend
//  l'essentiel du temps de calcul permis a une execution.
//    POST <photo JPEG ou PNG>, en-tete x-title : JSON encode { title, credit }, chacun facultatif
//    POST { file, title, credit }, file = photo deja chez Telegram
//    look: true, sans titre : rend { spots }, ce que le titre ne doit pas cacher (look.ts). A passer ensuite dans spots, pour chaque langue.
//  title : le titre, et sa traduction apres un retour a la ligne si elle doit figurer dessous.
//  Reponse : l'image PNG. 415 : photo illisible telle quelle (WebP, CMJN, a tourner) ; 502 : dessin impossible.
//  Appelee par _shared/photo-title.ts, qui garde la photo d'origine au moindre refus.
//
//  Securite : header x-cron-secret == CRON_SECRET.
// ================================================================
import { tfetch } from '../_shared/ai.ts'
import { renderSvg } from '../_shared/draw.ts'
import { tg } from '../_shared/publish.ts'
import { look } from './look.ts'
import type { Spot } from './place.ts'
import { sizeOf, tagSvg } from './tag.ts'

async function telegramPhoto(file: string): Promise<Uint8Array | null> {
  const token = Deno.env.get('BOT_TOKEN') || '', path = (await tg(token, 'getFile', { file_id: file }))?.file_path
  if (!path) return null
  try {
    const res = await tfetch('https://api.telegram.org/file/bot' + token + '/' + path, {}, 20000)
    return res.ok ? new Uint8Array(await res.arrayBuffer()) : null
  } catch { console.error('photo-title: photo Telegram illisible'); return null }
}
const base64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s) }

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
  let title = '', credit = '', see = false, spots: Spot[] = [], bytes: Uint8Array | null = null
  const read = (b: any) => { title = String(b?.title || ''); credit = String(b?.credit || ''); see = b?.look === true; spots = Array.isArray(b?.spots) ? b.spots : [] }
  try {
    if (/json/.test(req.headers.get('content-type') || '')) {
      const b = await req.json()
      read(b); bytes = b?.file ? await telegramPhoto(String(b.file)) : null
    } else {
      read(JSON.parse(decodeURIComponent(req.headers.get('x-title') || '%7B%7D'))); bytes = new Uint8Array(await req.arrayBuffer())
    }
  } catch { /* demande invalide */ }
  if (!bytes?.length) return new Response('bad request', { status: 400 })
  const size = sizeOf(bytes)
  if (!size) return new Response('unreadable', { status: 415 })
  if (see) return Response.json({ spots: await look(bytes) })
  const { svg, width } = tagSvg({ href: 'data:image/' + (bytes[0] === 0x89 ? 'png' : 'jpeg') + ';base64,' + base64(bytes), ...size }, title, credit, spots)
  const png = await renderSvg(svg, width, true)
  if (!png) { console.error('photo-title: dessin refuse', JSON.stringify(size)); return new Response('not drawn', { status: 502 }) }
  return new Response(png as BodyInit, { headers: { 'Content-Type': 'image/png' } })
})
