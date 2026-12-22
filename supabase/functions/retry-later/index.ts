// ================================================================
//  retry-later — relais : attend (60 s au plus) puis poursuit une actu.
//  Separe des fonctions d'actu pour ne pas consommer leur duree maximale.
//  Body : { "fn": "daily-world", "body": { ..., "carry": {...} }, "waitMs": 60000 }
//  Securite : header x-cron-secret == CRON_SECRET.
// ================================================================
const ALLOWED = ['daily-world', 'daily-crypto', 'racing', 'breaking-news']

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
  const { fn, body, waitMs } = await req.json().catch(() => ({}))
  if (!ALLOWED.includes(fn)) return new Response('unknown function', { status: 400 })
  const bg = (async () => {
    await new Promise((r) => setTimeout(r, Math.min(Number(waitMs) || 0, 60000)))
    for (let i = 0; i < 4; i++) try {
      const res = await fetch(Deno.env.get('SUPABASE_URL') + '/functions/v1/' + fn, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-cron-secret': secret },
        body: JSON.stringify(body || {}), signal: AbortSignal.timeout(20000),
      })
      await res.body?.cancel()
      console.log('retry-later', fn, body?.carry?.retry, 'HTTP', res.status)
      if (res.status !== 502 && res.status !== 503) return   // 502/503 : Supabase n'a pas joint la fonction
      await new Promise((r) => setTimeout(r, 5000))
    } catch (e) { console.error('retry-later', fn, String(e)); return }
  })()
  ;(globalThis as any).EdgeRuntime?.waitUntil?.(bg)
  return new Response('accepted', { status: 202 })
})
