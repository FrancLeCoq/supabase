// /stop (publications, reponses de Francis, mode secretaire) et /focus : panneaux du owner, dans son chat prive.
import { cb, db, msg, O, ok, pend, send, tg, fin } from './outils/complet.mjs'

const COOP = -1003842240104, TABLES = ['admin_pending', 'bot_pause', 'user_pause', 'feed_switch', 'news_focus']
const reset = () => TABLES.forEach((t) => { db[t] = [] })
// Dernier panneau, envoye ou modifie sur place.
const panel = () => tg.filter((t) => /^(sendMessage|editMessageText)$/.test(t[0])).at(-1)?.[1] || {}
const keys = () => (panel().reply_markup?.inline_keyboard || []).flat(), has = (data) => keys().some((b) => b.callback_data === data), text = () => panel().text || ''
const long = () => keys().every((b) => Buffer.byteLength(b.callback_data) <= 64)

// -- /stop : le choix, l'etat de chacun
reset(); await msg({ text: '/stop' })
ok('/stop : quatre reglages, rien n\'est arrete', keys().map((b) => b.callback_data).join() === 'st:coop,st:hot,st:bot,st:sec' && (text().match(/tout est en marche/g) || []).length === 2 && /il répond partout/.test(text()) && panel().chat_id == O, keys(), text())
db.bot_pause = [{ chat_id: COOP, paused: true }]; db.feed_switch = [{ key: 'world', stopped: true }, { key: 'hotnews', stopped: true }, { key: 'nas', stopped: true }]; await cb('st:menu')
ok('/stop : l\'etat suit', /Chicken Coop : 🟠 1 rubrique en pause/.test(text()) && /Golden Rooster : 🔴 tout est arrêté/.test(text()) && /Francis : 🟠 1 pause/.test(text()), text())
for (const d of ['st:coop', 'st:hot', 'st:bot', 'st:sec']) { await cb(d); ok(d + ' : sur place, avec un retour', tg.some((t) => t[0] === 'editMessageText') && keys().at(-1).callback_data === 'st:menu' && long(), keys()) }

// -- Mode secretaire
const hook = {}, f1 = globalThis.fetch
globalThis.fetch = async (u, o = {}) => { u = String(u)
  if (u.endsWith('/getWebhookInfo')) return Response.json({ ok: true, result: { url: 'https://bot', max_connections: 9, allowed_updates: hook.types } })
  if (u.endsWith('/setWebhook')) { hook.set = JSON.parse(o.body); hook.types = hook.set.allowed_updates; return Response.json(hook.refus ? { ok: false, description: 'Bad Request' } : { ok: true }) }
  return f1(u, o) }
hook.types = ['message', 'callback_query', 'chat_join_request']; db.business_connections = []
await cb('st:sec'); ok('mode secretaire : pas relie', /🔴 pas relié/.test(text()) && has('st:sec:on') && !hook.set, text())
await cb('st:sec:on', 42); ok('active par un autre : rien', !hook.set, hook)
await cb('st:sec:on'); ok('active : le bot garde son code secret et ses reglages', /^[\w-]{16,}$/.test(hook.set?.secret_token || '') && hook.set.url === 'https://bot' && hook.set.max_connections === 9 && ['message', 'callback_query', 'chat_join_request', 'business_message', 'business_connection'].every((t) => hook.set.allowed_updates.includes(t)) && /C'est activé/.test(text()) && /Chatbots/.test(text()), hook.set, text())
db.business_connections = [{ is_enabled: true, can_reply: true }]; await cb('st:sec'); ok('relie : actif', /🟢 actif/.test(text()), text())
db.bot_pause = [{ chat_id: 0, paused: true }]; await cb('st:sec'); ok('conversations privees coupees : en pause', /⏸️ en pause/.test(text()), text())
hook.refus = true; await cb('st:sec:on'); ok('refus de Telegram : dit pourquoi', /Telegram refuse : Bad Request/.test(text()), text())

// -- Reponses de Francis
reset(); await cb('st:bot')
ok('reponses de Francis : les quatre choix et la liste', ['pb:coop:1', 'pb:ask:coop', 'pb:dm:1', 'pb:ask:dm', 'pb:list'].every(has) && /Où veux-tu l'arrêter/.test(text()), keys(), text())
ok('rien n\'est arrete tant que le owner n\'a pas choisi', !db.bot_pause.length && !db.user_pause.length, db.bot_pause)
await cb('pb:coop:1'); ok('tout le Chicken Coop : arrete, sur place', db.bot_pause.length === 1 && db.bot_pause[0].chat_id === COOP && db.bot_pause[0].paused === true && tg.some((t) => t[0] === 'editMessageText') && has('pb:coop:0') && /Chicken Coop : ⏸️/.test(text()), db.bot_pause, text())
await cb('pb:dm:1'); ok('toutes les conversations privees : arretees', db.bot_pause.some((r) => r.chat_id === 0 && r.paused) && /secrétaire se tait aussi/.test(text()) && has('pb:dm:0'), db.bot_pause, text())
await cb('pb:ask:coop'); ok('une personne du groupe : pseudo demande', pend() === 'stopuser:chickencoop' && /pseudo/.test(text()), pend(), text())
await msg({ text: 'ce n\'est pas un pseudo' }); ok('pseudo illisible : on attend toujours', pend() === 'stopuser:chickencoop' && !db.user_pause.length && /n'est pas un pseudo/.test(text()), pend(), text())
await msg({ text: '@Jean_Test' }); ok('pseudo recu : coupe dans le groupe, liste affichee', db.user_pause[0]?.scope === 'chickencoop' && db.user_pause[0].username === 'jean_test' && !pend() && has('pb:go:coop:jean_test'), db.user_pause, keys())
await cb('pb:ask:dm'); await msg({ text: 'https://t.me/marie_t' }); ok('une personne en prive, par son lien', db.user_pause.some((u) => u.scope === 'dm' && u.username === 'marie_t'), db.user_pause)
await cb('pb:list'); ok('liste : les quatre arrets, un bouton pour chacun', ['pb:go:coop', 'pb:go:dm', 'pb:go:coop:jean_test', 'pb:go:dm:marie_t', 'pb:menu'].every(has) && long(), keys())
await cb('pb:go:coop:jean_test'); ok('relancer une personne : elle seule', !db.user_pause.some((u) => u.username === 'jean_test') && db.user_pause.length === 1 && db.bot_pause.every((r) => r.paused) && !has('pb:go:coop:jean_test') && has('pb:go:dm:marie_t'), db.user_pause, keys())
await cb('pb:go:coop'); await cb('pb:go:dm'); await cb('pb:go:dm:marie_t'); ok('tout relance : liste vide', db.bot_pause.every((r) => !r.paused) && !db.user_pause.length && /Nulle part/.test(text()), db.bot_pause, text())
await cb('pb:ask:dm'); await cb('pb:menu'); ok('annuler : plus aucun pseudo attendu', !pend(), pend())
db.user_pause = [{ scope: 'dm', username: 'vieux', paused: true }]; await cb('unpause:dm:vieux'); ok('bouton d\'une ancienne liste : marche encore', !db.user_pause.length, db.user_pause)
reset(); await msg({ text: '/stop' }, 42); await cb('st:bot', 42); await cb('pb:coop:1', 42); ok('un autre que le owner : rien', !db.bot_pause.length && !/réponses de Francis/i.test(text()), db.bot_pause, text())
await send({ message: { message_id: 1, date: 1, chat: { id: COOP, type: 'supergroup' }, from: { id: O, first_name: 'F' }, text: '/stop@FrancisLeCoqBot' } }); ok('tape dans le groupe : le panneau arrive en prive, la commande disparait', panel().chat_id == O && has('st:bot') && tg.some((t) => t[0] === 'deleteMessage' && t[1].chat_id === COOP), panel())

// -- Publications automatiques
reset(); await cb('st:coop')
ok('Chicken Coop : les sept rubriques', ['general', 'fr', 'hotwings', 'world', 'crypto', 'f1', 'motogp'].every((k) => has('sw:coop:' + k + '=1')) && has('sw:coop:*=1') && !has('sw:coop:*=0'), keys())
await cb('sw:coop:world=1'); ok('World Roost arrete', db.feed_switch.length === 1 && db.feed_switch[0].key === 'world' && db.feed_switch[0].stopped === true && has('sw:coop:world=0') && has('sw:coop:*=0') && /World Roost<\/b> : plus rien ne part/.test(text()), db.feed_switch, text())
await cb('sw:coop:world=1'); ok('double appui : toujours arrete', db.feed_switch[0].stopped === true && db.feed_switch.length === 1, db.feed_switch)
await cb('sw:coop:world=0'); ok('relance', db.feed_switch[0].stopped === false && has('sw:coop:world=1'), db.feed_switch)
await cb('sw:coop:*=1'); ok('tout arreter', db.feed_switch.filter((s) => s.stopped).length === 7 && !has('sw:coop:*=1'), db.feed_switch)
await cb('sw:coop:*=0'); ok('tout relancer', !db.feed_switch.some((s) => s.stopped), db.feed_switch)
db.feed_switch = [{ key: 'nas:12', label: 'SujetB', stopped: false }, { key: 'nas:7', label: 'SujetA', stopped: true }]
await cb('st:hot'); ok('Golden Rooster : Hot News, images, et chaque sujet du NAS par son nom', ['hotnews=1', 'nas=1', 'nas:12=1', 'nas:7=0'].every((k) => has('sw:hot:' + k)) && !has('sw:hot:world=1') && /Golden Rooster/.test(text()), keys())
await cb('sw:hot:nas:12=1'); ok('un sujet du NAS arrete, son nom reste', db.feed_switch.find((s) => s.key === 'nas:12').stopped && db.feed_switch.find((s) => s.key === 'nas:12').label === 'SujetB', db.feed_switch)
await cb('sw:hot:nas=1'); ok('toutes les images arretees : le detail se cache', has('sw:hot:nas=0') && !has('sw:hot:nas:12=0'), keys())
await cb('sw:hot:*=0'); ok('tout relancer : le detail cache aussi', !db.feed_switch.some((s) => s.stopped), db.feed_switch)
await cb('sw:hot:*=1'); ok('tout arreter : les deux grandes rubriques', db.feed_switch.filter((s) => s.stopped).map((s) => s.key).sort().join() === 'hotnews,nas', db.feed_switch)
ok('Golden Rooster : aucune case de plateforme, rouge si arrete', !keys().some((b) => /cases/.test(b.callback_data)) && keys().some((b) => b.text === '🔴 🌶️ Hot News') && !/partiel/.test(text()), keys(), text())

// -- /stop, plateforme par plateforme. Cases : Telegram 1, X 2, Threads 4, Facebook 8, Instagram 16.
const row = (key) => db.feed_switch.find((s) => s.key === key), lamp = (name) => keys().find((b) => b.text.includes(name))?.text.split(' ')[0]
const copies = (...tags) => { db.social_queue = tags.map((copy, id) => ({ id, fn: 'threads', body: { text: 'T', copy } })) }, waiting = () => db.social_queue.map((q) => q.body.copy).join()
reset(); copies(); await cb('st:coop')
ok('cases : toutes cochees au depart, sous « Tout arrêter »', ['Toutes les plateformes', 'Telegram', 'X', 'Threads', 'Facebook', 'Instagram'].every((n) => keys().some((b) => b.text === '✅ ' + n)) && keys().findIndex((b) => /Tout arrêter/.test(b.text)) < keys().findIndex((b) => /Toutes les/.test(b.text)) && has('sw:coop:cases=0') && has('sw:coop:cases=29'), keys())
await cb('sw:coop:cases=29'); ok('X decoche : lui seul, rien n\'est encore arrete', keys().some((b) => b.text === '⬜ X') && keys().some((b) => b.text === '⬜ Toutes les plateformes') && keys().filter((b) => /^✅/.test(b.text)).length === 4 && has('sw:coop:cases=31') && has('sw:coop:world=1:29') && !db.feed_switch.length, keys())
await cb('sw:coop:cases=0'); ok('tout decoche : demande d\'en cocher une', /Coche au moins une plateforme/.test(text()) && !keys().some((b) => /Tout arrêter|Tout relancer/.test(b.text)) && has('sw:coop:cases=2'), text(), keys())
await cb('sw:coop:world=1:0'); ok('rubrique touchee sans case : rien ne s\'arrete', !db.feed_switch.length && /Aucune plateforme/.test(text()), text())
copies('world-x', 'world-threads', 'world-facebook', 'fr-x'); await cb('sw:coop:world=1:6')
ok('World Roost arrete sur X et Threads : orange', row('world').stopped === false && row('world').nets.join() === 'x,threads' && lamp('World Roost') === '🟠' && lamp('French Coop') === '🟢' && /arrêté sur X et Threads\./.test(text()) && /<i>arrêté sur X et Threads<\/i>/.test(text()), db.feed_switch, text())
ok('leurs copies en attente sont annulees, pas les autres', waiting() === 'world-facebook,fr-x' && /annulé \(2\)/.test(text()), waiting(), text())
ok('les cases restent, le meme bouton relance', has('sw:coop:world=0:6') && has('sw:coop:*=0:6') && keys().some((b) => b.text === '⏸️ Tout arrêter sur X et Threads') && long(), keys())
await cb('sw:coop:world=0:2'); ok('X relance, Threads reste arrete', row('world').nets.join() === 'threads' && lamp('World Roost') === '🟠' && /c'est reparti sur X/.test(text()), db.feed_switch, text())
await cb('sw:coop:world=1'); ok('tout coche : arret total, rouge', row('world').stopped === true && !row('world').nets.length && lamp('World Roost') === '🔴' && /plus rien ne part/.test(text()), db.feed_switch)
await cb('sw:coop:world=0:1'); ok('arret total, puis Telegram seul relance : orange', row('world').stopped === false && row('world').nets.join() === 'x,threads,facebook,instagram' && lamp('World Roost') === '🟠', db.feed_switch)
await cb('sw:coop:world=0'); ok('relance partout : vert', !row('world').nets.length && lamp('World Roost') === '🟢', db.feed_switch)
await cb('sw:coop:general=1:2'); ok('General sur X : le dit, rien ne change', !row('general') && /General<\/b> ne part que sur Telegram/.test(text()), text())
await cb('sw:coop:general=1:1'); ok('General sur Telegram : c\'est un arret total', row('general').stopped === true && lamp('General') === '🔴', db.feed_switch)
await cb('sw:coop:crypto=1:15'); ok('Crypto est aussi sur Instagram : quatre arrets sur cinq, orange', row('crypto').stopped === false && lamp('Crypto Coop') === '🟠', db.feed_switch)
await cb('sw:coop:crypto=1:31'); ok('Crypto arretee sur les cinq : rouge', row('crypto').stopped === true && lamp('Crypto Coop') === '🔴', db.feed_switch)
reset(); copies('fr-facebook', 'crypto-facebook', 'crypto-x'); await cb('sw:coop:*=1:8'); ok('tout arreter sur Facebook : les trois rubriques concernees', db.feed_switch.map((s) => s.key + '-' + s.nets).sort().join() === 'crypto-facebook,fr-facebook,world-facebook' && waiting() === 'crypto-x' && /Tout est arrêté sur Facebook/.test(text()) && lamp('General') === '🟢', db.feed_switch, text())
await cb('sw:coop:*=0:8'); ok('tout relancer sur Facebook', db.feed_switch.every((s) => !s.stopped && !s.nets.length) && !has('sw:coop:*=0:8'), db.feed_switch)
reset(); await cb('sw:coop:world=1:2', 42); ok('cases d\'un autre que le owner : rien', !db.feed_switch.length, db.feed_switch)

reset(); await msg({ text: '/stop' }, 42); await cb('sw:coop:world=1', 42); ok('un autre que le owner : rien', !db.feed_switch.length, db.feed_switch)
await msg({ text: '/stop' }); await cb('sw:coop:inconnu=1'); ok('rubrique inconnue : rien d\'enregistre', !db.feed_switch.length, db.feed_switch)

// -- /focus
reset(); await msg({ text: '/focus' })
ok('/focus : cinq rubriques et la liste', ['world', 'fr', 'crypto', 'f1', 'motogp'].every((k) => has('fo:in:' + k)) && has('fo:list'), keys())
await cb('fo:in:world'); ok('rubrique choisie : le sujet est demande', pend() === 'focus:world' && /Quel sujet/.test(text()), pend(), text())
await msg({ text: 'x' }); ok('trop court : on attend toujours', pend() === 'focus:world' && !db.news_focus.length, pend())
await msg({ text: 'Frappes américaines à Cuba <ca>' }); const id = db.news_focus[0]?.id
ok('sujet recu : duree demandee, rien d\'actif encore', db.news_focus[0]?.subject === 'Frappes américaines à Cuba <ca>' && db.news_focus[0].area === 'world' && !db.news_focus[0].until && [6, 12, 24, 48, 72, 168, 0].every((h) => has('fo:for:' + id + ':' + h)) && !pend() && /&lt;ca&gt;/.test(text()), db.news_focus, keys(), text())
await cb('fo:for:' + id + ':24'); const left = Date.parse(db.news_focus[0].until) - Date.now()
ok('24 h : actif, prochain creneau annonce', Math.abs(left - 864e5) < 60000 && /Prochain créneau/.test(text()) && has('fo:list'), db.news_focus, text())
await cb('fo:for:' + id + ':168'); ok('ancien message, deuxieme duree : rien ne change', Math.abs(Date.parse(db.news_focus[0].until) - Date.now() - 864e5) < 60000, db.news_focus)
await msg({ text: '/focus Mondial des clubs @FIFA' }); const id2 = db.news_focus.at(-1).id
ok('/focus <sujet> : rubrique demandee, majuscules gardees', db.news_focus.at(-1).subject === 'Mondial des clubs @FIFA' && has('fo:in:fr:' + id2), db.news_focus, keys())
await cb('fo:in:fr:' + id2); ok('puis duree', db.news_focus.at(-1).area === 'fr' && has('fo:for:' + id2 + ':0'), db.news_focus, keys())
await cb('fo:for:' + id2 + ':0'); ok('sans limite', db.news_focus.at(-1).until.startsWith('2100') && /jusqu'à ce que tu l'enlèves/.test(text()), db.news_focus, text())
await cb('fo:list'); ok('liste : les deux sujets, avec leur fin', has('fo:del:' + id) && has('fo:del:' + id2) && /Cuba/.test(text()) && /jusqu'au /.test(text()) && long(), keys(), text())
await cb('fo:del:' + id); ok('supprime : lui seul', db.news_focus.length === 1 && db.news_focus[0].id === id2 && !has('fo:del:' + id), db.news_focus)
db.feed_switch = [{ key: 'crypto', stopped: true }]; await msg({ text: '/focus Bitcoin à 200 000' }); const id3 = db.news_focus.at(-1).id; await cb('fo:in:crypto:' + id3); await cb('fo:for:' + id3 + ':24')
ok('rubrique arretee : le dit', /rubrique est arrêtée/.test(text()), text())
await msg({ text: '/focus Grille de départ' }); const id4 = db.news_focus.at(-1).id; await cb('fo:no:' + id4); ok('annuler : ligne en attente effacee', !db.news_focus.some((f) => f.id === id4), db.news_focus)
await msg({ text: '/focus Test' }, 42); ok('un autre que le owner : rien', !db.news_focus.some((f) => f.subject === 'Test'), db.news_focus)

fin()
