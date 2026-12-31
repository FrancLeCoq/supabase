// Une seule fois : les photos du fil publiees avant les titres en deux langues sont redessinees pour le site web.
//  { retitre: [{ id, en, fr }] } : la photo d'origine est relue dans le journal ; rien n'est republie.
import { enTitle, frTitle, titled } from '../_shared/photo-title.ts'
import { tfetch } from '../_shared/ai.ts'
import { COOP_CHAT_ID, db, quietPhoto } from '../_shared/publish.ts'

export async function retitre(token: string, list: { id: number; en: string; fr: string }[]): Promise<unknown> {
  const one = async (o: { id: number; en: string; fr: string }) => {
    const where = 'news_i18n?chat_id=eq.' + COOP_CHAT_ID + '&message_id=eq.' + Number(o.id)
    const row = (await (await db(where + '&select=created_at'))?.json())?.[0]
    const log = row && (await (await db('daily_news_log?created_at=gte.' + encodeURIComponent(row.created_at) + '&select=image_url,image_credit&order=created_at&limit=1'))?.json())?.[0]
    if (!log?.image_url) return 'photo inconnue'
    const r = await tfetch(log.image_url, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'image/jpeg,image/png,image/*' } }, 15000)
    if (!r.ok) return 'photo HTTP ' + r.status
    const made = await titled(token, { bytes: new Uint8Array(await r.arrayBuffer()), mime: r.headers.get('content-type') || 'image/jpeg' }, [enTitle(o), frTitle(o)], log.image_credit || '')
    const en = made[0] ? await quietPhoto(token, made[0]) : '', fr = made[1] ? await quietPhoto(token, made[1]) : ''
    if (!en || !fr) return 'dessin manque'
    return await db(where, { method: 'PATCH', body: JSON.stringify({ photos: { fr, en } }) }) ? 'ok' : 'base'
  }
  const out: Record<string, string> = {}
  for (const o of list.slice(0, 5)) out[o.id] = await one(o).catch((e) => String(e).slice(0, 120))
  return out
}
