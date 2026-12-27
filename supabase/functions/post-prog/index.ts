// ================================================================
//  post-prog — publie un post ou une actu programmee a l'heure choisie (« Publier plus tard »).
//  POST (x-cron-secret) { id }, appele chaque minute par le cron scheduled-posts,
//       ou { report } : envoie le bilan d'un post, 5 min apres (cron post-reports).
// ================================================================
import { sendReport } from '../_shared/report.ts'
import { publishScheduled } from '../bot-handler/prog.ts'

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET'), token = Deno.env.get('BOT_TOKEN')
  if (!secret || !token) return new Response('missing config', { status: 500 })
  if (req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
  const body = await req.json().catch(() => null), id = Number(body?.id)
  if (body?.report) { (globalThis as any).EdgeRuntime?.waitUntil?.(sendReport(token, body.report)); return new Response('accepted', { status: 202 }) }
  if (!id) return new Response('bad request', { status: 400 })
  ;(globalThis as any).EdgeRuntime?.waitUntil?.(publishScheduled(token, id))
  return new Response('accepted', { status: 202 })
})
