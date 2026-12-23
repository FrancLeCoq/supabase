// ================================================================
//  post-prog — publie un post de /postprog a l'heure choisie.
//  POST (x-cron-secret) { id }, appele chaque minute par le cron scheduled-posts.
// ================================================================
import { publishScheduled } from '../bot-handler/prog.ts'

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET'), token = Deno.env.get('BOT_TOKEN')
  if (!secret || !token) return new Response('missing config', { status: 500 })
  if (req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
  const id = Number((await req.json().catch(() => null))?.id)
  if (!id) return new Response('bad request', { status: 400 })
  ;(globalThis as any).EdgeRuntime?.waitUntil?.(publishScheduled(token, id))
  return new Response('accepted', { status: 202 })
})
