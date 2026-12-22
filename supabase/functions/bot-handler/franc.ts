// ================================================================
//  /franc (owner) — publie le market cap $FRANC saisi a la main.
//  Le bot demande SOL puis TON, compare a la derniere saisie (table
//  franc_market) et publie dans le General de The Chicken Coop.
//  Raccourci : /franc <SOL> <TON>, ex. /franc 1.3K 1.4K
// ================================================================
import { db } from '../_shared/publish.ts'

// « 1300 », « 1.3K », « 1,3k », « $1 300 », « 1,300 », « 2M » -> nombre, ou null.
export function parseUsd(raw: string): number | null {
  const m = raw.trim().replace(/[$€\s\u00a0\u202f]/g, '').match(/^(\d[\d.,]*)([kmb]?)$/i)
  if (!m) return null
  // Separateur de milliers (1,300 / 1.300.000) seulement sans suffixe K/M/B.
  const digits = !m[2] && /^\d{1,3}([.,]\d{3})+$/.test(m[1]) ? m[1].replace(/[.,]/g, '') : m[1].replace(',', '.')
  const n = Number(digits) * ({ k: 1e3, m: 1e6, b: 1e9 }[m[2].toLowerCase()] || 1)
  return isFinite(n) && n > 0 ? n : null
}
export function fmtUsd(n: number): string {
  if (n >= 999.95e6) return '$' + (n / 1e9).toFixed(2) + 'B'
  if (n >= 999.95e3) return '$' + (n / 1e6).toFixed(2) + 'M'
  if (n >= 999.5) return '$' + (n / 1e3).toFixed(1) + 'K'
  return '$' + n.toFixed(0)
}
function pct(now: number, before: number): string {
  if (!(before > 0)) return ''
  const p = Math.round((now - before) / before * 1000) / 10
  return ' (' + (p < 0 ? '' : '+') + (p || 0).toFixed(1) + '%)'
}
export async function francMessage(sol: number, ton: number): Promise<string | null> {
  const res = await db('franc_market?select=chain,market_cap_usd')
  if (!res) return null
  const last: Record<string, number> = {}
  for (const r of await res.json()) last[r.chain] = Number(r.market_cap_usd) || 0
  return ['📊 <b>Market Cap $FRANC</b>', '🟩 SOL : ' + fmtUsd(sol) + pct(sol, last.sol), '🟦 TON : ' + fmtUsd(ton) + pct(ton, last.ton)].join('\n')
}
// auto = false : valeur saisie a la main, reference du prochain pourcentage.
export async function saveFranc(sol: number, ton: number): Promise<boolean> {
  const updated_at = new Date().toISOString()
  return !!await db('franc_market?on_conflict=chain', { method: 'POST', body: JSON.stringify([
    { chain: 'ton', market_cap_usd: ton, auto: false, updated_at }, { chain: 'sol', market_cap_usd: sol, auto: false, updated_at },
  ]) }, 'resolution=merge-duplicates,return=minimal')
}
