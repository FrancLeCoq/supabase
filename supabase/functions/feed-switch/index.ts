// ================================================================
//  feed-switch — demande du NAS avant chaque image du Golden Rooster : que faut-il ne pas publier ?
//  POST signe par le NAS (nas.ts), corps { feeds: [{ thread, name }] } : sujets Telegram alimentes
//  et ce qu'ils recoivent, pour que /stophot les liste par leur nom. Reponse : { stopped: ["nas:12", ...] }.
//  « nas » : toutes les images. Sans reponse, le NAS publie comme d'habitude.
// ================================================================
import { NAS, switches } from '../_shared/feeds.ts'
import { fromNas } from '../_shared/nas.ts'
import { db } from '../_shared/publish.ts'

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET'), token = Deno.env.get('BOT_TOKEN')
  if (!secret || !token) return new Response('missing config', { status: 500 })
  if (req.method !== 'POST' || (req.headers.get('x-cron-secret') !== secret && !await fromNas(req, token, 'feed-switch'))) return new Response('forbidden', { status: 403 })
  const body = await req.json().catch(() => null), known = await switches()
  if (!known) return new Response('unavailable', { status: 503 })
  const feeds = (Array.isArray(body?.feeds) ? body.feeds : []).slice(0, 40)
    .map((f: any) => ({ key: NAS + ':' + (Number(f?.thread) || 0), label: String(f?.name || '').replace(/[^\w ,.+-]/g, '').trim().slice(0, 100) }))
    .filter((f: any, i: number, all: any[]) => f.label && all.findIndex((x) => x.key === f.key) === i)
  // Seuls les noms nouveaux ou changes sont ecrits ; l'arret, lui, ne depend que du owner.
  const fresh = feeds.filter((f: any) => known.find((k) => k.key === f.key)?.label !== f.label)
  if (fresh.length) await db('feed_switch?on_conflict=key', { method: 'POST', body: JSON.stringify(fresh) }, 'resolution=merge-duplicates,return=minimal')
  // Sujet retire de config.json : il quitte la liste.
  const gone = feeds.length ? known.filter((k) => k.key.startsWith(NAS + ':') && !feeds.some((f: any) => f.key === k.key)).map((k) => k.key) : []
  if (gone.length) await db('feed_switch?key=in.(' + gone.map((k) => encodeURIComponent('"' + k + '"')).join(',') + ')', { method: 'DELETE' })
  return Response.json({ stopped: known.filter((k) => k.stopped).map((k) => k.key) })
})
