// Resultats et calendriers de course publies partout, et « Retoucher le texte » d'une actu (retouch.ts).
import { bg, btn, calls, cb, clear, db, F, fin, last, msg, O, ok, pend, said, tg, vide } from './outils/complet.mjs'

let prog; Deno.serve = (h) => { prog = h }; await import('./.build/post-prog.mjs')
const { pub } = await import('./.build/nm.mjs')
const D = () => db.publish_drafts[0], S = () => db.scheduled_posts[0], F1 = 1 | 5 << 8, ALL = 2 | 4 | 8 | 16, data = (b) => b.map((x) => x.callback_data).join(), texts = (b) => b.map((x) => x.text).join()
const edited = () => tg.filter((t) => t[0] === 'editMessageText').at(-1)?.[1], group = (x = tg) => x.filter((t) => t[0].startsWith('send') && String(t[1].chat_id) !== String(O)).at(-1)?.[1]
const sent = () => calls.filter((c) => c[0] === 'call_fn').map((c) => c[1]), nets = () => JSON.stringify([db.post_reports, sent(), db.social_queue])
// Telegram rend un numero a chaque photo ; l'IA repond ce que le test demande.
const f0 = globalThis.fetch; let n = 0, ai = () => '', asked = [], drawn = [], draws = true
globalThis.fetch = async (u, o = {}) => { u = String(u)
  if (u.includes('sendPhoto')) { const v = o.body instanceof FormData ? Object.fromEntries(o.body) : JSON.parse(o.body); tg.push(['sendPhoto', v]); return Response.json({ ok: true, result: { message_id: 71, photo: [{ file_id: 'IMG' + ++n }] } }) }
  if (u.endsWith('/functions/v1/photo-title')) { const b = JSON.parse(o.body); if (b.look) return Response.json({ spots: [] }); drawn.push(b); return draws ? new Response(new Uint8Array(9)) : new Response('', { status: 502 }) }
  if (u.includes('googleapis')) { const p = JSON.parse(o.body).contents[0].parts[0].text; asked.push(p); const text = /proofreader/.test(p) ? 'OK' : ai(p, asked.filter((x) => !/proofreader/.test(x)).length); return Response.json({ candidates: [{ content: { parts: [{ text }] } }] }) }
  return f0(u, o) }
const png = { bytes: new Uint8Array(9), mime: 'image/png' }, EN = '🏎️ F1 2027 — 24 race weekends left, 10 with a sprint 🏁', FR = '🏎️ F1 2027 — 24 week-ends de course à venir, dont 10 avec sprint 🏁'
const race = async (o = {}) => { clear(); db.social_queue = []; tg.length = 0; n = 0; await pub.sendDraft('1:T', { en: EN, fr: FR, html: false, threadId: 1631, photo: png, label: '🏎️ F1 · Week-ends restants', ...o }); return D().id }

// -- Courses : meme choix des reseaux que les actus
let id = await race()
ok('apercu : « Publier », « Annuler », rien a faire a la main', data(btn()) === `nw:keep:${id},pd:no:${id}` && !btn().some((b) => b.url || b.copy_text) && /Aperçu — 🏎️ F1 · Week-ends restants/.test(last().text), btn())
const apercu = { text: 'Aperçu — 🏎️ F1 · Week-ends restants' }
await cb('nw:keep:' + id, O, apercu)
ok('« Publier » : les reseaux, Instagram compris, et le sujet F1 deja coche', /Avec la photo/.test(said()) && ['Threads', 'X', 'Facebook', 'Instagram', '🗓 Publier plus tard'].every((t) => texts(btn()).includes(t)) && btn().some((b) => b.text === '✅ 🏁 Formula 1') && D().photo_file_id === 'IMG1', btn(), said())
ok('derniere ligne : « Annuler », seul ; au-dessus, l\'image et le texte', JSON.stringify(last().reply_markup.inline_keyboard.slice(-2).map((r) => r.map((b) => b.callback_data))) === JSON.stringify([['nw:back:' + id, 'nw:edit:' + id + ':' + F1], ['pd:no:' + id]]), last().reply_markup)
ok('aucun titre ecrit sur le tableau', !drawn.length)
await cb('prgo:' + id + ':' + (F1 | ALL), O, { text: '🖼️ Avec la photo.' })
ok('publie dans son sujet, image intacte, texte sans balises', group()?.photo === 'IMG1' && group().caption === EN && !group().parse_mode && Number(group().message_thread_id) === 1631 && !drawn.length, group(), drawn)
ok('et sur les reseaux, en francais, avec l\'image', /24 week-ends de course/.test(nets()) && !/race weekends left/.test(nets()) && /IMG/.test(nets()) && /F1 · Week-ends restants/.test(nets()) && !/Breaking news/.test(nets()), nets())
ok('pas dans la memoire des actus, rien d\'epingle', !db.daily_news_log.length && !tg.some((t) => t[0] === 'pinChatMessage') && !D(), db.daily_news_log)
id = await race({ pin: true, en: 'Q1 < Q2 & Sprint', fr: 'Q1 < Q2 & Sprint' }); await cb('nw:keep:' + id, O, apercu); await cb('prgo:' + id + ':' + F1, O, { text: 'x' }); ok('prochain week-end : epingle dans son sujet, signes intacts', tg.some((t) => t[0] === 'pinChatMessage' && t[1].message_id === 71) && group().caption === 'Q1 < Q2 & Sprint', tg)
id = await race({ pin: true }); await cb('nw:keep:' + id, O, apercu); await cb('prgo:' + id + ':1', O, { text: 'x' }); ok('publie ailleurs (General) : pas epingle', group() && !tg.some((t) => t[0] === 'pinChatMessage'), tg)
id = await race({ pin: true }); await cb('nw:keep:' + id, O, apercu); await cb('prlater:' + id + ':' + (F1 | 8), O, { text: 'x' }); await msg({ text: 'demain 9h' })
ok('« Publier plus tard »', S()?.media === 'IMG1' && S().news.signed && S().news.html === false && S().news.pin === 1631 && S().news.title === '🏎️ F1 · Week-ends restants', S())
S().publish_at = new Date(Date.now() - 1000).toISOString(); vide(); tg.length = 0; await prog(new Request('http://x', { method: 'POST', headers: { 'x-cron-secret': 'cs' }, body: JSON.stringify({ id: S().id }) })); for (const p of bg) await p
ok('puis publie, epingle, sans second filigrane', group()?.photo === 'IMG1' && !group().parse_mode && tg.some((t) => t[0] === 'pinChatMessage') && !drawn.length && !S(), tg)
id = await race(); await cb('nw:keep:' + id, O, apercu); await cb('nw:back:' + id, O, { text: '🎯' }); await cb('nw:img:' + id, O, { text: '🖼️ On publie' }); ok('changer d\'image : celle du bot reste proposee, sans recherche', /Garder l'image du bot/.test(texts(edited().reply_markup.inline_keyboard.flat())) && !/nw:find/.test(data(edited().reply_markup.inline_keyboard.flat())), edited())
await cb('nw:txt:' + id, O, { text: '🖼️ On publie' }); ok('sans image : possible', !D().photo_file_id && /Sans image/.test(edited().text), edited())
id = await race({ photo: null }); ok('resultat sans image : avec la sienne, ou sans', data(btn()) === `nw:img:${id},nw:txt:${id},pd:no:${id}`, btn())
id = await race(); await cb('pd:no:' + id, O, apercu); ok('annuler', !D() && /annulée/.test(said()) && !db.daily_news_log.length, said())
id = await race(); await cb('pd:img:' + id, O, apercu); ok('bouton d\'un ancien apercu : le nouveau choix', /Où veux-tu publier/.test(said()) && D(), said())

// -- Retoucher le texte
const WAS = '🚨 Lecornu annonce une crise\n\nElle porte sur 30 millions d\'euros &amp; l\'État.', WASEN = '🚨 Lecornu announces a crisis\n\nIt covers 30 million euros &amp; the State.', CREDIT = '📷 <a href="https://c.example/p">Jeanne</a>'
const NEW = '🚨 Lecornu réunit une cellule de crise\n\nElle porte sur 40 millions d\'euros & l\'État.', NEWEN = '🚨 Lecornu calls a crisis meeting\n\nIt covers 40 million euros & the State.'
const draft = (o = {}) => { clear(); db.social_queue = []; asked = []; drawn = []; draws = true; n = 10; db.publish_drafts = [{ id: 9, en: WASEN, fr: WAS, home: 'en', html: true, thread_id: 2290, photo_file_id: null, log_slot: 'french_demand', log_text: 'Lecornu', sources: null, title: null, claimed_at: null, ...o }] }
const COOP = 1 | 1 << 8, panel = { text: '📝 Sans image.\n\n🎯 Où veux-tu publier ?' }, mask = COOP | 2 | 4
const ask = async (m = mask) => cb('nw:edit:9:' + m, O, panel)
ai = () => 'ENGLISH:\n' + NEWEN
draft(); await cb('nw:edit:9:' + mask, 42, panel); ok('un autre que le owner : rien', !pend() && !tg.some((t) => t[0] !== 'answerCallbackQuery'), tg)
await ask(); ok('le texte a copier, sur place, et « Retour »', pend() === `edit:9:${mask}:7` && edited().text.includes('<code>' + WAS + '</code>') && /en français/.test(edited().text) && data(edited().reply_markup.inline_keyboard.flat()) === 'prback:9:' + mask, edited(), pend())
await cb('prback:9:' + mask, O, { text: '✏️ Retoucher' }); ok('« Retour » : memes cases, rien n\'est attendu', !pend() && data(edited().reply_markup.inline_keyboard.flat()).includes('prgo:9:' + mask) && D().fr === WAS, edited())
await ask(); await msg({ text: NEW })
ok('son francais mot pour mot, l\'anglais refait', D().fr === NEW.replace('&', '&amp;') && D().en === NEWEN.replace('&', '&amp;') && !pend(), D())
ok('l\'IA recoit les deux anciennes versions et la sienne', asked[0].includes('Lecornu annonce une crise') && asked[0].includes('announces a crisis') && asked[0].includes('cellule de crise') && !/TITLE ON/.test(asked[0]) && asked.length === 2, asked)
const shown = tg.filter((t) => t[0] === 'sendMessage').map((t) => t[1].text); ok('les deux versions montrees, puis les memes cases', shown.length === 2 && /Texte retouché/.test(shown[0]) && shown[0].indexOf('cellule de crise') < shown[0].indexOf('crisis meeting') && data(btn()).includes('prgo:9:' + mask) && tg.some((t) => t[0] === 'deleteMessage' && t[1].message_id === 7), shown, btn())
await cb('prgo:9:' + mask, O, panel); ok('publie avec le texte retouche', group()?.text === NEW.replace('&', '&amp;') && /cellule de crise/.test(nets()) && !/annonce une crise/.test(nets()), group(), nets())
// Credit de la photo, chiffres, textes longs
draft({ fr: WAS + '\n\n' + CREDIT, en: WASEN + '\n\n' + CREDIT, photo_file_id: 'P' }); await ask(); ok('le credit de la photo n\'est pas a recopier', !/Jeanne/.test(edited().text), edited()); await msg({ text: NEW }); ok('et il reste', D().fr.endsWith('\n\n' + CREDIT) && D().en.endsWith('\n\n' + CREDIT) && D().photo_file_id === 'P', D())
ai = (p, i) => 'ENGLISH:\n' + (i < 2 ? NEWEN.replace('40', '30') : NEWEN); draft(); await ask(); await msg({ text: NEW }); ok('chiffre faux en anglais : refait', asked.some((p) => /same figures/.test(p)) && /40 million/.test(D().en) && !/à vérifier/.test(said()), D(), said())
ai = () => 'ENGLISH:\n' + NEWEN.replace('40', '30'); draft(); await ask(); await msg({ text: NEW }); ok('toujours faux : le owner est prevenu', /Chiffres à vérifier en anglais : 40, 30/.test(said()), said())
ai = () => '**ENGLISH:**\nThe vote is at 11:30 p.m., 24 hours after the 9 a.m. one.'; draft(); await ask(); await msg({ text: 'Le vote est à 23h30, 24 heures après celui de 9h00.' }); ok('les heures anglaises ne sont pas des chiffres perdus', /^The vote/.test(D().en) && !/à vérifier/.test(said()), D(), said())
ai = () => 'ENGLISH:\nA long text.'; draft({ photo_file_id: 'P' }); await ask(COOP | 2 | 8); await msg({ text: 'Un long texte. '.repeat(40) }); ok('trop long pour Threads : sa case disparait', !/Threads/.test(texts(btn())) && data(btn()).includes('prgo:9:' + (COOP | 8)) && /X gratuit/.test(said()), btn(), said())
draft(); await ask(); await msg({ text: 'a'.repeat(4001) }); ok('plus long qu\'un message : redemande', /trop long/.test(said()) && pend() && D().fr === WAS, said())
// L'IA ne repond pas, actu partie, commande
ai = () => 'Sorry'; draft(); await ask(); await msg({ text: NEW }); ok('pas de traduction : rien ne change, le texte reste attendu', D().fr === WAS && D().en === WASEN && pend() === `edit:9:${mask}:7` && /rien n'a changé/.test(said()), D(), said())
ai = () => 'ENGLISH:\n' + NEWEN; await msg({ text: NEW }); ok('renvoye : c\'est bon', /cellule/.test(D().fr) && !pend(), D())
draft(); await ask(); db.publish_drafts = []; await msg({ text: NEW }); ok('actu partie entre-temps : dit clairement', /déjà publiée ou annulée/.test(said()), said())
draft(); await ask(); await cb('pd:no:9', O, panel); ok('annuler : plus rien d\'attendu', !pend() && !D(), pend())
draft(); await ask(); await msg({ text: '/commandes' }); ok('une commande passe normalement', /Tes \d+ commandes/.test(said()) && D().fr === WAS, said())
// Titre de la photo
const TITLE = { fr: 'Une crise à 30 millions', en: 'A 30 million crisis', bare: 'NUE', frPhoto: 'TITREE', enPhoto: 'TITLED', raw: 'BRUTE', by: CREDIT }, WRONG = (t) => (p) => /big letters/.test(p) ? t : 'CHANGED: une crise -> une cellule de crise\nTITLE: NO\nENGLISH:\n' + NEWEN, T = 'FR: Une cellule de crise\nEN: A crisis meeting'
ai = () => 'CHANGED: 30 -> 40\nTITLE: YES\nENGLISH:\n' + NEWEN; draft({ title: TITLE, photo_file_id: 'TITREE' }); await ask(); await msg({ text: NEW }); ok('titre toujours juste : la photo ne bouge pas', D().photo_file_id === 'TITREE' && !drawn.length && /TITLE ON THE PHOTO/.test(asked[0]), D(), drawn)
ai = WRONG(T); draft({ title: TITLE, photo_file_id: 'TITREE' }); await ask(); await msg({ text: NEW }); ok('titre contredit : reecrit sur la photo d\'origine, dans les deux langues', drawn.length === 3 && drawn.every((d) => d.file === 'BRUTE' && /Jeanne/.test(d.credit)) && drawn[0].title === 'Une cellule de crise\nA crisis meeting' && D().title.fr === 'Une cellule de crise' && D().photo_file_id === D().title.frPhoto && D().photo_file_id !== 'TITREE' && /cellule/.test(D().fr), D(), drawn)
draft({ title: TITLE, photo_file_id: 'TITREE' }); draws = false; await ask(); await msg({ text: NEW }); ok('dessin impossible : la photo sans titre, et c\'est dit', D().photo_file_id === 'NUE' && !D().title.frPhoto && /je l'ai enlevé/.test(said()), D(), said())
draft({ title: TITLE, photo_file_id: 'NUE' }); await ask(); await msg({ text: NEW }); ok('titre deja enleve par le owner : il ne revient pas', D().photo_file_id === 'NUE' && !drawn.length && D().title.fr === 'Une cellule de crise', D(), drawn)
ai = WRONG('FR: 30 millions de crise\nEN: A 30 million crisis'); draft({ title: TITLE, photo_file_id: 'TITREE' }); await ask(); await msg({ text: NEW }); ok('nouveau titre avec un chiffre absent du texte : refuse, photo sans titre', D().photo_file_id === 'NUE' && !drawn.length && D().title.fr === '', D())
// Course
ai = () => 'ENGLISH:\n🏎️ F1 2027 is coming <soon>: 24 weekends'; id = await race(); await cb('nw:keep:' + id, O, apercu); await cb('nw:edit:' + id + ':' + F1, O, panel); await msg({ text: '🏎️ La F1 2027 arrive <bientôt> : 24 week-ends' }); ok('programme F1 : retouche aussi, sans balises', D().fr === '🏎️ La F1 2027 arrive <bientôt> : 24 week-ends' && /&lt;bientôt&gt;/.test(said()) && D().photo_file_id === 'IMG1', D(), said())
fin()
