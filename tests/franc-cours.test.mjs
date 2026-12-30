// Cours du $FRANC : sources dans l'ordre, historique une seule fois, valeur saisie par le owner en secours, acces public en lecture.
let ko = 0; const ok = (n, c, ...x) => { if (!c) ko++; console.log(c ? 'ok ' : 'KO ', n, ...(c ? [] : x.map((z) => JSON.stringify(z)?.slice(0, 900)))) }
let H, w; globalThis.Deno = { env: { get: (k) => k === 'SUPABASE_URL' ? 'http://sb' : 'cs' }, serve: (f) => { H = f } }; console.error = () => {}; const log = console.log; const st = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => st(f, ms > 5000 ? ms : 1, ...a)
const SOL = 'AacckLUizxHFpSGdcN9ppEfv2UCbdqZspEhHeR8Gpump', TON = 'EQBMR3POM1sdShe7QoSVt6DDauoor4QOK4HsN7eBdoi5lrn6', HAND = '2026-12-22T13:28:40.478+00:00'
globalThis.fetch = async (u, i = {}) => { u = String(u); w.calls.push(u)
  if (u.includes('/rest/v1/franc_price?on_conflict')) { w.saved.push(...JSON.parse(i.body)); return new Response(null, { status: 201 }) }
  if (u.includes('/rest/v1/franc_price?chain')) return Response.json(w.old || [])
  if (u.includes('/rest/v1/franc_market')) return Response.json([{ market_cap_usd: u.includes('eq.sol') ? 3250 : 474, updated_at: HAND }])
  if (u.includes('rpc/franc_price_series')) return w.down ? new Response('x', { status: 500 }) : Response.json(w.series || {})
  if (u.includes('runGetMethod') && w.web.blum) { const b = JSON.parse(i.body); w.asked.push(b); return w.web.blum(b.method) }
  for (const [k, v] of Object.entries(w.web)) if (u.includes(k)) return typeof v === 'number' ? new Response('', { status: v }) : Response.json(v)
  return new Response('', { status: 404 }) }
const load = async (o) => { w = { calls: [], saved: [], asked: [], web: {}, ...o }; await import('./.build/franc-cours.mjs?' + Math.random()) }
const post = async (body, h = { 'x-cron-secret': 'cs' }) => { console.log = () => {}; try { return await H(new Request('http://x', { method: 'POST', body: JSON.stringify(body), headers: h })) } finally { console.log = log } }
const near = (a, b) => Math.abs(a - b) < b * 1e-6

await load({ web: { 'frontend-api-v3.pump.fun': { usd_market_cap: 4000, total_supply: 1e15 }, ['tokens/' + SOL]: {}, '/pools/POOL/ohlcv/day': { data: { attributes: { ohlcv_list: [[1000, 1, 1, 1, 2e-6, 5], [90000, 1, 1, 1, 3e-6, 5]] } } }, '/pools/POOL/ohlcv/hour': { data: { attributes: { ohlcv_list: [[90000, 1, 1, 1, 3.5e-6, 5], [93600, 1, 1, 1, 0, 5]] } } } } })
w.web = { [SOL + '/pools']: { data: [{ attributes: { address: 'POOL' } }] }, ...w.web }
let r = await (await post({ collect: true })).json(), sol = w.saved.filter((s) => s.chain === 'solana'), ton = w.saved.filter((s) => s.chain === 'ton')
ok('Solana : cours de pump.fun, market cap divise par les jetons', near(sol[0].price_usd, 4e-6) && /:00:00\.000Z$/.test(sol[0].at), sol)
ok('historique : jours puis heures, sans doublon ni prix nul', sol.length === 3 && near(sol[1].price_usd, 2e-6) && near(sol[2].price_usd, 3.5e-6), sol)
ok('TON sans marche : valeur saisie par le owner, pour 1 milliard de jetons, a sa date', ton.length === 1 && near(ton[0].price_usd, 474e-9) && ton[0].at === HAND, ton, r)
// Le prix lu sur la blockchain : 30 SOL face a 1 073 000 000 jetons, SOL a 120 $.
const curve = (done = 0, owner = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P') => { const b = Buffer.alloc(82); b.writeBigUInt64LE(1073000000000000n, 8); b.writeBigUInt64LE(30000000000n, 16); b[48] = done; return { result: { value: { owner, data: [b.toString('base64'), 'base64'] } } } }
const chain = async (web) => { await load({ old: [{ at: 'x' }], web }); const out = await (await post({ collect: true })).json(); return { out: out.solana, price: w.saved.find((s) => s.chain === 'solana')?.price_usd } }
let c = await chain({ 'mainnet-beta.solana.com': curve(), 'simple/price': { solana: { usd: 120 } }, 'frontend-api-v3.pump.fun': { usd_market_cap: 9, total_supply: 1e15 } })
ok('Solana : prix de la courbe, avant pump.fun', near(c.price, 30 / 1073e6 * 120) && /blockchain/.test(c.out) && !w.calls.some((u) => /pump\.fun/.test(u)), c)
c = await chain({ 'mainnet-beta.solana.com': curve(), 'simple/price': 429, coinbase: { data: { amount: '100' } } }); ok('CoinGecko bloque : SOL lu chez Coinbase', near(c.price, 30 / 1073e6 * 100), c)
c = await chain({ 'mainnet-beta.solana.com': curve(1), 'simple/price': { solana: { usd: 120 } }, 'frontend-api-v3.pump.fun': { usd_market_cap: 4000, total_supply: 1e15 } }); ok('courbe finie : source suivante', near(c.price, 4e-6) && /pump\.fun/.test(c.out), c)
for (const [n, web] of [['compte d\'un autre programme', { 'mainnet-beta.solana.com': curve(0, 'AUTRE'), 'simple/price': { solana: { usd: 120 } } }], ['SOL sans cours', { 'mainnet-beta.solana.com': curve() }], ['Solana en panne', { 'mainnet-beta.solana.com': 429 }]]) { c = await chain(web); ok(n + ' : valeur saisie, et la raison dans le journal', near(c.price, 3.25e-6) && /saisi le 2026-12-22 \(blockchain .+pump\.fun .+dexscreener/.test(c.out), c) }
await load({ old: [{ at: 'x' }], web: { dexscreener: { pairs: [{ chainId: 'ton', baseToken: { address: TON }, priceUsd: '0.0000006', liquidity: { usd: 5 } }, { chainId: 'ton', baseToken: { address: 'AUTRE' }, priceUsd: '9', liquidity: { usd: 900 } }] } } })
await post({ collect: true }); ok('historique deja la : pas redemande ; TON par DexScreener, jamais un autre jeton', !w.calls.some((u) => /ohlcv|\/pools/.test(u)) && near(w.saved.find((s) => s.chain === 'ton').price_usd, 6e-7), w.saved, w.calls)
await load({}); ok('releve sans le secret : refuse', (await post({ collect: true }, {})).status === 403 && !w.saved.length)
const now = Date.now() / 1000 | 0, read = async () => { const q = await H(new Request('http://x')); return { s: q.status, cors: q.headers.get('access-control-allow-origin'), ...await q.json() } }
await load({ series: { solana: [[now - 90000, 3e-6], [now - 600, 4e-6]] } }); r = await read()
ok('lecture publique : dernier cours, points, etat', r.s === 200 && r.cors === '*' && r.chains.solana.price === 4e-6 && r.chains.solana.live && r.chains.solana.points.length === 2, r)
ok('TON jamais releve : aucun prix', r.chains.ton.price === 0 && !r.chains.ton.live && !r.chains.ton.points.length, r)
await load({ series: { ton: [[now - 6 * 86400, 2e-7]] } }); r = await read(); ok('dernier prix ancien : donne avec sa date, pas « en direct »', r.chains.ton.price === 2e-7 && !r.chains.ton.live, r)
w.calls = []; await read(); ok('deuxieme visiteur : memoire, la base n\'est pas relue', !w.calls.length, w.calls)
ok('une visite n\'interroge jamais les sources', !w.calls.some((u) => /pump|dexscreener|gecko|tonapi/.test(u)))
await load({ down: true }); ok('base en panne : 503', (await read()).s === 503)
// TON : le contrat de Blum donne le prix de sa courbe. 10 000 jetons = 67 274 + 6 660 171 nanotons (essai du vrai contrat, 176 M vendus).
const num = (n) => ({ type: 'num', value: '0x' + BigInt(n).toString(16) }), bcl = (phase) => [num(0), num(176294000n * 10n ** 9n), num(8n * 10n ** 17n), num(2n * 10n ** 17n), { type: 'slice', value: 'x' }, { type: 'slice', value: 'x' }, { type: 'cell', value: 'x' }, { type: 'slice', value: 'x' }, num(100), num(100), num(1790096125), num(phase), num(271)]
const blum = (phase = 0) => (m) => Response.json({ exit_code: 0, stack: m === 'get_bcl_data' ? bcl(phase) : [num(67274), num(6660171)] })
const ton1 = async (web) => { await load({ old: [{ at: 'x' }], web }); const out = await (await post({ collect: true })).json(); return { out: out.ton, price: w.saved.find((s) => s.chain === 'ton')?.price_usd } }
c = await ton1({ blum: blum(), 'ids=the-open-network': { 'the-open-network': { usd: 0.705 } } }); ok('TON : prix lu sur le contrat de Blum, avant les autres sources', near(c.price, 6727445 / 1e13 * 0.705) && /blum/.test(c.out) && Math.round(c.price * 1e9) === 474 && !w.calls.some((u) => /dexscreener.*EQBM/.test(u)), c, w.asked)
ok('lecture seule du bon jeton', w.asked.length === 2 && w.asked.every((a) => a.address === TON) && w.asked.map((a) => a.method).join() === 'get_bcl_data,tons_for_coins' && w.asked[1].stack[0].value === '10000000000000', w.asked)
c = await ton1({ blum: blum(), 'ids=the-open-network': 429, 'TON-USD': 404, 'rates?tokens=ton&': { rates: { TON: { prices: { USD: 0.7 } } } } }); ok('cours du TON : trois sources', near(c.price, 6727445 / 1e13 * 0.7), c)
c = await ton1({ blum: () => new Response('', { status: 429 }), 'methods/get_bcl_data': { success: true, exit_code: 0, stack: bcl(0).map(({ type, value }) => type === 'num' ? { type, num: value } : { type }) }, 'methods/tons_for_coins': { success: true, exit_code: 0, stack: [{ type: 'num', num: '0x106ca' }, { type: 'num', num: '0x65a06b' }] }, 'ids=the-open-network': { 'the-open-network': { usd: 0.705 } } }); ok('toncenter sature : tonapi prend le relais', near(c.price, (0x106ca + 0x65a06b) / 1e13 * 0.705) && /blum/.test(c.out), c)
c = await ton1({ blum: blum(1), 'ids=the-open-network': { 'the-open-network': { usd: 0.705 } }, 'dexscreener': { pairs: [{ chainId: 'ton', baseToken: { address: TON }, priceUsd: '0.0000009', liquidity: { usd: 5 } }] } }); ok('jeton passe sur un marche : la courbe n\'est plus lue', near(c.price, 9e-7) && /dexscreener/.test(c.out), c)
c = await ton1({}); ok('Blum illisible : valeur saisie, et la raison dans le journal', near(c.price, 474e-9) && /blum toncenter/.test(c.out), c)
// Le SOL et le GRAM eux-memes, sous l'heure du site.
const pair = async () => (await H(new Request('http://x/?coins=1'))).json(), both = { solana: { usd: 128.4, usd_24h_change: 2.314 }, 'the-open-network': { usd: 0.66, usd_24h_change: -1.05 } }
await load({ web: { 'include_24hr_change': both } }); r = await pair(); ok('SOL et GRAM : cours et variation', r.ok && r.sol.pct === 2.314 && r.sol.usd === 128.4 && r.gram.pct === -1.05, r)
w.calls = []; await pair(); ok('SOL et GRAM : en memoire cinq minutes', !w.calls.length, w.calls)
await load({ web: { 'include_24hr_change': 429, 'SOL-USD/stats': { open: '100', last: '103' }, 'GRAM-USD/stats': 404, 'TON-USD/stats': { open: '2', last: '1.9' } } }); r = await pair(); ok('CoinGecko bloque : Coinbase, GRAM sous son ancien nom', Math.abs(r.sol.pct - 3) < 1e-9 && Math.abs(r.gram.pct + 5) < 1e-9, r)
await load({}); r = await pair(); ok('aucune source : rien, sans erreur', r.ok && r.sol === null && r.gram === null, r); w.web = { 'include_24hr_change': both }; r = await pair(); ok('puis redemande aussitot', r.sol?.pct === 2.314, r)
console.log(ko ? 'ECHECS ' + ko : 'TOUT OK'); process.exit(ko ? 1 : 0)
