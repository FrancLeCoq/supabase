// /people : liste des sujets, redaction d'apres les articles choisis, garde-fous.
import { call, fin, gem, load, ok, quiet, reset, st, w } from './outils/actus.mjs'

globalThis.setTimeout = (f, ms, ...a) => st(f, Math.min(ms, ms > 20000 ? ms : 5), ...a)   // attentes courtes

const item = (u, t) => `<item><title>${t}</title><link>${u}</link><pubDate>${new Date(Date.now() - 36e5).toUTCString()}</pubDate><description>Une phrase de résumé pour cet article people.</description></item>`
const page = (t) => `<html><head><title>${t}</title><meta property="og:title" content="${t}"></head><body><article><p>${(t + ' : selon son entourage, la vedette a tout raconté hier soir devant 3 millions de téléspectateurs, et « rien ne sera plus comme avant ». ').repeat(3)}</p></article></body></html>`
const A = 'Zaza quitte la télé après 20 ans', B = 'Le rappeur Momo répond à son clash avec Lulu', C = 'Un tiktokeur devient célèbre avec son péage'
const feed = 'https://www.public.fr/feed', closer = 'https://www.closermag.fr/feed'
const pages = { [feed]: '<rss>' + item('https://www.public.fr/a', A) + item('https://www.public.fr/b', B) + item('https://www.public.fr/c', C) + item('https://www.public.fr/d', 'Horoscope du jour') + '</rss>', [closer]: '<rss>' + item('https://www.closermag.fr/a', A) + '</rss>',
  'https://www.public.fr/a': page(A), 'https://www.closermag.fr/a': page(A), 'https://www.public.fr/b': page(B), 'https://www.public.fr/c': page(C) }
const SHORT = 'ACCROCHE: Zaza quitte la télé après 20 ans\nTEXTE: Devant 3 millions de téléspectateurs, elle a lâché : « rien ne sera plus comme avant ». 😢'
const FULL = SHORT + ' ' + 'Ses fans lui reprochent de partir sans prévenir, et elle leur répond qu\'elle voulait le dire elle-même. '.repeat(2).trim()
let writes = 0, write = () => FULL
let rank = [], sort = '', titles = '', fr = '', lines = ''
const f0 = globalThis.fetch
globalThis.fetch = async (u, o = {}) => {
  if (String(u).includes('googleapis')) { const p = JSON.parse(o.body).contents[0].parts[0].text
    if (p.startsWith('You are the news editor')) { rank.push(p); return gem(lines) }
    if (p.startsWith('You sort press headlines')) return gem('')
    if (p.startsWith('Tu présentes au rédacteur')) { sort = p; return gem(titles) }
    if (p.startsWith('Tu rédiges une actu people')) { fr = p; writes++; return gem(write(writes)) } }
  return f0(u, o) }
const n = (t) => { const i = rank.at(-1)?.split('\n').find((l) => /^\d+ \|/.test(l) && l.includes(t)); return i?.split(' ')[0] }
const text = () => w.tg.at(-1)[1]

// -- La liste
reset({ pages }); let T = await load('trends')
await quiet(() => call(T, { kind: 'people' })); ok('rien de marquant : le dit, « Mon sujet » reste', /Rien de marquant/.test(text().text) && text().reply_markup.inline_keyboard[0][0].callback_data === 'pe:own' && !w.posted.length, w.tg)
ok('consigne : phenomenes du web d\'abord, tendances X, propre bareme', /influencers, TikTokers/.test(rank[0]) && /Trending on X in France right now: Clint Eastwood/.test(rank[0]) && /everybody in France is talking/.test(rank[0]) && !/turning point for the world/.test(rank[0]) && !/gossip/.test(rank[0]) && /episode summaries/.test(rank[0]) && !/LOCAL/.test(rank[0]), rank[0])
const ids = [A, B, C].map(n), both = rank[0].split('\n').filter((l) => /^\d+ \|/.test(l) && l.includes(A)).map((l) => l.split(' ')[0]).join(', ')
lines = `1. [${both}] IMPACT 8: Zaza leaves television\n2. [${ids[1]}] IMPACT 7: Rapper Momo answers Lulu\n3. [${ids[2]}] IMPACT 6: A TikToker becomes famous`
titles = '1 | Zaza quitte la télé après 20 ans | Elle dit que « rien ne sera plus comme avant »\n2 | NON\n3 | Un tiktokeur célèbre grâce à son péage | Ses vidéos divisent tout le pays'
reset({ pages }); await quiet(() => call(T, { kind: 'people' })); const m = text(), kb = m.reply_markup.inline_keyboard
ok('sujets numerotes a la suite, journaux en lien, sujet refuse absent', /1️⃣ <b>Zaza quitte la télé après 20 ans<\/b>\nElle dit/.test(m.text) && /2️⃣ <b>Un tiktokeur/.test(m.text) && !/Momo/.test(m.text) && /<a href="https:\/\/www\.public\.fr\/a">public\.fr<\/a>/.test(m.text) && /closermag\.fr<\/a>/.test(m.text), m.text)
titles = '3 | Un tiktokeur célèbre grâce à son péage | Ses vidéos divisent\n1 | Zaza quitte la télé après 20 ans | Elle dit tout'
reset({ pages }); await quiet(() => call(T, { kind: 'people' })); ok('toujours du plus fort au moins fort', /1️⃣ <b>Zaza[\s\S]*2️⃣ <b>Un tiktokeur/.test(text().text), text().text)
ok('boutons', kb.flat().map((b) => b.callback_data).join() === 'pe:1,pe:2,pe:more,pe:own', kb)
ok('sujets proposes notes ; aucune recherche Google', w.posted.length === 2 && w.posted.every((p) => p.slot === 'people_idea') && !w.prompts.length, w.posted)
ok('garde-fous dans la consigne', /mineur/.test(sort) && /orientation sexuelle/.test(sort) && /« selon… »/.test(sort) && /qu'une étiquette/.test(sort) && /si les gens sont ravis/.test(sort), sort)
reset({ pages, log: [{ slot: 'people_idea', summary: 'Zaza quitte la télé', created_at: new Date().toISOString() }, { slot: 'people', summary: 'Vieille actu people', created_at: new Date().toISOString() }] })
await quiet(() => call(T, { kind: 'people', more: true })); ok('« D\'autres sujets » : ceux deja vus et deja publies sont exclus', /already proposed: Zaza quitte la télé/.test(rank.at(-1)) && /Vieille actu people/.test(rank.at(-1)), rank.at(-1).slice(0, 2500))
await quiet(() => call(T, { kind: 'people' })); ok('nouvelle demande simple : ils peuvent revenir', !/already proposed/.test(rank.at(-1)))

// -- La redaction
reset({ chars: 480, pages, en: () => '🚨 Zaza leaves TV after 20 years\n\nIn front of 3 million viewers she said: "nothing will be the same".' }); const B2 = await load('breaking-news'), urls = ['https://www.public.fr/a', 'https://www.closermag.fr/a']
await quiet(() => call(B2, { category: 'people', subject: A, urls }))
ok('ecrite d\'apres les articles, sans recherche', !w.prompts.length && /rien ne sera plus comme avant/.test(fr) && /- public\.fr:/.test(fr) && /entre 265 et 395 caractères, espaces compris ; jusqu'à 445 seulement/.test(fr), fr)
ok('garde-fous de redaction', /Un mineur : seulement les faits publics/.test(fr) && /au conditionnel/.test(fr) && /un physique, une origine/.test(fr), fr)
ok('brouillon : French Coop, memoire, sources', w.saved?.thread_id === 2290 && w.saved.log_slot === 'people' && w.saved.sources.length === 2 && w.saved.fr.startsWith('🚨 Zaza quitte la télé après 20 ans\n\nDevant 3 millions') && /Zaza leaves TV/.test(w.saved.en), w.saved)
ok('apercu : francais d\'abord, parcours habituel', /Aperçu — ⭐ Actu people · \d+\/480 caractères<\/b>\n\n🚨 Zaza quitte/.test(text().text) && text().reply_markup.inline_keyboard[0][0].callback_data === 'nw:img:9', w.tg)
ok('relue contre les articles', w.checks.length === 1 && /PRESS|public\.fr/.test(w.checks[0]), w.checks)
reset({ chars: 480, pages, check: () => 'WRONG: "20 ans" = les articles disent 10 ans' }); await quiet(() => call(B2, { category: 'people', subject: A, urls })); ok('erreur relevee : signalee au owner', /À relire avant de publier/.test(text().text) && /10 ans/.test(text().text), w.tg)
reset({ chars: 480, pages: {}, search: () => 'NONE' }); await quiet(() => call(B2, { category: 'people', subject: 'Hamza', urls })); ok('articles illisibles : recherche ; rien de credible : jamais de rumeur', w.prompts.length === 1 && /only a name/.test(w.prompts[0]) && /pas écrire une rumeur/.test(text().text) && !w.saved?.never && w.tg.length === 1, w.tg)
reset({ chars: 480, pages: {}, search: () => 'Zaza left TV after 20 years, 3 million viewers.' }); await quiet(() => call(B2, { category: 'people', subject: 'Zaza' })); ok('/people un nom : recherche puis redaction', w.prompts.length === 1 && /Actu people/.test(text().text), w.tg)
writes = 0; write = (i) => i === 1 ? SHORT : FULL; reset({ chars: 480, pages }); await quiet(() => call(B2, { category: 'people', subject: A, urls })); ok('texte maigre : un essai plus complet', writes === 2 && /trop maigre/.test(fr) && /Ses fans/.test(w.saved.fr), [writes, w.saved?.fr])
writes = 0; write = (i) => i === 1 ? SHORT : SHORT + ' Un record de 77 ans.'; reset({ chars: 480, pages }); await quiet(() => call(B2, { category: 'people', subject: A, urls })); ok('essai suivant faux : le texte juste est garde', /avant ». 😢$/.test(w.saved.fr) && !/77/.test(w.saved.fr), [writes, w.saved?.fr])
writes = 0; write = () => SHORT + ' Ses fans lui reprochent de partir sans prévenir.'; reset({ pages }); await quiet(() => call(B2, { category: 'people', subject: A, urls })); ok('280 caracteres : consigne plus courte, texte garde du premier coup', writes === 1 && /entre 195 et 235/.test(fr) && /\/280 caractères/.test(text().text), [writes, fr])
write = () => FULL
const bad = await call(B2, { category: 'people', auto: true }); ok('sans sujet : refuse', bad.error === 'bad request', bad)
fin()
