// ================================================================
//  threads — publie une actu sur Threads.
//
//  POST (x-cron-secret) { text?, fileId?, asked? } : publie le texte,
//       avec la photo deja envoyee sur Telegram si fileId est donne.
//       { text, dryRun: true } : rend le texte et le lien photo, sans publier.
//  GET  photo.jpg|video.mp4 ?f&t&s : media relu chez Telegram, pour Meta et Buffer.
//       fit=1 : photo mise aux proportions d'Instagram.
//       Lien signe, valable 1 h ; le token du bot n'apparait jamais.
// ================================================================
import { tfetch } from '../_shared/ai.ts'
import { fitInstagram } from '../_shared/fit.ts'
import { dmOwner, tg } from '../_shared/publish.ts'
import { photoLink, sign } from '../_shared/social.ts'
import { publish, threadsText } from '../_shared/threads.ts'

async function media(req: Request, token: string): Promise<Response> {
  const url = new URL(req.url), video = url.pathname.endsWith('.mp4'), range = req.headers.get('range')
  const f = url.searchParams.get('f') || '', t = url.searchParams.get('t') || ''
  if (!f || !(Number(t) > Date.now()) || url.searchParams.get('s') !== await sign(f + ':' + t)) return new Response('forbidden', { status: 403 })
  const file = await tg(token, 'getFile', { file_id: f })
  if (!file?.file_path) return new Response('not found', { status: 404 })
  try {
    const res = await tfetch('https://api.telegram.org/file/bot' + token + '/' + file.file_path, video && range ? { headers: { Range: range } } : {}, video ? 100000 : 25000)
    if (!res.ok) return new Response('unavailable', { status: 502 })
    if (!video) {
      const bytes = new Uint8Array(await res.arrayBuffer())
      return new Response((url.searchParams.get('fit') ? fitInstagram(bytes) : bytes) as BodyInit, { headers: { 'Content-Type': 'image/jpeg' } })
    }
    // Video : transmise au fil de l'eau, sans la garder en memoire.
    const headers = new Headers({ 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes' })
    for (const h of ['content-length', 'content-range']) if (res.headers.get(h)) headers.set(h, res.headers.get(h)!)
    if (req.method === 'HEAD') { await res.body?.cancel(); return new Response(null, { headers }) }
    return new Response(res.body, { status: res.status, headers })
  } catch (_) { return new Response('unavailable', { status: 502 }) }
}

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET'), token = Deno.env.get('BOT_TOKEN')
  if (!secret || !token) return new Response('missing config', { status: 500 })
  if (req.method === 'GET' || req.method === 'HEAD') return media(req, token)
  if (req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
  let body: any = {}
  try { body = await req.json() } catch { /* corps invalide */ }
  const text = String(body?.text || '').trim(), fileId = String(body?.fileId || '')
  if (!text && !fileId) return new Response('bad request', { status: 400 })
  if (body?.dryRun === true) return Response.json({ text: threadsText(text, !!fileId), photo: fileId ? await photoLink(fileId) : '' })
  ;(globalThis as any).EdgeRuntime?.waitUntil?.((async () => {
    const r = await publish(text, fileId)
    console.log('threads', r.link || r.error)
    if (r.link) { if (body?.asked) await dmOwner(token, '✅ Publié sur Threads : ' + r.link) }
    else if (body?.asked || r.connected) await dmOwner(token, '⚠️ Threads : ' + r.error + '.' + (r.connected ? '' : ' Envoie /threads pour le relier.') + '\n\n' + threadsText(text, false))
  })().catch((e) => console.error('threads exception', String(e))))
  return new Response('accepted', { status: 202 })
})
