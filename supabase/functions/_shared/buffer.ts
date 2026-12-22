// ================================================================
//  _shared/buffer.ts — publication sur X par l'API de Buffer.
//  Compte X gratuit : 280 caracteres. Au-dela, l'actu n'est pas envoyee sur X.
// ================================================================
import { stripTags, tfetch } from './ai.ts'
import { loadAccount, photoLink, saveAccount } from './social.ts'

const X_MAX = 280
export interface XAccount { token: string; id: string; org: string; name: string }
export const xAccount = (): Promise<XAccount | null> => loadAccount('buffer')

async function call(url: string, token: string, body: unknown, headers: Record<string, string> = {}): Promise<{ data: any; error: string; lost: boolean }> {
  try {
    const res = await tfetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, ...headers }, body: JSON.stringify(body) }, 45000)
    const data = await res.json().catch(() => null)
    const error = data?.errors?.[0]?.message || data?.error?.message || data?.error || (res.ok && data ? '' : 'HTTP ' + res.status)
    return { data: error ? null : data, error: String(error).slice(0, 200), lost: res.status >= 500 }
  } catch (_) { return { data: null, error: 'Buffer ne répond pas', lost: true } }
}
const gql = async (token: string, query: string, variables: unknown = {}) => {
  const r = await call('https://api.buffer.com', token, { query, variables })
  return { ...r, data: r.data?.data ?? null }
}

export async function connectX(token: string): Promise<{ name: string; error: string }> {
  const no = (error: string) => ({ name: '', error })
  const a = await gql(token, '{ account { organizations { id } } }')
  if (!a.data) return no(a.error)
  for (const org of a.data.account.organizations) {
    const c = await gql(token, 'query($id: OrganizationId!) { channels(input: { organizationId: $id }) { id name service isDisconnected } }', { id: org.id })
    if (!c.data) return no(c.error)
    const x = c.data.channels.find((v: any) => v.service === 'twitter')
    if (!x) continue
    if (x.isDisconnected) return no('ton compte X est déconnecté dans Buffer, reconnecte-le d\'abord')
    return await saveAccount('buffer', { token, id: x.id, org: org.id, name: x.name }) ? { name: x.name, error: '' } : no('enregistrement impossible')
  }
  return no('aucun compte X dans ce Buffer')
}

// Comptage de X : lien = 23, emoji = 2, caracteres hors alphabets courants = 2.
export function xSize(text: string): number {
  let n = 0
  for (const { segment } of new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text.replace(/https?:\/\/\S+/g, 'x'.repeat(23)))) {
    if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(segment)) { n += 2; continue }
    for (const ch of segment.normalize('NFC')) {
      const c = ch.codePointAt(0)!
      n += c <= 4351 || (c >= 8192 && c <= 8205) || (c >= 8208 && c <= 8223) || (c >= 8242 && c <= 8247) ? 1 : 2
    }
  }
  return n
}
// Credit photo compris si la photo part ; s'il fait deborder, texte sans photo.
export function xPost(html: string, photo: boolean): { text: string; photo: boolean; size: number } {
  const full = stripTags(html).trim(), bare = full.replace(/\n\n📷 [^\n]*$/, '')
  if (photo && xSize(full) <= X_MAX) return { text: full, photo: true, size: xSize(full) }
  return { text: bare, photo: photo && bare === full, size: xSize(bare) }
}

const CREATE = `mutation($input: CreatePostInput!) { createPost(input: $input) {
  __typename ... on PostActionSuccess { post { id } } ... on MutationError { message } } }`

export async function publishX(html: string, fileId = ''): Promise<{ link: string; error: string; connected: boolean; skipped: boolean }> {
  const out = (link: string, error: string, connected = true, skipped = false) => ({ link, error, connected, skipped })
  const p = xPost(html, !!fileId)
  if (p.size > X_MAX) return out('', 'trop long pour X (' + p.size + '/' + X_MAX + ')', true, true)
  const acc = await xAccount()
  if (!acc) return out('', 'compte X non relié', false)
  let assets: any[] = []
  if (p.photo) {
    const up = await call('https://uploads.buffer.com/uploads/url', acc.token, { url: await photoLink(fileId), metadata: { title: 'news', organizationId: acc.org } }, { Prefer: 'wait=30' })
    const id = up.data?.id || up.data?.asset?.id || up.data?.data?.id
    if (id) assets = [{ image: { id } }]
    else console.error('buffer: photo refusee, texte seul', up.error || JSON.stringify(up.data).slice(0, 300))
  }
  const create = (list: any[]) => gql(acc.token, CREATE, { input: { channelId: acc.id, text: list.length ? p.text : xPost(html, false).text, assets: list, mode: 'shareNow', schedulingType: 'automatic' } })
  let r = await create(assets)
  // Nouvel essai sans photo seulement si Buffer a REFUSE (sans reponse, c'est peut-etre parti).
  if (assets.length && !r.lost && !r.data?.createPost?.post) { console.error('buffer: avec photo', r.error || r.data?.createPost?.message); r = await create([]) }
  const id = r.data?.createPost?.post?.id
  if (!id) return out('', r.error || r.data?.createPost?.message || 'refus sans explication')
  for (let i = 0; i < 4; i++) {
    await new Promise((ok) => setTimeout(ok, 12000))
    const s = (await gql(acc.token, 'query($id: PostId!) { post(input: { id: $id }) { status externalLink error { message } } }', { id })).data?.post
    if (s?.status === 'sent') return out(s.externalLink || 'publié', '')
    if (s?.status === 'error') return out('', s.error?.message || 'X a refusé la publication')
  }
  return out('en cours d\'envoi (' + id + ')', '')
}
