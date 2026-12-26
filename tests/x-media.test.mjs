// « Ajout média » sous l'apercu d'un post X (/x) : image cherchee par le bot, ou photo, video, GIF du owner.
import { bg, btn, calls, cb, clear, db, etat, F, fin, last, msg, O, ok, pend, said, tg, U, vid } from './outils/complet.mjs'

const FR = '🚨 Un titre fort\n\nLe reste du sujet.', D = () => db.publish_drafts[0]
const draft = (o = {}) => { clear(); db.publish_drafts = [{ id: 9, en: '🚨 A strong title\n\nThe rest.', fr: FR, home: 'en', html: true, thread_id: 0, photo_file_id: null, log_slot: 'x_post', log_text: 'Un titre fort', sources: null, claimed_at: null, ...o }] }
const edited = () => tg.filter((t) => t[0] === 'editMessageReplyMarkup').at(-1)?.[1].reply_markup.inline_keyboard.flat() || []
const shown = () => tg.filter((t) => t[0] === 'copyMessage').at(-1)?.[1], texts = (b) => b.map((x) => x.text).join()
const kbd = () => shown()?.reply_markup.inline_keyboard.flat() || [], sent = () => calls.filter((c) => c[0] === 'call_fn').map((c) => c[1]), nets = () => sent().map((j) => j.p_fn + (j.p_body.to ? ':' + j.p_body.to : '')).join()
const photo = { photo: [{ file_id: 'petite' }, { file_id: 'PHOTO' }] }

// -- La question
draft(); await cb('xm:ask:9', 42); ok('un autre que le owner : rien', !tg.some((t) => t[0] === 'editMessageReplyMarkup'), tg)
await cb('xm:ask:9'); ok('le bot demande : chercher, ou ajouter', texts(edited()) === '🖼️ Quel média pour ce post ? 👇,🔍 Cherche une image pour moi,📎 J\'ajoute le mien,↩️ Retour', edited())
await cb('xm:back:9'); ok('retour : boutons de depart', texts(edited()) === '🚀 Publier sur X seulement,🌐 Publier partout,📋 Copier,🖼️ Ajout média,❌ Annuler', edited())
await cb('xm:own:9'); ok('a la main : photo, video ou GIF', texts(edited()) === '📎 Que veux-tu ajouter ? 👇,📷 Photo,🎬 Vidéo,🎞️ GIF,↩️ Retour', edited())

// -- Photo du owner
await cb('xm:photo:9'); ok('photo demandee, post toujours publiable', /Envoie-moi la photo/.test(said()) && pend() === 'xm:9:7' && edited().some((b) => b.callback_data === 'pd:x:9') && btn()[0].callback_data === 'xm:stop:9', said(), pend(), edited())
await msg({ text: 'euh attends' }); ok('un texte : rappel, rien de perdu', /J'attends une photo, une vidéo ou un GIF/.test(said()) && pend() === 'xm:9:7' && D().fr === FR, said(), pend())
await msg({ ...photo, caption: 'ma légende' }); ok('photo recue : apercu renvoye en bas, ancien efface', D().photo_file_id === 'PHOTO' && D().fr === FR && shown().message_id === 7 && tg.some((t) => t[0] === 'deleteMessage' && t[1].message_id === 7) && !pend(), D(), tg)
ok('boutons avec la photo', texts(kbd()) === '🚀 X seulement, avec la photo,🌐 Partout, avec la photo,📋 Copier,🔄 Changer le média,❌ Annuler' && kbd()[1].callback_data === 'pd:aimg:9', kbd())
await msg(photo); ok('photo suivante : ne remplace rien', D().photo_file_id === 'PHOTO' && !shown(), D(), tg)
await cb('xm:ask:9'); ok('media present : changer ou retirer', texts(edited()).includes('🔍 Cherche une autre image') && texts(edited()).includes('🗑 Retirer le média'), edited())
await cb('xm:off:9'); ok('retire', D().photo_file_id === null && texts(kbd()).startsWith('🚀 Publier sur X seulement,🌐 Publier partout'), D(), kbd())

// -- Publication
draft({ photo_file_id: 'PHOTO' }); await cb('pd:x:9'); ok('X seulement : avec la photo, rien sur Telegram', nets() === 'buffer' && sent()[0].p_body.fileId === 'PHOTO' && sent()[0].p_body.text === FR && !tg.some((t) => t[0] === 'sendPhoto') && !db.publish_drafts.length, sent(), tg)
draft({ photo_file_id: 'video:V' }); await cb('pd:aimg:9'); ok('partout avec la video : Telegram, Threads, X, Facebook, Instagram ; ni TikTok ni YouTube', tg.some((t) => t[0] === 'sendVideo' && t[1].video === 'V') && ['threads', 'buffer', 'facebook', 'buffer:instagram'].every((n) => nets().split(',').includes(n) || nets().includes(n.split(':')[1] || n)) && !/tiktok|youtube/i.test(nets()), nets(), tg)
draft({ photo_file_id: 'video:V' }); etat.sendOk = false; await cb('pd:aimg:9'); ok('Telegram refuse la video : rien n\'est publie, on peut reessayer', /a refusé la publication/.test(said()) && !sent().length && D()?.claimed_at === null, said(), sent(), D())
draft(); await cb('pd:atxt:9'); ok('sans media : comme avant', tg.some((t) => t[0] === 'sendMessage' && /strong title/.test(t[1].text)) && !/instagram/.test(nets()) && sent().every((j) => !j.p_body.fileId), nets(), sent())

// -- Video, GIF, fichier lourd
draft(); await cb('xm:video:9'); await msg(vid(5)); ok('video legere', D().photo_file_id === 'video:BIG' && /avec la vidéo/.test(texts(kbd())), D(), kbd())
draft(); await cb('xm:gif:9'); await msg({ animation: { file_id: 'G', mime_type: 'video/mp4', file_size: 1e6 } }); ok('GIF de Telegram', D().photo_file_id === 'animation:G' && /avec le GIF/.test(texts(kbd())), D(), kbd())
draft(); await cb('xm:video:9'); await msg(vid(26)); ok('26 Mo : page d\'envoi', btn()[0]?.web_app && U().kind === 'x' && U().text === '9:7' && pend() === 'up:' + U().id && !D().photo_file_id, said(), U(), pend())
await msg({ text: 'nouveau texte' }); ok('texte pendant l\'attente : le lien avec le post reste', U().text === '9:7' && /ne change pas/.test(said()), U(), said())
etat.files[U().id + '.mp4'] = 26 * 1048576; const up = U().id; await cb('up:ok:' + up); ok('charge : attachee au post', D().photo_file_id === 'video:BIG|up:' + up && shown().message_id === 7 && /avec la vidéo/.test(texts(kbd())) && !pend(), D(), tg)
await cb('pd:x:9'); ok('publiee depuis Supabase, gardee une heure', sent()[0].p_body.fileId === 'video:BIG|up:' + up && Date.parse(U().keep_until) > Date.now() + 3e6, sent(), U())
draft(); await cb('xm:video:9'); await msg(vid(26)); await cb('up:no:' + U().id); ok('annuler l\'envoi : le post reste', /Ton post t'attend/.test(said()) && D(), said())
draft(); await cb('xm:video:9'); await msg(vid(60)); ok('60 Mo : refuse, toujours en attente', /trop lourde/.test(said()) && pend() === 'xm:9:7', said(), pend())

// -- Annuler, post deja parti, apercu disparu
draft(); await cb('xm:photo:9'); await cb('xm:stop:9'); ok('annuler', !pend() && tg.some((t) => t[0] === 'editMessageText' && /Rien d'ajouté/.test(t[1].text)) && D(), pend(), tg)
draft(); await cb('xm:photo:9'); db.publish_drafts = []; await msg(photo); ok('post publie entre-temps : dit clairement', /déjà publié ou annulé/.test(said()) && !shown(), said())
await cb('xm:ask:9'); ok('bouton d\'un post parti', /déjà publié ou annulé/.test(said()), said())
draft(); etat.copyOk = false; await cb('xm:photo:9'); await msg(photo); ok('ancien apercu introuvable : nouveau message', last()?.reply_markup.inline_keyboard[0][0].text === '🚀 X seulement, avec la photo' && /Un titre fort/.test(last().text) && !tg.some((t) => t[0] === 'deleteMessage'), last())
draft(); await cb('xm:photo:9'); await cb('xm:own:9'); await msg({ text: '/horaires' }); ok('une commande passe normalement', /Programme journalier/.test(said()), said())

// -- Image cherchee par le bot
draft(); await cb('xm:find:9'); ok('recherche lancee', sent()[0]?.p_fn === 'breaking-news' && sent()[0].p_body.image === 9 && sent()[0].p_body.message === 7 && /Je cherche une image/.test(said()), sent(), said())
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
const find = async () => { bg.length = 0; tg.length = 0; vues = []; const r = await F['breaking-news'](new Request('http://x', { method: 'POST', headers: { 'x-cron-secret': 'cs' }, body: JSON.stringify({ image: 9, message: 7 }) })); await Promise.all(bg); return r.status }
const src = [{ uri: 'https://press.example/a', title: 'press' }]
const story = { fr: '🚨 Un titre fort\n\nLe reste du sujet important.', en: '🚨 Un titre fort\n\nThe reste sujet.' }
draft({ ...story, sources: src }); let s = await find()
ok('photo d\'article trouvee, proposee avec l\'apercu', s === 202 && D().photo_file_id === 'TROUVEE1' && /press article/.test(vues[0]) && shown()?.message_id === 7 && /avec la photo/.test(texts(kbd())) && D().fr === story.fr, D(), tg, vues)
ok('image notee', D().sources.at(-1).used === 'https://img.example/a.jpg' && D().sources[0].uri === src[0].uri, D().sources)
files = [wikiImage('libre.jpg', 'Public domain'), wikiImage('citer.jpg', 'CC BY-SA 4.0')]
await find(); ok('« une autre image » : pas la meme', D().photo_file_id === 'TROUVEE2' && D().sources.at(-1).used === 'https://img.example/libre.jpg' && !/article/.test(vues[0]), D(), vues)
files = [wikiImage('citer.jpg', 'CC BY-SA 4.0')]
await find(); ok('auteur a citer, place suffisante : mention ajoutee', D().photo_file_id === 'TROUVEE3' && /📷 <a href="https:\/\/commons\.example\/citer\.jpg">Jeanne, CC BY-SA 4\.0<\/a>$/.test(D().fr) && /Jeanne/.test(got[2]), D(), got)
ok('bouton Copier : sans la mention', kbd().find((b) => b.copy_text)?.copy_text.text === story.fr, kbd())
await cb('xm:off:9'); ok('media retire : mention retiree', D().fr === story.fr && !D().photo_file_id, D())
draft({ fr: '🚨 Un titre fort\n\n' + 'Le reste du sujet important. '.repeat(8).trim(), en: 'x' }); const long = D().fr
await find(); ok('post deja long : jamais une image qui obligerait a raccourcir', !D().photo_file_id && D().fr === long && /pas trouvé d'image convaincante/.test(said()), D(), said())
draft({ ...story, sources: src }); choix = 'NONE'; files = []; await find(); ok('rien de convaincant : le dit', !D().photo_file_id && /pas trouvé d'image/.test(said()) && !shown(), D(), said())
const item = (t, page) => `<item><title>${t}</title><link>https://press.example/${page}</link><pubDate>${new Date().toUTCString()}</pubDate><description>Une autre phrase.</description></item>`
choix = '1'; flux = '<rss>' + item('Aucun rapport avec cette histoire', 'non') + item('Un titre fort et le reste du sujet important', 'flux') + '</rss>'
draft(story); await find(); ok('post sans article : photo trouvee dans les flux de presse', D().sources.at(-1).used === 'https://img.example/flux.jpg' && vues.length === 1 && D().sources.length === 1, D(), vues)
db.publish_drafts = []; await find(); ok('post parti pendant la recherche : silence', !tg.length, tg)
fin()
