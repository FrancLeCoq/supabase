// Actu prete a publier (/postauto, /people, /fun...) : avec ou sans image, puis les reseaux et le sujet Telegram.
import { net, bg, btn, calls, cb, clear, db, etat, F, fin, last, msg, O, ok, pend, said, tg, U, vid } from './outils/complet.mjs'

const FR = '🚨 Un titre fort\n\nLe reste du sujet.', EN = '🚨 A strong title\n\nThe rest.', CREDIT = '📷 <a href="https://c.example/p">Jeanne, CC BY 4.0</a>', D = () => db.publish_drafts[0]
const X = 4, ALL = 2 | 4 | 8 | 16, F1 = 1 | 5 << 8, COOP = 1 | 1 << 8
const draft = (o = {}) => { clear(); db.publish_drafts = [{ id: 9, en: EN, fr: FR, home: 'en', html: true, thread_id: 1631, photo_file_id: null, log_slot: 'racing_f1_news', log_text: 'Un titre fort', sources: null, claimed_at: null, ...o }] }
const found = { sources: [{ uri: 'https://press.example/a', title: 'press' }, { photo: 'TROUVEE', credit: CREDIT, used: 'https://img.example/z.jpg' }] }
const texts = (b) => b.map((x) => x.text).join(), data = (b) => b.map((x) => x.callback_data).join()
const sent = () => calls.filter((c) => c[0] === 'call_fn').map((c) => c[1]), nets = () => sent().map((j) => j.p_fn + (j.p_body.to ? ':' + j.p_body.to : '')).sort().join()
const preview = { text: 'Aperçu — 🏎️ F1' }, panel = (text = '🖼️ On publie') => ({ text }), photo = { photo: [{ file_id: 'petite' }, { file_id: 'PHOTO' }] }
const ticked = () => btn().filter((b) => b.text.startsWith('✅')).map((b) => b.text.slice(2)).join(), go = () => btn().find((b) => /^🚀/.test(b.text))
const post = () => tg.find((t) => t[0].startsWith('send') && t[1].message_thread_id !== undefined)?.[1]

// -- Apercu : la photo trouvee et son credit attendent a part le choix du owner
const { pub } = await import('./.build/nm.mjs')
clear(); await pub.sendDraft('1:T', { en: EN + '\n\n' + CREDIT, fr: FR + '\n\n' + CREDIT, threadId: 1631, photo: { url: 'https://img.example/z.jpg' }, sources: [{ uri: 'https://press.example/a', title: 'press' }], logSlot: 'racing_f1_news', logText: 'x', label: '🏎️ F1', note: 'À relire' })
ok('apercu : photo, texte, trois boutons', tg.some((t) => t[0] === 'sendPhoto') && last().text.startsWith('<b>Aperçu — 🏎️ F1</b>') && /À relire/.test(last().text) && /^nw:img:\d+,nw:txt:\d+,pd:no:\d+$/.test(data(btn())) && D().fr === FR && D().en === EN && D().photo_file_id === null && D().sources.length === 1, D(), tg)

// -- Sans image
draft(found); await cb('nw:txt:9', 42, preview); ok('un autre que le owner : rien', !tg.some((t) => t[0] !== 'answerCallbackQuery'), tg)
await cb('nw:txt:9', O, preview); ok('sans image : ou publier, le sujet de la commande deja coche', /Sans image/.test(said()) && /Où veux-tu publier/.test(said()) && ticked() === '🏁 Formula 1' && go().callback_data === 'prgo:9:' + F1, said(), btn())
ok('ni Copier ni Publier sur X ; pas d\'Instagram sans image', !btn().some((b) => b.url || b.copy_text) && texts(btn()).includes('⬜ X') && !/Instagram|TikTok|YouTube/.test(texts(btn())) && data(btn().slice(-3)) === 'nw:back:9,nw:edit:9:' + F1 + ',pd:no:9', btn())
ok('l\'apercu perd ses boutons, son texte reste', tg.some((t) => t[0] === 'editMessageReplyMarkup' && t[1].message_id === 7 && !t[1].reply_markup.inline_keyboard.length) && !tg.some((t) => t[0] === 'editMessageText'), tg)
await cb('pr:9:' + (F1 | X), O, panel()); const kb = tg.find((t) => t[0] === 'editMessageReplyMarkup')[1].reply_markup.inline_keyboard.flat()
ok('cocher : memes cases que /post', kb.some((b) => b.text === '✅ X') && kb.some((b) => b.text === '🚀 Publier : X + 🏁 Formula 1') && kb.some((b) => b.callback_data === 'nw:back:9'), kb)
await cb('prgo:9:' + (F1 | X), O, panel()); ok('publiee en F1, anglais d\'abord, et sur X en francais', post()?.message_thread_id === 1631 && post().text === EN && post().reply_markup.inline_keyboard[0][0].callback_data === 'nlang:fr' && nets() === 'buffer' && sent()[0].p_body.text === FR && !sent()[0].p_body.fileId, tg, sent())
ok('memoire des actus, un seul bilan, brouillon efface', db.daily_news_log.length === 1 && db.daily_news_log[0].slot === 'racing_f1_news' && db.post_reports.length === 1 && db.post_reports[0].title === 'Breaking news' && db.post_reports[0].telegram.name === '🏁 Formula 1' && !D() && !said().includes('❌'), db.daily_news_log, db.post_reports, said())
draft(); await cb('prgo:9:' + COOP, O, panel()); ok('dans French Coop : francais d\'abord', post()?.message_thread_id === 2290 && post().text === FR && !sent().length && /1\/1 publiés/.test(said()), tg)
draft(); await cb('prgo:9:' + ALL, O, panel()); ok('reseaux seuls : rien sur Telegram', !post() && nets() === 'buffer,buffer:instagram,facebook,threads' && sent().every((j) => j.p_body.text === FR), nets())
draft({ log_slot: 'x_post', thread_id: 0 }); await cb('nw:txt:9', O, preview); ok('/x : X deja coche', ticked() === 'X' && go().callback_data === 'prgo:9:4', btn())
await cb('prgo:9:4', O, panel()); ok('/x : bilan « Post X »', db.post_reports[0].title === 'Post X' && db.daily_news_log[0].slot === 'x_post', db.post_reports)

// -- Avec image
draft(found); await cb('nw:img:9', O, preview); ok('le bot attend le fichier', /Envoie-moi ta photo, ta vidéo ou ton GIF, 50 Mo/.test(said()) && pend() === 'nw:9' && data(btn()) === 'nw:keep:9,nw:find:9,nw:back:9', said(), pend(), btn())
await cb('nw:keep:9', O, panel('📎 Envoie-moi')); let e = tg.find((t) => t[0] === 'editMessageText')?.[1]
ok('garder la photo trouvee : credit remis, dialogue sur place', D().photo_file_id === 'TROUVEE' && D().fr === FR + '\n\n' + CREDIT && D().en.endsWith(CREDIT) && /Avec la photo/.test(e?.text) && e.reply_markup.inline_keyboard.flat().some((b) => b.text === '⬜ Instagram') && !pend() && !last(), D(), tg)
await cb('nw:back:9', O, panel()); e = tg.find((t) => t[0] === 'editMessageText')[1]; ok('retour', data(e.reply_markup.inline_keyboard.flat()) === 'nw:img:9,nw:txt:9,pd:no:9', e)
await cb('nw:txt:9', O, panel()); ok('puis sans image : credit retire', D().fr === FR && D().en === EN && D().photo_file_id === null, D())
draft(); await cb('nw:img:9', O, preview); ok('aucune photo trouvee : rien a garder', data(btn()) === 'nw:find:9,nw:back:9', btn())
await msg({ text: 'euh attends' }); ok('un texte : rappel, rien de perdu', /J'attends une photo, une vidéo ou un GIF/.test(said()) && pend() === 'nw:9' && D().fr === FR, said(), pend())
await msg({ ...photo, caption: 'ma légende' }); ok('photo recue : ou publier', D().photo_file_id === 'PHOTO' && D().fr === FR && /Avec la photo/.test(said()) && ticked() === '🏁 Formula 1' && !pend(), D(), said())
await msg(photo); ok('photo suivante : ne remplace rien', D().photo_file_id === 'PHOTO' && !said().includes('publier'), D(), tg)
await cb('prgo:9:' + (F1 | ALL), O, panel()); ok('publiee avec la photo partout, marquee', post()?.photo instanceof Blob && net.some((n) => /photo-title/.test(n[1]) && n[2].file === 'PHOTO' && n[2].title === '') && post().caption === EN && sent().length === 4 && sent().every((j) => j.p_body.fileId === 'PHOTO'), post(), sent())
draft(); await cb('nw:img:9', O, preview); await msg(vid(5)); ok('video : TikTok et YouTube proposes', D().photo_file_id === 'video:BIG' && /Avec la vidéo/.test(said()) && /TikTok/.test(texts(btn())) && /YouTube/.test(texts(btn())), D(), btn())
etat.sendOk = false; await cb('prgo:9:' + (F1 | X), O, panel()); ok('Telegram refuse la video : rien n\'est publie, on peut reessayer', /a refusé la publication/.test(said()) && !sent().length && D()?.claimed_at === null && !db.daily_news_log.length, said(), sent(), D())
draft(); await cb('nw:img:9', O, preview); await msg({ animation: { file_id: 'G', mime_type: 'video/mp4', file_size: 1e6 } }); ok('GIF de Telegram', D().photo_file_id === 'animation:G' && /Avec le GIF/.test(said()), D(), said())

// -- Fichier lourd
draft(); await cb('nw:img:9', O, preview); await msg(vid(26)); ok('26 Mo : page d\'envoi', btn()[0]?.web_app && U().kind === 'nw' && U().text === '9' && pend() === 'up:' + U().id && !D().photo_file_id, said(), U(), pend())
await msg({ text: 'nouveau texte' }); ok('texte pendant l\'attente : le lien avec l\'actu reste', U().text === '9' && /ne change pas/.test(said()), U(), said())
etat.files[U().id + '.mp4'] = 26 * 1048576; const up = U().id; await cb('up:ok:' + up); ok('charge : ou publier', D().photo_file_id === 'video:BIG|up:' + up && /Avec la vidéo/.test(said()) && !pend(), D(), said())
await cb('prgo:9:' + X, O, panel()); ok('publiee depuis Supabase, gardee une heure', sent()[0].p_body.fileId === 'video:BIG|up:' + up && Date.parse(U().keep_until) > Date.now() + 3e6, sent(), U())
draft(); await cb('nw:img:9', O, preview); await msg(vid(26)); await cb('up:no:' + U().id); ok('envoi annule : retour au premier choix', /Rien d'ajouté/.test(said()) && data(btn()) === 'nw:img:9,nw:txt:9,pd:no:9' && D(), said(), btn())
draft(); await cb('nw:img:9', O, preview); await msg(vid(60)); ok('60 Mo : refuse, toujours en attente', /trop lourde/.test(said()) && pend() === 'nw:9', said(), pend())

// -- Annuler, actu deja partie, anciens apercus
draft(); await cb('nw:img:9', O, preview); await cb('pd:no:9', O, panel()); ok('annuler : plus rien en attente, pas repropose', !pend() && !D() && db.daily_news_log[0].slot === 'refused' && /annulée/.test(said()), pend(), said())
draft(); await cb('nw:img:9', O, preview); db.publish_drafts = []; await msg(photo); ok('actu partie entre-temps : dit clairement', /déjà publiée ou annulée/.test(said()) && !btn().length, said())
await cb('nw:txt:9', O, panel()); ok('bouton d\'une actu partie', /déjà publiée ou annulée/.test(said()), said())
draft(); await cb('nw:img:9', O, preview); await msg({ text: '/commandes' }); ok('une commande passe normalement', /Tes \d+ commandes/.test(said()), said())
draft(); await cb('pd:x:9', O, preview); ok('ancien bouton « X seulement » : nouveau dialogue, rien de publie', /Où veux-tu publier/.test(said()) && !sent().length && D(), said())
draft(); await cb('xm:ask:9', O, preview); ok('ancien bouton « Ajout média »', /Envoie-moi ta photo/.test(said()), said())

// -- Image cherchee par le bot
draft(); await cb('nw:find:9', O, panel()); ok('recherche lancee, son propre fichier reste possible', sent()[0]?.p_fn === 'breaking-news' && sent()[0].p_body.image === 9 && /Je cherche une image/.test(tg.find((t) => t[0] === 'editMessageText')[1].text) && pend() === 'nw:9', sent(), tg)
const f0 = globalThis.fetch, img = new Uint8Array(20000).fill(7); let choix = '1', vues = [], got = [], paid = false
const wikiImage = (name, license) => ({ title: 'File:' + name, imagerepository: 'shared', imageinfo: [{ mime: 'image/jpeg', width: 1600, height: 900, url: 'https://img.example/' + name, thumburl: 'https://img.example/' + name, descriptionurl: 'https://commons.example/' + name, extmetadata: { LicenseShortName: { value: license }, Artist: { value: 'Jeanne' } } }] })
let files = [], flux = ''
globalThis.fetch = async (u, o = {}) => { u = String(u)
  if (u.includes('sendPhoto')) { const v = Object.fromEntries(o.body); got.push(v.caption); tg.push(['sendPhoto', v]); return Response.json({ ok: true, result: { message_id: 71, photo: [{ file_id: 'TROUVEE' + got.length }] } }) }
  if (u.includes('rpc/social_account')) return Response.json({ token: 't', id: '1', org: 'O', paid })
  if (u.includes('googleapis')) { const p = JSON.parse(o.body).contents[0].parts; if (/photo editor/.test(p[0].text)) { vues.push(p[0].text); return Response.json({ candidates: [{ content: { parts: [{ text: choix }] } }] }) } return Response.json({ candidates: [{ content: { parts: [{ text: /Find pictures/.test(p[0].text) ? 'Paris' : 'NONE' }] } }] }) }
  if (u.includes('press.example/')) return Object.defineProperty(new Response('<head><title>Un titre fort sur le reste du sujet</title><meta property="og:image" content="https://img.example/' + u.split('/').pop() + '.jpg"></head>'), 'url', { value: u })
  if (/bbc.*world\/rss/.test(u)) return new Response(flux)
  if (u.includes('img.example')) return new Response(img, { headers: { 'content-type': 'image/jpeg' } })
  if (u.includes('wikipedia.org')) return Response.json({ query: { pages: u.includes('generator=images') ? files : [] } })
  if (u.includes('openverse')) return Response.json({ results: [] })
  return f0(u, o) }
const find = async () => { bg.length = 0; tg.length = 0; vues = []; const r = await F['breaking-news'](new Request('http://x', { method: 'POST', headers: { 'x-cron-secret': 'cs' }, body: JSON.stringify({ image: 9 }) })); await Promise.all(bg); return r.status }
const src = [{ uri: 'https://press.example/a', title: 'press' }]
const story = { fr: '🚨 Un titre fort\n\nLe reste du sujet important.', en: '🚨 Un titre fort\n\nThe reste sujet.' }
const pic = () => D().sources.at(-1), rows = () => { const p = tg.findLast((t) => t[0] === 'sendPhoto')?.[1]; return p ? data(JSON.parse(p.reply_markup).inline_keyboard.flat()) : '' }
draft({ ...story, sources: src }); const s = await find()
ok('photo d\'article trouvee et proposee', s === 202 && pic().photo === 'TROUVEE1' && pic().used === 'https://img.example/a.jpg' && D().sources[0].uri === src[0].uri && /press article/.test(vues[0]) && rows() === 'nw:keep:9,nw:find:9,nw:back:9' && D().fr === story.fr && !D().photo_file_id, D(), tg, vues)
files = [wikiImage('libre.jpg', 'Public domain'), wikiImage('citer.jpg', 'CC BY-SA 4.0')]
await find(); ok('« une autre image » : pas la meme', pic().photo === 'TROUVEE2' && pic().used === 'https://img.example/libre.jpg' && !/article/.test(vues[0]), D(), vues)
files = [wikiImage('citer.jpg', 'CC BY-SA 4.0')]
await find(); ok('auteur a citer, place suffisante', pic().photo === 'TROUVEE3' && /Jeanne, CC BY-SA 4\.0/.test(pic().credit) && /Jeanne/.test(got[2]) && D().fr === story.fr, D(), got)
await cb('nw:keep:9', O, { photo: [{}] }); ok('image prise : mention ajoutee, suite sous la photo', D().photo_file_id === 'TROUVEE3' && /📷 <a href="https:\/\/commons\.example\/citer\.jpg">Jeanne, CC BY-SA 4\.0<\/a>$/.test(D().fr) && /Où veux-tu publier/.test(said()), D(), said())
draft({ log_slot: 'x_post', fr: '🚨 Un titre fort\n\n' + 'Le reste du sujet important. '.repeat(8).trim(), en: 'x' }); const long = D().fr
await find(); ok('texte deja long : jamais une image qui obligerait a raccourcir', !D().sources && D().fr === long && /pas trouvé d'image convaincante/.test(said()) && data(btn()) === 'nw:txt:9,nw:back:9', D(), said())
draft({ ...story, sources: src }); choix = 'NONE'; files = []; await find(); ok('rien de convaincant : le dit', D().sources.length === 1 && /pas trouvé d'image/.test(said()), D(), said())
const item = (t, page) => `<item><title>${t}</title><link>https://press.example/${page}</link><pubDate>${new Date().toUTCString()}</pubDate><description>Une autre phrase.</description></item>`
choix = '1'; flux = '<rss>' + item('Aucun rapport avec cette histoire', 'non') + item('Un titre fort et le reste du sujet important', 'flux') + '</rss>'
draft(story); await find(); ok('actu sans article : photo trouvee dans les flux de presse', pic().used === 'https://img.example/flux.jpg' && vues.length === 1 && D().sources.length === 1, D(), vues)
db.publish_drafts = []; await find(); ok('actu partie pendant la recherche : silence', !tg.length, tg)
// Bouton de traduction d'une actu effacee par le nettoyage de nuit (72 h) : il disparait, les liens restent.
db.news_i18n = []; await cb('nlang:fr', 42, { message_id: 5, chat: { id: -1003842240104 }, caption: 'x', reply_markup: { inline_keyboard: [[{ text: 'Lien', url: 'https://a.example' }], [{ text: 'Translate in French', callback_data: 'nlang:fr' }]] } })
ok('actu de plus de 72 h : le bouton de traduction s\'en va, sans toucher au reste', tg.filter((t) => t[0].startsWith('edit')).map((t) => t[0] + JSON.stringify(t[1].reply_markup)).join() === 'editMessageReplyMarkup{"inline_keyboard":[[{"text":"Lien","url":"https://a.example"}]]}', tg)
// Le meme bouton sous un podcast : le message riche garde ses deux lecteurs, seuls les textes changent.
const sons = [{ id: 'fr', media: { type: 'audio', media: 'son-fr' } }, { id: 'en', media: { type: 'audio', media: 'son-en' } }]
db.news_i18n = [{ chat_id: -1003842240104, message_id: 6, en: '<h3>Evening brief</h3>', fr: '<h3>Point du soir</h3>', html: true, rich: sons }]; await cb('nlang:fr', 42, { message_id: 6, chat: { id: -1003842240104 }, rich_message: { blocks: [] }, reply_markup: { inline_keyboard: [[{ text: 'Translate in French', callback_data: 'nlang:fr' }]] } })
const podo = tg.find((t) => t[0] === 'editMessageText')?.[1]; ok('podcast : traduit sur place, avec ses deux lecteurs', podo?.rich_message?.html === '<h3>Point du soir</h3>' && JSON.stringify(podo.rich_message.media) === JSON.stringify(sons) && !('text' in podo) && !('parse_mode' in podo), tg)
fin()
