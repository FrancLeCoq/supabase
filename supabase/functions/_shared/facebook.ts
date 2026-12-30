// ================================================================
//  _shared/facebook.ts — publication sur la page Facebook (en francais).
// ================================================================
import { stripTags } from './ai.ts'
import { accessError, DAY, dayLine, erase, isClip, loadAccount, meta, NOTHING, photoLink, type Recent, type Result, rights, saveAccount } from './social.ts'

export const API = 'https://graph.facebook.com/v26.0/'
// lasting : jeton d'un « utilisateur systeme » de Meta Business, qui n'expire pas.
export interface Page { token: string; id: string; name: string; lasting?: boolean }
export const facebookPage = (): Promise<Page | null> => loadAccount('facebook')

// Un jeton sans date de fin se garde tel quel : rien a echanger, rien a renouveler.
export async function isLasting(token: string): Promise<boolean> {
  const d = (await meta(API + 'debug_token', { input_token: token, access_token: token })).data?.data
  return !!d?.is_valid && d.type === 'SYSTEM_USER' && d.expires_at === 0
}
// Relie la page : jeton court + identifiants de l'application -> jeton long ->
// jeton de la page. La cle secrete n'est pas gardee.
export async function connectPage(token: string, appId: string, secret: string, want = ''): Promise<{ name: string; error: string }> {
  const no = (error: string) => { console.error('facebook: liaison refusee', error); return { name: '', error } }
  const lasting = await isLasting(token)
  const long = lasting ? { data: { access_token: token }, error: '' } : await meta(API + 'oauth/access_token', { grant_type: 'fb_exchange_token', client_id: appId, client_secret: secret, fb_exchange_token: token })
  if (!long.data?.access_token) return no(long.error)
  const r = await meta(API + 'me/accounts', { fields: 'id,name,access_token', limit: '100', access_token: long.data.access_token })
  if (!r.data) {
    // Jeton de Page donne directement au lieu d'un jeton utilisateur.
    const me = /\(accounts\)/.test(r.error) ? await meta(API + 'me', { fields: 'id,name', access_token: long.data.access_token }) : null
    if (!me?.data?.id) return no(r.error)
    return await saveAccount('facebook', { token: long.data.access_token, id: String(me.data.id), name: me.data.name }) ? { name: me.data.name, error: '' } : no('enregistrement impossible')
  }
  const pages = (r.data.data || []) as any[]
  // Sans precision : la page deja reliee.
  const current = want ? '' : (await facebookPage())?.id
  const page = want ? pages.find((p) => p.id === want) : pages.find((p) => p.id === current) || (pages.length === 1 ? pages[0] : null)
  if (!page) return no(pages.length ? 'plusieurs pages trouvées. Ajoute l\'identifiant de la bonne à la fin : ' + pages.map((p) => p.name + ' = ' + p.id).join(', ') : 'aucune page trouvée avec ce jeton')
  const ok = await saveAccount('facebook', { token: page.access_token, id: String(page.id), name: page.name, ...(lasting ? { lasting } : {}) })
  return ok ? { name: page.name, error: '' } : no('enregistrement impossible')
}

// Fin de l'acces accorde par Meta (90 jours apres la derniere liaison), d'apres Meta lui-meme. 0 : inconnue.
export async function accessUntil(): Promise<number> {
  const page = await facebookPage()
  const r = page && await meta(API + 'debug_token', { input_token: page.token, access_token: page.token })
  return (Number(r?.data?.data?.data_access_expires_at) || 0) * 1000
}

export const facebookText = (html: string, photo: boolean) => {
  const text = stripTags(html).trim()
  return photo ? text : text.replace(/\n\n📷 [^\n]*$/, '')
}
export async function publishPage(html: string, fileId = '', ai = false): Promise<Result> {
  const page = await facebookPage()
  if (!page) return { link: '', error: 'page non reliée', connected: false }
  const auth = { access_token: page.token }
  if (isClip(fileId)) {
    const v = await meta(API + page.id + '/videos', { file_url: await photoLink(fileId), description: facebookText(html, true), ...auth }, 'POST', 90000)
    return v.data?.id ? { link: 'https://www.facebook.com/' + page.id + '/videos/' + v.data.id, error: '', connected: true, ...(ai ? { ai: await labelPage(String(v.data.id), 4) ? 'ok' : 'todo' } : {}) }
      : { link: '', error: v.expired ? accessError(v.error, 'facebook.com') : v.error, connected: true }
  }
  let r = fileId ? await meta(API + page.id + '/photos', { url: await photoLink(fileId), caption: facebookText(html, true), ...auth }, 'POST') : null
  // Texte seul uniquement si Meta a REFUSE la photo (sans reponse, elle a pu partir).
  if (!r || (html && !r.data && !r.expired && r.error !== 'Meta ne répond pas')) {
    if (r) console.error('facebook: photo refusee, texte seul', r.error)
    r = await meta(API + page.id + '/feed', { message: facebookText(html, false), ...auth }, 'POST')
  }
  const id = r.data?.post_id || r.data?.id
  if (!id) return { link: '', error: r.expired ? accessError(r.error, 'facebook.com') : r.error, connected: true }
  return { link: 'https://www.facebook.com/' + id, error: '', connected: true }
}

// -- Mention « contenu IA » --------------------------------------
// Facebook ne la prend pas a l'envoi d'une video : elle s'ajoute en modifiant le post (API v27), qui n'existe
// qu'une fois la video traitee. id : numero de la video, ou du post (« page_post »). false : pas encore possible, ou refuse.
export async function labelPage(id: string, tries = 1): Promise<boolean> {
  const page = await facebookPage()
  for (let i = 0; page && i < tries; i++) {
    if (i) await new Promise((ok) => setTimeout(ok, 6000))
    const own = id.includes('_') ? id : String((await meta(API + id, { fields: 'post_id', access_token: page.token })).data?.post_id || '')
      || (await recentPage(Date.now() - 3600000)).posts.find((p) => p.link.includes(id))?.id
    if (!own) continue
    const r = await meta('https://graph.facebook.com/v27.0/' + (own.includes('_') ? own : page.id + '_' + own), { is_ai_generated: 'true', access_token: page.token }, 'POST')
    if (r.data && r.data.success !== false) return true
    console.error('facebook: mention IA', r.error || JSON.stringify(r.data).slice(0, 200))
  }
  return false
}

// -- /delete ----------------------------------------------------
export async function recentPage(since: number): Promise<Recent> {
  const page = await facebookPage()
  if (!page) return NOTHING
  const [r, can] = await Promise.all([meta(API + page.id + '/published_posts', { fields: 'id,message,created_time,permalink_url', since: String(Math.floor(since / 1000)), limit: '100', access_token: page.token }), rights(API, page.token, 'pages_manage_posts')])
  return { posts: (r.data?.data || []).map((p: any) => ({ id: String(p.id), text: String(p.message || ''), at: p.created_time, link: String(p.permalink_url || 'https://www.facebook.com/' + p.id) })), error: r.error, expired: r.expired, ...can }
}
export const facebookReport = async (): Promise<string[]> => await facebookPage() ? dayLine('Facebook', 'facebook.com', await recentPage(DAY())) : []
export const removePage = async (id: string): Promise<string> => { const page = await facebookPage(); return page ? erase(API + id, page.token) : 'page non reliée' }
