// Grosse actu qui evolue (suite cherchee toute seule), /focus, et rubriques arretees par /stop.
import { call, env, fin, gem, iso, load, ok, quiet, reset, st, w } from './outils/actus.mjs'
globalThis.setTimeout = (f, ms, ...a) => st(f, Math.min(ms, ms > 20000 ? ms : 5), ...a)
const f0 = globalThis.fetch
globalThis.fetch = async (u, o = {}) => {
  const b = typeof o.body === 'string' && String(u).includes('googleapis') ? JSON.parse(o.body) : null, p = b?.contents[0].parts[0].text || ''
  if (String(u).includes('news_jobs')) { if (o.method === 'DELETE') w.closed.push(String(u)); if (o.method === 'POST') w.jobs.push(JSON.parse(o.body)) }
  if (/^https:/.test(String(u)) && !b && !/telegram/.test(u)) w.read.push(String(u))
  if (p.startsWith('You are the news editor')) { w.rank.push(p); return gem(w.ranking([...p.matchAll(/^(\d+) \| ([^|]+) \| [^|]+ \| (.+)$/gm)], p)) }
  if (p.startsWith('You sort press headlines')) return gem('')   // premiere lecture gardee
  const r = await f0(u, o)
  if (String(u).includes('.example')) Object.defineProperty(r, 'url', { value: String(u) })
  return r
}
const ago = (h) => new Date(Date.now() - h * 36e5), five = ['https://bbc.example', 'https://gu.example', 'https://f24.example', 'https://abc.example', 'https://sky.example']
const WORLD = ['https://feeds.bbci.co.uk/news/world/rss.xml', 'https://www.theguardian.com/world/rss', 'https://www.france24.com/en/rss', 'https://abcnews.go.com/abcnews/internationalheadlines', 'https://feeds.skynews.com/feeds/rss/world.xml'], TECH = 'https://www.theverge.com/rss/index.xml'
const item = (t, l, h) => '<item><title><![CDATA[' + t + ']]></title><link>' + l + '</link><description>x</description><pubDate>' + ago(h).toUTCString() + '</pubDate></item>'
const rss = (x) => '<rss><channel><title>S</title>' + x.join('') + '</channel></rss>'
const page = (t, h, p) => '<html><head><title>' + t + '</title><meta property="article:published_time" content="' + ago(h).toISOString() + '"></head><body><article><p>' + p + '</p></article></body></html>'
const STRIKE = 'US forces strike military targets in Cuba', UN = 'UN Security Council holds emergency meeting on Cuba strikes', SERBIA = 'Serbia opposition candidate wins the presidential election'
const PAGES = { ...Object.fromEntries(WORLD.map((f, i) => [f, rss([item(STRIKE + ' ' + i, five[i] + '/strike', 8), ...(i < 2 ? [item(UN, five[i] + '/un', 1)] : []), ...(i < 3 ? [item(SERBIA, five[i] + '/serbia', 6)] : [])])])),
  ...Object.fromEntries(five.flatMap((d) => [[d + '/strike', page(STRIKE, 8, 'American aircraft hit the port of Havana, Cuba, before dawn, the Pentagon said on Monday. '.repeat(6))], [d + '/un', page(UN, 1, 'The UN Security Council met in emergency on Monday after the American strikes on Cuba, diplomats said. '.repeat(6))], [d + '/serbia', page(SERBIA, 6, 'The opposition candidate won the presidential election in Serbia, the commission said. '.repeat(6))]])) }
const nums = (m, re) => m.filter((x) => re.test(x[3])).map((x) => x[1]).join(', '), desk = (p, re) => [...p.matchAll(/^(\d+) \| ([^|]+) \| [^|]+ \| (.+)$/gm)].filter((x) => re.test(x[3])).map((x) => x[1]).join(', ')
const RANK = (cuba = 10) => (m) => '1. [' + nums(m, /strike military/) + '] IMPACT ' + cuba + ': US forces strike military targets in Cuba\n2. [' + nums(m, /Serbia/) + '] IMPACT 8: Serbia opposition candidate wins the presidential election'
const news = (p) => { const h = p.match(/EVENT \d+: ([^\n]+)/)?.[1] || 'Google story'; return 'THEME: T\nHEAD: ' + h + '\nSUMMARY: ' + (/UN/.test(h) ? 'The UN Security Council met on Cuba.' : /Serbia/.test(h) ? 'Serbia election won by the opposition.' : 'Havana port hit, Cuba, Pentagon.') }
// Le vrai controle compare les faits : ici, la frappe est deja publiee, le reste est nouveau.
const KNOWN = [{ slot: 'wr_demand', summary: 'US forces strike military targets in Cuba, the Pentagon says.', created_at: iso(7) }]
const judge = (p) => [...p.matchAll(/^--- ([A-Z]) ---\n(?:EVENT \d+: )?([^\n]+)/gm)].map(([, l, h]) => l + ' ' + (/strike military|strikes? again/.test(h) ? 'REPEAT 1' : /UN Sec/.test(h) ? 'UPDATE 1' : 'NEW')).join('\n')
const go = async (fn, body, o = {}) => { reset({ pages: PAGES, rank: [], desk: [], jobs: [], closed: [], read: [], stopped: [], focus: [], follow: undefined, ranking: RANK(), judge, log: KNOWN, ...o }); w.news = (p) => { w.np = [...(w.np || []), p]; return news(p) }; w.np = []; const h = await load(fn), [r, s] = await quiet(() => call(h, body)); return { r, s } }
const N = (o, kind = 'wr_midday') => go('daily-world', { kind, dryRun: true }, o), un = (i = 8) => (p) => '1. [' + desk(p, /Security Council/) + '] IMPACT ' + i + ': UN Security Council holds emergency meeting on Cuba strikes'

// -- Suite automatique d'une grosse actu (le cas du 28/12 : Cuba, classe 10/10, ecarte quatre fois comme deja publie)
let x = await N({ follow: un() })
ok('grosse actu deja publiee : c\'est sa suite qui part', x.r.ok && /UN Security Council/.test(x.r.en) && x.r.trace.some((t) => /suite de « US forces strike/.test(t)) && x.r.trace.some((t) => /^SUITE DE/.test(t)), x)
ok('la suite est cherchee avec tout ce qui est deja publie, et pour cette rubrique', w.desk.length === 1 && /ALREADY BEEN TOLD[\s\S]*US forces strike military targets/.test(w.desk[0]) && /must belong to this edition/.test(w.desk[0]), w.desk)
ok('controle : seul le fait nouveau est compare', /marked FOLLOW-UP continues a story/.test(w.judges[0]) && /EVENT 1: UN Security[^\n]*\nFOLLOW-UP of a running story/.test(w.judges[0]), w.judges[0])
ok('redaction : le fait nouveau dans l\'accroche', /This is a follow-up: HEAD gives the new fact/.test(w.np[0]) && /Readers already know this/.test(w.np[0]), w.np[0])
x = await N({ follow: () => 'NONE' }); ok('rien de neuf : l\'actu suivante, sans redite', x.r.ok && /Serbia/.test(x.r.en) && x.r.trace.some((t) => /sans suite importante/.test(t)), x)
x = await N({ follow: un(4) }); ok('suite sans importance : l\'actu suivante', /Serbia/.test(x.r.en), x)
x = await N({ follow: un(6) }); ok('suite moyenne contre une autre grosse actu : la mieux notee passe', /Serbia/.test(x.r.en) && w.desk.length === 1, x)
x = await N({ follow: un(), ranking: RANK(8) }); ok('actu ordinaire : aucune recherche de suite', w.desk.length === 0 && /Serbia/.test(x.r.en), x)
x = await N({ follow: un(), judge: (p) => judge(p).replace('UPDATE 1', 'REPEAT 1') }); ok('suite deja racontee : ecartee, l\'actu suivante part', /Serbia/.test(x.r.en) && x.r.trace.some((t) => /^DEJA PUBLIE.*UN Security/.test(t)), x)

x = await N({ follow: (p) => '1. [' + desk(p, /strike military/) + '] IMPACT 8: US forces strike military targets again, leading to a UN meeting\n2. [' + desk(p, /Security Council/) + '] IMPACT 7: UN Security Council holds emergency meeting on Cuba strikes' }); ok('premier fait deja connu : le deuxieme fait nouveau part', /UN Security/.test(x.r.en) && x.r.trace.some((t) => /^DEJA PUBLIE.*leading to a UN/.test(t)), x)
ok('consigne : le fait nouveau seul, sans rappeler l\'ancien', /tells ONLY what is new/.test(w.desk[0]))

// -- Une crise qui en ouvre une autre : Cuba deja raconte, Taiwan qui monte
const TW = 'China sends warships around Taiwan citing US strikes on Cuba', LONG = 'US forces strike military targets in Cuba, the Pentagon says. ' + 'x'.repeat(170) + ' Havana port is closed.'
const TWO = { ...PAGES, ...Object.fromEntries(WORLD.map((f, i) => [f, PAGES[f].replace('</channel>', item(TW + ' ' + i, five[i] + '/tw', 2) + '</channel>')])), ...Object.fromEntries(five.map((d) => [d + '/tw', page(TW, 2, 'China sent warships around Taiwan on Monday and cited the American strikes on Cuba, Taipei said. '.repeat(6))])) }
const both = (m) => RANK()(m) + '\n3. [' + nums(m, /Taiwan/) + '] IMPACT 9: China sends warships around Taiwan'
const line = (p, re, i, h) => '1. [' + desk(p, re) + '] IMPACT ' + i + ': ' + h
x = await N({ pages: TWO, ranking: both, log: [{ ...KNOWN[0], summary: LONG }], follow: (p) => /THE STORY[^\n]*Taiwan/.test(p) ? line(p, /Taiwan/, 9, 'China sends warships around Taiwan') : 'NONE' })
ok('deux grosses actus : chacune a sa recherche de suite, Taiwan part', w.desk.length === 2 && /Taiwan/.test(x.r.en) && x.r.trace.some((t) => /sans suite importante : US forces/.test(t)), x, w.desk.length)
ok('la recherche de suite lit le texte des posts, pas seulement leur titre', w.desk.every((p) => /Havana port is closed/.test(p)) && !/Havana port is closed/.test(w.rank[0]), w.desk[0].slice(0, 1500))
ok('une consequence dans un autre pays compte, si la presse fait le lien', w.desk.every((p) => /ANOTHER country/.test(p) && /Never make that link yourself/.test(p)))
x = await N({ pages: TWO, ranking: both, follow: (p) => line(p, /Taiwan/, 8, 'China sends warships around Taiwan') }); ok('le meme fait trouve deux fois n\'est garde qu\'une fois', x.r.trace.filter((t) => /^\[impact 8.*Taiwan/.test(t)).length === 1, x)

// -- /focus
const CUBA = [{ id: 1, area: 'world', subject: 'Frappes américaines à Cuba', until: '2100' }]
x = await N({ focus: CUBA, ranking: RANK(6), follow: un(5) }); ok('/focus : le sujet passe devant, meme moins bien note', x.r.ok && /UN Security Council/.test(x.r.en) && /Frappes américaines à Cuba/.test(w.desk[0]) && !/must belong to this edition/.test(w.desk[0]) && x.r.trace.some((t) => /focus « Frappes/.test(t)), x)
x = await N({ focus: CUBA, ranking: RANK(6) }); ok('/focus sans nouveaute : l\'actu habituelle, et c\'est note', /Serbia/.test(x.r.en) && x.r.trace.some((t) => /^focus « Frappes.*rien de nouveau/.test(t)), x)
x = await N({ focus: [{ ...CUBA[0], area: 'fr' }], ranking: RANK(6), follow: un() }); ok('/focus d\'une autre rubrique : ignore ici', w.desk.length === 0 && /Serbia/.test(x.r.en), x)
x = await N({ focus: CUBA, ranking: () => 'NONE', follow: un() }, 'wr_tech'); ok('creneau tech : le sujet est cherche dans la presse generale', /UN Security Council/.test(x.r.en) && w.read.includes(TECH) && w.read.includes(WORLD[0]), [x, w.read.length])
x = await N({ ranking: () => 'NONE', search: () => 'NONE' }, 'wr_tech'); ok('sans /focus : seulement les flux du creneau', !w.read.includes(WORLD[1]) && !w.desk.length, w.read.length)
x = await N({ focus: CUBA, pages: {}, search: () => 'NONE' }); ok('presse en panne : le sujet devient une piste pour Google', /Search them first[^\n]*\n- Frappes américaines/.test(w.prompts[0] || ''), w.prompts[0])
const MGP = 'https://www.motorsport.com/rss/motogp/news/', MF1 = 'https://www.motorsport.com/rss/f1/news/', RACE = { [MGP]: rss(['Trackhouse signs Gonzalez for 2027', 'a b c d', 'e f g h', 'i j k l', 'm n o p'].map((t, i) => item(t, 'https://ms.example/motogp/' + i, 9 + i))), [MF1]: rss([item('Verstappen wins the title', 'https://ms.example/f1/1', 5)]), 'https://ms.example/motogp/0': page('Trackhouse signs Gonzalez for 2027', 9, 'Trackhouse has signed Gonzalez for the 2027 MotoGP season, the team said. '.repeat(6)), 'https://ms.example/f1/1': page('Verstappen wins the title', 5, 'Verstappen has won the Formula 1 title, the FIA said on Sunday evening. '.repeat(6)) }
const race = (m) => '1. [' + nums(m, /Verstappen/) + '] IMPACT 8: Verstappen wins the title\n2. [' + nums(m, /Trackhouse/) + '] IMPACT 6: Trackhouse signs Gonzalez for 2027'
const R = (o, body = { action: 'daily_news' }) => go('racing', body, { pages: RACE, ranking: race, log: [], judge: () => 'NEW', ...o }), said = () => w.tg.filter((t) => t[0] === 'sendMessage' || t[0] === 'sendPhoto').map((t) => JSON.stringify(t[1])).join('')
await R({ focus: [{ id: 2, area: 'motogp', subject: 'Trackhouse', until: '2100' }], follow: (p) => '1. [' + desk(p, /Trackhouse/) + '] IMPACT 6: Trackhouse signs Gonzalez for 2027' }); ok('/focus MotoGP : l\'actu de 14h20 le suit, dans le bon sujet', w.posted[0]?.slot === 'racing_gp_news', w.posted, w.tg)

// Un complement (contrat signe apres une rumeur) passe, en F1 et MotoGP seulement ; la vraie redite, non.
const RUMOUR = [{ slot: 'racing_gp_news', summary: 'Trackhouse in talks with Gonzalez', created_at: new Date(Date.now() - 2 * 86400000).toISOString() }], only = (m) => '1. [' + nums(m, /Trackhouse/) + '] IMPACT 6: Trackhouse signs Gonzalez for 2027'
await R({ log: RUMOUR, ranking: only, judge: () => 'A UPDATE 1' }); ok('MotoGP : le complement d\'une actu deja publiee part', w.posted[0]?.slot === 'racing_gp_news' && /COMPLEMENT is also an UPDATE/.test(w.judges[0]) && /solid new fact about it/.test(w.rank[0]), [w.posted, w.judges[0]?.slice(-900)])
await R({ log: RUMOUR, ranking: only, judge: () => 'A REPEAT 1', search: () => 'NONE' }); ok('MotoGP : la redite reste ecartee', !w.posted.length, w.posted)
x = await N({}); ok('ailleurs : la regle du complement ne s\'applique pas', w.judges.length > 0 && !/COMPLEMENT/.test(w.judges[0]) && /something important has happened since/.test(w.rank[0]), w.judges[0]?.slice(-600))

// -- /stop
x = await go('daily-world', { kind: 'wr_midday' }, { stopped: ['world'] }); ok('World Roost arrete : rien n\'est lu ni publie', x.r === 'stopped' && !w.read.length && !w.tg.length && !w.posted.length, x)
x = await go('daily-world', { kind: 'wr_midday', carry: { retry: 2, job: 5 } }, { stopped: ['world'] }); ok('recherche en cours : abandonnee, pas reprise', x.r === 'stopped' && w.closed.some((u) => /id=eq\.5/.test(u)) && !w.relay.length, [x, w.closed])
await go('daily-world', { kind: 'fr_morning' }, { stopped: ['world'], pages: {} }); ok('French Coop continue', w.read.length > 5, w.read.length)
for (const [fn, body, key] of [['daily-crypto', { kind: 'evening' }, 'crypto'], ['daily-pump', { kind: 'dump' }, 'crypto'], ['daily-general', { kind: 'gn' }, 'general'], ['daily-hot', { slot: 'hot-morning' }, 'hotnews']]) { x = await go(fn, body, { stopped: [key] }); ok(fn + ' arrete', x.r === 'stopped' && !w.tg.length && !w.prompts.length && !w.read.length, [x, w.read]) }
x = await go('hot-wings', { photo: 'https://x.example/a.jpg', time: '14:20' }, { stopped: ['hotwings'] }); ok('Hot Wings arrete : le NAS est prevenu', x.r.ok && x.r.stopped && !w.tg.length, x)
await R({ stopped: ['f1', 'motogp'] }); ok('F1 et MotoGP arretes : rien', !w.read.length && !w.posted.length, w.posted)
await R({ stopped: ['f1'], ranking: (m) => '1. [' + nums(m, /Trackhouse/) + '] IMPACT 6: Trackhouse signs Gonzalez for 2027' }); ok('F1 arretee : MotoGP seul, publie sans relecture', w.posted[0]?.slot === 'racing_gp_news' && !/Verstappen/.test(w.rank[0]) && !w.saved, [w.posted, w.rank[0]?.slice(-600)])
delete w.saved; await R({ stopped: ['f1'], ranking: race, search: () => 'NONE' }, { action: 'daily_news', carry: { retry: 0, found: { text: 'EVENT 1: Verstappen wins the title\nSPORT: F1\nFacts', sources: [], model: 'presse', trace: [] }, job: 5 } }); ok('F1 arretee en cours de route : son actu n\'est jamais publiee cote MotoGP', !w.posted.some((p) => /Verstappen/.test(p.summary)) && !/Verstappen/.test(said()), [w.posted, w.tg])
x = await go('breaking-news', { category: 'motogp', auto: true }, { pages: RACE, ranking: (m) => '1. [' + nums(m, /Trackhouse/) + '] IMPACT 6: Trackhouse signs Gonzalez for 2027', log: [], judge: () => 'NEW', stopped: ['f1', 'motogp'], focus: [{ id: 2, area: 'motogp', subject: 'Trackhouse', until: '2100' }] }); ok('Actu auto MotoGP, a la demande : marche toujours, sans /focus', w.saved && !w.desk.length, [x, w.tg])

// -- /stop par plateforme : la meme actu, la ou la rubrique est ouverte
const nets = () => (w.queue || []).map((q) => q.fn + (q.body.to ? '/' + q.body.to : '') + '=' + q.body.copy).join(), kinds = () => w.tg.map((t) => t[0] + '>' + t[1].chat_id).join()
const P = (cut, o = {}) => go('daily-world', { kind: 'wr_midday' }, { queue: [], social: true, ranking: (m) => '1. [' + nums(m, /Serbia/) + '] IMPACT 8: Serbia opposition candidate wins the presidential election', cut: { world: cut }, ...o })
await P([]); ok('rien d\'arrete : Telegram et tous les reseaux, copies marquees', /-1003842240104/.test(kinds()) && /^threads=world-threads,buffer=world-x,facebook=world-facebook/.test(nets()), [kinds(), nets()])
await P(['x', 'facebook']); ok('X et Facebook arretes : ni l\'un ni l\'autre', /-1003842240104/.test(kinds()) && /threads=world-threads/.test(nets()) && !/world-x|world-facebook/.test(nets()) && w.posted.length === 1, [kinds(), nets()])
await P(['tg']); ok('Telegram arrete : rien dans le groupe, les reseaux continuent, l\'actu est notee', !/-1003842240104/.test(kinds()) && /threads=world-threads,buffer=world-x,facebook=world-facebook/.test(nets()) && w.posted.length === 1, [kinds(), nets(), w.posted])
{ const { publishNews } = await import('./.build/social.mjs'), send = (cut, o = {}) => { reset({ queue: [], social: true, cut: { fr: cut } }); return publishNews('1:T', 'fr', { threadId: 9, photo: { bytes: new Uint8Array(9), mime: 'image/jpeg' }, home: 'fr', en: 'EN', fr: 'FR', ...o }) }
  let sent = await send(['tg']); ok('sans Telegram, la photo passe par le prive du owner et en repart', sent && kinds() === 'sendPhoto>6593812300,deleteMessage>6593812300' && w.tg[0][1].disable_notification === 'true' && w.queue.length === 4 && w.queue.every((q) => q.body.fileId === 'PH') && /buffer\/instagram=fr-instagram/.test(nets()), [w.tg, w.queue])
  await send(['instagram']); ok('Instagram seul arrete', nets() === 'threads=fr-threads,buffer=fr-x,facebook=fr-facebook' && /^sendPhoto>-100/.test(kinds()), [kinds(), nets()])
  await send(['x', 'threads', 'facebook', 'instagram']); ok('Telegram seul', !w.queue.length && w.tg.length === 1, w.queue)
  reset({ queue: [], social: true, stopped: ['fr'] }); sent = await publishNews('1:T', 'fr', { threadId: 9, photo: null, en: 'EN', fr: 'FR' }); ok('arrete partout pendant la recherche : rien ne part', !sent && !w.tg.length && !w.queue.length, w.tg) }

// -- NAS : que faut-il ne pas publier ?
const nas = async (o, body, h = { 'x-cron-secret': 'cs' }) => { reset({ sent: [], ...o }); const f = globalThis.fetch; globalThis.fetch = async (u, i = {}) => { if (String(u).includes('feed_switch')) { if (i.method) { w.sent.push([i.method, decodeURIComponent(String(u)), i.body && JSON.parse(i.body)]); return new Response(null, { status: 204 }) } return o.down ? new Response('x', { status: 500 }) : Response.json(o.rows || []) } return f(u, i) }
  try { const fn = await load('feed-switch'), [r] = await quiet(() => fn(new Request('http://x', { method: 'POST', body: JSON.stringify(body), headers: h }))); return { status: r.status, body: r.status === 200 ? await r.json() : null } } finally { globalThis.fetch = f } }
const feeds = [{ thread: 12, name: 'Alpha' }, { thread: 7, name: 'Beta, Gamma' }, { thread: 12, name: 'doublon' }, { thread: 0, name: '<b>General' }]
let n = await nas({ rows: [{ key: 'nas:12', label: 'Alpha', stopped: true }, { key: 'nas:99', label: 'Ancien', stopped: true }, { key: 'world', label: null, stopped: false }] }, { feeds })
ok('NAS : sujets arretes rendus, noms nouveaux enregistres sans toucher a l\'arret', n.body.stopped.join() === 'nas:12,nas:99' && w.sent[0][0] === 'POST' && JSON.stringify(w.sent[0][2]) === JSON.stringify([{ key: 'nas:7', label: 'Beta, Gamma' }, { key: 'nas:0', label: 'bGeneral' }]), [n, w.sent])
ok('sujet retire du NAS : quitte la liste, lui seul', w.sent[1]?.[0] === 'DELETE' && /in\.\("nas:99"\)/.test(w.sent[1][1]) && w.sent.length === 2, w.sent)
n = await nas({ rows: [{ key: 'nas:12', label: 'Alpha', stopped: false }] }, {}); ok('NAS sans liste : rien n\'est efface', n.body.stopped.length === 0 && !w.sent.length, [n, w.sent])
n = await nas({}, {}, {}); ok('sans signature : refuse', n.status === 403, n)
n = await nas({ down: true }, {}); ok('base injoignable : 503, le NAS publie comme d\'habitude', n.status === 503, n)
{ const { createHmac } = await import('node:crypto'), t = String(Date.now() / 1000 | 0), s = createHmac('sha256', env.BOT_TOKEN).update('feed-switch:' + t).digest('hex'); n = await nas({ rows: [] }, {}, { 'x-nas-time': t, 'x-nas-sign': s }); ok('signature du NAS : acceptee', n.status === 200, n) }
fin()
