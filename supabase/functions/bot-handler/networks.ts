// ================================================================
//  networks.ts — /reseaux (owner) : tous les comptes relies, dans un seul panneau de son chat prive.
//    ne:menu           : la liste, 🟢 relie ou 🔴 pas relie
//    ne:see:<reseau>   : un reseau, relu chez Buffer ou Meta ; pas encore relie, comment faire
//    ne:key:<coffre>   : la cle est attendue (admin_pending "net:<coffre>")
//  Le message qui contient une cle est efface aussitot ; la cle va dans le coffre Supabase, jamais ailleurs.
// ================================================================
import { esc } from '../_shared/ai.ts'
import { connectBuffer, xAccount } from '../_shared/buffer.ts'
import { accessUntil, API as FACEBOOK, connectPage, facebookPage, isLasting } from '../_shared/facebook.ts'
import { instagram, linkInstagram } from '../_shared/instagram.ts'
import { db, OWNER_ID, tg } from '../_shared/publish.ts'
import { rights } from '../_shared/social.ts'
import { account, API as THREADS, connect } from '../_shared/threads.ts'
import { pend } from './heavy.ts'
import { type Btn, btn, type Panel, show } from './panels.ts'
import { checkXp } from './xp.ts'

const NETS = { threads: '🧵 Threads', facebook: '📘 Facebook', x: '𝕏', instagram: '📸 Instagram', tiktok: '🎵 TikTok', youtube: '▶️ YouTube' }
type Net = keyof typeof NETS
type Vault = 'threads' | 'facebook' | 'buffer'
const BACK = btn('↩️ Retour', 'ne:menu')
const OPEN: Btn = { text: '🔗 Ouvrir Buffer', url: 'https://publish.buffer.com/settings/channels' }
const again = (net: Net): Btn => ({ text: '🔁 Revérifier', callback_data: 'ne:see:' + net })
const title = (net: Net) => net === 'x' ? '𝕏' : NETS[net].replace(/ (.+)$/, ' <b>$1</b>')
const linked = () => Promise.all([account(), facebookPage(), xAccount(), instagram()])

async function menu(note = ''): Promise<Panel> {
  const [t, f, x, i] = await linked()
  const who: Record<Net, string> = { threads: t ? '@' + t.username : '', facebook: f?.name || '', x: x ? x.name + (x.paid ? ' · payant 💎' : ' · gratuit, 280 caractères') : '',
    instagram: i ? '@' + i.username + ' · en direct' : x?.ig ? x.ig.name + ' · par Buffer' : '', tiktok: x?.tt?.name || '', youtube: x?.yt?.name || '' }
  const nets = Object.keys(NETS) as Net[], lamp = (n: Net) => !who[n] ? '🔴' : n === 'threads' && t?.blocked ? '🟠' : '🟢'
  const buttons = nets.map((n) => ({ text: lamp(n) + ' ' + (n === 'x' ? 'X' : NETS[n].replace(/^\S+ /, '')), callback_data: 'ne:see:' + n }))
  return {
    text: (note ? note + '\n\n' : '') + '🔗 <b>Tes réseaux</b>\n\n' + nets.map((n) => lamp(n) + ' ' + title(n) + ' : ' + (who[n] ? esc(who[n]) + (lamp(n) === '🟠' ? ' · bloqué par Meta' : '') : 'pas relié')).join('\n')
      + '\n\n<b>Touche un réseau pour le vérifier, le relier ou en changer.</b>',
    rows: [0, 2, 4].map((n) => buttons.slice(n, n + 2)),
  }
}
export const networks = async (token: string) => show(token, await menu())

const POSTS = 'Les actus y partent en français, et tes /post si tu coches ce réseau.'
async function view(net: Exclude<Net, 'x'>): Promise<Panel> {
  const head = title(net) + '\n\n'
  if (net === 'threads') {
    const a = await account()
    return { text: head + (!a ? '🔴 Aucun compte relié.' : a.blocked ? '🟠 <b>@' + esc(a.username) + '</b> est relié, mais Meta attend une action : ouvre threads.com, connecte-toi et suis ses instructions.' : '🟢 Relié : <b>@' + esc(a.username) + '</b>\n\n' + POSTS + await lacks('threads')),
      rows: [btn(a ? '🔑 Nouveau jeton' : '🔑 Relier Threads', 'ne:key:threads'), BACK] }
  }
  if (net === 'facebook') {
    const p = await facebookPage(), end = p ? await accessUntil() : 0
    return { text: head + (!p ? '🔴 Aucune page reliée.' : '🟢 Page reliée : <b>' + esc(p.name) + '</b>' + (end ? '\n📅 Accès accordé par Meta jusqu\'au ' + new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long' }).format(new Date(end)) + '. Je te préviens avant.' : p.lasting ? '\n♾️ Jeton permanent : rien à renouveler.' : '') + '\n\n' + POSTS + ' Instagram suit la même liaison.' + await lacks('facebook')),
      rows: [btn(p ? '🔑 Nouveau jeton' : '🔑 Relier Facebook', 'ne:key:facebook'), BACK] }
  }
  // Instagram en direct ; sinon le jeton de la page suffit si le compte vient d'y etre associe ; sinon Buffer.
  const direct = net === 'instagram' ? await instagram() : null
  const page = net === 'instagram' && !direct ? await facebookPage() : null, ig = page ? await linkInstagram(page) : null
  if (direct || ig?.username) return { text: head + '🟢 Relié en direct : <b>@' + esc(direct?.username || ig!.username) + '</b>\n\n' + (direct ? 'Il suit le compte associé à ta page Facebook. Pour refaire la liaison, donne un nouveau jeton Facebook.' : 'C\'est tout frais : fais un /post avec une photo, sur Instagram seulement, pour vérifier avant de le retirer de Buffer.'),
    rows: [btn('🔑 Nouveau jeton Facebook', 'ne:key:facebook'), BACK] }
  const x = await xAccount(), r = x ? await connectBuffer(x.token) : null
  if (!r) return { text: head + '🔴 Pas relié. Ce réseau passe par Buffer : relie-le d\'abord.', rows: [btn('🔑 Relier Buffer', 'ne:key:buffer'), BACK] }
  const label = NETS[net].replace(/^\S+ /, ''), name = net === 'tiktok' ? r.tt : net === 'youtube' ? r.yt : r.ig
  const use = net === 'instagram' ? 'Les actus avec photo et tes /post avec photo ou vidéo y sont publiés.' : 'Seules les vidéos que tu envoies toi-même y sont publiées' + (net === 'youtube' ? ', en Shorts (verticales ou carrées, 3 minutes maximum).\n\n🔔 Si Buffer refuse l\'envoi automatique (son abonnement gratuit ne le permet plus), il t\'envoie un rappel : ouvre la notification de l\'appli Buffer et termine dans YouTube.' : '.')
  const at = '\n\n<i>Vérifié à ' + new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', timeStyle: 'medium' }).format(new Date()) + '.</i>'
  return { text: head + (r.error ? '❌ Buffer refuse : ' + esc(r.error) + '.' : name ? '🟢 Relié par Buffer : <b>' + esc(name) + '</b>\n\n' + use
    : '🔴 Aucun compte ' + label + ' dans ton Buffer.\n\n1. Touche « Ouvrir Buffer »\n2. <b>Connect</b>, puis <b>' + label + '</b>\n3. Reviens ici et touche « Revérifier »') + (ig ? '\n\nPas encore en direct : ' + esc(ig.error) + '.' : '') + at,
    rows: [[OPEN, again(net)], BACK] }
}

// -- Cles : demandees par un bouton, puis lues dans la reponse du owner --
const LOCK = '\n\n🔒 J\'efface ton message dès que je l\'ai lu, et la clé est rangée dans un coffre.'
const ASK: Record<Vault, string> = {
  threads: '🧵 <b>Relier Threads</b>\n\nEnvoie-moi le <b>jeton</b> (developers.facebook.com/tools/explorer : choisis ton application, threads.net à la place de Facebook, ajoute les autorisations ci-dessous, puis génère-le). S\'il ne dure qu\'une heure, ajoute à la suite, dans le même message, la <b>clé secrète</b> de l\'application Threads : je l\'échange contre un jeton de 60 jours, que je renouvelle ensuite tout seul.',
  facebook: '📘 <b>Relier la page Facebook</b>\n\nEnvoie-moi, dans <b>un seul message</b> et dans l\'ordre que tu veux :\n• le <b>jeton</b> (developers.facebook.com/tools/explorer : choisis ton application, puis génère-le)\n• l\'<b>identifiant de l\'application</b>\n• sa <b>clé secrète</b> (32 caractères)\n\n♾️ Ou un <b>jeton permanent</b>, tout seul : celui d\'un utilisateur système de Meta Business, créé sans date de fin. Plus rien à refaire tous les 90 jours.\n\nInstagram suit automatiquement.',
  buffer: '𝕏 <b>Relier X par Buffer</b>\n\nEnvoie-moi la <b>clé d\'API</b> de ton compte Buffer. Instagram, TikTok et YouTube suivent automatiquement s\'ils sont dans ce Buffer.',
}
// Autorisations a cocher en generant le jeton : celles d'aujourd'hui, plus celles qui manquent. Les dernieres servent a /delete et a /audience.
const RIGHTS: Partial<Record<Vault, string[]>> = { threads: ['threads_basic', 'threads_content_publish', 'threads_delete'], facebook: ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'instagram_basic', 'instagram_content_publish', 'instagram_manage_contents', 'instagram_manage_insights', 'read_insights'] }
async function ticks(vault: Vault): Promise<string> {
  const need = RIGHTS[vault]
  if (!need) return ''
  const token = (vault === 'threads' ? await account() : await facebookPage())?.token, have = token ? (await rights(vault === 'threads' ? THREADS + 'v1.0/' : FACEBOOK, token, '')).scopes.filter((s) => s !== 'public_profile') : []
  const fresh = have.length ? need.filter((s) => !have.includes(s)) : []
  return '\n\n☑️ Autorisations à cocher en générant le jeton :\n' + [...new Set([...have, ...need])].map((s) => '<code>' + esc(s) + '</code>' + (fresh.includes(s) ? ' 🆕' : '')).join('\n')
    + (fresh.length ? '\n\n🆕 pas encore dans ton jeton actuel. Si elle n\'est pas proposée, ajoute-la d\'abord à ton application : developers.facebook.com, Cas d\'utilisation, Autorisations.' : '')
}
// Relie, mais /delete n'y pourra rien : l'autorisation n'est pas dans le jeton, meme ajoutee a l'application.
async function lacks(net: 'threads' | 'facebook'): Promise<string> {
  const token = (net === 'threads' ? await account() : await facebookPage())?.token
  const miss = token ? (await rights(net === 'threads' ? THREADS + 'v1.0/' : FACEBOOK, token, net === 'threads' ? 'threads_delete' : 'instagram_manage_contents')).hand : ''
  return miss ? '\n\n⚠️ Il manque l\'autorisation <code>' + miss + '</code> dans ce jeton : je peux publier, mais /delete ne peut pas supprimer sur ' + (net === 'threads' ? 'Threads' : 'Instagram') + '. Génère un autre jeton en la cochant.' : ''
}
const CANCEL = btn('↩️ Annuler', 'ne:menu')
export const holdsKey = (typed: string) => /\S{24,}/.test(typed) && !/^https?:\/\/\S+$/.test(typed.trim())
export async function readKey(token: string, vault: string, typed: string, messageId: number): Promise<void> {
  await tg(token, 'deleteMessage', { chat_id: OWNER_ID, message_id: messageId })
  const words = typed.trim().split(/\s+/), done = async (net: Net, ok: string, error: string) => {
    if (!ok) return show(token, { text: '❌ ' + NETS[net] + ' refuse : ' + esc(error) + '.\n\nRien n\'a changé. Tu peux me renvoyer la bonne clé.', rows: [CANCEL] })
    await db('admin_pending?action=eq.net:' + vault, { method: 'DELETE' })
    await show(token, await menu(ok))
  }
  if (!holdsKey(typed)) return show(token, { text: '❌ Ça ne ressemble pas à une clé. Copie-la en entier et renvoie-la.', rows: [CANCEL] })
  if (vault === 'threads') {
    const secret = words.find((w) => /^[0-9a-f]{32}$/i.test(w)), r = await connect(words.find((w) => w !== secret && w.length > 40) || words[0], secret)
    return done('threads', r.username && '✅ 🧵 Threads est relié : <b>@' + esc(r.username) + '</b>' + await lacks('threads'), r.error)
  }
  if (vault === 'buffer') {
    const r = await connectBuffer(words[0])
    return done('x', r.name && '✅ 𝕏 est relié par Buffer : <b>' + esc(r.name) + '</b>', r.error)
  }
  // Facebook : reconnus a leur forme, l'ordre n'a pas d'importance. Un deuxieme nombre est l'identifiant de la page.
  const secret = words.find((w) => /^[0-9a-f]{32}$/i.test(w)), key = words.find((w) => w.length > 60), [appId, pageId] = words.filter((w) => /^\d{10,20}$/.test(w))
  if (!key || ((!appId || !secret) && !await isLasting(key))) return show(token, { text: '❌ Il manque ' + [!key && 'le jeton', !appId && 'l\'identifiant de l\'application', !secret && 'la clé secrète (32 caractères)'].filter(Boolean).join(', ') + '.\n\nRenvoie les trois dans un seul message.', rows: [CANCEL] })
  const r = await connectPage(key, appId || '', secret || '', pageId), page = r.name ? await facebookPage() : null, ig = page ? await linkInstagram(page) : null
  await done('facebook', r.name && '✅ 📘 Page Facebook reliée : <b>' + esc(r.name) + '</b>\n' + (ig?.username ? '✅ 📸 Instagram relié en direct : <b>@' + esc(ig.username) + '</b>' : '📸 Instagram n\'est pas relié en direct : ' + esc(ig?.error || 'page introuvable') + '.') + await lacks('facebook'), r.error)
}

export const isNet = (data: string) => /^ne:(menu|see:(threads|facebook|x|instagram|tiktok|youtube)|key:(threads|facebook|buffer))$/.test(data)
export async function netButton(token: string, data: string, message: any): Promise<void> {
  const [, what, name] = data.split(':')
  if (what === 'key') {
    if (await pend('net:' + name)) await show(token, { text: ASK[name as Vault] + await ticks(name as Vault) + LOCK, rows: [CANCEL] }, message)
    return
  }
  await db('admin_pending?action=like.net:*', { method: 'DELETE' })
  if (what === 'menu') return show(token, await menu(), message)
  // Buffer et Meta peuvent mettre quelques secondes a repondre.
  if (name !== 'threads') await show(token, { text: title(name as Net) + '\n\n⏳ Je vérifie…', rows: [] }, message)
  if (name === 'x') return checkXp(token, message.message_id)
  await show(token, await view(name as Exclude<Net, 'x'>), message)
}
