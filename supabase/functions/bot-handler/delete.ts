// ================================================================
//  delete.ts — /delete (owner) : supprimer une actu publiee depuis moins de 48 h, partout ou sur certains reseaux.
//    dl:t:<cases>       : les reseaux a cocher, tous coches au depart
//    dl:l:<cases>       : la liste, relue chez chaque reseau puis gardee dans delete_lists
//    dl:p:<liste>:<page> | dl:s:<liste>:<rang> : une page, une actu a confirmer
//    dl:y:<liste>:<rang> : suppression, puis le bilan des huit reseaux, meme ceux ou elle n'est pas
//  Chaque reseau rend ses propres publications ; les copies d'une meme actu sont reunies par leur texte
//  et leur heure. Rien n'est donc a noter a la publication, et ce qui a ete poste a la main y est aussi.
//  X, TikTok et YouTube passent par Buffer, qui ne sait pas effacer : le lien du post a la place.
// ================================================================
import { esc, stripTags, tfetch } from '../_shared/ai.ts'
import { recentBuffer } from '../_shared/buffer.ts'
import { recentPage, removePage } from '../_shared/facebook.ts'
import { recentInstagram, removeInstagram } from '../_shared/instagram.ts'
import { COOP_CHAT_ID, db, OWNER_ID, tg } from '../_shared/publish.ts'
import type { Found } from '../_shared/social.ts'
import { recentThreads, removeThread } from '../_shared/threads.ts'
import { TOPICS } from '../_shared/topics.ts'
import { type Btn, btn, type Panel, show } from './panels.ts'

const HOURS = 48, PAGE = 8
const NETS = { tg: 'Telegram', site: 'Site', x: 'X', threads: 'Threads', facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube' }
type Net = keyof typeof NETS
const KEYS = Object.keys(NETS) as Net[], ALL = (1 << KEYS.length) - 1, TG = 1, SITE = 2
const GOLDEN = TOPICS.find((t) => t.chatId)!
// chat : message Telegram, ou sa copie sur le site. queued : copie qui attend encore son tour (social_queue).
interface On { net: Net; id: string; link: string; chat?: number; queued?: boolean; sending?: boolean }
// done : la ou elle vient d'etre supprimee.
interface Item { at: string; text: string; on: On[]; done?: Net[] }
// hand : pourquoi ce reseau ne se supprime pas d'ici (une autorisation qui manque, ou 'buffer').
// down : pourquoi ce reseau n'a pas pu etre relu.
interface List { mask: number; items: Item[]; hand: Partial<Record<Net, string>>; down?: Partial<Record<Net, string>>; errors: string[] }

// -- Ce qui est en ligne -----------------------------------------
const words = (text: string) => new Set(stripTags(text).replace(/\n\n📷 [^\n]*$/, '').replace(/https?:\/\/\S+/g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]{3,}/g) || [])
const NEAR = 3 * 3600000, SAME = 0.5   // les copies partent 5 a 40 min apres Telegram ; un essai refait, un peu plus tard
// Ressemblance de deux textes : 1 si l'un est contenu dans l'autre (texte raccourci pour X ou Threads).
function alike(a: Set<string>, b: Set<string>, apart: number): number {
  if (apart > NEAR) return 0
  const few = Math.min(a.size, b.size), many = Math.max(a.size, b.size)
  if (!few) return !many && apart < 240000 ? 1 : 0   // sans texte : seulement parties ensemble
  return [...a].filter((w) => b.has(w)).length / (few < 4 ? many : few)
}
// Supprime a la main sur Telegram : sa page publique le dit.
const missing = (id: number) => tfetch('https://t.me/LeCoqFrancis/' + id + '?embed=1', {}, 3000).then((r) => r.text()).then((p) => p.includes('Post not found') && p.includes('tgme_widget_message_error')).catch(() => false)
async function collect(): Promise<Omit<List, 'mask'> & { scopes: Record<string, string[]> }> {
  const since = Date.now() - HOURS * 3600000, functions = Deno.env.get('SUPABASE_URL') + '/functions/v1/'
  const site = (q: string): Promise<Set<number> | null> => tfetch(functions + 'site-feed' + q, {}, 12000).then(async (r) => r.ok ? new Set<number>((await r.json()).items.map((i: any) => Number(i.id))) : null).catch(() => null)
  const [texts, queue, coop, golden, threads, facebook, direct, buffer] = await Promise.all([
    db('news_i18n?chat_id=in.(' + COOP_CHAT_ID + ',' + GOLDEN.chatId + ')&created_at=gte.' + encodeURIComponent(new Date(since).toISOString()) + '&select=chat_id,message_id,fr,en,created_at,off_site&order=created_at').then(async (r) => r ? await r.json() as any[] : null),
    // La file porte aussi les fonctions programmees du bot : seules les copies d'actus comptent.
    db('social_queue?fn=in.(threads,facebook,buffer)&select=id,fn,body,publish_at').then(async (r) => r ? await r.json() as any[] : []),
    site(''), site('?hot=1'), recentThreads(since), recentPage(since), recentInstagram(since), recentBuffer(since),
  ])
  const items: (Item & { set: Set<string> })[] = []
  const place = (on: On, text: string, at: string) => {
    const set = words(text), time = Date.parse(at) || Date.now()
    let best: typeof items[0] | null = null, top = SAME, gap = 0
    for (const i of items) {
      // Telegram : seul un post identique, envoye dans plusieurs sujets, se regroupe.
      const apart = Math.abs(Date.parse(i.at) - time), score = on.net === 'tg' ? (text && i.text === text && apart < NEAR ? 1 : 0) : alike(set, i.set, apart)
      if (score > top || (score === top && best && apart < gap)) { best = i; top = score; gap = apart }
    }
    if (best) best.on.push(on)
    else items.push({ at: new Date(time).toISOString(), text, on: [on], set })
  }
  // Un message present sur le site vient d'y etre verifie ; les autres le sont ici.
  const checked = (texts || []).filter((t) => coop && Number(t.chat_id) === COOP_CHAT_ID && !coop.has(Number(t.message_id)))
  const lost = new Set((await Promise.all(checked.map(async (t) => await missing(t.message_id) ? Number(t.message_id) : 0))).filter(Boolean))
  for (const t of texts || []) {
    const chat = Number(t.chat_id), prive = chat === GOLDEN.chatId, shown = prive ? golden : coop, id = String(t.message_id), text = t.fr || t.en || ''
    const link = (prive ? GOLDEN.link : 'https://t.me/LeCoqFrancis/') + id
    place({ net: 'tg', id, link, chat }, text, t.created_at)
    // Son texte reste : il reunit les copies encore en ligne ailleurs.
    if (chat === COOP_CHAT_ID && lost.has(Number(id))) { const i = items.find((i) => i.on.some((o) => o.chat === chat && o.id === id))!; i.on = i.on.filter((o) => o.id !== id); continue }
    if (!t.off_site && (shown ? shown.has(Number(id)) : !prive)) items.find((i) => i.on.some((o) => o.chat === chat && o.id === id))!.on.push({ net: 'site', id, link: 'https://franclecoq.github.io/', chat })
  }
  const from = (net: Net, posts: Found[]) => { for (const p of posts) place({ net, id: p.id, link: p.link, ...(p.sending ? { sending: true } : {}) }, p.text, p.at) }
  from('threads', threads.posts); from('facebook', facebook.posts); from('instagram', direct ? direct.posts : buffer.posts.instagram)
  from('tiktok', buffer.posts.tiktok); from('youtube', buffer.posts.youtube); from('x', buffer.posts.x)
  for (const q of queue) place({ net: q.fn === 'buffer' ? q.body?.to || 'x' : q.fn, id: String(q.id), link: '', queued: true }, String(q.body?.text || ''), new Date().toISOString())
  const hand: List['hand'] = { x: 'buffer', tiktok: 'buffer', youtube: 'buffer', ...(threads.hand ? { threads: threads.hand } : {}), ...(facebook.hand ? { facebook: facebook.hand } : {}), ...(direct ? direct.hand ? { instagram: direct.hand } : {} : { instagram: 'buffer' }) }
  const errors = [['Telegram', texts ? '' : 'base injoignable'], ['Threads', threads.error], ['Facebook', facebook.error], ['Instagram', direct?.error || ''], ['Buffer (X, TikTok, YouTube)', buffer.error]].filter(([, e]) => e).map(([n, e]) => n + ' : ' + e)
  const silent: [Net, string][] = [['tg', texts ? '' : 'base injoignable'], ['threads', threads.error], ['facebook', facebook.error], ['instagram', direct ? direct.error : buffer.error], ['x', buffer.error], ['tiktok', buffer.error], ['youtube', buffer.error]]
  const down: List['down'] = Object.fromEntries(silent.filter(([, e]) => e))
  for (const i of items) i.on.sort((a, b) => KEYS.indexOf(a.net) - KEYS.indexOf(b.net))
  return { scopes: { threads: threads.scopes, facebook: facebook.scopes }, items: items.filter((i) => i.on.length).sort((a, b) => b.at.localeCompare(a.at)).map(({ at, text, on }) => ({ at, text: stripTags(text).trim().slice(0, 600), on })), hand, down, errors }
}
// Controle (x-cron-secret) : ce que /delete verrait, sans rien changer.
export async function deleteStatus(): Promise<unknown> {
  const { items, hand, down, errors, scopes } = await collect()
  return { total: items.length, hand, down, errors, scopes, items: items.map((i) => [i.at.slice(5, 16), title(i, 45), i.on.map((o) => o.net + (o.queued ? '*' : '')).join(' ')]) }
}

// -- Affichage ---------------------------------------------------
const clock = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit' })
const when = (i: Item) => clock.format(new Date(i.at)).replace(/,/g, '')
const title = (i: Item, max: number) => { const line = i.text.split('\n').find((l) => l.trim())?.trim() || '(sans texte)'; return line.length > max ? line.slice(0, max).replace(/\s+\S*$/, '') + '…' : line }
const names = (list: string[]) => [...new Set(list)].join(', ').replace(/, ([^,]*)$/, ' et $1')
const linked = (o: On) => o.link ? '<a href="' + esc(o.link).replace(/"/g, '&quot;') + '">' + NETS[o.net] + '</a>' : NETS[o.net]
// Ce qui est vise : les cases cochees. Le site reprend Telegram : il suit toujours sa suppression.
const aimed = (l: List, i: Item) => i.on.filter((o) => l.mask & 1 << KEYS.indexOf(o.net) || (o.net === 'site' && l.mask & TG))
const byHand = (l: List, o: On) => !o.queued && !!(o.sending || l.hand[o.net])
const pairs = (list: Btn[], n = 2) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n))

function picker(mask: number): Panel {
  // Garder une actu sur le site oblige a la garder sur Telegram : les deux cases se suivent.
  const next = (bit: number) => { const m = mask ^ bit; return bit === TG && m & TG ? m | SITE : bit === SITE && !(m & SITE) ? m & ~TG : m }
  const box = (k: Net, i: number): Btn => ({ text: (mask & 1 << i ? '✅ ' : '⬜ ') + NETS[k], callback_data: 'dl:t:' + next(1 << i) })
  return {
    text: '🗑️ <b>Supprimer une actu</b>\n\nCoche les réseaux où la supprimer, puis ouvre la liste des ' + HOURS + ' dernières heures.\n\n🌐 Le site reprend les messages de Telegram : supprimée sur Telegram, une actu quitte aussi le site. Tu peux en revanche la retirer du site seul.',
    rows: [...pairs(KEYS.map(box)), btn(mask === ALL ? '⬜ Tout décocher' : '✅ Tout cocher', 'dl:t:' + (mask === ALL ? 0 : ALL)), ...(mask ? [btn('📋 Voir les actus', 'dl:l:' + mask)] : [])],
  }
}
function page(id: number, l: List, at: number): Panel {
  const all = l.items.map((i, n) => ({ i, n, on: aimed(l, i) })).filter((x) => x.on.length), pages = Math.max(1, Math.ceil(all.length / PAGE)), p = Math.min(at, pages - 1), some = all.slice(p * PAGE, p * PAGE + PAGE)
  const nav = [...(p ? [{ text: '◀️ Plus récentes', callback_data: 'dl:p:' + id + ':' + (p - 1) }] : []), ...(p < pages - 1 ? [{ text: 'Plus anciennes ▶️', callback_data: 'dl:p:' + id + ':' + (p + 1) }] : [])]
  return {
    text: '🗑️ <b>Supprimer une actu</b>\n<i>' + HOURS + ' dernières heures · ' + all.length + ' publication' + (all.length > 1 ? 's' : '') + (pages > 1 ? ' · page ' + (p + 1) + ' sur ' + pages : '') + '</i>\n\n'
      + (some.map(({ i, n, on }) => '<b>' + (n + 1) + '.</b> ' + when(i) + ' · ' + esc(title(i, 70)) + '\n' + on.map((o) => linked(o) + (o.queued ? ' ⏳' : '')).join(' · ')).join('\n\n') || 'Rien sur ces réseaux.')
      + (some.some(({ on }) => on.some((o) => o.queued)) ? '\n\n⏳ pas encore partie' : '') + l.errors.map((e) => '\n\n⚠️ ' + esc(e)).join(''),
    rows: [...pairs(some.map(({ n }) => ({ text: '🗑️ ' + (n + 1), callback_data: 'dl:s:' + id + ':' + n })), 4), ...(nav.length ? [nav] : []), btn('↩️ Changer les réseaux', 'dl:t:' + l.mask)],
  }
}
const back = (id: number, l: List, n: number) => btn('↩️ Retour à la liste', 'dl:p:' + id + ':' + Math.floor(l.items.slice(0, n).filter((i) => aimed(l, i).length).length / PAGE))
const opens = (list: On[]) => pairs(list.filter((o) => o.link).map((o) => ({ text: '👉 Ouvrir ' + NETS[o.net], url: o.link })))
const HOW: Partial<Record<Net, string>> = { threads: 'Threads', facebook: 'Facebook', instagram: 'Facebook' }   // liaison a refaire dans /reseaux
const hands = (l: List, list: On[]) => list.length ? '\n\n👉 À la main, avec le bouton : <b>' + names(list.map((o) => NETS[o.net])) + '</b>.\n' + how(l, list) : ''
function how(l: List, list: On[]): string {
  const missing = list.filter((o) => l.hand[o.net] && l.hand[o.net] !== 'buffer'), buffer = [...new Set(list.filter((o) => l.hand[o.net] === 'buffer').map((o) => NETS[o.net]))]
  return '<i>Ouvre le post, puis touche ⋯ et Supprimer.' + (buffer.length ? ' ' + names(buffer) + ' : je publie par Buffer, qui ne sait ni effacer, ni voir ce que tu as déjà supprimé.' : '') + '</i>'
    + missing.map((o) => '\n🔑 <i>' + NETS[o.net] + ' : il me manque l\'autorisation ' + l.hand[o.net] + '. Ajoute-la avec un nouveau jeton : /reseaux, puis ' + HOW[o.net] + '.</i>').join('')
}
// Les reseaux sans copie de cette actu : c'est dit, sinon on croit que la suppression les a oublies.
function absent(l: List, i: Item, sep: string, tried: On[] = []): string {
  const none = KEYS.filter((k) => ![...i.on, ...tried].some((o) => o.net === k) && !i.done?.includes(k)), dumb = none.filter((k) => l.down?.[k]), sure = none.filter((k) => !l.down?.[k])
  const social = KEYS.slice(2).every((k) => sure.includes(k))
  return dumb.map((k) => sep + '⚠️ ' + NETS[k] + ' : pas vérifié, ' + esc(l.down![k]!)).join('') + (sure.length ? sep + '➖ Aucune copie sur ' + names(sure.map((k) => NETS[k])) + ' : rien à y supprimer.' : '')
    + (social ? '\n<i>Les messages automatiques du General et les photos Hot Wings ne partent pas sur les réseaux.</i>' : '')
}
// Le bilan : une ligne par reseau, qu'il y ait eu quelque chose a faire ou non.
function report(l: List, i: Item, results: [On, string][], hand: On[]): string {
  const said = (o: On, e: string) => e ? '❌ ' + NETS[o.net] + ' : ' + esc(e) : '✅ ' + NETS[o.net] + ' : ' + (o.net === 'site' ? 'elle disparaît d\'ici 2 minutes' : o.queued ? 'elle ne partira pas' : 'supprimée')
  const lines = KEYS.flatMap((k) => {
    const mine = results.filter(([o]) => o.net === k).map(([o, e]) => said(o, e)), left = i.on.filter((o) => o.net === k && !results.some(([r]) => r === o))
    return [...mine, ...left.map((o) => hand.includes(o) ? '👉 ' + NETS[k] + ' : à supprimer à la main' : '⬜ ' + NETS[k] + ' : laissée en ligne, case décochée'), ...(!mine.length && !left.length && i.done?.includes(k) ? ['✅ ' + NETS[k] + ' : déjà supprimée'] : [])]
  })
  return [...new Set(lines)].join('\n') + absent(l, i, '\n', results.map(([o]) => o)) + (hand.length ? '\n\n' + how(l, hand) : '')
}
function confirm(id: number, l: List, n: number): Panel {
  const i = l.items[n], on = aimed(l, i), hand = on.filter((o) => byHand(l, o)), auto = on.filter((o) => !byHand(l, o))
  return {
    text: (auto.length ? '🗑️ <b>Supprimer cette actu ?</b>' : '🗑️ <b>À supprimer à la main</b>') + '\n<i>' + when(i) + '</i>\n\n' + esc(i.text.length > 350 ? title({ ...i, text: i.text.replace(/\s+/g, ' ') }, 350) : i.text || '(sans texte)')
      + (auto.length ? '\n\n🗑️ Je supprime : <b>' + names(auto.map((o) => NETS[o.net])) + '</b>. C\'est définitif.' : '') + hands(l, hand) + absent(l, i, '\n\n'),
    rows: [...(auto.length ? [btn('🗑️ Oui, supprimer', 'dl:y:' + id + ':' + n)] : []), ...opens(hand), back(id, l, n)],
  }
}

// -- Suppression : '' si c'est fait, sinon la raison ---------------
async function remove(token: string, o: On): Promise<string> {
  const row = 'news_i18n?chat_id=eq.' + o.chat + '&message_id=eq.' + o.id
  if (o.queued) { const r = await db('social_queue?id=eq.' + o.id + '&select=id', { method: 'DELETE' }, 'return=representation'); return r && (await r.json()).length ? '' : 'elle vient de partir, refais /delete dans une minute' }
  if (o.net === 'site') return await db(row, { method: 'PATCH', body: JSON.stringify({ off_site: true }) }) ? '' : 'base injoignable'
  if (o.net === 'threads') return removeThread(o.id)
  if (o.net === 'facebook') return removePage(o.id)
  if (o.net === 'instagram') return removeInstagram(o.id)
  try {
    const r = await (await tfetch('https://api.telegram.org/bot' + token + '/deleteMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: o.chat, message_id: Number(o.id) }) }, 15000)).json()
    // Deja supprime a la main : c'est bon aussi.
    if (!r.ok && !/message to delete not found/i.test(r.description)) return String(r.description || 'refus sans explication')
    await db(row, { method: 'DELETE' })
    return ''
  } catch (_) { return 'Telegram ne répond pas' }
}

const read = async (id: number): Promise<List | null> => { const r = await db('delete_lists?id=eq.' + id + '&select=data'); return r ? (await r.json())[0]?.data || null : null }
export const remover = (token: string) => show(token, picker(ALL))
export const isDelete = (data: string) => /^dl:([tl]:\d{1,3}|[psy]:\d+:\d+)$/.test(data)
export async function deleteButton(token: string, data: string, message: any): Promise<void> {
  const [, what, a, b] = data.split(':'), id = Number(a), n = Number(b)
  // Telegram refuse un message inchange : un double appui ne lance rien deux fois.
  const busy = (text: string) => tg(token, 'editMessageText', { chat_id: OWNER_ID, message_id: message.message_id, parse_mode: 'HTML', text })
  if (what === 't') return show(token, picker(id & ALL), message)
  if (what === 'l') {
    if (!await busy('🗑️ <b>Supprimer une actu</b>\n\n⏳ Je relis tes réseaux, quelques secondes…')) return
    const mask = id & ALL, { items, hand, down, errors } = await collect(), list: List = { mask, items, hand, down, errors }
    list.items = list.items.filter((i) => aimed(list, i).length)
    await db('delete_lists?created_at=lte.' + encodeURIComponent(new Date(Date.now() - 86400000).toISOString()), { method: 'DELETE' })
    const res = await db('delete_lists', { method: 'POST', body: JSON.stringify({ data: list }) }, 'return=representation'), saved = Number(res ? (await res.json())[0]?.id : 0)
    return show(token, saved ? page(saved, list, 0) : { text: '❌ Souci technique, réessaie dans un instant.', rows: [btn('↩️ Retour', 'dl:t:' + mask)] }, message)
  }
  const l = await read(id)
  if (!l || (what !== 'p' && !l.items[n])) return show(token, { text: '⌛ Cette liste est trop ancienne.', rows: [btn('🔄 Refaire la liste', 'dl:t:' + ALL)] }, message)
  if (what === 'p') return show(token, page(id, l, n), message)
  const i = l.items[n], on = aimed(l, i), auto = on.filter((o) => !byHand(l, o)), hand = on.filter((o) => byHand(l, o))
  if (what === 's' || !auto.length) return show(token, on.length ? confirm(id, l, n) : page(id, l, 0), message)
  if (!await busy('⏳ Je supprime « ' + esc(title(i, 70)) + ' »…')) return
  // Le site d'abord : l'effacement de Telegram retire ensuite la ligne qu'il lit.
  const results: [On, string][] = []
  for (const step of [auto.filter((o) => o.net !== 'tg'), auto.filter((o) => o.net === 'tg')]) results.push(...await Promise.all(step.map(async (o): Promise<[On, string]> => [o, await remove(token, o)])))
  for (const [o, e] of results) console.log('delete', o.net, o.id, e || 'ok')
  const gone = new Set(results.filter(([, e]) => !e).map(([o]) => o)), failed = results.filter(([, e]) => e)
  i.on = i.on.filter((o) => !gone.has(o))
  const text = report(l, i, results, hand)
  i.done = [...new Set([...(i.done || []), ...[...gone].map((o) => o.net)])]
  await db('delete_lists?id=eq.' + id, { method: 'PATCH', body: JSON.stringify({ data: l }) })
  await show(token, { text: (failed.length ? '⚠️ <b>Pas supprimée partout</b>' : '🗑️ <b>C\'est supprimé</b>' + (hand.length ? ', il reste ' + names(hand.map((o) => NETS[o.net])) : '')) + '\n<i>' + esc(title(i, 90)) + '</i>\n\n📋 <b>Bilan</b>\n' + text,
    rows: [...opens([...failed.map(([o]) => o), ...hand]), back(id, l, n)] }, message)
}
