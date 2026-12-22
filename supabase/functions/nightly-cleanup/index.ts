// ================================================================
//  nightly-cleanup — nettoyage des images, chaque soir a 22h55 (Paris).
//
//  Vide le bucket temporaire "classements". Le bucket "assets" (bandeaux)
//  n'est JAMAIS touche. Les tables (memoire de chat, brouillons, vieilles
//  traductions) sont purgees directement en SQL par le meme cron.
//
//  Securite : header x-cron-secret == CRON_SECRET.
// ================================================================
Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
  const url = Deno.env.get('SUPABASE_URL'), key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) return new Response('missing config', { status: 500 })
  const headers = { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }
  const out: string[] = []
  for (const b of ['classements', 'qa-images']) {   // l'API refuse un seau non vide
    const r = await fetch(url + '/storage/v1/bucket/' + b, { method: 'DELETE', headers })
    out.push(b + ' ' + r.status + ' ' + (await r.text()).slice(0, 100))
  }
  return new Response(JSON.stringify(out), { status: 200 })
})
