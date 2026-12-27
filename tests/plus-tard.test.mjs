// « Publier plus tard » : /post et actus, puis envoi a l'heure dite ; /postprog retire.
import { bg, btn, calls, cb, clear, db, last, msg, O, ok, pend, said, tg, vide, fin } from './outils/complet.mjs'

let prog; Deno.serve = (h) => { prog = h }; await import('./.build/post-prog.mjs')
const FR = '🚨 Zaza quitte la télé\n\nElle l\'a dit <b>hier</b>.', EN = '🚨 Zaza leaves TV\n\nShe said so.', D = () => db.publish_drafts[0], S = () => db.scheduled_posts[0]
const ALL = 1 | 2 | 4 | 8, COOP = 1 | 2 | 1 << 8, data = (b) => b.map((x) => x.callback_data).join(), edited = () => tg.filter((t) => t[0] === 'editMessageText').at(-1)?.[1]
const draft = (o = {}) => { clear(); db.publish_drafts = [{ id: 9, en: EN, fr: FR, home: 'en', html: true, thread_id: 2290, photo_file_id: 'PHOTO', log_slot: 'people', log_text: 'Zaza quitte la télé Elle l\'a dit hier.', sources: null, claimed_at: null, ...o }] }
const cases = { text: '🖼️ Avec la photo.\n\n🎯 Où veux-tu publier ?' }, quand = { text: '🗓 Quand faut-il publier ?\nTelegram' }
const post = () => tg.filter((t) => t[0].startsWith('send') && String(t[1].chat_id) !== String(O)).at(-1)?.[1]
const due = async () => { S().publish_at = new Date(Date.now() - 1000).toISOString(); vide(); tg.length = 0; await prog(new Request('http://x', { method: 'POST', headers: { 'x-cron-secret': 'cs' }, body: JSON.stringify({ id: S().id }) })); for (const p of bg) await p }

// -- Le bouton
for (const [slot, name] of [['people', '/people'], ['x_post', '/x'], ['racing_f1_news', '/f1'], ['wr_demand', '/worldroost'], ['post', '/fun']]) {
  draft({ log_slot: slot }); await cb('nw:txt:9', O, { text: 'Aperçu — ' + name }); const b = btn(), i = b.findIndex((x) => /^🚀 Publier/.test(x.text))
  ok(name + ' : « Publier plus tard » juste sous « Publier »', b[i + 1]?.text === '🗓 Publier plus tard' && b[i + 1].callback_data === b[i].callback_data.replace('prgo', 'prlater'), b)
}
clear(); await msg({ text: '/post Salut les amis' }); ok('/post : rien de coche, ni l\'un ni l\'autre', !/prgo|prlater/.test(data(btn())), btn())
await cb('pr:' + D().id + ':2', O, cases); ok('/post : une case cochee, les deux', /prgo:\d+:2,prlater:\d+:2/.test(data(tg.find((t) => t[0] === 'editMessageReplyMarkup')[1].reply_markup.inline_keyboard.flat())))

// -- /fun : le lien du post reste, pour recuperer la video
const fun = { text: '😂 Le post fun', reply_markup: { inline_keyboard: [[{ text: '🖼️ Publier avec image', callback_data: 'nw:img:9' }], [{ text: '📝 Publier sans image', callback_data: 'nw:txt:9' }], [{ text: '👀 Voir le post', url: 'https://x.com/a/status/1' }, { text: '🔁 Une autre idée', callback_data: 'tr:fun' }]] } }
const left = () => tg.find((t) => t[0] === 'editMessageReplyMarkup')?.[1].reply_markup.inline_keyboard.flat().map((b) => b.url || b.callback_data).join()
draft({ log_slot: 'post', thread_id: 0 }); await cb('nw:img:9', O, fun); ok('/fun avec image : le post reste lisible, le fichier est attendu', left() === 'https://x.com/a/status/1,tr:fun' && /Envoie-moi ta photo, ta vidéo/.test(said()) && pend() === 'nw:9' && !edited(), tg)
await cb('nw:txt:9', O, fun); ok('/fun sans image : General deja coche', btn().some((b) => b.text === '✅ 💬 General') && left() === 'https://x.com/a/status/1,tr:fun', btn())
await cb('tr:fun', O, fun); ok('une autre idee : la premiere reste publiable', left() === 'nw:img:9,nw:txt:9,https://x.com/a/status/1' && /autre idée/.test(said()), left())
draft({ log_slot: 'post' }); await cb('pd:no:9', O, {}); ok('/fun annule : pas un sujet refuse', !db.daily_news_log.length && !D(), db.daily_news_log)

// -- La question remplace les cases, et le choix reste modifiable
draft(); await cb('prlater:9:' + COOP, O, cases); let e = edited()
ok('question sur place, avec les lieux', e.message_id === 7 && /Quand faut-il publier/.test(e.text) && /French Coop/.test(e.text) && /Threads/.test(e.text) && !said() && pend() === `later:9:${COOP}:7`, e, pend())
ok('maintenant, changer, annuler', data(e.reply_markup.inline_keyboard.flat()) === `prgo:9:${COOP},prback:9:${COOP},pd:no:9`, e.reply_markup)
await cb('prback:9:' + COOP, O, quand); e = edited(); ok('changer : les cases reviennent, plus de date attendue', /Avec la photo.\n\n🎯 Où veux-tu/.test(e.text) && /prgo:9:/.test(data(e.reply_markup.inline_keyboard.flat())) && !pend() && D() && !D().claimed_at, e, pend())
await cb('prlater:9:' + COOP, 42, cases); ok('un autre que le owner : rien', !pend() && !tg.some((t) => t[0] !== 'answerCallbackQuery'), tg)
draft(); await cb('prlater:9:' + ALL, O, cases); await cb('prgo:9:' + ALL, O, quand); ok('finalement tout de suite : parti une fois, rien de programme', post()?.caption === EN && !db.scheduled_posts.length && !D() && !pend() && /^🚀 Publication/.test(edited().text), tg.map((t) => t[0]), pend())
await msg({ text: 'demain 9h' }); ok('la date envoyee ensuite ne programme rien', !db.scheduled_posts.length, db.scheduled_posts)
draft(); await cb('prlater:9:' + ALL, O, cases); await cb('pd:no:9', O, quand); ok('annuler', !D() && !pend() && /annulée/.test(said()), pend(), said())

// -- La date
draft(); await cb('prlater:9:' + COOP, O, cases); await msg({ text: 'bof' }); ok('date illisible : redemandee', /pas compris/.test(said()) && pend() === `later:9:${COOP}:7` && D() && !D().claimed_at, said(), pend())
await msg({ text: 'demain 9h' }); ok('actu programmee', S()?.places === COOP && S().media === 'PHOTO' && S().fr === FR && S().en === EN && S().text === FR.replace(/<\/?b>/g, '') && S().news.title === 'Actu people' && S().news.slot === 'people' && !D() && !pend(), S())
ok('confirmation : date, lieux, conseil, boutons ; cases retirees', /Programmé : .* à 9h00/.test(said()) && /French Coop/.test(said()) && /Si l'info change/.test(said()) && /pl:when:\d+,pl:where:\d+,pl:del:\d+/.test(data(btn())) && tg.some((t) => t[0] === 'editMessageReplyMarkup' && t[1].message_id === 7 && !t[1].reply_markup.inline_keyboard.length), said())
await msg({ text: '/postlist' }); ok('/postlist : actu reconnaissable', /Actu people/.test(said()) && /Zaza quitte la télé/.test(said()) && /pl:see/.test(data(btn())), said())
await cb('pl:where:' + S().id); ok('changer ou publier', /pp:/.test(data(btn())) && !/prlater/.test(data(btn())), btn()); await cb('ppgo:' + S().id + ':2'); ok('enregistre sans retoucher les textes', S().places === 2 && S().fr === FR && S().en === EN && /C'est noté/.test(said()), S(), said())
await cb('pl:when:' + S().id); await msg({ text: 'dans 2h' }); ok('reprogrammer', Math.abs(Date.parse(S().publish_at) - Date.now() - 72e5) < 9e4 && /Programmé/.test(said()), S(), said())

// -- A l'heure dite
await cb('ppgo:' + S().id + ':' + COOP); await due(); const log = db.daily_news_log
ok('publiee : French Coop en francais, avec la photo', post()?.message_thread_id === 2290 && post().caption === FR && post().photo === 'PHOTO' && !S(), post())
ok('memoire des actus, pas celle des posts', log.length === 1 && log[0].slot === 'people' && /Zaza/.test(log[0].summary), log)
const text = JSON.stringify([db.post_reports, calls, db.social_queue]); ok('reseaux en francais, bilan a son nom', /Zaza quitte/.test(text) && !/Zaza leaves/.test(text) && /Actu people \(envoi programmé\)/.test(text), text)
draft({ thread_id: 0 }); await cb('prlater:9:1', O, cases); await msg({ text: 'demain 9h' }); await due(); ok('General : anglais d\'abord, comme en direct', post()?.caption === EN, post())
draft({ thread_id: 0, log_slot: 'post', photo_file_id: null }); await cb('prlater:9:1', O, cases); await msg({ text: 'demain 9h' }); ok('/fun : pas de conseil d\'actu', !/Si l'info change/.test(said()), said()); await due(); ok('/fun : francais d\'abord, compte comme un post', post()?.text === FR && db.daily_news_log[0].slot === 'post', post(), db.daily_news_log)

// -- /post
clear(); await msg({ text: '/post Salut les amis' }); const id = D().id; await cb('prlater:' + id + ':3', O, { text: '🎯 Où veux-tu publier ?' }); ok('/post : annuler un post, pas une actu', data(edited().reply_markup.inline_keyboard.flat()).endsWith('prno:' + id), edited())
await msg({ text: 'demain 9h' }); ok('/post programme tel quel', S()?.text === 'Salut les amis' && !S().news && [S().fr, S().en].includes('Salut les amis') && !/Si l'info/.test(said()), S())
await due(); ok('puis publie', /Salut les amis/.test(JSON.stringify(post())) && db.daily_news_log[0].slot === 'post', post(), db.daily_news_log)

// -- /postprog
clear(); await msg({ text: '/postprog Salut' }); ok('/postprog : retire, dit quoi faire', /n'existe plus/.test(said()) && /Publier plus tard/.test(said()) && !db.scheduled_posts.length && !D(), said())
await msg({ text: '/commandes' }); ok('/commandes : plus de /postprog', !/postprog/.test(said()) && /tout de suite ou plus tard/.test(said()) && tg.filter((t) => t[0] === 'sendMessage').every((t) => t[1].text.length < 4096), said().length)
await msg({ text: '/postlist' }); ok('/postlist vide : dit comment faire', /Rien de programmé/.test(said()) && /Publier plus tard/.test(said()), said())
fin()
