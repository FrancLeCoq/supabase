// Surveillance (toutes les 10 min) : fin de l'acces accorde par Meta, creneau en retard, sauvegarde du dimanche.
let ko = 0; const ok = (n, c, ...x) => { if (!c) ko++; console.log(c ? 'ok ' : 'KO ', n, ...(c ? [] : x.map((z) => JSON.stringify(z)?.slice(0, 700)))) }
let H; globalThis.Deno = { env: { get: (k) => k === 'SUPABASE_URL' ? 'http://db' : 'cs' }, serve: (f) => { H = f } }; console.error = () => {}
const clock = Date.now, RealDate = Date; let shift = 0, end = 0, dms = [], sent = [], asked = 0, down = false, backups = [{ day: 'x' }], stops = [], nets = null
globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [clock() + shift])) } static now() { return clock() + shift } }
globalThis.fetch = async (u, i = {}) => { u = String(u)
  if (u.includes('automation_report_today')) return Response.json({ day: '2027-01-01', crons: sent })
  if (u.includes('rpc/social_account')) return nets && JSON.parse(i.body).p_name === 'buffer' ? Response.json({ token: 't', id: 'XID', org: 'O', name: 'x', ig: { id: 'IG' }, tt: { id: 'TT' }, yt: { id: 'YT' } }) : Response.json(nets && JSON.parse(i.body).p_name === nets.sans ? null : { token: 'PAGE', id: '1', name: 'p', renewed_at: new Date().toISOString() })
  if (u.includes('debug_token')) { asked++; return down ? Response.json({ error: { message: 'x' } }, { status: 500 }) : Response.json({ data: { is_valid: true, expires_at: 0, data_access_expires_at: end / 1000 | 0 } }) }
  if (u.includes('automation_sent')) { if (i.method === 'POST') { sent.push(JSON.parse(i.body).job_key); return new Response(null, { status: 201 }) } return Response.json(backups) }
  if (u.includes('feed_switch')) return Response.json(stops.map((key) => ({ key, label: null, stopped: true })))
  if (nets) {
    const now = new Date(clock() + shift - 3600000).toISOString(), old = new Date(clock() + shift - 90000000).toISOString()
    if (u.includes('published_posts')) return nets.fb ? Response.json({ error: { message: 'mort', code: 190 } }, { status: 400 }) : Response.json({ data: [1, 2, 3].map((id) => ({ id, message: 'a', created_time: now })) })
    if (u.includes('graph.threads.net') && u.includes('/threads?')) return Response.json({ data: [1, 2].map((id) => ({ id, text: 'a', timestamp: now })) })
    if (u.includes('/media?')) return Response.json({ data: [now, now, old].map((timestamp, id) => ({ id, caption: 'a', timestamp, like_count: 7, comments_count: 2 })) })
    if (u.includes('api.buffer.com')) return Response.json({ data: { posts: { edges: [['XID', 'sent'], ['XID', 'error'], ['TT', 'sent']].map(([channelId, status]) => ({ node: { channelId, status, text: 'Coucou', error: { message: 'refus X' } } })) }, channels: ['XID', 'TT', 'YT'].map((id) => ({ id, isDisconnected: false })) } })
  }
  if (u.includes('api.telegram')) { dms.push(JSON.parse(i.body).text); return Response.json({ ok: true, result: { message_id: 1 } }) }
  return Response.json([]) }
await import('./.build/daily-report.mjs')
// Tous les creneaux du jour sont notes partis, sauf ce que le test retire.
const { readFileSync } = await import('node:fs'), jobs = [...readFileSync('../supabase/functions/_shared/feeds.ts', 'utf8').matchAll(/\['([\w-]+)', '\d\d:\d\d/g)].map((m) => m[1])
// iso : heure d'hiver a Paris.
const at = async (iso, without = []) => { shift = RealDate.parse(iso + '+01:00') - clock(); dms = []; asked = 0; sent = sent.filter((k) => k === 'alert-meta').concat(jobs.filter((j) => !without.includes(j))); await H(new Request('http://x', { method: 'POST', headers: { 'x-cron-secret': 'cs' }, body: '{"watch":true}' })); return dms }
end = RealDate.parse('2027-03-24T14:39:19Z')
const day = async (iso) => { sent = []; return (await at(iso)).filter((t) => /Facebook et Instagram/.test(t)) }
ok('8 mars : pas encore', !(await day('2027-03-08T10:02:00')).length, dms)
const m = await day('2027-03-10T10:02:00'); ok('14 jours avant : rappel, avec la date et la marche a suivre', m.length === 1 && /24 mars 2027, dans 14 jours/.test(m[0]) && /Tape ici \/reseaux, touche « Facebook »/.test(m[0]), m)
ok('meme jour, passage suivant : une seule fois', !(await at('2027-03-10T10:08:00')).length, dms)
ok('hors de 10 h : Meta n\'est pas interroge', !(await day('2027-03-22T11:02:00')).length && !asked, dms)
let n = 0; for (let d = 9; d <= 26; d++) n += (await day('2027-03-' + String(d).padStart(2, '0') + 'T10:02:00')).length
ok('J-14, J-7, puis de J-3 au lendemain : ' + n + ' rappels', n === 7, n)
ok('acces fini : le dit', /arrivé à sa fin/.test((await day('2027-03-25T10:02:00'))[0]), dms)
end += 90 * 86400000; ok('acces renouvele : plus aucun rappel', !(await day('2027-03-22T10:02:00')).length, dms)
down = true; ok('Meta ne repond pas : silence', !(await day('2027-06-20T10:02:00')).length, dms); down = false
sent = []; ok('30 min apres le creneau : pas d\'alerte, le post part jusqu\'a 15 min plus tard', !(await at('2027-01-05T12:10:00', ['fr-morning'])).length, dms)
sent = []; ok('creneau en retard : alerte', (await at('2027-01-05T12:20:00', ['fr-morning'])).some((t) => /Pas encore partie/.test(t) && /11:35/.test(t)), dms)
sent = []; ok('podcast du soir en retard : alerte avant minuit', (await at('2027-01-05T23:20:00', ['podcast-evening'])).some((t) => /22:30 Soir/.test(t)), dms)
sent = []; ok('tout est parti : silence', !(await at('2027-01-05T12:20:00')).length, dms)
sent = []; backups = []; ok('lundi sans sauvegarde : alerte', (await at('2027-01-04T09:10:00')).some((t) => /Aucune sauvegarde/.test(t)), dms)
backups = [{ day: 'x' }]; stops = ['fr']
sent = []; ok('rubrique arretee par /stop : aucune alerte', !(await at('2027-01-05T12:20:00', ['fr-morning'])).length, dms)
sent = []; stops = ['f1']; ok('un seul des deux sports arrete : le creneau compte toujours', (await at('2027-01-05T15:10:00', ['racing-news'])).some((t) => /14:20/.test(t)), dms)
const report = async (without) => { sent = jobs.filter((j) => !without.includes(j)); return (await (await H(new Request('http://x', { method: 'POST', body: JSON.stringify({ dryRun: true }), headers: { 'x-cron-secret': 'cs' } }))).json()).text }
stops = ['world', 'f1', 'motogp']; const rp = await report(['world-morning', 'world-eco', 'racing-news', 'podcast-evening'])
ok('rapport : arretees a part, le reste compte', jobs.length === 22 && /⏸️ 08:50 Réveil Info/.test(rp) && /✅ 13:25 Actu Midi/.test(rp) && /⏸️ 14:20/.test(rp) && /❌ 22:30 Soir/.test(rp) && /18\/19 messages/.test(rp) && /arrêté par toi, avec \/stop ou \/podcast\)/.test(rp), jobs.length, rp)
stops = []; ok('rapport complet : rien de special', /22\/22 messages/.test(await report([])) && !/⏸️/.test(await report([])))
nets = {}; const six = async () => (await report([])).split('🌐 Réseaux\n')[1]
let six1 = await six(); ok('les six reseaux, dans l\'ordre du bilan de /post, sans coeurs ni commentaires', six1 === '✅ Threads : 2 publiés sur 24 h\n⚠️ X : 1 publié sur 24 h\n   ❌ Coucou... : refus X\n✅ Facebook : 3 publiés sur 24 h\n✅ Instagram : 2 publiés sur 24 h\n✅ TikTok : 1 publié sur 24 h\n✅ YouTube : 0 publié sur 24 h', six1)
nets = { fb: true }; six1 = await six(); ok('jeton Facebook expire : le dit, a sa place', /\n⚠️ Facebook : jeton expiré, donne-m'en un nouveau avec \/reseaux\n✅ Instagram/.test(six1), six1)
nets = { sans: 'threads' }; six1 = await six(); ok('reseau non relie : pas de ligne', !/Threads/.test(six1) && /Facebook/.test(six1), six1)
console.log(ko ? 'ECHECS ' + ko : 'TOUT OK'); process.exit(ko ? 1 : 0)
