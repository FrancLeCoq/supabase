// Actus de 280 caracteres au plus (reglable), et leur titre ecrit sur la photo : redaction, dessin, publication, apercu du owner.
import { bg, btn, calls, cb, clear, db, F, fin, last, msg, O, ok, pend, said, tg } from './outils/complet.mjs'

const A = await import('./.build/ai.mjs'), S = await import('./.build/social.mjs'), T = await import('./.build/tag.mjs'), PT = await import('./.build/titled.mjs')
const size = (html) => A.xSize(A.stripTags(html))

// -- La redaction : l'IA, puis le dessin, sont remplaces ici
let ai = () => null, asked = [], drawn = [], draw = () => 200
const f0 = globalThis.fetch
globalThis.fetch = async (u, o = {}) => {
  u = String(u)
  if (u.includes('googleapis')) { const p = JSON.parse(o.body).contents[0].parts[0].text, r = ai(p); asked.push(p); if (r !== null) return Response.json({ candidates: [{ content: { parts: [{ text: r }] } }] }) }
  if (u.endsWith('/functions/v1/photo-title')) {
    const json = /json/.test(o.headers['Content-Type']), b = json ? JSON.parse(o.body) : { ...JSON.parse(decodeURIComponent(o.headers['x-title'])), bytes: o.body.length }
    drawn.push({ ...b, secret: o.headers['x-cron-secret'] }); const s = draw(b)
    return s === 200 ? new Response(new Uint8Array(9)) : new Response('', { status: s })
  }
  return f0(u, o)
}
const EN = 'THEME: War\nHEAD: Russia strikes Kyiv during the truce\nSUMMARY: At least 12 people were killed overnight, hours after the ceasefire began, city officials said.\nTAG: 🚨 "Strikes on Kyiv during the truce."'
const FR = 'HEAD: La Russie frappe Kiev en pleine trêve\nSUMMARY: Au moins 12 personnes ont été tuées dans la nuit, quelques heures après le début du cessez-le-feu, selon la mairie.\nTAG: Frappes sur Kiev durant la trêve'
const model = (over = {}) => (p) => { for (const [k, v] of Object.entries({ 'You are a reliable news editor': EN, 'Translate this news item': FR, 'You are the fact-checker': 'OK', 'You are a proofreader': 'OK', 'Rewrite the post below': 'NONE', ...over })) if (p.startsWith(k)) return typeof v === 'function' ? v(p, asked.filter((a) => a.startsWith(k)).length) : v; return null }
const FACTS = 'Russia struck Kyiv overnight. 12 people were killed.'
ai = model(); asked = []; let n = await A.writeNews('general news', FACTS)
ok('titre de la photo dans les deux langues, sans sirene, guillemets ni point', n.tag.en === 'Strikes on Kyiv during the truce' && n.tag.fr === 'Frappes sur Kiev durant la trêve', n)
ok('280 par defaut : consigne plus courte en anglais, le francais tient', /HEAD and SUMMARY together: at most 224 characters/.test(asked[0]) && /at most 270 characters/.test(asked[1]) && size(n.en) <= 280 && size(n.fr) <= 280 && asked.length === 4, asked[0], asked[1])
ok('le titre est controle avec l\'actu, puis relu', /TITLE ON THE PHOTO: Strikes on Kyiv during the truce\n🚨 Russia/.test(asked[2]) && /TITLE ON THE PHOTO: Frappes sur Kiev/.test(asked[2]) && /TEXT 6 ---\nFrappes sur Kiev/.test(asked[3]), asked.slice(2))
asked = []; await A.writeNews('general news', FACTS, [], 400); ok('400 : consignes a la mesure', /at most 320 characters/.test(asked[0]) && /at most 390 characters/.test(asked[1]), asked.slice(0, 2))
const LONG = EN.replace('city officials said.', 'city officials said, while diplomats in Geneva called an emergency meeting to save an agreement that took nine months to negotiate and was signed on Sunday.')
ai = model({ 'You are a reliable news editor': (p, i) => i ? EN : LONG }); asked = []; n = await A.writeNews('general news', FACTS)
ok('anglais trop long : reecrit plus court', /far too long: 202 at most/.test(asked[1]) && !/Geneva/.test(n.en) && size(n.en) <= 280, asked[1], n)
// -- Breves factuelles : le modele releve d'abord les faits, et une breve vague est reecrite une fois
const RICH = FACTS + ' ' + 'City officials said 40 buildings lost power on 30 December and repairs will take 3 days. '.repeat(12), VAGUE = 'THEME: War\nKEY: Russia | strikes\nHEAD: Trump talks to Cuba after the strikes\nSUMMARY: Washington warns that its patience is not unlimited.\nTAG: Talks with Cuba'
const DENSE = EN.replace('city officials said.', 'city officials said. Forty buildings have no power, and repairs will take 3 days.')
ai = model({ 'You are a reliable news editor': (p, i) => i ? DENSE : VAGUE }); asked = []; n = await A.writeNews('general news', RICH); let edits = asked.filter((a) => a.startsWith('You are a reliable'))
ok('breve vague : reecrite une fois, avec les faits oublies', edits.length === 2 && /too vague\. HEAD: Trump talks/.test(edits[1]) && /between 174 and 224 characters/.test(edits[1]) && /3 days/.test(n.en) && !/patience/.test(n.en + n.fr), edits[1], n)
ok('consigne : faits verifiables, formules creuses interdites, notes jamais publiees', /KEY: </.test(edits[0]) && /BANNED[^\n]*patience/.test(edits[0]) && /at least 174 when the facts are rich enough/.test(edits[0]) && !/KEY|strikes \|/.test(n.en))
ai = model({ 'You are a reliable news editor': VAGUE }); asked = []; n = await A.writeNews('general news', RICH); ok('rien de mieux au second essai : pas de troisieme', asked.filter((a) => a.startsWith('You are a reliable')).length === 2 && /Trump talks/.test(n.en), n)
asked = []; await A.writeNews('general news', FACTS); ok('peu de matiere : une breve courte reste courte', asked.filter((a) => a.startsWith('You are a reliable')).length === 1)
const LONGFR = FR.replace('selon la mairie.', 'selon la mairie, tandis que les diplomates réunis à Genève convoquent une réunion d\'urgence pour sauver un accord négocié pendant neuf mois et signé dimanche.')
ai = model({ 'Translate this news item': LONGFR, 'Rewrite the post below': '🚨 La Russie frappe Kiev en pleine trêve\n\nAu moins 12 morts dans la nuit, selon la mairie.' }); asked = []; n = await A.writeNews('general news', FACTS)
ok('francais encore trop long apres trois essais : resserre, jamais coupe', asked.filter((a) => a.startsWith('Translate')).length === 3 && n.fr === '🚨 La Russie frappe Kiev en pleine trêve\n\nAu moins 12 morts dans la nuit, selon la mairie.' && size(n.fr) <= 280, asked.length, n)
ai = model({ 'Translate this news item': LONGFR }); n = await A.writeNews('general news', FACTS); ok('resserrage impossible : l\'accroche seule, toujours 280 au plus', n.fr === '🚨 La Russie frappe Kiev en pleine trêve', n)
ai = model({ 'Translate this news item': LONGFR.replace('SUMMARY: Au moins', 'SUMMARY: La mairie de Kiev compte 12 morts. Au moins') }); n = await A.writeNews('general news', FACTS); ok('resserrage impossible, deux phrases : la derniere saute, entiere', n.fr === '🚨 La Russie frappe Kiev en pleine trêve\n\nLa mairie de Kiev compte 12 morts.', n)
ai = model({ 'Translate this news item': 'NONE' }); n = await A.writeNews('general news', FACTS); ok('traduction impossible : jamais publie tout seul en anglais', n.unchecked === true && /traduction française/.test(n.errors), n)
ok('titre absent : l\'accroche si elle est courte, sinon aucun titre', A.cleanTag('', 'Kiev frappée en pleine trêve.') === 'Kiev frappée en pleine trêve' && A.cleanTag('', 'x'.repeat(61)) === '' && A.cleanTag('y '.repeat(40), 'z'.repeat(70)) === '' && A.cleanTag('**Le « oui » l\'emporte**') === 'Le « oui » l\'emporte')

// -- Le dessin
const jpeg = (w, h, parts = 3, turn = 0) => { const exif = turn ? [0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, turn, 0, 0, 0, 0, 0, 0] : []
  return new Uint8Array([0xff, 0xd8, ...exif, 0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, parts, ...Array(40).fill(0)]) }
ok('taille lue : JPEG droit seulement', JSON.stringify([jpeg(1200, 630), jpeg(1200, 630, 3, 1), jpeg(1200, 630, 3, 6), jpeg(1200, 630, 4), new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80])].map(T.sizeOf)) === '[{"h":630,"w":1200},{"h":630,"w":1200},null,null,null]')
let d = T.tagSvg({ href: 'data:x', w: 640, h: 427 }, '🚨 Frappes sur Kiev durant la trêve', 'Photo : Jeanne <b>'); ok('image de 1280, titre, auteur en petit', d.width === 1280 && (d.svg.match(/<text/g) || []).length === 2 && d.svg.includes('>Frappes sur Kiev durant la trêve</text>') && d.svg.includes('Jeanne &lt;b&gt;'), d.svg)
const at = (s, re) => s.match(re)?.slice(1).map(Number) || [], MARK = /<image xlink:href="data:image\/png;base64,[^"]+" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/, BY = /<text x="([\d.]+)" y="([\d.]+)"[^>]*>Photo : /
for (const [w, h, title] of [[640, 427, 'Frappes sur Kiev durant la trêve'], [720, 1280, 'Greffe de rétine : une première mondiale réussie à Paris'], [1600, 700, ''], [900, 900, '']]) {
  const { svg, width } = T.tagSvg({ href: 'data:x', w, h }, title, 'Photo : ' + 'Un très long nom '.repeat(20)), H = Math.round(h * width / w), [x, y, mw, mh] = at(svg, MARK), [cx, cy] = at(svg, BY)
  ok('Francis en bas a droite, auteur en bas a gauche, jamais dessous : ' + w + 'x' + h, x > width * 0.8 && x + mw < width && y + mh < H && y > H * 0.75 && cx < width * 0.05 && cy < H && cy > H * 0.95 && svg.includes('…</text>') && !!title === svg.includes('url(#v)"/>'), svg.replace(/base64,[^"]+/, ''))
}
for (const [w, h, title] of [[640, 427, 'Frappes sur Kiev'], [720, 1280, 'Greffe de rétine : une première mondiale réussie à Paris'], [1600, 700, 'Café : +12 % en un mois à cause de la sécheresse au Brésil']]) {
  const { svg, width } = T.tagSvg({ href: 'data:x', w, h }, title, 'Photo : A'), H = h * width / w, ys = [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*font-weight="700"/g)].map((m) => [Number(m[1]), Number(m[2])]), [sx, sy] = at(svg, /translate\(([\d.]+) ([\d.]+)\)/)
  ok('titre et gyrophare en haut a gauche : ' + w + 'x' + h, ys.length && ys.every(([x, y]) => x < width * 0.2 && y < H * 0.3) && sx < width * 0.06 && sy < H * 0.12 && /<rect width="\d+" height="[\d.]+" fill="url\(#v\)"/.test(svg), ys, sx, sy)
}
d = T.tagSvg({ href: 'data:x', w: 720, h: 1280 }, 'Greffe de rétine : une première mondiale réussie à Paris'); ok('photo haute : deux lignes, aucun petit mot seul en bout de ligne', d.width === 720 && (d.svg.match(/<text/g) || []).length === 2 && !/ (de|une|à)<\/text>/.test(d.svg), d.svg)
for (const [w, h, fr, en, n] of [[1280, 720, 'Hausse du pétrole suite aux frappes', 'Oil prices rise after the strikes', 1], [720, 1280, 'Greffe de rétine : une première mondiale réussie à Paris', 'Retina transplant: a world first succeeds in a Paris hospital', 2]]) {
  const { svg, width } = T.tagSvg({ href: 'data:x', w, h }, fr + '\n' + en, 'Photo : A'), look = (re) => [...svg.matchAll(re)].map((m) => m.slice(1, 4).map(Number)), main = look(/<text x="([\d.]+)" y="([\d.]+)"[^>]*font-weight="700" font-size="([\d.]+)"/g), under = look(/<text x="([\d.]+)" y="([\d.]+)"[^>]*font-style="italic" font-size="([\d.]+)"/g)
  ok('traduction sous le titre, plus petite, en italique, alignee, dans le voile : ' + w + 'x' + h, under.length === n && under.every(([x, y, z]) => x === main[0][0] && y > main.at(-1)[1] && z < main[0][2] * 0.6 && z > width * 0.02 && y < at(svg, /<rect width="\d+" height="([\d.]+)" fill="url\(#v\)"/)[0]) && !svg.includes('\n'), main, under)
}
ok('meme titre dans les deux langues, ou traduction absente : une seule ligne', [PT.frTitle({ fr: 'A', en: 'A' }), PT.frTitle({ fr: 'A', en: '' }), PT.frTitle({ fr: '', en: 'B' }), PT.frTitle(null), PT.frTitle({ fr: 'A', en: 'B' }), PT.enTitle({ fr: 'A', en: 'B' }), PT.enTitle({ fr: 'A', en: 'A' }), PT.enTitle({ fr: '', en: 'B' }), PT.enTitle(null)].join('|') === 'A|A|||A\nB|B\nA|A|B|')
const P = async (body, h) => (await F['photo-title'](new Request('http://x', { method: 'POST', body, headers: { 'x-cron-secret': 'cs', ...h } }))).status, head = { 'content-type': 'image/jpeg', 'x-title': encodeURIComponent('{"title":"T"}') }
ok('fonction : secret, demande vide, photo illisible, dessin manque, titre facultatif', [await P('x', { ...head, 'x-cron-secret': 'non' }), await P(new Uint8Array(), head), await P(jpeg(9, 9, 4), head), await P(jpeg(900, 600), head), await P(jpeg(900, 600), { 'content-type': 'image/jpeg' })].join() === '403,400,415,502,502')
ok('source de la photo, puisque le lien quitte le texte', [PT.creditOf('📷 <a href="https://commons.wikimedia.org/wiki/File:A.jpg">Ana &amp; Bo, CC BY 4.0</a>'), PT.creditOf('📷 <a href="https://commons.wikimedia.org/x">Wikimedia Commons, CC BY 4.0</a>'), PT.creditOf('📷 <a href="https://www.flickr.com/p">Bo, CC BY 2.0</a>'), PT.creditOf('')].join('|') === 'Photo : Ana & Bo, CC BY 4.0, Wikimedia Commons|Photo : Wikimedia Commons, CC BY 4.0|Photo : Bo, CC BY 2.0, Flickr|')

// -- La publication automatique
let up = 0; const f1 = globalThis.fetch   // chaque photo envoyee a son propre numero
globalThis.fetch = async (u, o) => { const r = await f1(u, o); if (!/\/sendPhoto$/.test(String(u))) return r; const j = await r.json(), b = o.body instanceof FormData ? null : JSON.parse(o.body); return Response.json({ ...j, result: { ...j.result, message_id: 70, photo: [{ file_id: b?.photo || 'IMG' + ++up }] } }) }
const CREDIT = '📷 <a href="https://c.example/p">Jeanne, CC BY 4.0</a>', en = '🚨 Head\n\nBody.', fr = '🚨 Titre\n\nTexte.', photo = { url: 'https://img.example/z.jpg', bytes: jpeg(1200, 630), mime: 'image/jpeg', credit: CREDIT }, tag = { en: 'Strikes on Kyiv', fr: 'Frappes sur Kiev' }, BOTH = 'Frappes sur Kiev\nStrikes on Kyiv', ALSO = 'Strikes on Kyiv\nFrappes sur Kiev'   // l'autre langue dessous
const auto = async (o = {}) => { clear(); db.social_queue = []; db.feed_switch = o.cut ? [{ key: 'world', stopped: false, nets: o.cut }] : []; drawn = []; tg.length = 0; await S.publishNews('1:T', 'world', { threadId: 1489, home: 'en', photo, tag, credit: CREDIT, en: en + '\n\n' + CREDIT, fr: fr + '\n\n' + CREDIT, ...o }) }
const q = (name) => db.social_queue.find((r) => (r.body.to || r.fn) === name)?.body, mine = () => tg.filter((t) => t[0] === 'sendPhoto' && String(t[1].chat_id) === String(O))
await auto(); ok('World Roost : titre anglais sur Telegram, francais sur les reseaux, l\'autre langue dessous', drawn.map((x) => x.title).join() === ALSO + ',' + BOTH && drawn.every((x) => x.credit === 'Photo : Jeanne, CC BY 4.0, c.example' && x.secret === 'cs' && x.bytes) && mine().length === 1 && tg.some((t) => t[0] === 'deleteMessage'), drawn, tg)
ok('auteur ecrit sur l\'image : il n\'est plus dans aucun texte', ['buffer', 'facebook', 'instagram', 'threads'].every((n) => q(n).text === fr) && tg.find((t) => t[0] === 'sendPhoto' && t[1].caption)[1].caption === en, db.social_queue, tg)
await auto({ home: 'fr' }); ok('French Coop : titre francais sur Telegram et les reseaux, l\'anglais pour le site', drawn.map((x) => x.title).join() === BOTH + ',' + ALSO && mine().length === 1 && q('buffer').text === fr && q('buffer').fileId === 'IMG' + up && JSON.stringify(db.news_i18n.at(-1).photos) === '{"fr":"IMG' + up + '","en":"IMG' + (up - 1) + '"}', drawn, tg, db.news_i18n)
await auto({ cut: ['threads', 'x', 'facebook', 'instagram'] }); ok('Telegram seul, sujet anglais : la version francaise est faite pour le site, et gardee avec l\'actu', drawn.map((x) => x.title).join() === ALSO + ',' + BOTH && mine().length === 1 && !db.social_queue.length && JSON.stringify(db.news_i18n.at(-1).photos) === '{"fr":"IMG' + (up - 1) + '","en":"IMG' + up + '"}', drawn, db.news_i18n)
await auto({ home: 'fr', tag: { en: '', fr: 'Titre' } }); ok('sujet francais sans titre anglais : la meme photo dans les deux langues', drawn.length === 1 && !mine().length && new Set(Object.values(db.news_i18n.at(-1).photos)).size === 1, db.news_i18n)
await auto({ cut: ['tg'] }); ok('reseaux seuls : une seule image, en francais', drawn.length === 1 && drawn[0].title === BOTH && mine().length === 1, drawn, tg)
await auto({ home: 'fr', tag: { en: '', fr: '' } }); ok('actu sans titre : auteur et filigrane quand meme', drawn.length === 1 && drawn[0].title === '' && q('facebook').text === fr, drawn)
draw = () => 502; await auto(); ok('dessin impossible : l\'actu part avec sa photo, l\'auteur cite partout', q('facebook').text.endsWith(CREDIT) && tg.find((t) => t[0] === 'sendPhoto')[1].caption.endsWith(CREDIT) && tg.filter((t) => t[0] === 'sendPhoto').length === 1 && q('buffer').text.endsWith(CREDIT) && !!q('buffer').fileId, tg, db.social_queue)
draw = (b) => b.bytes ? 415 : 200; await auto({ home: 'fr' }); ok('photo WebP : convertie par Telegram, puis dessinee', drawn.length === 4 && drawn[2].file && drawn[2].title === BOTH && drawn[3].title === ALSO && q('buffer').text === fr, drawn)
draw = () => 200; await auto({ photo: null }); ok('sans photo : rien a dessiner', !drawn.length && q('buffer').text)
ok('video ou GIF : jamais de titre', (await PT.titled('1:T', { url: 'video:V' }, ['T'])).join() === '' && !drawn.length, drawn)

// -- L'apercu du owner : la photo choisie recoit son titre
const FULL = { sources: [{ photo: 'TROUVEE', credit: CREDIT, used: 'https://img.example/z.jpg' }], title: tag }, D = () => db.publish_drafts[0]
const draft = (o = {}) => { clear(); drawn = []; db.publish_drafts = [{ id: 9, en, fr, home: 'en', html: true, thread_id: 1631, photo_file_id: null, log_slot: 'racing_f1_news', log_text: 'x', claimed_at: null, ...FULL, ...o }] }
up = 0; draft(); await cb('nw:keep:9', O, { text: '📎 Envoie-moi' })
ok('titre ecrit dans les deux langues, montre au owner avec un bouton', drawn.map((x) => x.title + x.file).join() === BOTH + 'TROUVEE,' + ALSO + 'TROUVEE,TROUVEE' && D().photo_file_id === 'IMG2' && D().title.bare === 'IMG1' && D().title.enPhoto === 'IMG3' && D().fr === fr && D().en === en && tg.some((t) => t[0] === 'sendPhoto' && /nw:bare:9/.test(JSON.stringify(t[1].reply_markup))) && /Où veux-tu publier/.test(last().text), D(), drawn, tg)
const F1 = 1 | 5 << 8, media = () => tg.find((t) => t[0].startsWith('send') && t[1].message_thread_id !== undefined)?.[1].photo, net = (name) => calls.filter((c) => c[0] === 'call_fn').map((c) => c[1]).find((j) => (j.p_body.to || j.p_fn) === name)?.p_body
await cb('nw:bare:9', O, { photo: [{}] }); let e = tg.find((t) => t[0] === 'editMessageMedia')?.[1]; ok('« Enlever le titre » : la photo sans titre, sur place', D().photo_file_id === 'IMG1' && e?.media.media === 'IMG1' && /nw:tag:9/.test(JSON.stringify(e.reply_markup)), D(), tg)
await cb('nw:tag:9', O, { photo: [{}] }); ok('« Remettre le titre »', D().photo_file_id === 'IMG2' && tg.some((t) => t[0] === 'editMessageMedia' && t[1].media.media === 'IMG2'), D(), tg)
await cb('nw:bare:9', 42, { photo: [{}] }); ok('un autre que le owner : rien', D().photo_file_id === 'IMG2')
drawn = []; await cb('prgo:9:' + (F1 | 4 | 8), O, { text: 'x' }); ok('publiee : titre anglais dans le sujet anglais, francais sur les reseaux, auteur dans aucun texte, rien a redessiner', media() === 'IMG3' && net('buffer')?.fileId === 'IMG2' && calls.filter((c) => c[0] === 'call_fn').every((c) => c[1].p_body.text === fr) && !drawn.length, tg, calls)
up = 0; draft(); await cb('nw:keep:9', O, { text: '📎 Envoie-moi' }); await cb('nw:bare:9', O, { photo: [{}] }); drawn = []; await cb('prgo:9:' + (F1 | 4), O, { text: 'x' }); ok('publiee sans titre : la meme image partout, deja prete', media() === 'IMG1' && !drawn.length, tg, drawn)
draft({ photo_file_id: 'IMG1', title: { ...tag, bare: 'TROUVEE', frPhoto: 'IMG1', enPhoto: 'IMG2' } }); await cb('prgo:9:' + (1 | 1 << 8), O, { text: 'x' }); ok('dans French Coop : titre francais', media() === 'IMG1', tg)
draw = () => 0; draft(); draw = () => 502; await cb('nw:keep:9', O, { text: '📎 Envoie-moi' }); ok('dessin impossible : la photo telle quelle, le dialogue continue', D().photo_file_id === 'TROUVEE' && /Où veux-tu publier/.test(said() + JSON.stringify(tg)), D(), tg)
draw = () => 200; draft({ title: null }); await cb('nw:keep:9', O, { text: '📎 Envoie-moi' }); ok('post fun ou ancien brouillon : aucun titre', !drawn.length && D().photo_file_id === 'TROUVEE' && D().fr.endsWith(CREDIT), drawn)
await cb('prgo:9:' + (F1 | 4 | 8), O, { text: 'x' }); ok('... auteur et filigrane a la publication, une seule image partout', drawn.length === 1 && drawn[0].title === '' && drawn[0].file === 'TROUVEE' && /Jeanne/.test(drawn[0].credit) && media() instanceof Blob && net('buffer')?.fileId.startsWith('IMG') && net('buffer').text === fr && net('facebook').text === fr, drawn, tg, calls)
draft({ title: null, photo_file_id: 'video:V' }); await cb('prgo:9:' + F1, O, { text: 'x' }); ok('une video part telle quelle', !drawn.length && tg.some((t) => t[0] === 'sendVideo'), drawn, tg)
draft({ title: null, photo_file_id: 'TROUVEE', en: en + '\n\n' + CREDIT, fr: fr + '\n\n' + CREDIT }); draw = () => 502; await cb('prgo:9:' + (F1 | 8), O, { text: 'x' }); ok('filigrane impossible : la photo part, son auteur dans le texte', media() === 'TROUVEE' && net('facebook')?.text.endsWith(CREDIT), tg, calls)
draw = () => 200; draft({ title: null, photo_file_id: 'TROUVEE' }); await cb('prgo:9:4', O, { text: 'x' }); ok('X seul : la photo marquee passe par le chat du owner, puis s\'efface', net('buffer')?.fileId.startsWith('IMG') && tg.some((t) => t[0] === 'deleteMessage'), tg, calls)
for (const [name, rank] of [['Hot Wings', 4], ['Golden Rooster', 7]]) { draft({ title: null, en: 'Salut', fr: '', html: false, log_slot: null, photo_file_id: 'TROUVEE' }); await cb('prgo:9:' + (1 | 4 | rank << 8), O, { text: 'x' }); ok(name + ' : photo sans filigrane, la aussi sur les reseaux', !drawn.length && tg.some((t) => t[0] === 'sendPhoto' && t[1].photo === 'TROUVEE') && net('buffer')?.fileId === 'TROUVEE', drawn, tg, calls) }
draft({ title: null, en: 'Salut', fr: '', html: false, log_slot: null, photo_file_id: 'TROUVEE' }); await cb('prgo:9:1', O, { text: 'x' }); ok('/post ailleurs : filigrane', drawn.length === 1 && drawn[0].title === '', drawn)

// -- « Nb de caractères »
clear(); db.bot_setting = [{ key: 'news_chars', value: 280 }]; const edit = () => tg.find((t) => t[0] === 'editMessageText')?.[1], keys = () => edit()?.reply_markup.inline_keyboard.flat().map((b) => b.text).join()
await cb('bn:do:size', O, { text: 'x' }); ok('le reglage : valeur du moment cochee', /Nb de caractères des actus : 280/.test(edit()?.text) && keys() === '200,240,✅ 280,320,360,400,↩️ Retour' && /crypto evening/.test(edit().text) && pend() === 'size', tg)
await cb('bn:size:320', O, { text: 'x' }); ok('un bouton : regle, X gratuit signale', db.bot_setting[0].value === 320 && /: 320/.test(edit().text) && /X gratuit s'arrête à 280/.test(edit().text) && !pend(), db.bot_setting, tg)
await cb('bn:do:size', O, { text: 'x' }); await msg({ text: '9000' }); ok('nombre hors limites : refuse, toujours attendu', db.bot_setting[0].value === 320 && /entre 160 et 480/.test(said()) && pend() === 'size', said())
await msg({ text: '300 caractères' }); ok('nombre ecrit a la main', db.bot_setting[0].value === 300 && /: 300/.test(said()) && !pend(), said(), db.bot_setting)
await cb('bn:size:200', 42, { text: 'x' }); ok('un autre que le owner : rien', db.bot_setting[0].value === 300)
fin()
