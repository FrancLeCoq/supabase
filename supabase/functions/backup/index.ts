// ================================================================
//  backup — copie des donnees utiles, demandee chaque semaine par le NAS.
//  POST signe par le NAS (nas.ts), ou x-cron-secret + { check: true } : tailles seulement.
//  Contient les portefeuilles : jamais accessible sans signature.
// ================================================================
import { fromNas } from '../_shared/nas.ts'
import { db, markSent } from '../_shared/publish.ts'

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET'), token = Deno.env.get('BOT_TOKEN')
  if (!secret || !token) return new Response('missing config', { status: 500 })
  const internal = req.headers.get('x-cron-secret') === secret
  if (req.method !== 'POST' || (!internal && !await fromNas(req, token, 'backup'))) return new Response('forbidden', { status: 403 })
  const res = await db('rpc/backup_data', { method: 'POST', body: '{}' })
  if (!res) return new Response('unavailable', { status: 503 })
  const text = await res.text()
  if (internal) return Response.json({ bytes: text.length, rows: Object.fromEntries(Object.entries(JSON.parse(text).tables).map(([k, v]) => [k, (v as any[]).length])) })
  await markSent('backup')
  console.log('backup', text.length)
  return new Response(text, { headers: { 'Content-Type': 'application/json' } })
})
