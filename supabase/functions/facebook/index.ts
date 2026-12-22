// ================================================================
//  facebook — publie une actu sur la page Facebook (en francais).
//  POST (x-cron-secret) { text?, fileId?, asked? } ; dryRun: true -> texte seul.
// ================================================================
import { facebookText, publishPage } from '../_shared/facebook.ts'
import { dmOwner } from '../_shared/publish.ts'

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET'), token = Deno.env.get('BOT_TOKEN')
  if (!secret || !token) return new Response('missing config', { status: 500 })
  if (req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
  let body: any = {}
  try { body = await req.json() } catch { /* corps invalide */ }
  const text = String(body?.text || '').trim(), fileId = String(body?.fileId || '')
  if (!text && !fileId) return new Response('bad request', { status: 400 })
  if (body?.dryRun === true) return Response.json({ text: facebookText(text, !!fileId) })
  ;(globalThis as any).EdgeRuntime?.waitUntil?.((async () => {
    const r = await publishPage(text, fileId)
    console.log('facebook', r.link || r.error)
    if (r.link) { if (body?.asked) await dmOwner(token, '✅ Publié sur Facebook : ' + r.link) }
    else if (body?.asked || r.connected) await dmOwner(token, '⚠️ Facebook : ' + r.error + '.\n\n' + facebookText(text, false))
  })().catch((e) => console.error('facebook exception', String(e))))
  return new Response('accepted', { status: 202 })
})
