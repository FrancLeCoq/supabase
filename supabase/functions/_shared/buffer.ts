// ================================================================
//  _shared/buffer.ts — publication sur X, TikTok, YouTube et Instagram par l'API de Buffer.
//  X gratuit : 280 caracteres, au-dela l'IA ecrit une version courte. X payant : texte entier (detecte chez Buffer, syncX).
//  Buffer gratuit : 3000 appels par 30 jours. Une actu = un seul appel ; les
//  echecs eventuels sont releves chaque soir en une fois (bufferReport).
// ================================================================
import { shorten, stripTags, tfetch, xSize } from './ai.ts'
import { instagram, publishDirect } from './instagram.ts'
import { type Ai, type Found, gifOf, isClip, loadAccount, photoLink, published, type Result, saveAccount } from './social.ts'

const X_FREE = 280, X_PAID = 25000
export interface XAccount { token: string; id: string; org: string; name: string; paid?: boolean; ig?: { id: string; name: string }; tt?: { id: string; name: string }; yt?: { id: string; name: string } }
export const xAccount = (): Promise<XAccount | null> => loadAccount('buffer')
export const xMax = (acc: XAccount | null) => acc?.paid ? X_PAID : X_FREE

async function call(url: string, token: string, body: unknown, headers: Record<string, string> = {}): Promise<{ data: any; error: string; lost: boolean }> {
  try {
    const res = await tfetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, ...headers }, body: JSON.stringify(body) }, 45000)
    const data = await res.json().catch(() => null)
    const error = data?.errors?.[0]?.message || data?.error?.message || data?.error || (res.ok && data ? '' : 'HTTP ' + res.status)
    return { data: error ? null : data, error: String(error).slice(0, 200), lost: res.status >= 500 }
  } catch (_) { return { data: null, error: 'Buffer ne répond pas', lost: true } }
}
export const gql = async (token: string, query: string, variables: unknown = {}) => {
  const r = await call('https://api.buffer.com', token, { query, variables })
  return { ...r, data: r.data?.data ?? null }
}

export async function connectBuffer(token: string): Promise<{ name: string; ig: string; tt: string; yt: string; error: string }> {
  const no = (error: string) => ({ name: '', ig: '', tt: '', yt: '', error })
  const a = await gql(token, '{ account { organizations { id } } }')
  if (!a.data) return no(a.error)
  for (const org of a.data.account.organizations) {
    const c = await gql(token, 'query($id: OrganizationId!) { channels(input: { organizationId: $id }) { id name service type isDisconnected ' + PLAN + ' } }', { id: org.id })
    if (!c.data) return no(c.error)
    const find = (service: string) => c.data.channels.find((v: any) => v.service === service)
    const x = find('twitter'), ig = find('instagram'), tt = find('tiktok'), yt = find('youtube')
    if (!x) continue
    if (x.isDisconnected) return no('ton compte X est déconnecté dans Buffer, reconnecte-le d\'abord')
    if (ig?.isDisconnected) return no('ton compte Instagram est déconnecté dans Buffer, reconnecte-le d\'abord')
    if (tt?.isDisconnected) return no('ton compte TikTok est déconnecté dans Buffer, reconnecte-le d\'abord')
    if (yt?.isDisconnected) return no('ta chaîne YouTube est déconnectée dans Buffer, reconnecte-la d\'abord')
    if (ig?.type === 'profile') return no('ton compte Instagram est un compte personnel. Passe-le en compte professionnel (Créateur ou Entreprise), puis reconnecte-le dans Buffer')
    const acc: XAccount = { token, id: x.id, org: org.id, name: x.name, paid: subscribed(x), ...(ig ? { ig: { id: ig.id, name: ig.name } } : {}), ...(tt ? { tt: { id: tt.id, name: tt.name } } : {}), ...(yt ? { yt: { id: yt.id, name: yt.name } } : {}) }
    return await saveAccount('buffer', acc) ? { name: x.name, ig: ig?.name || '', tt: tt?.name || '', yt: yt?.name || '', error: '' } : no('enregistrement impossible')
  }
  return no('aucun compte X dans ce Buffer')
}

// Abonnement X tel que Buffer le connait : "None" s'il n'y en a pas (il refuse alors les longs posts).
const PLAN = 'metadata { ... on TwitterMetadata { subscriptionType } }'
const subscribed = (channel: any) => !/^(none|free)?$/i.test(String(channel?.metadata?.subscriptionType ?? ''))
// X payant ou gratuit : relu chaque soir (bufferReport), dans /reseaux et a la liaison du compte.
export async function syncX(): Promise<{ paid: boolean; error: string; none?: boolean; name?: string }> {
  const acc = await xAccount()
  if (!acc) return { paid: false, error: '', none: true }
  const r = await gql(acc.token, 'query($i: ChannelInput!) { channel(input: $i) { ' + PLAN + ' } }', { i: { id: acc.id } })
  return { name: acc.name, ...(r.data?.channel ? await keepPlan(acc, r.data.channel) : { paid: !!acc.paid, error: r.error || 'Buffer ne répond pas' }) }
}
async function keepPlan(acc: XAccount, channel: any): Promise<{ paid: boolean; error: string; changed?: boolean }> {
  const paid = subscribed(channel)
  if (paid === !!acc.paid) return { paid, error: '' }
  return await saveAccount('buffer', { ...acc, paid }) ? { paid, error: '', changed: true } : { paid: !!acc.paid, error: 'enregistrement impossible' }
}

// Texte pour X. Le credit photo est garde si la photo part ; trop long, la photo saute.
export async function xPost(html: string, photo: boolean, max = X_FREE): Promise<{ text: string; bare: string; photo: boolean; size: number }> {
  const full = stripTags(html).trim(), bare = full.replace(/\n\n📷 [^\n]*$/, '')
  const credit = photo ? full.slice(bare.length) : '', keep = max > X_FREE || xSize(credit) <= 70
  const room = max - (keep ? xSize(credit) : 0)
  const short = xSize(bare) <= room ? bare : await shorten(bare, room)
  const text = short && keep ? short + credit : short
  return { text, bare: short, photo: photo && keep, size: xSize(text) }
}

const CREATE = `mutation($input: CreatePostInput!) { createPost(input: $input) {
  __typename ... on PostActionSuccess { post { id } } ... on MutationError { message } } }`

const out = (link: string, error: string, connected = true): Result => ({ link, error, connected })

// Envoie la photo ou la video a Buffer, qui la relit par notre lien signe.
async function upload(acc: XAccount, fileId: string, fit = false): Promise<{ assets: any[]; error: string }> {
  const clip = isClip(fileId), name = clip ? 'video.mp4' : fileId.startsWith('gif:') ? 'animation.gif' : 'photo.jpg'
  const up = await call('https://uploads.buffer.com/uploads/url', acc.token, { url: await photoLink(fileId, fit), metadata: { title: name, filename: name, organizationId: acc.org } }, { Prefer: 'wait=30' })
  const id = up.data?.id || up.data?.asset?.id || up.data?.data?.id
  return id ? { assets: [{ [clip ? 'video' : 'image']: { id } }], error: '' } : { assets: [], error: up.error || JSON.stringify(up.data).slice(0, 200) }
}
const create = (acc: XAccount, channelId: string, text: string, assets: any[], metadata?: unknown, schedulingType = 'automatic') =>
  gql(acc.token, CREATE, { input: { channelId, text, assets, mode: 'shareNow', schedulingType, ...(metadata ? { metadata } : {}) } })
// Buffer publie ensuite de son cote : le lien rendu est "buffer:<id>", son etat se lit plus tard.
function finish(r: Awaited<ReturnType<typeof gql>> & { ai?: Ai }): Result {
  const id = r.data?.createPost?.post?.id
  return id ? { ...out('buffer:' + id, ''), ...(r.ai ? { ai: r.ai } : {}) } : out('', r.error || r.data?.createPost?.message || 'refus sans explication')
}
// Envoi avec les reglages propres au reseau. ai : sa mention « contenu IA » ; s'il la refuse, le post part sans, et le bilan le dit.
async function post(acc: XAccount, net: string, channelId: string, text: string, assets: any[], ai: boolean, metadata: Record<string, unknown> = {}): Promise<Awaited<ReturnType<typeof gql>> & { ai?: Ai }> {
  const go = (m: Record<string, unknown>) => create(acc, channelId, text, assets, Object.keys(m).length ? { [net]: m } : undefined)
  if (!ai) return go(metadata)
  const r = await go({ ...metadata, isAiGenerated: true }), why = String(r.error || r.data?.createPost?.message || '')
  if (r.lost || r.data?.createPost?.post || !/ai.?generated|\bAI\b/i.test(why)) return { ...r, ai: 'ok' }
  console.error('buffer: mention IA refusee', net, why)
  return { ...await go(metadata), ai: 'hand' }
}
// Etat de plusieurs envois, en un seul appel.
export async function postStates(ids: string[]): Promise<Record<string, { status: string; externalLink?: string; error?: { message: string } }>> {
  const acc = await xAccount()
  if (!acc) return {}
  const r = await gql(acc.token, 'query(' + ids.map((_, i) => '$p' + i + ': PostId!').join(', ') + ') { ' + ids.map((_, i) => 'p' + i + ': post(input: { id: $p' + i + ' }) { status externalLink error { message } }').join(' ') + ' }',
    Object.fromEntries(ids.map((id, i) => ['p' + i, id])))
  if (!r.data) console.error('buffer: etats', r.error)
  return Object.fromEntries(ids.flatMap((id, i) => r.data?.['p' + i] ? [[id, r.data['p' + i]]] : []))
}

export async function publishX(html: string, fileId = '', ai = false): Promise<Result> {
  const acc = await xAccount()
  if (!acc) return out('', 'compte X non relié', false)
  const r = await postX(acc, html, fileId, xMax(acc), ai)
  if (r.link || !acc.paid || !/too long|characters|\b280\b/i.test(r.error)) return r
  console.error('buffer: texte long refuse, version courte', r.error)   // abonnement X termine ?
  return postX(acc, html, fileId, X_FREE, ai)
}
async function postX(acc: XAccount, html: string, fileId: string, max: number, ai: boolean): Promise<Result> {
  const p = await xPost(html, !!fileId, max)
  if (!p.text && html) return out('', 'version courte impossible cette fois')
  let assets: any[] = []
  const clip = isClip(fileId), gif = gifOf(fileId)
  // X anime les vrais GIF : le fichier d'origine d'abord, la video sans son en secours.
  if (gif) {
    const up = await upload(acc, 'gif:' + gif), r = up.error ? null : await post(acc, 'twitter', acc.id, p.text, up.assets, ai)
    if (r && (r.lost || r.data?.createPost?.post)) return finish(r)
    console.error('buffer: GIF refuse, envoi en video', up.error || r?.error || r?.data?.createPost?.message)
  }
  if (p.photo) {
    const up = await upload(acc, fileId)
    if (up.error && (clip || !html)) return out('', (clip ? 'vidéo' : 'photo') + ' refusée par Buffer (' + up.error + ')')
    if (up.error) console.error('buffer: photo refusee, texte seul', up.error)
    assets = up.assets
  }
  let r = await post(acc, 'twitter', acc.id, assets.length ? p.text : p.bare, assets, ai && !!assets.length)
  // Nouvel essai sans photo seulement si Buffer a REFUSE (sans reponse, c'est peut-etre parti).
  if (assets.length && !clip && html && !r.lost && !r.data?.createPost?.post) { console.error('buffer: avec photo', r.error || r.data?.createPost?.message); r = await create(acc, acc.id, p.bare, []) }
  return finish(r)
}

// Instagram : photo, ou video publiee en Reel (visible aussi sur le profil) ; jamais de texte seul. Legende de 2200 caracteres au plus.
export async function publishInstagram(html: string, fileId: string, ai = false): Promise<Result> {
  if (!fileId) return out('', 'photo ou vidéo obligatoire')
  const [acc, direct] = await Promise.all([xAccount(), instagram()])
  if (direct) {
    const r = await publishDirect(direct, html, fileId, ai)
    // Buffer prend le relais seulement si rien n'a pu partir.
    if (r.link || !r.sure || !acc?.ig) return { ...out(r.link, r.error), ...(ai ? { ai: 'ok' } : {}) }
    console.error('instagram: direct refuse, essai par Buffer', r.error)
  }
  if (!acc?.ig) return out('', 'compte Instagram non relié', false)
  const clip = isClip(fileId), up = await upload(acc, fileId, !clip)
  if (up.error) return out('', (clip ? 'vidéo' : 'photo') + ' refusée par Buffer (' + up.error + ')')
  return finish(await post(acc, 'instagram', acc.ig.id, stripTags(html).trim().slice(0, 2200), up.assets, ai, { type: clip ? 'reel' : 'post', shouldShareToFeed: true }))
}

// TikTok : videos envoyees par le owner seulement, jamais les actus. TikTok
// exige de signaler la promotion de sa propre activite : fait des que $FRANC est cite.
export async function publishTikTok(html: string, fileId: string, ai = false): Promise<Result> {
  const acc = await xAccount()
  if (!acc?.tt) return out('', 'compte TikTok non relié', false)
  if (!isClip(fileId)) return out('', 'vidéo obligatoire')
  const up = await upload(acc, fileId)
  if (up.error) return out('', 'vidéo refusée par Buffer (' + up.error + ')')
  const text = stripTags(html).trim().slice(0, 2200)
  return finish(await post(acc, 'tiktok', acc.tt.id, text, up.assets, ai, /\$franc\b/i.test(text) ? { isBrandOrganic: true } : {}))
}

// YouTube Shorts : videos envoyees par le owner seulement. Titre obligatoire : la premiere ligne.
// Depuis fin decembre 2026, Buffer gratuit refuse l'envoi automatique : il envoie alors un rappel sur le telephone du owner, qui
// finit dans YouTube (mention IA comprise). L'automatique est toujours essaye d'abord : il reprendra seul si Buffer le rouvre.
const MANUAL = /notification scheduling|notify me|not available on the free plan/i
export async function publishYouTube(html: string, fileId: string, ai = false): Promise<Result> {
  const acc = await xAccount()
  if (!acc?.yt) return out('', 'chaîne YouTube non reliée', false)
  if (!isClip(fileId)) return out('', 'vidéo obligatoire')
  const up = await upload(acc, fileId)
  if (up.error) return out('', 'vidéo refusée par Buffer (' + up.error + ')')
  const text = stripTags(html).replace(/[<>]/g, '').trim(), line = text.split('\n')[0].trim()
  const title = line.length > 95 ? line.slice(0, 95).replace(/\s+\S*$/, '') + '…' : line
  const settings = { title: title || 'Francis Le Coq 🐓', categoryId: '24', type: 'short', madeForKids: false }
  const r = finish(await post(acc, 'youtube', acc.yt.id, text, up.assets, ai, settings))
  if (r.link || !MANUAL.test(r.error)) return r
  console.log('YouTube: pas d\'envoi automatique, rappel sur le telephone')
  const again = finish(await create(acc, acc.yt.id, text, up.assets, { youtube: settings }, 'notification'))
  return again.link ? { ...again, remind: true, ...(ai ? { ai: 'hand' } : {}) } : { ...again, error: 'rappel refusé par Buffer (' + again.error + ')' }
}

// Bilan du jour pour le rapport du soir : un seul appel pour tout.
export async function bufferReport(): Promise<string[]> {
  const [acc, direct] = await Promise.all([xAccount(), instagram()])
  if (!acc) return []
  const r = await gql(acc.token, `query($i: PostsInput!, $c: ChannelsInput!) { posts(first: 60, input: $i) { edges { node { status channelId text error { message } } } } channels(input: $c) { id isDisconnected ${PLAN} } }`,
    { i: { organizationId: acc.org, filter: { createdAt: { start: new Date(Date.now() - 86400000).toISOString() } } }, c: { organizationId: acc.org } })
  if (!r.data) return ['⚠️ Buffer : ' + r.error]
  const posts = r.data.posts.edges.map((e: any) => e.node)
  const x = r.data.channels.find((c: any) => c.id === acc.id), plan = x ? await keepPlan(acc, x) : null
  return [...(plan?.changed ? [plan.paid ? '💎 X payant détecté : les textes partent en entier' : '⚠️ X : plus d\'abonnement vu par Buffer, retour à 280 caractères (/reseaux pour revérifier)'] : []), ...[['X', acc.id], ...(acc.ig && !direct ? [['Instagram', acc.ig.id]] : []), ...(acc.tt ? [['TikTok', acc.tt.id]] : []), ...(acc.yt ? [['YouTube', acc.yt.id]] : [])].flatMap(([name, id]) => {
    const mine = posts.filter((p: any) => p.channelId === id), bad = mine.filter((p: any) => p.status === 'error')
    const off = r.data.channels.find((c: any) => c.id === id)?.isDisconnected !== false
    return [[(bad.length || off ? '⚠️ ' : '✅ ') + published(name, mine.filter((p: any) => p.status === 'sent').length) + (off ? ' - compte déconnecté dans Buffer' : ''),
      ...bad.map((p: any) => '   ❌ ' + String(p.text).slice(0, 50) + '... : ' + (p.error?.message || 'refus'))].join('\n')]   // un reseau et ses echecs restent ensemble
  })]
}

// /delete : ce que Buffer a publie, en un seul appel. Il ne sait pas l'effacer du reseau : seulement donner le lien.
export async function recentBuffer(since: number): Promise<{ posts: Record<'x' | 'instagram' | 'tiktok' | 'youtube', Found[]>; error: string }> {
  const acc = await xAccount(), r = acc && await gql(acc.token, 'query($i: PostsInput!) { posts(first: 100, input: $i) { edges { node { id status channelId text externalLink dueAt sentAt } } } }',
    { i: { organizationId: acc.org, filter: { createdAt: { start: new Date(since).toISOString() } } } })
  const all = (r?.data?.posts?.edges || []).map((e: any) => e.node).filter((p: any) => p.status === 'sent' || p.status === 'sending')
  const on = (id?: string): Found[] => id ? all.filter((p: any) => p.channelId === id).map((p: any) => ({ id: p.id, text: String(p.text || ''), at: p.sentAt || p.dueAt || new Date().toISOString(), link: p.externalLink || '', ...(p.status === 'sent' ? {} : { sending: true }) })) : []
  return { posts: { x: on(acc?.id), instagram: on(acc?.ig?.id), tiktok: on(acc?.tt?.id), youtube: on(acc?.yt?.id) }, error: r?.error || '' }
}
