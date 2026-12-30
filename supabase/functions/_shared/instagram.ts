// ================================================================
//  _shared/instagram.ts — publication directe sur Instagram (sans Buffer) :
//  photo, ou video en Reel. Le compte est celui associe a la page Facebook :
//  meme jeton de page, qui n'expire pas (relie par /reseaux).
// ================================================================
import { stripTags } from './ai.ts'
import { API, type Page } from './facebook.ts'
import { accessError, erase, isClip, loadAccount, meta, photoLink, type Recent, rights, saveAccount } from './social.ts'

interface Account { token: string; id: string; username: string }
export const instagram = (): Promise<Account | null> => loadAccount('instagram')
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms))

// Relie le compte associe a la page, si le jeton permet d'y publier.
export async function linkInstagram(page: Page): Promise<{ username: string; error: string }> {
  const no = (error: string) => { console.error('instagram: liaison refusee', error); return { username: '', error } }
  const auth = { access_token: page.token }
  const r = await meta(API + page.id, { fields: 'instagram_business_account{id,username}', ...auth })
  if (!r.data) return no(r.error)
  const ig = r.data.instagram_business_account
  if (!ig?.id) return no('aucun compte trouvé. Vérifie qu\'il est associé à la page Facebook, et que le jeton a l\'autorisation instagram_basic')
  const can = await meta(API + ig.id + '/content_publishing_limit', { fields: 'quota_usage', ...auth })
  if (!can.data) return no('ce jeton ne permet pas de publier, il manque sans doute l\'autorisation instagram_content_publish (' + can.error + ')')
  const username = String(ig.username || ig.id)
  return await saveAccount('instagram', { token: page.token, id: String(ig.id), username }) ? { username, error: '' } : no('enregistrement impossible')
}

// Meta repond parfois « Nous restreignons certaines activites » (ou rien) alors que le post est bien parti :
// seul le profil dit la verite. Rend le lien du post, '' s'il n'y est pas.
async function online(a: Account, caption: string, since: number): Promise<string> {
  const same = (t: unknown) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 150)
  for (const ms of [3000, 7000, 10000]) {
    await wait(ms)
    const r = await meta(API + a.id + '/media', { fields: 'caption,timestamp,permalink', limit: '5', access_token: a.token })
    const post = (r.data?.data || []).find((m: any) => Date.parse(m.timestamp) >= since && same(m.caption) === same(caption))
    if (post) return String(post.permalink || 'https://www.instagram.com/' + a.username)
  }
  return ''
}

// sure : rien n'a pu partir, un autre chemin peut prendre le relais sans doublon.
export async function publishDirect(a: Account, html: string, fileId: string, ai = false): Promise<{ link: string; error: string; sure: boolean }> {
  const clip = isClip(fileId), auth = { access_token: a.token }
  const no = (r: { error: string; expired?: boolean }, sure: boolean) => ({ link: '', error: r.expired ? accessError(r.error, 'instagram.com') : r.error, sure })
  const caption = stripTags(html).trim().slice(0, 2200)
  const c = await meta(API + a.id + '/media', { caption, ...(clip ? { media_type: 'REELS', share_to_feed: 'true', video_url: await photoLink(fileId) } : { image_url: await photoLink(fileId, true) }), ...(ai ? { is_ai_generated: 'true' } : {}), ...auth }, 'POST', 60000)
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
  const since = Date.now() - 60000   // l'horloge de Meta peut differer un peu
  const p = await meta(API + a.id + '/media_publish', { creation_id: String(c.data.id), ...auth }, 'POST', 40000)
  if (!p.data?.id) {
    const link = p.expired ? '' : await online(a, caption, since)
    if (!link) return no({ ...p, error: p.error.replace(/[.\s]+$/, '') + ' (vérifié : le post n\'est pas en ligne)' }, false)
    console.log('instagram: en ligne malgre', p.error.slice(0, 60))
    return { link, error: '', sure: false }
  }
  const m = await meta(API + p.data.id, { fields: 'permalink', ...auth })
  return { link: String(m.data?.permalink || 'https://www.instagram.com/' + a.username), error: '', sure: false }
}

// Bilan du jour pour le rapport du soir (rien si Instagram passe par Buffer).
export async function instagramReport(): Promise<string[]> {
  const a = await instagram()
  if (!a) return []
  const r = await meta(API + a.id + '/media', { fields: 'timestamp,like_count,comments_count', limit: '50', access_token: a.token })
  if (!r.data) return ['⚠️ Instagram : ' + (r.expired ? 'jeton expiré, donne-m\'en un nouveau avec /reseaux, Facebook' : r.error)]
  const day = (r.data.data || []).filter((m: any) => Date.now() - Date.parse(m.timestamp) < 86400000)
  const sum = (k: string) => day.reduce((n: number, m: any) => n + (Number(m[k]) || 0), 0)
  return ['✅ Instagram : ' + day.length + ' publies sur 24h (❤️ ' + sum('like_count') + ' - 💬 ' + sum('comments_count') + ')']
}

// -- /delete (null : Instagram passe par Buffer) ------------------
export async function recentInstagram(since: number): Promise<Recent | null> {
  const a = await instagram()
  if (!a) return null
  const [r, can] = await Promise.all([meta(API + a.id + '/media', { fields: 'id,caption,timestamp,permalink', limit: '60', access_token: a.token }), rights(API, a.token, 'instagram_manage_contents')])
  return { posts: (r.data?.data || []).filter((m: any) => Date.parse(m.timestamp) >= since).map((m: any) => ({ id: String(m.id), text: String(m.caption || ''), at: m.timestamp, link: String(m.permalink || '') })), error: r.error, ...can }
}
export const removeInstagram = async (id: string): Promise<string> => { const a = await instagram(); return a ? erase(API + id, a.token) : 'compte non relié' }
