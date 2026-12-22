// ================================================================
//  nightly-cleanup — nettoyage des images, chaque soir a 22h55 (Paris).
//
//  Vide le bucket temporaire "classements". Le bucket "assets" (bandeaux)
//  n'est JAMAIS touche. Les tables (memoire de chat, brouillons, vieilles
//  traductions) sont purgees directement en SQL par le meme cron.
//
//  Securite : header x-cron-secret == CRON_SECRET.
// ================================================================
const BUCKET = 'classements'

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
  const url = Deno.env.get('SUPABASE_URL'), key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) return new Response('missing config', { status: 500 })
  const headers = { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }
  let deleted = 0
  // L'API liste 1000 fichiers au plus : on boucle, avec une borne de securite.
  for (let i = 0; i < 10; i++) {
    const list = await fetch(url + '/storage/v1/object/list/' + BUCKET, { method: 'POST', headers, body: JSON.stringify({ prefix: '', limit: 1000 }) })
    const files = list.ok ? await list.json() : []
    const names = (Array.isArray(files) ? files : []).map((f: any) => String(f?.name || '')).filter(Boolean)
    if (!names.length) break
    const del = await fetch(url + '/storage/v1/object/' + BUCKET, { method: 'DELETE', headers, body: JSON.stringify({ prefixes: names }) })
    if (!del.ok) { console.error('nightly-cleanup', del.status, (await del.text()).slice(0, 200)); return new Response('delete failed', { status: 500 }) }
    deleted += names.length
  }
  console.log('nightly-cleanup: images supprimees', deleted)
  return new Response(JSON.stringify({ deleted }), { status: 200, headers: { 'Content-Type': 'application/json' } })
})
