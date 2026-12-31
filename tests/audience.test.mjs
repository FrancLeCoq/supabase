// /audience : les chiffres de la veille, site et reseaux ; ceux qui ne donnent rien ne sont pas montres.
import { cb, db, msg, O, ok, tg, fin, send, F } from './outils/complet.mjs'

const paris = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }), day = (ago) => new Date(Date.parse(paris(Date.now()) + 'T12:00:00Z') - ago * 86400000).toISOString().slice(0, 10)
const J = (o, s = 200) => Response.json(o, { status: s }), f0 = globalThis.fetch
let accounts, meta, buf, asked, rows, down, members
globalThis.fetch = async (u, o = {}) => {
  u = String(u); const q = new URL(u).searchParams
  if (u.includes('/rpc/social_account')) return J(accounts[JSON.parse(o.body).p_name] || null)
  if (u.includes('/rest/v1/audience')) {
    if (down) return J({}, 500)
    if (o.method === 'POST') { for (const r of JSON.parse(o.body)) { rows = rows.filter((x) => x.day !== r.day || x.what !== r.what); rows.push(r) } return new Response(null, { status: 201 }) }
    return J(rows.filter((r) => r.day >= q.get('day').slice(4)))
  }
  if (/graph\.(facebook|threads)/.test(u)) {
    const net = u.includes('threads.net') ? 'th' : u.includes('/IG') ? 'ig' : 'fb', what = q.get('metric') || q.get('fields'); asked.push(net + ' ' + what)
    const r = meta[net + ' ' + what]
    return r === undefined ? J({ data: [] }) : typeof r === 'string' ? J({ error: { message: r, code: r === 'mort' ? 190 : 10 } }, 400) : J(r)
  }
  if (u.includes('api.buffer.com')) { const b = JSON.parse(o.body); const all = !!b.variables.x1; asked.push(all ? 'total' : 'buffer'); buf[all ? 'all' : 'asked'] = b.variables
    const no = buf.no || (all && buf.noAll); return no ? J({ errors: [{ message: no }] }) : J({ data: Object.fromEntries(Object.keys(b.variables).map((k) => { const n = k.slice(0, -1), v = buf.reply[n + (all ? 'All' : '')]; return [k, all ? { ...v, metrics: v.metrics.map((m) => ({ ...m, value: m.value - 10 * k.at(-1) })) } : v] })) }) }
  if (u.endsWith('/getChatMemberCount')) return J({ ok: true, result: members })
  return f0(u, o)
}
const end = (ago) => day(ago) + 'T08:00:00+0000', M = (n) => ({ data: [{ name: 'm', values: n }] }), T = (value) => ({ data: [{ total_value: { value } }] }), A = (day, what, n) => ({ day, what, n })
const B = (posts, views, type = 'views', at = '') => ({ metrics: [{ type: 'postCount', value: posts }, { type, value: views }, { type: 'reactions', value: 9 }], metricsUpdatedAt: at })
const seed = () => {
  tg.length = 0; asked = []; down = false; members = 51
  accounts = { threads: { token: 'SECRET', id: 'TH', username: 'c' }, facebook: { token: 'SECRET', id: 'FB', name: 'P' }, instagram: { token: 'SECRET', id: 'IG', username: 'i' }, buffer: { token: 'SECRET', id: 'XID', org: 'ORG', name: 'x', tt: { id: 'TT' }, yt: { id: 'YT' } } }
  meta = { 'th views': M([{ value: 13, end_time: end(1) }, { value: 4, end_time: end(0) }]), 'th followers_count': T(2), 'fb followers_count': { followers_count: 1 }, 'ig views': '(#10) Application does not have permission for this action' }
  buf = { reply: { x: B(14, 737, 'impressions'), xAll: B(136, 22675, 'impressions', day(0) + 'T08:31:16Z'), tiktok: B(1, 0), tiktokAll: B(27, 4925, 'views', day(0) + 'T02:03:19Z'), youtube: B(0, 0), youtubeAll: B(4, 122, 'views', day(1) + 'T21:59:07Z') } }
  rows = [A(day(1), 'visiteurs', 12), A(day(1), 'vues', 45), A(day(1), 'page:actu', 30), A(day(1), 'joue:tamagotchi', 4), A(day(1), 'joue:ormuz', 1), A(day(1), 'de:x', 5), A(day(1), 'de:direct', 6), A(day(1), 'de:recherche', 1), A(day(0), 'visiteurs', 3), A(day(2), 'visiteurs', 99)]
}
const text = () => tg.filter((t) => /^(sendMessage|editMessageText)$/.test(t[0])).at(-1)?.[1].text || '', keys = () => tg.filter((t) => /^(sendMessage|editMessageText)$/.test(t[0])).at(-1)?.[1].reply_markup?.inline_keyboard.flat() || []
const plain = () => text().replace(/<[^>]+>/g, ''), part = (n) => plain().split('\n\n').flatMap((p) => p.startsWith('🌐') ? [p] : p.split('\n')).find((p) => p.split(' : ')[0].includes(n)) || '', RealDate = Date
// Toujours le meme jour, a 12 h a Paris, heure d'hiver : apres la pose du compteur du site.
const shift = Date.parse('2027-01-20T11:00:00Z') - RealDate.now(); globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [RealDate.now() + shift])) } static now() { return RealDate.now() + shift } }

seed(); await send(msg({ text: '/audience' })); let s = plain()
ok('releve annonce, puis affiche au meme endroit', tg[0][0] === 'sendMessage' && /Je relève/.test(tg[0][1].text) && tg.at(-1)[0] === 'editMessageText', tg)
ok('site : visiteurs, pages, jeux, provenance, de la veille seulement', part('Site internet') === '🌐 Site internet : 12 visiteurs, 45 pages vues\n🎮 5 parties lancées : Tamagotchi 4, Ormuz 1\n↗️ Venus de : accès direct 6, X 5, moteurs de recherche 1', part('Site internet'))
ok('la journee est dite, le site passe en premier, puis l\'ordre demande', /^📊 Audience d'hier · mardi 19 janvier\n🕛 De 00h00 à 23h59\n\n🌐/.test(s) && ['🌐', '𝕏', '🎵', '▶️', '🧵', '💬'].every((e, i, all) => !i || s.indexOf('\n' + e) > s.indexOf('\n' + all[i - 1])), s)
ok('Threads : la journee de Meta qui finit ce matin', part('Threads') === '🧵 Threads : 4 visites de ton profil (9h à 9h), 2 abonnés', part('Threads'))
ok('premier jour : les vues des posts de la veille', part('𝕏') === '𝕏 : 737 vues sur 14 posts' && part('TikTok') === '🎵 TikTok : 0 vue sur 1 vidéo' && part('YouTube') === '▶️ YouTube : rien publié', s)
ok('Telegram : les membres', part('Coop') === '💬 The Chicken Coop : 51 membres', part('Coop'))
ok('Facebook et Instagram ne donnent rien : pas montres', !/Facebook :|Instagram :|permission/.test(s), s)
ok('deux boutons', keys().map((b) => b.callback_data || b.url).join() === 'au:go,https://franclecoq.github.io/mentions.html#compteur', keys())
ok('aucun jeton affiche', !JSON.stringify(tg).includes('SECRET'), tg)
ok('Buffer : la veille a l\'heure de Paris', asked.filter((a) => /^(buffer|total)$/.test(a)).length === 2 && paris(Date.parse(buf.asked.x0.startDateTime)) === day(1) && paris(Date.parse(buf.asked.x0.endDateTime)) === day(1) && paris(Date.parse(buf.asked.x0.startDateTime) - 1) === day(2) && buf.asked.tiktok0.channelIds[0] === 'TT', buf.asked)
ok('totaux : dans les 31 jours de Buffer, depuis trois jours de suite', [0, 1, 2].every((i) => paris(Date.parse(buf.all['x' + i].startDateTime)) === day(29 - i)) && Date.now() - Date.parse(buf.all.x0.startDateTime) < 30.5 * 86400000 && Object.keys(buf.all).length === 9, buf.all)
const kept = (d, w) => rows.find((r) => r.day === d && r.what === w)?.n
ok('releves gardes au bon jour', kept(day(1), 'total:x:' + day(29)) === 22675 && kept(day(1), 'total:x:' + day(27)) === 22655 && kept(day(1), 'total:tiktok:' + day(29)) === 4925 && kept(day(1), 'total:youtube:' + day(29)) === 122 && kept(day(0), 'abonnes:telegram') === 51 && kept(day(0), 'abonnes:threads') === 2, rows)

// L'essai se passe a 12 h a Paris : X relu a 9h31 est a 571 minutes de minuit.
ok('ecart avec minuit', kept(day(1), 'ecart:x') === 571 && kept(day(1), 'ecart:youtube') === 61, rows)
seed(); rows.push(A(day(1), 'ecart:x', 65), A(day(1), 'total:x:' + day(29), 22000), A(day(1), 'ecart:tiktok', 600)); await cb('au:go', O)
ok('un releve plus loin de minuit ne remplace pas le meilleur', kept(day(1), 'total:x:' + day(29)) === 22000 && kept(day(1), 'ecart:x') === 65 && kept(day(1), 'total:tiktok:' + day(29)) === 4925 && kept(day(1), 'ecart:tiktok') === 183, rows)
seed(); rows.push(A(day(2), 'total:x:' + day(31), 9), A(day(2), 'total:x:' + day(30), 99), A(day(2), 'total:x:' + day(29), 21000), A(day(2), 'total:youtube:' + day(28), 130), A(day(1), 'abonnes:telegram', 50), A(day(2), 'abonnes:telegram', 47)); await cb('au:go', O)
ok('ensuite : les vues gagnees par tous les posts', part('𝕏') === '𝕏 : ' + (1675).toLocaleString('fr-FR').replace(/\s/g, ' ') + ' vues, 14 posts publiés' && part('YouTube') === '▶️ YouTube : 0 vue', plain())
ok('nouveaux membres', part('Coop').endsWith('51 membres (+3)'), part('Coop'))

seed(); Object.assign(meta, { 'fb page_views_total': M([{ value: 7, end_time: end(0) }]), 'fb page_media_view': M([{ value: 80, end_time: end(0) }]), 'ig views': T(90), 'ig reach': T(40), 'ig profile_views': T(3), 'ig followers_count': { followers_count: 0 } }); await cb('au:go', O)
ok('Facebook et Instagram : montres des qu\'ils repondent', part('Facebook') === '📘 Facebook : 80 vues, 7 visites de ton profil, 1 abonné' && part('Instagram') === '📸 Instagram : 90 vues, 40 personnes touchées, 3 visites de ton profil, 0 abonné', plain())

seed(); meta['th views'] = 'mort'; buf.no = 'Buffer <dort>'; rows = []; await cb('au:go', O)
ok('jeton mort, Buffer en panne : dit en clair', /⚠️ jeton expiré/.test(part('Threads')) && /Buffer &lt;dort&gt;/.test(text()) && /0 visiteur, 0 page vue/.test(part('Site')), plain())
seed(); buf.noAll = 'periode refusee'; await cb('au:go', O); ok('total refuse par Buffer : les vues de la veille restent', /737 vues/.test(part('𝕏')) && !rows.some((r) => /^total/.test(r.what)), plain())
seed(); down = true; await cb('au:go', O); ok('base injoignable : les reseaux restent', /base injoignable/.test(plain()) && /4 visites/.test(plain()), plain())
seed(); accounts = {}; members = 'x'; await cb('au:go', O); ok('aucun reseau relie : le site seul', /12 visiteurs/.test(plain()) && !/Threads|Coop/.test(plain()), plain())
seed(); await send(msg({ text: '/audience' }, 42)); await cb('au:go', 42); ok('un autre que le owner : rien', !tg.some((t) => /Audience/.test(t[1]?.text || '')) && !asked.length, tg)
fin()
