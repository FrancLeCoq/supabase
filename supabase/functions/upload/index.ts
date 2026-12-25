// ================================================================
//  upload — page d'envoi des videos lourdes (/post, /postprog).
//  POST { initData, id, size, type } depuis la page : rend un lien de depot. Reserve au owner,
//       reconnu par la signature de Telegram, pour un envoi attendu par le bot.
//  POST (x-cron-secret) { clean: [ids] } : efface les fichiers dont plus aucun post ne se sert.
// ================================================================
import { OWNER_ID } from '../_shared/publish.ts'
import { telegramUser } from '../_shared/tg-user.ts'
import { getUpload, removeFiles, UP_MAX, uploadLink } from '../_shared/uploads.ts'

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS })

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const secret = Deno.env.get('CRON_SECRET'), body = await req.json().catch(() => null)
  if (secret && req.headers.get('x-cron-secret') === secret) {
    const ids = (Array.isArray(body?.clean) ? body.clean : []).map(Number).filter((n: number) => n > 0)
    await removeFiles(ids)
    return reply({ cleaned: ids.length })
  }
  const user = await telegramUser(body?.initData)
  if (user?.id !== String(OWNER_ID)) return reply({ error: 'Ouvre cette page depuis le bouton du bot, dans Telegram.' }, 403)
  const u = Number(body.id) > 0 ? await getUpload(Number(body.id)) : undefined
  if (!u || u.done) return reply({ error: 'Cet envoi est terminé ou a expiré. Renvoie ta vidéo au bot.' }, 410)
  if (!(Number(body.size) > 0 && Number(body.size) <= UP_MAX * 1048576)) return reply({ error: 'Fichier trop lourd : ' + UP_MAX + ' Mo maximum.' }, 413)
  if (!/^video\/(mp4|quicktime)$/.test(String(body.type))) return reply({ error: 'Il me faut une vidéo MP4.' }, 415)
  const url = await uploadLink(u.id)
  return url ? reply({ url }) : reply({ error: 'Supabase ne répond pas, réessaie dans un instant.' }, 502)
})
