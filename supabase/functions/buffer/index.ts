// ================================================================
//  buffer — publie sur X (raccourci a 280 caracteres, sauf X payant : /reseaux), TikTok, YouTube (Buffer) ou Instagram.
//  POST (x-cron-secret) { text?, fileId?, ai?, asked?, report?, to?: 'instagram' | 'tiktok' | 'youtube' } ; dryRun: true -> texte seul.
// ================================================================
import { stripTags } from '../_shared/ai.ts'
import { publishInstagram, publishTikTok, publishX, publishYouTube, xAccount, xMax, xPost } from '../_shared/buffer.ts'
import { deliver, type Result } from '../_shared/social.ts'

const TO: Record<string, [string, (text: string, fileId: string, ai: boolean) => Promise<Result>]> = {
  '': ['X', publishX], instagram: ['Instagram', publishInstagram], tiktok: ['TikTok', publishTikTok], youtube: ['YouTube', publishYouTube],
}

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET'), token = Deno.env.get('BOT_TOKEN')
  if (!secret || !token) return new Response('missing config', { status: 500 })
  if (req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
  let body: any = {}
  try { body = await req.json() } catch { /* corps invalide */ }
  const text = String(body?.text || '').trim(), fileId = String(body?.fileId || '')
  const [name, publish] = TO[String(body?.to || '')] || TO['']
  if (!text && !fileId) return new Response('bad request', { status: 400 })
  if (body?.dryRun === true) return Response.json(await xPost(text, !!fileId, xMax(await xAccount())))
  ;(globalThis as any).EdgeRuntime?.waitUntil?.(deliver(token, name, body, () => publish(text, fileId, body.ai === true), stripTags(text)))
  return new Response('accepted', { status: 202 })
})
