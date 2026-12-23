// ================================================================
//  buffer — publie sur X (raccourci a 280 caracteres), Instagram ou TikTok, par Buffer.
//  POST (x-cron-secret) { text?, fileId?, asked?, report?, to?: 'instagram' | 'tiktok' } ; dryRun: true -> texte seul.
// ================================================================
import { stripTags } from '../_shared/ai.ts'
import { publishInstagram, publishTikTok, publishX, xPost } from '../_shared/buffer.ts'
import { deliver } from '../_shared/social.ts'

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET'), token = Deno.env.get('BOT_TOKEN')
  if (!secret || !token) return new Response('missing config', { status: 500 })
  if (req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
  let body: any = {}
  try { body = await req.json() } catch { /* corps invalide */ }
  const text = String(body?.text || '').trim(), fileId = String(body?.fileId || '')
  const [name, publish] = body?.to === 'tiktok' ? ['TikTok', publishTikTok] as const : body?.to === 'instagram' ? ['Instagram', publishInstagram] as const : ['X', publishX] as const
  if (!text && !fileId) return new Response('bad request', { status: 400 })
  if (body?.dryRun === true) return Response.json(await xPost(text, !!fileId))
  ;(globalThis as any).EdgeRuntime?.waitUntil?.(deliver(token, name, body, () => publish(text, fileId), stripTags(text)))
  return new Response('accepted', { status: 202 })
})
