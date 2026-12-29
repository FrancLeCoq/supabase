// /delete : les actus des 48 h relues chez chaque reseau, reunies, puis supprimees la ou c'est demande, et nulle part ailleurs.
import { cb, db, msg, O, ok, tg, fin, send, F } from './outils/complet.mjs'

const COOP = -1003842240104, GOLD = -1003962771717, now = Date.now(), at = (min) => new Date(now - min * 60000).toISOString()
let threads, page, insta, posts, scopes, refuse, deleted, site, asked, tgError, editOk, perdus = []
const f0 = globalThis.fetch, J = (o, s = 200) => Response.json(o, { status: s })
globalThis.fetch = async (u, o = {}) => {
  u = String(u); const m = o.method || 'GET', path = u.split('?')[0], q = new URL(u).searchParams
  if (path.endsWith('/functions/v1/site-feed')) return site ? J({ items: (q.get('hot') ? site.hot : site.coop).map((id) => ({ id })) }) : J({}, 500)
  if (u.startsWith('https://t.me/')) { asked.push(path.split('/').pop()); return new Response(perdus.includes(path.split('/').pop()) ? '<div class="tgme_widget_message_error">Post not found</div>' : 'message') }
  if (/graph\.(facebook|threads)/.test(u)) {
    if (m === 'DELETE') { deleted.push(path.split('/').pop()); if (o.body) deleted.push('CORPS'); return q.get('access_token') !== 't' ? J({ error: { message: 'jeton' } }, 400) : refuse[path.split('/').pop()] ? J({ error: { message: refuse[path.split('/').pop()] } }, 400) : J({ success: true }) }
    asked.push(path.split('/').pop())
    if (path.endsWith('/debug_token')) return scopes ? J({ data: { scopes } }) : J({ error: { message: 'non' } }, 400)
    if (path.endsWith('/threads')) return threads ? J({ data: threads }) : J({ error: { message: 'Meta <dort>' } }, 400)
    if (path.endsWith('/published_posts')) return J({ data: page })
    if (path.endsWith('/media')) return J({ data: insta })
  }
  if (u.includes('api.buffer.com')) { asked.push('buffer'); return J({ data: { posts: { edges: posts.map((node) => ({ node })) } } }) }
  if (/api\.telegram/.test(u)) {
    if (u.endsWith('/deleteMessage') && tgError) { await f0(u, o); return J({ ok: false, description: tgError }) }
    if (u.endsWith('/editMessageText') && !editOk) return J({ ok: false, description: 'message is not modified' })
  }
  return f0(u, o)
}
const panel = () => tg.filter((t) => /^(sendMessage|editMessageText)$/.test(t[0])).at(-1)?.[1] || {}, text = () => panel().text || '', keys = () => (panel().reply_markup?.inline_keyboard || []).flat()
const datas = () => keys().map((b) => b.callback_data || b.url), labels = () => keys().map((b) => b.text).join(), killed = () => tg.filter((t) => t[0] === 'deleteMessage').map((t) => t[1].chat_id + '/' + t[1].message_id).join()
const line = (n) => text().split('\n\n').find((l) => l.startsWith('<b>' + n + '.</b>')) || '', plain = (s) => s.replace(/<[^>]+>/g, ''), nets = (n) => plain(line(n).split('\n')[1] || '')
const T = (chat_id, message_id, min, fr, o = {}) => ({ chat_id, message_id, fr, en: 'EN ' + message_id, created_at: at(min), off_site: false, html: true, ...o })
const M = (id, min, t) => ({ id, text: t, message: t, caption: t, timestamp: at(min), created_time: at(min), permalink: 'https://lien/' + id, permalink_url: 'https://lien/' + id })
const B = (id, channelId, min, t, o = {}) => ({ id, status: 'sent', channelId, text: t, externalLink: 'https://lien/' + id, dueAt: at(min), sentAt: at(min), ...o })

const CUBA = '🚨 Cuba rompt ses liens diplomatiques avec les États-Unis après des frappes aériennes.\n\nLe gouvernement cubain a annoncé la fermeture immédiate de son ambassade à Washington et rappelle ses 24 diplomates.\n\n📷 <a href="https://p">Reuters</a>'
const GLACE1 = '🚨 😂 Quand tu as juste demandé une glace mais que le client derrière toi commence à pleurer en chantant une ballade'
const GLACE2 = 'Quand tu patientes pour acheter une glace mais que le client devant toi commence à pleurer en écoutant une chanson'
const seed = () => {
  threads = [M('th-cuba', 40, 'Cuba rompt ses liens diplomatiques avec les États-Unis après des frappes aériennes. Le gouvernement cubain a annoncé la fermeture immédiate de son ambassade à Washington'), M('th-g2', 299, GLACE2), M('th-g1', 311, GLACE1)]
  page = [M('fb_cuba', 35, CUBA.replace(/<[^>]+>/g, '')), M('fb_photo', 500, undefined)]
  insta = [M('ig_main', 90, 'Un coucou posté depuis mon téléphone'), M('ig_vieux', 3000, 'trop vieux')]
  posts = [B('bx-cuba', '1', 45, '🚨 Cuba rompt ses liens avec les États-Unis\n\nLe gouvernement ferme son ambassade à Washington et rappelle 24 diplomates.'), B('bx-g1', '1', 311, GLACE1), B('bt-g1', 'TT', 311, GLACE1), B('bx-rate', '1', 311, GLACE2, { status: 'error' })]
  db.news_i18n = [T(COOP, 10, 60, CUBA), T(COOP, 11, 300, GLACE2), T(COOP, 12, 312, GLACE1), T(COOP, 13, 312, GLACE1), T(COOP, 14, 501, '', { en: '' }), T(GOLD, 15, 700, '🌶️ Une actu du Golden Rooster', { html: false }), T(COOP, 16, 5, 'Rihanna annonce une tournée mondiale en 2027')]
  db.social_queue = [{ id: 77, fn: 'threads', body: { text: 'Rihanna annonce une tournée mondiale en 2027', copy: 'fr-threads' } }, { id: 78, fn: 'buffer', body: { text: 'Rihanna annonce une tournée mondiale en 2027', to: 'instagram' } }, { id: 79, fn: 'buffer', body: { text: 'Rihanna annonce une tournée mondiale en 2027' } }]
  db.delete_lists = []; db.admin_pending = []; scopes = ['threads_delete', 'pages_manage_posts', 'instagram_manage_contents']; refuse = {}; deleted = []; asked = []; site = { coop: [10, 11, 12, 16], hot: [15] }; tgError = ''; editOk = true; perdus = []
}
const ALL = 255, open = async (mask = ALL) => { await cb('dl:l:' + mask); return db.delete_lists.at(-1)?.id }

// -- Les cases
seed(); await msg({ text: '/delete' }); ok('/delete : huit cases cochees, rien d\'interroge', labels() === '✅ Telegram,✅ Site,✅ X,✅ Threads,✅ Facebook,✅ Instagram,✅ TikTok,✅ YouTube,⬜ Tout décocher,📋 Voir les actus' && datas().at(-1) === 'dl:l:255' && !asked.length, labels(), datas())
await cb('dl:t:251'); ok('decocher X', /⬜ X,/.test(labels()) && (labels().match(/✅/g) || []).length === 8 && datas().at(-1) === 'dl:l:251', labels())
ok('le site seul reste possible ; garder le site garde Telegram', datas()[0] === 'dl:t:250' && datas()[1] === 'dl:t:248', datas())
await cb('dl:t:250'); ok('sans Telegram : le recocher coche aussi le site', datas()[0] === 'dl:t:251' && datas()[1] === 'dl:t:248', datas())
await cb('dl:t:248'); ok('ni l\'un ni l\'autre : cocher Telegram prend les deux', datas()[0] === 'dl:t:251' && datas()[1] === 'dl:t:250', datas())
await cb('dl:t:0'); ok('tout decoche : pas de liste', !/Voir/.test(labels()) && /✅ Tout cocher/.test(labels()), labels())
await msg({ text: '/delete' }, 42); await cb('dl:l:255', 42); await cb('dl:y:1:0', 42); ok('un autre que le owner : rien', !text().includes('Supprimer') && !db.delete_lists.length && !deleted.length, tg)
await msg({ text: '/delete', chat: { id: COOP, type: 'supergroup' } }); ok('tape dans le groupe : efface, reponse en prive', killed() === COOP + '/1' && panel().chat_id === O, tg)

// -- La liste
seed(); let id = await open()
ok('sept actus, de la plus recente a la plus ancienne', /7 publications/.test(text()) && ['Rihanna', 'Cuba', 'coucou', 'patientes', 'demandé', 'sans texte', 'Golden'].every((w, n) => line(n + 1).includes(w)), text())
ok('Cuba : texte raccourci sur X et Threads, credit photo ignore', nets(2) === 'Telegram · Site · X · Threads · Facebook', nets(2))
ok('deux posts presque pareils : chacun les siens', nets(4) === 'Telegram · Site · Threads' && line(4).includes('lien/th-g2') && nets(5) === 'Telegram · Telegram · Site · X · Threads · TikTok' && line(5).includes('lien/bx-g1') && line(5).includes('lien/th-g1'), nets(4), nets(5))
ok('photo sans texte : reunie par l\'heure', nets(6) === 'Telegram · Facebook', nets(6))
ok('postee a la main sur Instagram : presente aussi', nets(3) === 'Instagram' && !text().includes('trop vieux'), line(3))
ok('copies en attente', nets(1) === 'Telegram · Site · X ⏳ · Threads ⏳ · Instagram ⏳' && /pas encore partie/.test(text()), nets(1))
ok('Golden Rooster : son propre lien', line(7).includes('t.me/c/3962771717/15') && nets(7) === 'Telegram · Site', line(7))
ok('un bouton par actu, un seul appel par reseau', labels() === '🗑️ 1,🗑️ 2,🗑️ 3,🗑️ 4,🗑️ 5,🗑️ 6,🗑️ 7,↩️ Changer les réseaux' && asked.filter((x) => x === 'buffer').length === 1 && !deleted.length && !killed(), labels(), asked)
ok('rien de change en base', db.news_i18n.length === 7 && db.social_queue.length === 3)

// -- Confirmer, puis supprimer
await cb('dl:s:' + id + ':1'); ok('confirmation : ce qui part, et X a la main', /Supprimer cette actu/.test(text()) && /Je supprime : <b>Telegram, Site, Threads et Facebook<\/b>/.test(text()) && /À la main, avec le bouton : <b>X<\/b>/.test(text()) && datas().join() === `dl:y:${id}:1,https://lien/bx-cuba,dl:p:${id}:0` && !deleted.length, text(), datas())
await cb('dl:y:' + id + ':1'); ok('supprimee la ou il faut, et seulement elle', deleted.sort().join() === 'fb_cuba,th-cuba' && killed() === COOP + '/10' && !db.news_i18n.some((r) => r.message_id === 10) && db.news_i18n.length === 6, deleted, killed())
ok('resultat reseau par reseau', /C'est supprimé/.test(text()) && ['Telegram', 'Site', 'Threads', 'Facebook'].every((n) => text().includes('✅ ' + n)) && datas()[0] === 'https://lien/bx-cuba' && datas()[1] === 'dl:p:' + id + ':0', text(), datas())
ok('bilan : les huit reseaux, un par un', text().split('Bilan</b>\n')[1].startsWith("✅ Telegram : supprimée\n✅ Site : elle disparaît d'ici 2 minutes\n👉 X : à supprimer à la main\n✅ Threads : supprimée\n✅ Facebook : supprimée\n➖ Aucune copie sur Instagram, TikTok et YouTube : rien à y supprimer.\n\n<i>Ouvre le post") && /C'est supprimé<\/b>, il reste X\n/.test(text()), text())
await cb('dl:p:' + id + ':0'); ok('retour : il ne reste que X', nets(2) === 'X', text())
await cb('dl:s:' + id + ':1'); ok('plus que X : le lien, sans bouton de suppression', /À supprimer à la main/.test(text()) && !datas().some((d) => d.startsWith('dl:y')) && datas()[0] === 'https://lien/bx-cuba', text(), datas())
deleted = []; await cb('dl:y:' + id + ':0'); ok('copies en attente : retirees, rien d\'appele chez Meta', !db.social_queue.length && !deleted.length && killed() === COOP + '/16' && /✅ X : elle ne partira pas/.test(text()) && !/À la main/.test(text()), text(), db.social_queue)
await cb('dl:p:' + id + ':0'); ok('supprimee partout : absente, les autres gardent leur numero', /6 publications/.test(text()) && !line(1) && line(2).includes('Cuba'), text())
await cb('dl:y:' + id + ':4'); ok('publiee dans deux sujets : les deux messages', killed() === COOP + '/12,' + COOP + '/13', killed())

// -- Seulement sur Telegram : ce n'est pas un oubli
seed(); id = await open(); await cb('dl:s:' + id + ':5'); ok('avant : la ou elle n\'est pas', /Je supprime : <b>Telegram et Facebook<\/b>/.test(text()) && /➖ Aucune copie sur Site, X, Threads, Instagram, TikTok et YouTube/.test(text()) && !/Hot Wings/.test(text()), text())
seed(); page = []; id = await open(); await cb('dl:y:' + id + ':5'); ok('Telegram seul : dit pourquoi', /✅ Telegram : supprimée\n➖ Aucune copie sur Site, X, Threads, Facebook, Instagram, TikTok et YouTube : rien à y supprimer\.\n<i>Les messages automatiques du General et les photos Hot Wings/.test(text()) && /C'est supprimé<\/b>\n/.test(text()), text())

// -- Cases decochees
seed(); id = await open(8); ok('Threads seul : seulement ce qui y est', /4 publications/.test(text()) && nets(1) === 'Threads ⏳' && nets(2) === 'Threads', text())
await cb('dl:y:' + id + ':1'); ok('Threads seul : le reste n\'est pas touche', deleted.join() === 'th-cuba' && !killed() && db.news_i18n.length === 7, deleted, killed())
ok('bilan : le reste est laisse en ligne, et c\'est dit', ['Telegram', 'Site', 'X', 'Facebook'].every((n) => text().includes('⬜ ' + n + ' : laissée en ligne')) && /✅ Threads : supprimée/.test(text()), text())
seed(); id = await open(2); await cb('dl:y:' + id + ':1'); ok('site seul : Telegram reste', !killed() && db.news_i18n.find((r) => r.message_id === 10)?.off_site === true && db.news_i18n.filter((r) => r.off_site).length === 1 && /disparaît d'ici 2 minutes/.test(text()), text(), db.news_i18n)
id = await open(3); ok('deja retiree du site : plus que Telegram', nets(2) === 'Telegram', text())
seed(); site = null; id = await open(1); ok('Telegram seul : le site suit, meme s\'il ne repond pas', nets(2) === 'Telegram · Site' && nets(6) === 'Telegram', text())

// -- Refus
seed(); id = await open(); refuse = { 'th-cuba': 'permission <refusée>' }; await cb('dl:y:' + id + ':1'); ok('refus de Threads : dit, avec le lien', /Pas supprimée partout/.test(text()) && /❌ Threads : permission &lt;refusée&gt;/.test(text()) && /✅ Facebook/.test(text()) && datas().includes('https://lien/th-cuba'), text(), datas())
await cb('dl:p:' + id + ':0'); ok('elle reste dans la liste pour ce reseau', nets(2) === 'X · Threads', nets(2))
seed(); id = await open(); tgError = 'Bad Request: message can\'t be deleted'; await cb('dl:y:' + id + ':1'); ok('refus de Telegram : la ligne reste, le site est vide quand meme', /❌ Telegram : Bad Request/.test(text()) && db.news_i18n.find((r) => r.message_id === 10)?.off_site === true, text())
seed(); id = await open(); tgError = 'Bad Request: message to delete not found'; await cb('dl:y:' + id + ':1'); ok('deja supprimee a la main sur Telegram : c\'est bon', /✅ Telegram/.test(text()) && !db.news_i18n.some((r) => r.message_id === 10), text())
seed(); id = await open(); db.social_queue = []; await cb('dl:y:' + id + ':0'); ok('copie partie entre-temps : dit', /❌ Threads : elle vient de partir/.test(text()), text())
seed(); scopes = ['pages_manage_posts']; id = await open(); await cb('dl:s:' + id + ':1'); ok('autorisation manquante : a la main, et comment l\'ajouter', /Je supprime : <b>Telegram, Site et Facebook</.test(text()) && /À la main, avec le bouton : <b>X et Threads</.test(text()) && /autorisation threads_delete\..*\/reseaux, puis Threads/.test(text()) && datas().includes('https://lien/th-cuba'), text())
await cb('dl:y:' + id + ':1'); ok('sans l\'autorisation : Threads n\'est pas appele', deleted.join() === 'fb_cuba', deleted)
seed(); scopes = null; id = await open(); await cb('dl:s:' + id + ':1'); ok('autorisations inconnues : on essaie', /Threads et Facebook/.test(text()), text())
seed(); threads = null; await open(); ok('un reseau muet : les autres quand meme, et c\'est dit', /⚠️ Threads : Meta &lt;dort&gt;/.test(text()) && nets(2) === 'Telegram · Site · X · Facebook', text())
await cb('dl:y:' + db.delete_lists.at(-1).id + ':1'); ok('bilan : un reseau pas relu n\'est pas dit vide', /⚠️ Threads : pas vérifié, Meta &lt;dort&gt;/.test(text()) && /➖ Aucune copie sur Instagram, TikTok et YouTube/.test(text()), text())

// -- Deja supprime a la main sur Telegram
seed(); site.coop = [10, 11, 16]; perdus = ['12', '13']; await open(); ok('supprimee a la main sur Telegram : plus proposee la, mais ses copies restent a part', nets(5) === 'X · Threads · TikTok' && nets(4) === 'Telegram · Site · Threads' && /7 publications/.test(text()), nets(5), nets(4))
ok('seuls les messages absents du site sont verifies', asked.filter((x) => /^1\d$/.test(x)).sort().join() === '12,13,14', asked)
seed(); site.coop = [10, 11, 12]; perdus = ['16']; db.social_queue = []; await open(); ok('plus nulle part : absente', /6 publications/.test(text()) && !text().includes('Rihanna'), text())

// -- Securites
seed(); id = await open(); editOk = false; await cb('dl:y:' + id + ':1'); await cb('dl:l:255'); ok('double appui : rien de lance', !deleted.length && !killed() && db.delete_lists.length === 1, deleted)
editOk = true; await cb('dl:y:999:1'); ok('liste disparue : a refaire', /trop ancienne/.test(text()) && datas().join() === 'dl:t:255' && !deleted.length, text())
db.delete_lists = [{ id: 1, data: {}, created_at: at(3000) }]; await open(); ok('listes de plus d\'un jour effacees', db.delete_lists.length === 1 && db.delete_lists[0].id !== 1, db.delete_lists)
seed(); db.news_i18n = Array.from({ length: 20 }, (_, n) => T(COOP, 100 + n, 10 + n, 'Sujet' + n + ' alpha' + n + ' beta' + n + ' gamma' + n)); threads = []; page = []; insta = []; posts = []; db.social_queue = []; id = await open()
ok('vingt actus : trois pages', /page 1 sur 3/.test(text()) && labels().includes('🗑️ 8,Plus anciennes') && !labels().includes('Plus récentes'), text(), labels())
await cb('dl:p:' + id + ':2'); ok('derniere page', /page 3 sur 3/.test(text()) && labels().startsWith('🗑️ 17,🗑️ 18,🗑️ 19,🗑️ 20,◀️ Plus récentes,↩️'), labels()); await cb('dl:s:' + id + ':17'); ok('retour a la meme page', datas().at(-1) === 'dl:p:' + id + ':2', datas())
db.news_i18n = Array.from({ length: 8 }, (_, n) => T(COOP, 100 + n, 10 + n, ('mot' + n + ' ').repeat(80))); await open(); ok('message et boutons dans les limites de Telegram', plain(text()).length < 4096 && datas().every((d) => d.length <= 64), text().length)

// -- Controle sans rien changer
seed(); db.social_queue.push({ id: 80, fn: 'daily-crypto', body: { slot: 'midday' } }); const ask = async (key) => (await F['bot-handler'](new Request('http://x', { method: 'POST', headers: { 'x-cron-secret': key }, body: JSON.stringify({ delete: 'status' }) }))), r = await (await ask('cs')).json()
ok('controle : ce que /delete verrait', r.total === 7 && r.hand.x === 'buffer' && !r.hand.threads && r.items[1][2] === 'tg site x threads facebook' && !deleted.length && !killed(), r)
ok('fonction programmee dans la file : ignoree', !JSON.stringify(r).includes('daily-crypto') && db.social_queue.length === 4, r)
ok('controle : refuse sans le secret', (await ask('faux')).status === 403)
fin()
