// ================================================================
//  panels.ts — panneaux de reglage du owner, toujours dans son chat prive :
//    /stop            : quatre reglages au choix (st:*)
//      publications automatiques du Chicken Coop ou du Golden Rooster, par rubrique et par plateforme (feed_switch)
//      reponses de Francis : Chicken Coop, prive, ou une personne precise (bot_pause, user_pause)
//      mode secretaire de Telegram Business (business_connections, webhook.ts)
//    /focus           : sujet d'actualite mis en avant dans une rubrique, pour une duree (news_focus)
//  Chaque panneau se met a jour sur place et dit l'etat actuel ; « Liste » relance ou supprime d'un appui.
//    st:* | pb:* | sw:* | fo:* : boutons. admin_pending : "stopuser:<ou>" (pseudo attendu), "focus:<id>" (sujet attendu).
// ================================================================
import { esc } from '../_shared/ai.ts'
import { COOP_FEEDS, copyTag, cutOn, dropCopies, type Feed, FOCUS_AREAS, focusList, FOREVER, HOT_FEEDS, NAS, nasFeed, PLATFORMS, setSwitches, SLOTS, stopped, switches } from '../_shared/feeds.ts'
import { COOP_CHAT_ID, db, OWNER_ID, tg } from '../_shared/publish.ts'
import { pend } from './heavy.ts'
import { hearBusiness, hearsBusiness } from './webhook.ts'
import { showDate } from './when.ts'

export type Btn = { text: string; callback_data?: string; url?: string }
export interface Panel { text: string; rows: Btn[][] }
export const btn = (text: string, callback_data: string): Btn[] => [{ text, callback_data }]
const DOWN = '❌ Souci technique, réessaie dans un instant.'
// message : le panneau a modifier ; sinon un nouveau message.
export async function show(token: string, p: Panel, message?: any): Promise<void> {
  const body = { chat_id: OWNER_ID, parse_mode: 'HTML', disable_web_page_preview: true, text: p.text, reply_markup: { inline_keyboard: p.rows } }
  await tg(token, message ? 'editMessageText' : 'sendMessage', message ? { ...body, message_id: message.message_id } : body)
}
const HOME = btn('↩️ Retour', 'st:menu')
const forget = (like: string) => db('admin_pending?action=like.' + like, { method: 'DELETE' })

// -- /stop, reponses de Francis ----------------------------------
// dm : cle 0 dans bot_pause (aucun chat reel), et portee « dm » dans user_pause.
const PLACES = { coop: { scope: 'chickencoop', chat: COOP_CHAT_ID, name: 'The Chicken Coop' }, dm: { scope: 'dm', chat: 0, name: 'conversations privées' } }
type Where = keyof typeof PLACES
const whereOf = (scope: string): Where => scope === 'chickencoop' ? 'coop' : 'dm'
const inside = (w: Where) => w === 'coop' ? 'dans The Chicken Coop' : 'en privé'
async function pauses(): Promise<{ coop: boolean; dm: boolean; users: { scope: string; username: string }[] } | null> {
  const [chats, users] = await Promise.all([db('bot_pause?paused=is.true&select=chat_id'), db('user_pause?paused=is.true&select=scope,username&order=added_at.desc')])
  if (!chats || !users) return null
  const ids = (await chats.json()).map((c: any) => Number(c.chat_id))
  return { coop: ids.includes(COOP_CHAT_ID), dm: ids.includes(0), users: await users.json() }
}
async function botMenu(note = ''): Promise<Panel> {
  const p = await pauses()
  if (!p) return { text: DOWN, rows: [] }
  const state = (off: boolean) => off ? '⏸️ il se tait' : '🟢 il répond', count = Number(p.coop) + Number(p.dm) + p.users.length
  return {
    text: (note ? note + '\n\n' : '') + '🤖 <b>Les réponses de Francis</b>\n\n🐓 The Chicken Coop : ' + state(p.coop) + '\n💬 Conversations privées : ' + state(p.dm) + '\n👤 Personnes coupées : ' + p.users.length + '\n\n<b>Où veux-tu l\'arrêter ?</b>',
    rows: [
      p.coop ? btn('▶️ Relancer dans The Chicken Coop', 'pb:coop:0') : btn('🐓 Dans tout The Chicken Coop', 'pb:coop:1'),
      btn('👤 Pour une personne du Chicken Coop', 'pb:ask:coop'),
      p.dm ? btn('▶️ Relancer toutes les conversations privées', 'pb:dm:0') : btn('💬 Dans toutes les conversations privées', 'pb:dm:1'),
      btn('👤 Pour une personne, en privé', 'pb:ask:dm'),
      btn('📋 Liste de ce qui est arrêté (' + count + ')', 'pb:list'), HOME],
  }
}
async function botList(note = ''): Promise<Panel> {
  const p = await pauses()
  if (!p) return { text: DOWN, rows: [] }
  const rows = [...(p.coop ? [btn('▶️ Tout The Chicken Coop', 'pb:go:coop')] : []), ...(p.dm ? [btn('▶️ Toutes les conversations privées', 'pb:go:dm')] : []),
    ...p.users.slice(0, 80).map((u) => btn('▶️ @' + u.username + ' · ' + (u.scope === 'chickencoop' ? 'Chicken Coop' : 'en privé'), 'pb:go:' + whereOf(u.scope) + ':' + u.username))]
  return { text: (note ? note + '\n\n' : '') + '📋 <b>Où Francis est arrêté</b>\n\n' + (rows.length ? 'Touche une ligne pour qu\'il réponde de nouveau.' : '✅ Nulle part : il répond à tout le monde.'), rows: [...rows, btn('↩️ Retour', 'pb:menu')] }
}
// Pseudo tape par le owner. false : illisible, on attend toujours.
export async function pauseUser(token: string, scope: string, typed: string): Promise<boolean> {
  const name = typed.trim().replace(/^(https?:\/\/)?t\.me\//i, '').replace(/^@/, '').toLowerCase(), w = whereOf(scope)
  if (!/^[a-z0-9_]{3,32}$/.test(name)) {
    await show(token, { text: '❌ « ' + esc(typed.trim().slice(0, 60)) + ' » n\'est pas un pseudo Telegram. Renvoie-le, par exemple <code>@jean</code>.', rows: [btn('↩️ Annuler', 'pb:menu')] })
    return false
  }
  const ok = await db('user_pause?on_conflict=scope,username', { method: 'POST', body: JSON.stringify({ scope: PLACES[w].scope, username: name, paused: true, added_at: new Date().toISOString() }) }, 'resolution=merge-duplicates,return=minimal')
  if (!ok) { await show(token, { text: DOWN, rows: [] }); return false }
  await show(token, await botList('⏸️ Francis ne répond plus à <b>@' + name + '</b> ' + inside(w) + '.'))
  return true
}
async function botButton(token: string, data: string, message: any): Promise<void> {
  const [, what, place, name] = data.split(':'), chat = (w: Where, paused: boolean) => db('bot_pause?on_conflict=chat_id', { method: 'POST', body: JSON.stringify({ chat_id: PLACES[w].chat, paused, updated_at: new Date().toISOString() }) }, 'resolution=merge-duplicates,return=minimal')
  if (what === 'ask') {
    await pend('stopuser:' + PLACES[place as Where].scope)
    return show(token, { text: '👤 <b>Qui dois-je ignorer ' + inside(place as Where) + ' ?</b>\n\nÉcris son pseudo, par exemple <code>@jean</code>.', rows: [btn('↩️ Annuler', 'pb:menu')] }, message)
  }
  await forget('stopuser:*')
  if (what === 'menu') return show(token, await botMenu(), message)
  if (what === 'list') return show(token, await botList(), message)
  if (what === 'go') {
    const w = place as Where, ok = name ? await db('user_pause?scope=eq.' + PLACES[w].scope + '&username=eq.' + encodeURIComponent(name), { method: 'DELETE' }) : await chat(w, false)
    return show(token, await botList(!ok ? DOWN : '▶️ Francis répond de nouveau ' + (name ? 'à <b>@' + esc(name) + '</b> ' : 'à tout le monde ') + inside(w) + '.'), message)
  }
  const w = what as Where, stop = place === '1', ok = await chat(w, stop)
  await show(token, await botMenu(!ok ? DOWN : (stop ? '⏸️ Francis ne répond plus ' : '▶️ Francis répond de nouveau ') + inside(w) + '.' + (stop && w === 'dm' ? ' Le mode secrétaire se tait aussi.' : '')), message)
}

// -- /stop, publications automatiques ----------------------------
// Boutons : sw:<groupe>:<rubrique ou *>=<1 arreter, 0 relancer>[:<cases>] ; sw:coop:cases=<cases> coche ou decoche.
// cases : une par plateforme de PLATFORMS, en binaire. Absentes : toutes cochees.
type Group = 'coop' | 'hot'
type Line = Feed & { cut: string[] }
const HEAD = { coop: '🛑 <b>Publications automatiques · The Chicken Coop</b>', hot: '🛑 <b>Publications automatiques · Golden Rooster 🔞</b>' }
const ALL = (1 << PLATFORMS.length) - 1
const ticked = (mask: number) => PLATFORMS.filter((_, i) => mask & 1 << i).map((p) => p.key)
const listed = (keys: string[]) => PLATFORMS.filter((p) => keys.includes(p.key)).map((p) => p.name).join(', ').replace(/, ([^,]*)$/, ' et $1')
const lamp = (f: Line) => !f.cut.length ? '🟢' : f.cut.length < f.on.length ? '🟠' : '🔴'
async function feedsOf(group: Group): Promise<Line[] | null> {
  const known = await switches()
  if (!known) return null
  const line = (f: Feed): Line => ({ ...f, cut: cutOn(f, known.find((k) => k.key === f.key)) })
  const nas = known.filter((k) => k.key.startsWith(NAS + ':') && k.label).sort((a, b) => a.label!.localeCompare(b.label!)).map((k) => nasFeed(k.key, k.label!))
  // Toutes les images arretees : le detail par sujet ne servirait a rien, et garde son propre reglage.
  return (group === 'coop' ? COOP_FEEDS : [...HOT_FEEDS, ...(known.some((k) => k.key === NAS && k.stopped) ? [] : nas)]).map(line)
}
async function feedPanel(group: Group, note = '', mask = ALL): Promise<Panel> {
  const feeds = await feedsOf(group)
  if (!feeds) return { text: DOWN, rows: [] }
  const on = ticked(mask), aim = (f: Line) => f.on.filter((p) => on.includes(p)), runs = (f: Line) => aim(f).some((p) => !f.cut.includes(p)), cut = (f: Line) => aim(f).some((p) => f.cut.includes(p))
  const kept = mask === ALL ? '' : ':' + mask, where = mask === ALL ? '' : ' sur ' + (on.length < 3 ? listed(on) : on.length + ' plateformes')
  const box = (text: string, tick: boolean, next: number): Btn => btn((tick ? '✅ ' : '⬜ ') + text, 'sw:coop:cases=' + next)[0], boxes = PLATFORMS.map((p, i) => box(p.name, !!(mask & 1 << i), mask ^ 1 << i))
  const only = feeds.filter((f) => f.on.length === 1).map((f) => f.name.replace(/^\S+ /, ''))
  return {
    text: (note ? note + '\n\n' : '') + HEAD[group] + '\n\n' + feeds.filter((f) => f.what).map((f) => lamp(f) + ' <b>' + f.name + '</b> : ' + f.what + (lamp(f) === '🟠' ? '\n      <i>arrêté sur ' + listed(f.cut) + '</i>' : '')).join('\n')
      + '\n\n🟢 en marche · ' + (group === 'coop' ? '🟠 arrêt partiel · 🔴 arrêt total' : '🔴 arrêté')
      + '\n\n<b>' + (on.length ? 'Touche une rubrique pour l\'arrêter ou la relancer' + (group === 'hot' ? '' : mask === ALL ? ', partout' : ' sur ' + listed(on)) + '.' : 'Coche au moins une plateforme, tout en bas.') + '</b>'
      + (group === 'coop' ? '\nLes cases du bas choisissent les plateformes concernées. ' + only.join(', ').replace(/, ([^,]*)$/, ' et $1') + ' ne partent que sur Telegram.' : '')
      + '\nTes propres commandes (/post, actus à la demande) marchent toujours.',
    rows: [...feeds.map((f) => btn(lamp(f) + ' ' + f.name, 'sw:' + group + ':' + f.key + '=' + (cut(f) && !runs(f) ? 0 : 1) + kept)),
      ...(feeds.some(runs) ? [btn('⏸️ Tout arrêter' + where, 'sw:' + group + ':*=1' + kept)] : []), ...(feeds.some(cut) ? [btn('▶️ Tout relancer' + where, 'sw:' + group + ':*=0' + kept)] : []),
      ...(group === 'coop' ? [[box('Toutes les plateformes', mask === ALL, mask === ALL ? 0 : ALL)], boxes.slice(0, 3), boxes.slice(3)] : []), HOME],
  }
}
async function feedButton(token: string, data: string, message: any): Promise<void> {
  const [, group, key, value, kept] = data.match(/^sw:(coop|hot):([\w:*]+)=(\d+)(?::(\d+))?$/) as unknown as [string, Group, string, string, string | undefined]
  if (key === 'cases') return show(token, await feedPanel(group, '', Number(value) & ALL), message)
  const mask = kept === undefined ? ALL : Number(kept) & ALL, on = ticked(mask), stop = value === '1', feeds = await feedsOf(group), where = (f?: Line) => mask === ALL ? '' : ' sur ' + listed(f ? f.on.filter((p) => on.includes(p)) : on)
  // Tout arreter au Golden Rooster : les deux grandes rubriques suffisent. Tout relancer : le detail aussi, meme cache.
  const picked = (feeds || []).filter((f) => key === '*' ? !stop || !f.key.startsWith(NAS + ':') : f.key === key), one = key === '*' ? undefined : picked[0]
  const hidden = key === '*' && !stop && group === 'hot' ? ((await switches()) || []).filter((k) => k.stopped && k.key.startsWith(NAS + ':')).map((k) => nasFeed(k.key, k.label || '')) : []
  const aimed = picked.filter((f) => f.on.some((p) => on.includes(p)))
  if (feeds && !aimed.length) return show(token, await feedPanel(group, !on.length ? '⚠️ Aucune plateforme n\'est cochée.' : one ? '⚠️ <b>' + one.name + '</b> ne part que sur ' + listed(one.on) + '.' : '', mask), message)
  const rows = [...hidden.filter((h) => !aimed.some((f) => f.key === h.key)).map((feed) => ({ feed, cut: [] as string[] })), ...aimed.map((feed) => ({ feed, cut: feed.on.filter((p) => on.includes(p) ? stop : feed.cut.includes(p)) }))]
  const ok = !!feeds && await setSwitches(rows)
  // Les copies deja en file pour les reseaux arretes ne partent plus.
  const lost = ok && stop ? await dropCopies(aimed.flatMap((f) => f.on.filter((p) => p !== 'tg' && on.includes(p)).map((p) => copyTag(f.key, p)))) : 0
  const now = one && rows.find((r) => r.feed.key === one.key)?.cut.length === one.on.length
  await show(token, await feedPanel(group, !ok ? DOWN : (one ? (stop ? '⏸️ <b>' + one.name + '</b> : ' + (now ? 'plus rien ne part.' : 'arrêté' + where(one) + '.') : '▶️ <b>' + one.name + '</b> : c\'est reparti' + where(one) + ', au prochain créneau.')
    : stop ? '⏸️ Tout est arrêté' + where() + '.' : '▶️ Tout est relancé' + where() + '.') + (lost ? ' Ce qui attendait de partir est annulé (' + lost + ').' : ''), mask), message)
}

// -- /stop : le premier message, puis le mode secretaire ---------
async function stopMenu(): Promise<Panel> {
  const [coop, hot, p] = await Promise.all([feedsOf('coop'), feedsOf('hot'), pauses()])
  if (!coop || !hot || !p) return { text: DOWN, rows: [] }
  const feeds = (list: Line[]) => { const main = list.filter((f) => f.what), off = main.filter((f) => f.cut.length); return !off.length ? '🟢 tout est en marche' : main.every((f) => lamp(f) === '🔴') ? '🔴 tout est arrêté' : '🟠 ' + off.length + ' rubrique' + (off.length > 1 ? 's' : '') + ' en pause' }
  const quiet = Number(p.coop) + Number(p.dm) + p.users.length
  return { text: '🛑 <b>Arrêter ou relancer</b>\n\n🐓 The Chicken Coop : ' + feeds(coop) + '\n🔞 Golden Rooster : ' + feeds(hot) + '\n💬 Réponses de Francis : ' + (p.coop && p.dm ? '🔴 il se tait partout' : quiet ? '🟠 ' + quiet + ' pause' + (quiet > 1 ? 's' : '') : '🟢 il répond partout') + '\n\n<b>Que veux-tu régler ?</b>',
    rows: [btn('🐓 Publications · Chicken Coop', 'st:coop'), btn('🔞 Publications · Golden Rooster', 'st:hot'), btn('💬 Réponses de Francis', 'st:bot'), btn('🕴️ Mode secrétaire', 'st:sec')] }
}
export const stop = async (token: string) => show(token, await stopMenu())
async function secretary(note = ''): Promise<Panel> {
  const [res, p, heard] = await Promise.all([db('business_connections?select=is_enabled,can_reply'), pauses(), hearsBusiness()])
  const linked = res ? (await res.json()).some((c: any) => c.is_enabled !== false && c.can_reply !== false) : false
  return { text: (note ? note + '\n\n' : '') + '🕴️ <b>Mode secrétaire</b>\n\nFrancis répond à ta place aux messages privés reçus par ton compte Telegram Business.\n\nEn ce moment : ' + (!heard || !linked ? '🔴 pas relié' : p?.dm ? '⏸️ en pause' : '🟢 actif') + '\n\nPour le mettre en pause ou le relancer : « Réponses de Francis », conversations privées.',
    rows: [btn(heard && linked ? '🔧 Refaire la liaison' : '🔌 Activer', 'st:sec:on'), btn('💬 Réponses de Francis', 'st:bot'), HOME] }
}
async function stopButton(token: string, data: string, message: any): Promise<void> {
  const [, what, on] = data.split(':')
  await forget('stopuser:*')
  if (what === 'sec') {
    const error = on ? await hearBusiness() : ''
    return show(token, await secretary(!on ? '' : error ? '❌ Telegram refuse : ' + esc(error) + '.'
      : '✅ <b>C\'est activé.</b> Dernière étape, dans Telegram : Réglages → Entreprise → Chatbots, déconnecte puis reconnecte @FrancisLeCoqBot, en lui laissant le droit de répondre.'), message)
  }
  await show(token, what === 'bot' ? await botMenu() : what === 'menu' ? await stopMenu() : await feedPanel(what as Group), message)
}

// -- /focus : sujet d'actualite mis en avant ----------------------
const areaName = (key: string) => COOP_FEEDS.find((f) => f.key === key)?.name || key
const HOURS: [number, string][] = [[6, '6 h'], [12, '12 h'], [24, '24 h'], [48, '2 jours'], [72, '3 jours'], [168, '7 jours']]
const until = (iso: string | null) => iso && Date.parse(iso) > Date.parse('2090-01-01') ? 'jusqu\'à ce que tu l\'enlèves' : 'jusqu\'au ' + showDate(iso || 0)
const LIST = '📋 Liste des sujets en avant'
async function focusMenu(note = ''): Promise<Panel> {
  const n = (await focusList()).length
  return { text: (note ? note + '\n\n' : '') + '🎯 <b>Mettre un sujet en avant</b>\n\nÀ chaque créneau de la rubrique choisie, je cherche d\'abord du nouveau sur ton sujet. S\'il n\'y a rien de neuf, l\'actu habituelle part.\n\n<b>Quelle rubrique ?</b>',
    rows: [...FOCUS_AREAS.map((a) => btn(areaName(a), 'fo:in:' + a)), btn(LIST + ' (' + n + ')', 'fo:list')] }
}
async function focusPanel(note = ''): Promise<Panel> {
  const list = await focusList()
  return { text: (note ? note + '\n\n' : '') + '📋 <b>Sujets en avant</b>\n\n' + (list.length ? list.map((f) => '🎯 <b>' + esc(f.subject) + '</b>\n' + areaName(f.area) + ' · ' + until(f.until)).join('\n\n') + '\n\nTouche un sujet pour l\'enlever.' : 'Aucun pour le moment : le bot choisit seul.'),
    rows: [...list.slice(0, 40).map((f) => btn('🗑️ ' + f.subject.slice(0, 34) + ' · ' + areaName(f.area), 'fo:del:' + f.id)), btn('➕ Nouveau sujet', 'fo:menu')] }
}
const askHours = (id: number, area: string, subject: string): Panel => ({ text: '🎯 <b>' + esc(subject) + '</b>\n' + areaName(area) + '\n\n<b>Pendant combien de temps ?</b>',
  rows: [HOURS.slice(0, 3).map(([h, t]) => btn(t, 'fo:for:' + id + ':' + h)[0]), HOURS.slice(3).map(([h, t]) => btn(t, 'fo:for:' + id + ':' + h)[0]), btn('♾️ Jusqu\'à ce que je l\'enlève', 'fo:for:' + id + ':0'), btn('↩️ Annuler', 'fo:no:' + id)] })
// Menage : sujets termines, et saisies jamais finies.
const sweep = () => db('news_focus?or=(until.lt.' + encodeURIComponent(new Date().toISOString()) + ',and(until.is.null,created_at.lt.' + encodeURIComponent(new Date(Date.now() - 3600000).toISOString()) + '))', { method: 'DELETE' })
const add = async (area: string, subject: string): Promise<number> => {
  const res = await db('news_focus', { method: 'POST', body: JSON.stringify({ area, subject }) }, 'return=representation')
  return res ? Number((await res.json())[0]?.id) || 0 : 0
}
// « /focus » seul, ou suivi du sujet : il ne reste alors que la rubrique et la duree a choisir.
export async function focus(token: string, subject = ''): Promise<void> {
  await sweep()
  const clean = subject.replace(/\s+/g, ' ').trim().slice(0, 200)
  if (clean.length < 3) return show(token, await focusMenu())
  // La rubrique viendra avec le bouton ; « world » en attendant.
  const id = await add('world', clean)
  await show(token, id ? { text: '🎯 <b>' + esc(clean) + '</b>\n\n<b>Dans quelle rubrique ?</b>', rows: [...FOCUS_AREAS.map((a) => btn(areaName(a), 'fo:in:' + a + ':' + id)), btn('↩️ Annuler', 'fo:no:' + id)] } : { text: DOWN, rows: [] })
}
// Sujet tape apres le choix de la rubrique. false : trop court, on attend toujours.
export async function focusSubject(token: string, area: string, typed: string): Promise<boolean> {
  const clean = typed.replace(/\s+/g, ' ').trim().slice(0, 200)
  if (clean.length < 3) { await show(token, { text: '✍️ Donne-moi quelques mots, par exemple « frappes américaines à Cuba ».', rows: [btn('↩️ Annuler', 'fo:menu')] }); return false }
  const id = await add(area, clean)
  await show(token, id ? askHours(id, area, clean) : { text: DOWN, rows: [] })
  return !!id
}
// Prochain creneau qui suivra ce sujet, ou pourquoi il n'y en aura pas.
export function nextSlots(area: string, end: number, off: Set<string>, now = Date.now()): string {
  if (off.has(area)) return '⚠️ Cette rubrique est arrêtée : relance-la avec /stop, sinon rien ne partira.'
  const times = SLOTS.filter((s) => s.focus && s.feeds.includes(area)).map((s) => s.time)
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  for (let t = Math.ceil(now / 300000) * 300000; t < Math.min(end, now + 2 * 86400000); t += 300000) if (times.includes(clock.format(t))) return '⏰ Prochain créneau : ' + showDate(t) + ', plus 1 à 15 minutes.'
  return '⚠️ Aucun créneau de cette rubrique d\'ici là : choisis une durée plus longue.'
}
async function focusButton(token: string, data: string, message: any): Promise<void> {
  const [, what, a, b] = data.split(':')
  await forget('focus:*')
  if (what === 'menu') return show(token, await focusMenu(), message)
  if (what === 'list') return show(token, await focusPanel(), message)
  if (what === 'in' && !b) {
    await pend('focus:' + a)
    return show(token, { text: '🎯 ' + areaName(a) + '\n\n<b>Quel sujet dois-je suivre ?</b>\n\nÉcris-le en quelques mots, par exemple « frappes américaines à Cuba ».', rows: [btn('↩️ Annuler', 'fo:menu')] }, message)
  }
  if (what === 'no') { await db('news_focus?id=eq.' + Number(a) + '&until=is.null', { method: 'DELETE' }); return show(token, await focusMenu(), message) }
  if (what === 'del') { const ok = await db('news_focus?id=eq.' + Number(a), { method: 'DELETE' }); return show(token, await focusPanel(ok ? '🗑️ Sujet enlevé.' : DOWN), message) }
  // Rubrique choisie apres coup, ou duree : la ligne en attente est completee.
  const hours = Number(b), end = what === 'for' ? hours ? new Date(Date.now() + hours * 3600000).toISOString() : FOREVER : null
  const res = await db('news_focus?id=eq.' + Number(what === 'in' ? b : a) + '&until=is.null', { method: 'PATCH', body: JSON.stringify(what === 'in' ? { area: a } : { until: end }) }, 'return=representation'), row = res ? (await res.json())[0] : null
  if (!row) return show(token, await focusPanel(res ? '' : DOWN), message)
  if (what === 'in') return show(token, askHours(row.id, row.area, row.subject), message)
  await show(token, { text: '✅ 🎯 <b>' + esc(row.subject) + '</b>\n' + areaName(row.area) + ' · ' + until(end) + '\n\n' + nextSlots(row.area, Date.parse(end!), await stopped()) + '\n\nChaque post devra apporter un fait nouveau. Sans nouveauté, l\'actu habituelle part à la place.', rows: [btn(LIST, 'fo:list'), btn('➕ Un autre sujet', 'fo:menu')] }, message)
}

// Boutons de ces panneaux ; « unpause:* » : ancienne liste de /playbotuser.
export const isPanel = (data: string) => /^(st:(menu|coop|hot|bot|sec(:on)?)|pb:(menu|list|(coop|dm):[01]|ask:(coop|dm)|go:(coop|dm)(:\w+)?)|sw:(coop|hot):[\w:*]+=\d+(:\d+)?|fo:(menu|list|(in|for|no|del):[\w:]+)|unpause:\w+:\w+)$/.test(data)
export async function panelButton(token: string, data: string, message: any): Promise<void> {
  const old = data.match(/^unpause:(\w+):(\w+)$/)
  await (old ? botButton(token, 'pb:go:' + whereOf(old[1]) + ':' + old[2], message) : ({ st: stopButton, pb: botButton, sw: feedButton, fo: focusButton } as Record<string, typeof botButton>)[data.slice(0, 2)](token, data, message))
}
