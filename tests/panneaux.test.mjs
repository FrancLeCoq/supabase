// /stopbot, /stop, /stophot, /focus : panneaux du owner, dans son chat prive.
import { cb, db, msg, O, ok, pend, send, tg, fin } from './outils/complet.mjs'

const COOP = -1003842240104, TABLES = ['admin_pending', 'bot_pause', 'user_pause', 'feed_switch', 'news_focus']
const reset = () => TABLES.forEach((t) => { db[t] = [] })
// Dernier panneau, envoye ou modifie sur place.
const panel = () => tg.filter((t) => /^(sendMessage|editMessageText)$/.test(t[0])).at(-1)?.[1] || {}
const keys = () => (panel().reply_markup?.inline_keyboard || []).flat(), has = (data) => keys().some((b) => b.callback_data === data), text = () => panel().text || ''
const long = () => keys().every((b) => Buffer.byteLength(b.callback_data) <= 64)

// -- /stopbot
reset(); await msg({ text: '/stopbot' })
ok('/stopbot : les quatre choix et la liste', ['pb:coop:1', 'pb:ask:coop', 'pb:dm:1', 'pb:ask:dm', 'pb:list'].every(has) && /Où veux-tu l'arrêter/.test(text()), keys(), text())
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
for (const c of ['/stopbotuser', '/stopbotchickencoopuser', '/stopbotchickencoop']) { await msg({ text: c }); ok(c + ' : meme panneau', has('pb:coop:1') && !db.bot_pause.some((r) => r.paused), text()) }
for (const c of ['/playbot', '/playbotuser', '/playbotchickencoop', '/playbotchickencoopuser']) { await msg({ text: c }); ok(c + ' : la liste', has('pb:menu') && /Où Francis est arrêté/.test(text()), text()) }
db.user_pause = [{ scope: 'dm', username: 'vieux', paused: true }]; await cb('unpause:dm:vieux'); ok('bouton d\'une ancienne liste : marche encore', !db.user_pause.length, db.user_pause)
reset(); await msg({ text: '/stopbot' }, 42); await cb('pb:coop:1', 42); ok('un autre que le owner : rien', !db.bot_pause.length && !/réponses de Francis/.test(text()), db.bot_pause, text())
await send({ message: { message_id: 1, date: 1, chat: { id: COOP, type: 'supergroup' }, from: { id: O, first_name: 'F' }, text: '/stopbot@FrancisLeCoqBot' } }); ok('tape dans le groupe : le panneau arrive en prive', panel().chat_id === O && has('pb:list'), panel())

// -- /stop et /stophot
reset(); await msg({ text: '/stop' })
ok('/stop : les sept rubriques', ['general', 'fr', 'hotwings', 'world', 'crypto', 'f1', 'motogp'].every((k) => has('sw:coop:' + k + '=1')) && has('sw:coop:*=1') && !has('sw:coop:*=0'), keys())
await cb('sw:coop:world=1'); ok('World Roost arrete', db.feed_switch.length === 1 && db.feed_switch[0].key === 'world' && db.feed_switch[0].stopped === true && has('sw:coop:world=0') && has('sw:coop:*=0') && /World Roost<\/b> : plus rien ne part/.test(text()), db.feed_switch, text())
await cb('sw:coop:world=1'); ok('double appui : toujours arrete', db.feed_switch[0].stopped === true && db.feed_switch.length === 1, db.feed_switch)
await cb('sw:coop:world=0'); ok('relance', db.feed_switch[0].stopped === false && has('sw:coop:world=1'), db.feed_switch)
await cb('sw:coop:*=1'); ok('tout arreter', db.feed_switch.filter((s) => s.stopped).length === 7 && !has('sw:coop:*=1'), db.feed_switch)
await cb('sw:coop:*=0'); ok('tout relancer', !db.feed_switch.some((s) => s.stopped), db.feed_switch)
db.feed_switch = [{ key: 'nas:12', label: 'SujetB', stopped: false }, { key: 'nas:7', label: 'SujetA', stopped: true }]
await msg({ text: '/stophot' }); ok('/stophot : Hot News, images, et chaque sujet du NAS par son nom', ['hotnews=1', 'nas=1', 'nas:12=1', 'nas:7=0'].every((k) => has('sw:hot:' + k)) && !has('sw:hot:world=1') && /Golden Rooster/.test(text()), keys())
await cb('sw:hot:nas:12=1'); ok('un sujet du NAS arrete, son nom reste', db.feed_switch.find((s) => s.key === 'nas:12').stopped && db.feed_switch.find((s) => s.key === 'nas:12').label === 'SujetB', db.feed_switch)
await cb('sw:hot:nas=1'); ok('toutes les images arretees : le detail se cache', has('sw:hot:nas=0') && !has('sw:hot:nas:12=0'), keys())
await cb('sw:hot:*=0'); ok('tout relancer : le detail cache aussi', !db.feed_switch.some((s) => s.stopped), db.feed_switch)
await cb('sw:hot:*=1'); ok('tout arreter : les deux grandes rubriques', db.feed_switch.filter((s) => s.stopped).map((s) => s.key).sort().join() === 'hotnews,nas', db.feed_switch)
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

// -- Annuaire
reset(); await msg({ text: '/commandes' }); const all = tg.filter((t) => t[0] === 'sendMessage').map((t) => t[1].text)
ok('/commandes : les quatre commandes, plus les anciennes, sous la limite de Telegram', all.every((t) => t.length <= 4096) && ['/stopbot —', '/stop —', '/stophot —', '/focus —'].every((c) => all.join('').includes(c)) && !/playbot|stopbotuser|stopbotchicken/.test(all.join('')), all.map((t) => t.length))
await msg({ text: '/horaires' }); ok('/horaires : sous la limite', text().length <= 4096 && /\/focus/.test(text()), text().length)
fin()
