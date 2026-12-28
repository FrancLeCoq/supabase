// ================================================================
//  site-wallet — le portefeuille affiche sur le site web detient-il
//  du $FRANC ? Lecture seule : rien n'est enregistre, aucun compte
//  Telegram n'est touche (pour ca, voir link-wallet).
//
//  POST { address } (Solana ou TON) -> { ok, chain, hasFranc, balance }
//  Reseau de la blockchain injoignable -> 503 : le site garde alors le
//  dernier statut connu au lieu de lire « pas holder ».
// ================================================================
import { solanaBalance, tonBalance } from '../_shared/franc-balance.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey',
}
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS })

export const chainOf = (a: string): 'ton' | 'solana' | null =>
  /^[EU]Q[A-Za-z0-9_-]{46}$/.test(a) ? 'ton' : /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a) ? 'solana' : null

// Cette adresse est publique : le quota Solana / TON est partage avec le bot, on le protege.
const CACHE_MS = 5 * 60000, PER_MINUTE = 10, MAX_ENTRIES = 2000
const known = new Map<string, { at: number; balance: number }>()
const calls = new Map<string, { at: number; n: number }>()
function tooMany(ip: string): boolean {
  const now = Date.now(), c = calls.get(ip)
  if (calls.size > MAX_ENTRIES) calls.clear()
  if (!c || now - c.at > 60000) { calls.set(ip, { at: now, n: 1 }); return false }
  return ++c.n > PER_MINUTE
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return reply({ ok: false, error: 'method' }, 405)
  const body = await req.json().catch(() => null)
  const address = String(body?.address ?? '').trim(), chain = chainOf(address)
  if (!chain) return reply({ ok: false, error: 'address' }, 400)

  const hit = known.get(address)
  if (hit && Date.now() - hit.at < CACHE_MS) return reply({ ok: true, chain, hasFranc: hit.balance > 0, balance: hit.balance })
  if (tooMany((req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'inconnu')) return reply({ ok: false, error: 'rate' }, 429)

  const balance = chain === 'solana' ? await solanaBalance(address) : await tonBalance(address)
  if (balance < 0) return reply({ ok: false, error: 'network' }, 503)
  if (known.size > MAX_ENTRIES) known.clear()
  known.set(address, { at: Date.now(), balance })
  return reply({ ok: true, chain, hasFranc: balance > 0, balance })
})
