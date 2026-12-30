// ================================================================
//  franc-cours — cours du $FRANC pour le site : valeur du portefeuille et graphiques.
//
//  GET -> { ok, chains: { solana: { price, at, live, points: [[secondes, prix], ...] }, ton: ... } }
//    price en dollars pour 1 $FRANC. live false : dernier prix connu, par exemple le market cap tape dans /postauto.
//  GET ?coins=1 -> { ok, sol: { usd, pct }, gram: { usd, pct } } : le SOL et le GRAM eux-memes (l'ancien Toncoin), variation sur 24 h,
//    sous l'heure du site. null : aucune source n'a repondu.
//  POST { collect: true } (x-cron-secret, chaque heure) : releve le cours, et recupere l'historique
//    des marches tant qu'il manque.
//
//  Les visiteurs ne contactent que cette adresse : aucune source n'apprend qui regarde.
//  Sources, dans l'ordre : la blockchain Solana, pump.fun, la blockchain TON (contrat Blum), DexScreener, GeckoTerminal,
//  TonAPI (TON), puis le market cap tape.
//  Sur pump.fun comme sur Blum, le prix sort de la courbe du contrat : il reste lisible meme sans aucun echange.
//  Market cap : prix x 1 milliard de jetons sur les deux blockchains, comme l'affichent pump.fun et Blum.
// ================================================================
import { tfetch } from '../_shared/ai.ts'
import { db } from '../_shared/publish.ts'

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey' }
const COINS = { solana: 'AacckLUizxHFpSGdcN9ppEfv2UCbdqZspEhHeR8Gpump', ton: 'EQBMR3POM1sdShe7QoSVt6DDauoor4QOK4HsN7eBdoi5lrn6' }
type Chain = keyof typeof COINS
const CHAINS = Object.keys(COINS) as Chain[]
const SUPPLY = 1e9   // jetons prevus par pump.fun et par Blum, vendus ou pas
const GECKO = 'https://api.geckoterminal.com/api/v2/networks/'

// La courbe du $FRANC : compte derive de « bonding-curve » et de l'adresse du jeton, chez le programme pump.fun.
const PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P', CURVE = '6PkrmYLTQmCTqqwTz6x5vGSkHKPXhFZ9Pv3BxRrVFPcE'

const get = async (url: string, body?: unknown, extra: Record<string, string> = {}): Promise<any> => {
  try {
    const res = await tfetch(url, { headers: { Accept: 'application/json', ...extra, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) }, 9000)
    if (!res.ok) { await res.body?.cancel(); return { error: 'HTTP ' + res.status } }
    return await res.json()
  } catch (e) { return { error: String(e).slice(0, 80) } }
}
const good = (n: unknown): number => { const v = Number(n); return isFinite(v) && v > 0 ? v : 0 }
// Un SOL, ou un TON, en dollars.
const IDS = { solana: ['solana', 'SOL'], ton: ['the-open-network', 'TON'] }
async function coinUsd(chain: Chain): Promise<number> {
  const [id, symbol] = IDS[chain]
  return good((await get('https://api.coingecko.com/api/v3/simple/price?ids=' + id + '&vs_currencies=usd'))?.[id]?.usd)
    || good((await get('https://api.coinbase.com/v2/prices/' + symbol + '-USD/spot'))?.data?.amount)
    || (chain === 'ton' ? good((await get('https://tonapi.io/v2/rates?tokens=ton&currencies=usd'))?.rates?.TON?.prices?.USD) : 0)
}
// Cours des deux monnaies et variation sur 24 h : CoinGecko, sinon la bourse Coinbase (GRAM, ou TON la ou l'ancien nom reste).
type Coin = { usd: number; pct: number } | null
async function coins(): Promise<{ sol: Coin; gram: Coin }> {
  const key = Deno.env.get('COINGECKO_API_KEY')
  const d = await get('https://api.coingecko.com/api/v3/simple/price?ids=' + IDS.solana[0] + ',' + IDS.ton[0] + '&vs_currencies=usd&include_24hr_change=true', undefined, key ? { 'x-cg-demo-api-key': key } : {})
  const read = async (id: string, names: string[]): Promise<Coin> => {
    const usd = good(d?.[id]?.usd), pct = d?.[id]?.usd_24h_change
    if (usd && typeof pct === 'number' && isFinite(pct)) return { usd, pct }
    for (const name of names) {
      const s = await get('https://api.exchange.coinbase.com/products/' + name + '-USD/stats'), last = good(s?.last), open = good(s?.open)
      if (last && open) return { usd: last, pct: (last / open - 1) * 100 }
    }
    return null
  }
  const [sol, gram] = await Promise.all([read(IDS.solana[0], ['SOL']), read(IDS.ton[0], ['GRAM', 'TON'])])
  return { sol, gram }
}
// Interroge le contrat du jeton TON (lecture seule). Rend les nombres de la reponse, null aux places qui n'en sont pas.
// toncenter sans cle : une demande par seconde ; sinon tonapi.
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))
async function ask(method: string, arg = ''): Promise<{ out: (number | null)[]; note: string }> {
  const read = (stack: any[]) => stack.map((s) => { const v = s?.value ?? s?.num; return typeof v === 'string' && /^-?(0x)?[\da-f]+$/i.test(v) ? v.startsWith('-') ? -Number(v.slice(1)) : Number(v) : null })
  const a = await get('https://toncenter.com/api/v3/runGetMethod', { address: COINS.ton, method, stack: arg ? [{ type: 'num', value: arg }] : [] })
  if (a?.exit_code === 0 && a.stack?.length) return { out: read(a.stack), note: '' }
  const b = await get('https://tonapi.io/v2/blockchain/accounts/' + COINS.ton + '/methods/' + method + (arg ? '?args=' + arg : ''))
  if (b?.success && b.exit_code === 0 && b.stack?.length) return { out: read(b.stack), note: '' }
  return { out: [], note: 'toncenter ' + (a?.error || 'code ' + a?.exit_code) + ', tonapi ' + (b?.error || 'code ' + b?.exit_code) }
}
// Chaque source rend le prix d'un jeton en dollars, 0 si elle ne le connait pas.
const SOURCES: Record<string, (chain: Chain) => Promise<{ price: number; note: string }>> = {
  blockchain: async (chain) => {
    if (chain !== 'solana') return { price: 0, note: 'sans objet' }
    const d = await get('https://api.mainnet-beta.solana.com', { jsonrpc: '2.0', id: 1, method: 'getAccountInfo', params: [CURVE, { encoding: 'base64' }] })
    const account = d?.result?.value
    if (!account || account.owner !== PUMP) return { price: 0, note: d?.error?.message || d?.error || 'courbe introuvable' }
    // Octets 8 et 16 : reserves de jetons (6 decimales) et de SOL (9). Octet 48 : courbe finie, le jeton est passe sur un marche.
    const bytes = Uint8Array.from(atob(account.data?.[0] || ''), (c) => c.charCodeAt(0)), view = new DataView(bytes.buffer)
    if (bytes.length < 49 || bytes[48]) return { price: 0, note: bytes.length < 49 ? 'courbe illisible' : 'courbe finie' }
    const inSol = good(Number(view.getBigUint64(16, true)) / 1e9 / (Number(view.getBigUint64(8, true)) / 1e6)), sol = inSol && await coinUsd(chain)
    return { price: inSol * sol, note: sol ? 'SOL ' + sol : 'cours du SOL introuvable' }
  },
  'pump.fun': async (chain) => {
    if (chain !== 'solana') return { price: 0, note: 'sans objet' }
    const d = await get('https://frontend-api-v3.pump.fun/coins/' + COINS.solana)
    return { price: good(d?.usd_market_cap) / (good(d?.total_supply) / 1e6 || SUPPLY), note: d?.error || 'cap ' + d?.usd_market_cap }
  },
  // Blum : tant que le jeton se vend sur sa courbe, le contrat dit lui-meme combien de TON valent 10 000 jetons.
  // Le contrat est decrit dans github.com/ton-blockchain/abis (BlumMemepadMinter).
  blum: async (chain) => {
    if (chain !== 'ton') return { price: 0, note: 'sans objet' }
    const state = await ask('get_bcl_data')
    // 12e valeur : 0 sur la courbe, puis 1, le jeton est passe sur un marche.
    if (!state.out.length || state.out[11]) return { price: 0, note: state.note || 'courbe finie' }
    await pause(1200)
    const { out, note } = await ask('tons_for_coins', '10000000000000'), inTon = good((out[0] || 0) + (out[1] || 0)) / 1e9 / 1e4, ton = inTon && await coinUsd(chain)
    return { price: inTon * ton, note: ton ? 'TON ' + ton : note || 'cours du TON introuvable' }
  },
  dexscreener: async (chain) => {
    const d = await get('https://api.dexscreener.com/latest/dex/tokens/' + COINS[chain])
    const pairs = (d?.pairs || []).filter((p: any) => p?.chainId === chain && p?.baseToken?.address === COINS[chain]).sort((a: any, b: any) => (b?.liquidity?.usd || 0) - (a?.liquidity?.usd || 0))
    return { price: good(pairs[0]?.priceUsd), note: d?.error || pairs.length + ' marches' }
  },
  geckoterminal: async (chain) => {
    const d = await get(GECKO + chain + '/tokens/' + COINS[chain])
    return { price: good(d?.data?.attributes?.price_usd), note: d?.error || 'lu' }
  },
  tonapi: async (chain) => {
    if (chain !== 'ton') return { price: 0, note: 'sans objet' }
    const d = await get('https://tonapi.io/v2/rates?tokens=' + COINS.ton + '&currencies=usd')
    return { price: good((Object.values(d?.rates || {})[0] as any)?.prices?.USD), note: d?.error || 'lu' }
  },
}
async function live(chain: Chain): Promise<{ price: number; note: string }> {
  const notes: string[] = []
  for (const name of Object.keys(SOURCES)) {
    const { price, note } = await SOURCES[name](chain)
    if (price) return { price, note: name }
    if (note !== 'sans objet') notes.push(name + ' ' + String(note).slice(0, 60))
  }
  return { price: 0, note: notes.join(', ') }
}
// Bougies passees : [secondes, prix de cloture].
async function past(chain: Chain, notes: string[] = []): Promise<[number, number][]> {
  const pools = await get(GECKO + chain + '/tokens/' + COINS[chain] + '/pools'), pool = pools?.data?.[0]?.attributes?.address
  notes.push(chain + ' : ' + (pools?.error || (pools?.data?.length || 0) + ' marches'))
  if (!pool) return []
  const read = async (step: string, limit: number) => {
    const d = await get(GECKO + chain + '/pools/' + pool + '/ohlcv/' + step + '?currency=usd&limit=' + limit + '&token=' + COINS[chain]), list = d?.data?.attributes?.ohlcv_list
    notes.push(step + ' : ' + (d?.error || (list?.length || 0) + ' points'))
    return (Array.isArray(list) ? list : []).map((c: any) => [Number(c[0]), good(c[4])] as [number, number]).filter((c) => c[0] > 0 && c[1])
  }
  const [days, hours] = [await read('day', 365), await read('hour', 700)], first = Math.min(...hours.map((h) => h[0]), Infinity)
  return [...days.filter((d) => d[0] < first), ...hours]
}
const save = (rows: { chain: Chain; at: string; price_usd: number }[]) => db('franc_price?on_conflict=chain,at', { method: 'POST', body: JSON.stringify(rows) }, 'resolution=merge-duplicates,return=minimal')
// Dernier market cap tape par le owner (/postauto, $FRANC), ramene au prix d'un jeton.
async function typed(chain: Chain): Promise<{ at: string; price: number } | null> {
  const res = await db('franc_market?chain=eq.' + (chain === 'solana' ? 'sol' : 'ton') + '&select=market_cap_usd,updated_at'), row = res ? (await res.json())[0] : null
  return good(row?.market_cap_usd) ? { at: row.updated_at, price: Number(row.market_cap_usd) / SUPPLY } : null
}
async function collect(): Promise<Record<string, string>> {
  const out: Record<string, string> = {}, hour = new Date(Math.floor(Date.now() / 3600000) * 3600000).toISOString()
  for (const chain of CHAINS) {
    const { price, note } = await live(chain), hand = price ? null : await typed(chain)
    if (price) await save([{ chain, at: hour, price_usd: price }])
    else if (hand) await save([{ chain, at: hand.at, price_usd: hand.price }])
    out[chain] = price ? 'cours ' + price + ' (' + note + ')' : (hand ? 'saisi le ' + hand.at.slice(0, 10) : 'aucun cours') + ' (' + note + ')'
    // Historique : une seule fois, tant que rien n'est plus vieux que deux jours.
    const old = await db('franc_price?chain=eq.' + chain + '&at=lt.' + new Date(Date.now() - 2 * 86400000).toISOString() + '&select=at&limit=1' + (hand ? '&at=neq.' + encodeURIComponent(hand.at) : ''))
    if (old && !(await old.json()).length) {
      const notes: string[] = [], points = await past(chain, notes)
      if (points.length) await save(points.map(([t, p]) => ({ chain, at: new Date(t * 1000).toISOString(), price_usd: p })))
      out[chain] += ', historique : ' + notes.join(', ')
    }
  }
  return out
}

let memory: { at: number; body: unknown } | null = null
let market: { at: number; body: { ok: true; sol: Coin; gram: Coin } } | null = null
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method === 'POST') {
    const secret = Deno.env.get('CRON_SECRET')
    if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
    await req.body?.cancel()
    const done = await collect()
    memory = null
    console.log('franc-cours', JSON.stringify(done))
    return Response.json({ ok: true, ...done })
  }
  if (req.method !== 'GET') return Response.json({ ok: false, error: 'method' }, { status: 405, headers: CORS })
  if (new URL(req.url).searchParams.has('coins')) {
    if (!market || Date.now() - market.at > 300000) {
      const now = await coins(), old = market && Date.now() - market.at < 3600000 ? market.body : null
      // Une source muette : le dernier cours connu, une heure au plus.
      if (now.sol && now.gram || !old) market = { at: now.sol && now.gram ? Date.now() : 0, body: { ok: true, ...now } }
    }
    return Response.json(market!.body, { headers: { ...CORS, 'Cache-Control': 'public, max-age=300' } })
  }
  if (!memory || Date.now() - memory.at > 300000) {
    const res = await db('rpc/franc_price_series', { method: 'POST', body: '{}' })
    const series: Record<string, [number, number][]> | null = res ? await res.json() : null
    if (!series) return memory ? Response.json(memory.body, { headers: CORS }) : Response.json({ ok: false, error: 'unavailable' }, { status: 503, headers: CORS })
    const chains = Object.fromEntries(CHAINS.map((c) => {
      const points = series[c] || [], last = points[points.length - 1]
      // Seul un releve de moins de 6 h compte comme un cours en direct.
      const fresh = !!last && last[0] > Date.now() / 1000 - 6 * 3600
      return [c, { price: last ? last[1] : 0, at: last ? last[0] : 0, live: fresh, points }]
    }))
    memory = { at: Date.now(), body: { ok: true, chains } }
  }
  return Response.json(memory.body, { headers: { ...CORS, 'Cache-Control': 'public, max-age=300' } })
})
