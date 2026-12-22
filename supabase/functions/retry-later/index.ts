// ================================================================
//  retry-later — relais : attend 60 s puis rappelle un creneau en echec.
//  Separe des fonctions d'actu pour ne pas consommer leur duree maximale.
//  Body : { "fn": "daily-world", "body": { ..., "retry": 1 } }
//  Securite : header x-cron-secret == CRON_SECRET.
// ================================================================
const ALLOWED = ['daily-world', 'daily-crypto', 'racing']

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
  const { fn, body } = await req.json().catch(() => ({}))
  if (!ALLOWED.includes(fn)) return new Response('unknown function', { status: 400 })
  const bg = (async () => {
    await new Promise((r) => setTimeout(r, 60000))
    try {
      const res = await fetch(Deno.env.get('SUPABASE_URL') + '/functions/v1/' + fn, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-cron-secret': secret },
        body: JSON.stringify(body || {}), signal: AbortSignal.timeout(20000),
      })
      await res.body?.cancel()
      console.log('retry-later', fn, body?.retry, 'HTTP', res.status)
    } catch (e) { console.error('retry-later', fn, String(e)) }
  })()
  ;(globalThis as any).EdgeRuntime?.waitUntil?.(bg)
  return new Response('accepted', { status: 202 })
})
