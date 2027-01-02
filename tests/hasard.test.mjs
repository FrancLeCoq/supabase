// Posts automatiques a une minute tiree au sort : photo du NAS gardee puis publiee, et chaque creneau passe bien par la file.
import { createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'
let ko = 0; const ok = (n, c, ...x) => { if (!c) ko++; console.log(c ? 'ok ' : 'KO ', n, ...(c ? [] : x.map((z) => JSON.stringify(z)?.slice(0, 700)))) }
let H, sent = [], queue = [], files = {}, posts = [], broken = '', refuse = false
globalThis.Deno = { env: { get: (k) => ({ SUPABASE_URL: 'http://db', SUPABASE_SERVICE_ROLE_KEY: 'cle', CRON_SECRET: 'cs', BOT_TOKEN: 'tok' })[k] }, serve: (f) => { H = f } }
console.error = () => {}; const log = console.log; const timer = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => timer(f, Math.min(ms, 5), ...a)
globalThis.fetch = async (u, i = {}) => { u = String(u?.url || u); const m = i.method || 'GET'
  if (u.includes('/storage/v1/')) { if (broken === 'stockage') return new Response('', { status: 500 })
    const name = u.match(/uploads\/(.+)$/)?.[1]
    if (m === 'POST') { files[name] = { bytes: new Uint8Array(i.body), type: i.headers['Content-Type'] }; return Response.json({}) }
    if (m === 'DELETE') { for (const p of JSON.parse(i.body).prefixes) delete files[p]; return Response.json([]) }
    return files[name] ? new Response(files[name].bytes) : new Response('', { status: 404 }) }
  if (u.includes('social_queue') && m === 'POST') { if (broken === 'file') return new Response('', { status: 500 }); queue.push(JSON.parse(i.body)); return new Response(null, { status: 201 }) }
  if (u.includes('social_queue')) return Response.json(queue.map((_, id) => ({ id })))
  if (u.includes('automation_sent')) { if (m === 'POST') { sent.push(JSON.parse(i.body).job_key); return new Response(null, { status: 201 }) } return Response.json(sent.filter((k) => u.includes('eq.' + k)).map((job_key) => ({ job_key }))) }
  if (u.includes('api.telegram')) { if (!/sendPhoto/.test(u)) return Response.json({ ok: true, result: { message_id: 1 } }); if (refuse) return Response.json({ ok: false, description: 'refus' }, { status: 400 }); posts.push(i.body instanceof FormData ? i.body.get('photo')?.size : 'url'); return Response.json({ ok: true, result: { message_id: 7 } }) }
  if (u.includes('http://db')) return Response.json([])
  return Response.json({}, { status: 500 }) }   // IA muette : texte de secours
const { turn } = await import('./.build/hot-wings.mjs'); console.log = () => {}
const JPG = new Uint8Array(5000).fill(1); JPG.set([0xff, 0xd8, 0xff, 0xe0])
const nas = async (time, bytes = JPG, test = '') => { const t = String(Math.floor(Date.now() / 1000)), sign = createHmac('sha256', 'tok').update('hot-wings:' + t + ':' + time + ':' + (test ? '1' : '0')).digest('hex')
  const r = await H(new Request('http://x/?time=' + time + (test ? '&test=1' : ''), { method: 'POST', headers: { 'x-nas-time': t, 'x-nas-sign': sign }, body: bytes })); return { s: r.status, ...(await r.json()) } }
const cron = async (body) => { const r = await H(new Request('http://x/', { method: 'POST', headers: { 'x-cron-secret': 'cs' }, body: JSON.stringify(body) })); return { s: r.status, ...(await r.json()) } }
const T = (n, c, ...x) => { console.log = log; ok(n, c, ...x); console.log = () => {} }
let r = await nas('14:20')
T('photo du NAS : gardee, rien de publie', r.ok && r.later && !posts.length && files['hot-wings-noon.jpg']?.bytes.length === 5000 && files['hot-wings-noon.jpg'].type === 'image/jpeg' && !sent.length, r, posts, sent)
T('un seul appel depose', queue.length === 1 && queue[0].fn === 'hot-wings' && JSON.stringify(queue[0].body) === '{"held":true,"time":"14:20"}' && Date.parse(queue[0].publish_at) > Date.now(), queue)
const paris = (iso) => new Date(iso).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }), many = (at, now) => Array.from({ length: 200 }, () => paris(turn(at, Date.parse(now)))).sort()
let w = many('18:55', '2027-01-05T13:20:30Z'); T('envoyee a 14h20 : publiee entre 18h56 et 19h10, hiver', w[0] === '18:56' && w.at(-1) === '19:10', w[0], w.at(-1))
w = many('18:55', '2027-07-05T12:20:30Z'); T('... comme en ete', w[0] === '18:56' && w.at(-1) === '19:10', w[0], w.at(-1))
w = many('21:40', '2027-01-05T21:02:00Z'); T('NAS en retard : 1 a 15 minutes apres maintenant', w[0] === '22:03' && w.at(-1) === '22:17', w[0], w.at(-1))
r = await nas('14:20'); T('le NAS insiste : toujours une seule', r.already && queue.length === 1, r, queue)
const call = queue.shift(); refuse = true; r = await cron(call.body); T('Telegram refuse : 503, la base rappellera, photo gardee', r.s === 503 && !sent.length && files['hot-wings-noon.jpg'], r); refuse = false
r = await cron(call.body); T('a sa minute : publiee, notee, effacee', r.ok && posts.join() === '5000' && sent.join() === 'hot-wings-noon' && !Object.keys(files).length, r, posts, sent, Object.keys(files))
r = await cron(call.body); T('rappel en trop : rien', posts.length === 1, r)
r = await nas('14:20'); T('le NAS revient apres : rien', r.already && posts.length === 1 && !queue.length, r)
r = await nas('21:40', new TextEncoder().encode('<html>'.padEnd(3000, 'x'))); T('pas une image : jamais mise en attente', !queue.length && !files['hot-wings-evening.jpg'], r)
r = await nas('18:55'); T('envoyee a 18h55 : le meme creneau', r.already && !queue.length, r)
sent = []; posts = []; broken = 'stockage'; r = await nas('21:40'); T('stockage en panne : publiee tout de suite', r.ok && !r.later && posts.length === 1 && sent.join() === 'hot-wings-evening', r, posts)
sent = []; posts = []; broken = 'file'; r = await nas('21:40'); T('file en panne : publiee tout de suite', r.ok && !r.later && posts.length === 1, r, posts)
broken = ''; posts = []; r = await nas('14:20', JPG, '1'); T('essai : immediat', r.ok && !r.later && posts.length === 1 && !queue.length, r, posts)
// Chaque creneau du rapport est tire au sort : par la base, ou par hot-wings. Les podcasts, eux, sortent a l'heure pile.
const sql = readFileSync('../supabase/migrations/20261231_posts_random_minutes.sql', 'utf8'), jobs = [...readFileSync('../supabase/functions/_shared/feeds.ts', 'utf8').matchAll(/\['([\w-]+)', '\d\d:\d\d/g)].map((m) => m[1])
T('les ' + jobs.length + ' creneaux du rapport passent par la file', jobs.length === 22 && jobs.every((j) => /^(hot-wings|podcast)-/.test(j) || sql.includes("'" + j + "'")), jobs.filter((j) => !sql.includes("'" + j + "'")))
console.log = log; console.log(ko ? 'ECHECS ' + ko : 'TOUT OK'); process.exit(ko ? 1 : 0)
