// ================================================================
//  _shared/instagram.ts — publication directe sur Instagram (sans Buffer) :
//  photo, ou video en Reel. Jeton de 60 jours cree dans l'application Meta
//  (/instagram JETON), renouvele chaque semaine au fil des posts.
// ================================================================
import { stripTags } from './ai.ts'
import { isClip, loadAccount, meta, photoLink, saveAccount } from './social.ts'

const API = 'https://graph.instagram.com/'
interface Account { token: string; id: string; username: string; renewed_at: string }
export const instagram = (): Promise<Account | null> => loadAccount('instagram')
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms))

export async function connectInstagram(token: string): Promise<{ username: string; error: string }> {
  const me = await meta(API + 'me', { fields: 'user_id,username', access_token: token })
  if (!me.data?.user_id) return { username: '', error: me.error || 'compte introuvable' }
  const id = String(me.data.user_id)
  // Echoue si le jeton n'a pas le droit de publier.
  const can = await meta(API + id + '/content_publishing_limit', { fields: 'quota_usage', access_token: token })
  if (!can.data) return { username: '', error: 'ce jeton ne permet pas de publier (' + can.error + ')' }
  const ok = await saveAccount('instagram', { token, id, username: me.data.username, renewed_at: new Date().toISOString() })
  return ok ? { username: String(me.data.username || id), error: '' } : { username: '', error: 'enregistrement impossible' }
}
async function renew(a: Account): Promise<Account> {
  if (Date.now() - Date.parse(a.renewed_at) < 7 * 86400000) return a
  const r = await meta(API + 'refresh_access_token', { grant_type: 'ig_refresh_token', access_token: a.token })
  if (!r.data?.access_token) { console.error('instagram: renouvellement refuse', r.error); return a }
  const next = { ...a, token: String(r.data.access_token), renewed_at: new Date().toISOString() }
  await saveAccount('instagram', next)
  return next
}

// sure : rien n'a pu partir, un autre chemin peut prendre le relais sans doublon.
export async function publishDirect(saved: Account, html: string, fileId: string): Promise<{ link: string; error: string; sure: boolean }> {
  const a = await renew(saved), clip = isClip(fileId), auth = { access_token: a.token }
  const no = (r: { error: string; expired?: boolean }, sure: boolean) => ({ link: '', error: r.expired ? 'jeton expiré, refais /instagram JETON' : r.error, sure })
  const c = await meta(API + a.id + '/media', { caption: stripTags(html).trim().slice(0, 2200), ...(clip ? { media_type: 'REELS', share_to_feed: 'true', video_url: await photoLink(fileId) } : { image_url: await photoLink(fileId, true) }), ...auth }, 'POST', 60000)
  if (!c.data?.id) return no(c, true)
  let ready = false
  for (let i = 0; i < (clip ? 19 : 10) && !ready; i++) {
    await wait(i ? 5000 : 2000)
    const s = await meta(API + c.data.id, { fields: 'status_code,status', ...auth })
    ready = s.data?.status_code === 'FINISHED'
    if (s.data?.status_code === 'ERROR' || s.data?.status_code === 'EXPIRED') return no({ error: String(s.data.status || 'média refusé') }, true)
  }
  if (!ready) return no({ error: 'traitement trop long' }, true)
  // Une seule tentative : la relancer pourrait publier deux fois.
  const p = await meta(API + a.id + '/media_publish', { creation_id: String(c.data.id), ...auth }, 'POST', 40000)
  if (!p.data?.id) return no(p, false)
  const m = await meta(API + p.data.id, { fields: 'permalink', ...auth })
  return { link: String(m.data?.permalink || 'https://www.instagram.com/' + a.username), error: '', sure: false }
}
