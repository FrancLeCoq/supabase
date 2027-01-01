// /reseaux : l'etat des comptes, la liaison par cle, et les cles qui ne trainent nulle part.
import { cb, db, msg, O, ok, pend, tg, fin } from './outils/complet.mjs'

// Coffre, Buffer et Meta, remplaces.
let vault = {}, saved = [], channels = [], meta = {}, asked = []
const f0 = globalThis.fetch, J = (o, s = 200) => Response.json(o, { status: s })
globalThis.fetch = async (u, o = {}) => {
  u = String(u); const b = typeof o.body === 'string' ? JSON.parse(o.body) : o.body
  if (u.includes('rpc/social_account')) return J(vault[b.p_name] || null)
  if (u.includes('rpc/save_social_account')) { saved.push(b.p_name); vault[b.p_name] = b.p_account; return new Response(null, { status: 204 }) }
  if (u.includes('api.buffer.com')) { asked.push('buffer'); return b.query.includes('channels(') ? J({ data: { channels } }) : b.query.includes('organizations') ? J(o.headers.Authorization.includes('faux') ? { errors: [{ message: 'Unauthorized' }] } : { data: { account: { organizations: [{ id: 'ORG' }] } } }) : J({ data: { channel: { metadata: { subscriptionType: 'None' } } } }) }
  if (/graph\.(facebook|threads)/.test(u)) { asked.push(u.split('?')[0].split('/').slice(3).join('/')); const hit = Object.keys(meta).find((k) => u.split('?')[0].endsWith(k)); return hit ? J(meta[hit]) : J({ error: { message: 'refus <test>' } }, 400) }
  return f0(u, o)
}
const panel = () => tg.filter((t) => /^(sendMessage|editMessageText)$/.test(t[0])).at(-1)?.[1] || {}, text = () => panel().text || '', keys = () => (panel().reply_markup?.inline_keyboard || []).flat()
const datas = () => keys().map((b) => b.callback_data || b.url).join(), lamps = () => keys().map((b) => b.text).join(), gone = (id = 1) => tg.some((t) => t[0] === 'deleteMessage' && t[1].message_id === id && t[1].chat_id == O)
const reset = () => { vault = {}; saved = []; channels = []; meta = {}; asked = []; db.admin_pending = [] }
const HEX = 'a1'.repeat(16), JETON = 'EAA' + 'x9Y'.repeat(40), CLE = 'bufferCLE' + 'z'.repeat(30)

// -- La liste
reset(); await msg({ text: '/reseaux' }); ok('rien de relie : six voyants rouges', lamps() === '🔴 Threads,🔴 Facebook,🔴 X,🔴 Instagram,🔴 TikTok,🔴 YouTube' && (text().match(/pas relié/g) || []).length === 6 && panel().chat_id == O, lamps(), text())
vault = { threads: { token: JETON, id: '1', username: 'coq' }, facebook: { token: JETON, id: '2', name: 'Le <Coq>' }, buffer: { token: CLE, id: 'X', org: 'ORG', name: 'coqX', ig: { id: 'I', name: 'coqIG' }, tt: { id: 'T', name: 'coqTT' } } }
await msg({ text: '/reseaux' }); ok('relies : verts, avec leur nom', lamps() === '🟢 Threads,🟢 Facebook,🟢 X,🟢 Instagram,🟢 TikTok,🔴 YouTube' && /@coq\n/.test(text()) && /Le &lt;Coq&gt;/.test(text()) && /coqX · gratuit/.test(text()) && /coqIG · par Buffer/.test(text()), lamps(), text())
ok('aucune cle affichee, aucun reseau interroge', !text().includes(JETON) && !text().includes(CLE) && !asked.length, asked)
vault.threads.blocked = true; vault.instagram = { token: JETON, id: '3', username: 'direct' }; await cb('ne:menu'); ok('Threads bloque : orange ; Instagram en direct', /🟠 Threads/.test(lamps()) && /bloqué par Meta/.test(text()) && /@direct · en direct/.test(text()), text())
await msg({ text: '/reseaux' }, 42); await cb('ne:menu', 42); await cb('ne:key:threads', 42); ok('un autre que le owner : rien', !/Tes réseaux/.test(text()) && !pend(), text())

// -- Threads
reset(); await cb('ne:see:threads'); ok('Threads : pas relie, un bouton pour le faire', /Aucun compte/.test(text()) && datas() === 'ne:key:threads,ne:menu', text(), datas())
await cb('ne:key:threads'); ok('cle demandee, sans commande a retenir', pend() === 'net:threads' && /jeton/.test(text()) && /J'efface ton message/.test(text()) && !/\/threads/.test(text()), pend(), text())
await msg({ text: 'bonjour' }); ok('pas une cle : dit, et attend toujours', /ne ressemble pas à une clé/.test(text()) && pend() === 'net:threads' && !asked.length, text())
await msg({ text: JETON }); ok('refus de Meta : message efface, raison, on attend', gone() && /refuse : refus &lt;test&gt;/.test(text()) && pend() === 'net:threads' && !saved.length && !JSON.stringify(tg).includes(JETON), text())
meta = { 'access_token': { access_token: 'LONG' }, 'v1.0/me': { id: '9', username: 'nouveau' }, 'debug_token': { data: { expires_at: Date.now() / 1000 + 5e6, scopes: ['threads_content_publish'] } } }
await msg({ text: JETON + '\n' + HEX }); ok('jeton et cle secrete : relie, efface, liste a jour', gone() && saved.join() === 'threads' && vault.threads.token === 'LONG' && !pend() && /Threads est relié : <b>@nouveau/.test(text()) && /🟢 Threads/.test(lamps()), saved, text())
ok('jeton sans threads_delete : relie, mais c\'est dit', /⚠️ Il manque l'autorisation <code>threads_delete<\/code> dans ce jeton/.test(text()), text())
await msg({ text: 'bonjour' }); ok('ensuite, plus rien n\'est attendu', saved.length === 1, saved)
db.admin_pending = [{ owner_id: O, action: 'net:threads', created_at: new Date(Date.now() - 7200000).toISOString() }]; await msg({ text: JETON }); ok('cle envoyee deux heures apres : effacee quand meme', gone() && saved.length === 2, tg)

// -- Facebook
reset(); await cb('ne:key:facebook'); await msg({ text: JETON + ' ' + HEX }); ok('Facebook incomplet : dit ce qui manque', /Il manque l'identifiant de l'application\./.test(text()) && gone() && pend() === 'net:facebook', text())
meta = { 'oauth/access_token': { access_token: 'LONG' }, 'me/accounts': { data: [{ id: '55', name: 'Coq', access_token: 'PAGE' }] }, '/55': { instagram_business_account: { id: '77', username: 'coqig' } }, 'content_publishing_limit': { data: [] }, 'debug_token': { data: { data_access_expires_at: Date.parse('2027-03-24T12:00:00Z') / 1000 } } }
await msg({ text: HEX + ' 1234567890123 ' + JETON }); ok('Facebook, dans le desordre : page et Instagram relies', gone() && saved.join() === 'facebook,instagram' && /Page Facebook reliée : <b>Coq/.test(text()) && /Instagram relié en direct : <b>@coqig/.test(text()) && !pend() && !JSON.stringify(tg).includes(HEX), saved, text())
await cb('ne:see:facebook'); ok('Facebook : jusqu\'a quand', /24 mars 2027/.test(text()) && datas() === 'ne:key:facebook,ne:menu', text())
await cb('ne:see:instagram'); ok('Instagram en direct : suit Facebook', /Relié en direct : <b>@coqig/.test(text()) && datas() === 'ne:key:facebook,ne:menu', text())

// -- Autorisations a cocher
meta = { 'debug_token': { data: { scopes: ['public_profile', 'pages_manage_posts', 'business_management'] } } }; await cb('ne:key:facebook'); ok('jeton deja la : ce qu\'il a, et ce qui manque', /<code>business_management<\/code>\n/.test(text()) && /<code>instagram_manage_contents<\/code> 🆕/.test(text()) && !/pages_manage_posts<\/code> 🆕|public_profile/.test(text()) && /Cas d'utilisation/.test(text()), text())
reset(); await cb('ne:key:threads'); ok('premiere liaison : la liste, sans nouveaute', /<code>threads_delete<\/code>/.test(text()) && !/🆕/.test(text()) && !asked.length, text())

// -- Facebook, jeton permanent d'un utilisateur systeme : envoye seul, garde tel quel
reset(); meta = { 'debug_token': { data: { is_valid: true, type: 'SYSTEM_USER', expires_at: 0, scopes: ['pages_manage_posts', 'instagram_manage_contents'] } }, 'me/accounts': { data: [{ id: '55', name: 'Coq', access_token: 'PAGE' }] }, '/55': { instagram_business_account: { id: '77', username: 'coqig' } }, 'content_publishing_limit': { data: [] } }
await cb('ne:key:facebook'); ok('la possibilite est dite', /jeton permanent/.test(text()) && !/\d{4}<\/b>/.test(text()), text())
await msg({ text: JETON }); ok('jeton permanent seul : relie sans echange', gone() && saved.join() === 'facebook,instagram' && vault.facebook.lasting === true && !asked.some((a) => /oauth/.test(a)) && !pend(), saved, asked, text())
await cb('ne:see:facebook'); ok('dit qu\'il n\'y a rien a renouveler', /Jeton permanent : rien à renouveler/.test(text()), text())
reset(); meta = { 'debug_token': { data: { is_valid: true, type: 'USER', expires_at: 0 } } }; await cb('ne:key:facebook'); await msg({ text: JETON }); ok('jeton ordinaire seul : il manque le reste', /Il manque l'identifiant de l'application, la clé secrète/.test(text()) && !saved.length, text())

// -- Buffer : X, Instagram, TikTok, YouTube
reset(); await cb('ne:see:tiktok'); ok('TikTok sans Buffer : le relier d\'abord', /relie-le d'abord/.test(text()) && datas() === 'ne:key:buffer,ne:menu', text())
await cb('ne:key:buffer'); await msg({ text: 'faux' + CLE }); ok('cle Buffer refusee', /refuse : Unauthorized/.test(text()) && gone() && pend() === 'net:buffer' && !saved.length, text())
channels = [{ id: 'X', name: 'coqX', service: 'twitter' }, { id: 'T', name: 'coqTT', service: 'tiktok' }]
await msg({ text: CLE }); ok('cle Buffer : X et TikTok d\'un coup', saved.join() === 'buffer' && /relié par Buffer : <b>coqX/.test(text()) && /🟢 X/.test(lamps()) && /🟢 TikTok/.test(lamps()) && /🔴 YouTube/.test(lamps()) && !JSON.stringify(tg).includes(CLE), text(), lamps())
await cb('ne:see:youtube'); ok('YouTube absent : la marche a suivre', /Aucun compte YouTube/.test(text()) && /publish\.buffer\.com/.test(datas()) && /ne:see:youtube/.test(datas()), text(), datas())
channels.push({ id: 'Y', name: 'coqYT', service: 'youtube' }); await cb('ne:see:youtube'); ok('revérifier : relie', /Relié par Buffer : <b>coqYT/.test(text()) && /🔔 Si Buffer refuse/.test(text()) && vault.buffer.yt.name === 'coqYT', text())
channels[1].isDisconnected = true; await cb('ne:see:tiktok'); ok('deconnecte dans Buffer : dit', /TikTok est déconnecté/.test(text()), text())
await cb('ne:key:buffer'); await cb('ne:menu'); ok('annuler : plus aucune cle attendue', !pend(), pend())

// -- Ancienne facon : la cle ne reste pas affichee
saved = []; await msg({ text: '/threads ' + JETON }); ok('/threads JETON : efface, le panneau a la place', gone() && /Tes réseaux/.test(text()) && !saved.length && !JSON.stringify(tg).includes(JETON), tg)
fin()
