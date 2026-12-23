// ================================================================
//  facebook — publie une actu sur la page Facebook (en francais).
//  POST (x-cron-secret) { text?, fileId?, asked?, report? } ; dryRun: true -> texte seul.
// ================================================================
import { facebookText, publishPage } from '../_shared/facebook.ts'
import { deliver } from '../_shared/social.ts'

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET'), token = Deno.env.get('BOT_TOKEN')
  if (!secret || !token) return new Response('missing config', { status: 500 })
  if (req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
  let body: any = {}
  try { body = await req.json() } catch { /* corps invalide */ }
  const text = String(body?.text || '').trim(), fileId = String(body?.fileId || '')
  if (!text && !fileId) return new Response('bad request', { status: 400 })
  if (body?.dryRun === true) return Response.json({ text: facebookText(text, !!fileId) })
  ;(globalThis as any).EdgeRuntime?.waitUntil?.(deliver(token, 'Facebook', body, () => publishPage(text, fileId), facebookText(text, false)))
  return new Response('accepted', { status: 202 })
})
