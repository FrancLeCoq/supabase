// Solde $FRANC d'un portefeuille. -1 = verification impossible (reseau, limite
// d'appels) : l'appelant garde alors la derniere valeur connue. Avant, une erreur
// de Solana etait lue comme "0 $FRANC" et un vrai holder perdait son acces.
const FRANC_MINT = 'AacckLUizxHFpSGdcN9ppEfv2UCbdqZspEhHeR8Gpump'
const SOLANA_RPC = 'https://api.mainnet-beta.solana.com'

// Jeton TON : secret FRANC_TON_MASTER ; sans lui, la verification TON rend 0.
const FRANC_TON_MASTER = Deno.env.get('FRANC_TON_MASTER') || ''
const TONCENTER_BASE = 'https://toncenter.com/api/v3'

async function solanaOnce(wallet: string): Promise<number> {
  try {
    const res = await fetch(SOLANA_RPC, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0', id: 1, method: 'getTokenAccountsByOwner',
        params: [wallet, { mint: FRANC_MINT }, { encoding: 'jsonParsed' }],
      }),
      signal: AbortSignal.timeout(6000),
    })
    const data = await res.json().catch(() => null)
    const accounts = data?.result?.value
    if (!res.ok || !Array.isArray(accounts)) {
      console.error('Solana', res.status, JSON.stringify(data?.error ?? null)?.slice(0, 200))
      return -1
    }
    // Un portefeuille peut avoir plusieurs comptes pour le meme jeton.
    // deno-lint-ignore no-explicit-any
    return accounts.reduce((sum: number, a: any) => sum + Number(a?.account?.data?.parsed?.info?.tokenAmount?.uiAmount ?? 0), 0)
  } catch (e) {
    console.error('Solana :', String(e))
    return -1
  }
}

export async function solanaBalance(wallet: string): Promise<number> {
  const first = await solanaOnce(wallet)
  if (first >= 0) return first
  await new Promise((r) => setTimeout(r, 700))
  return await solanaOnce(wallet)
}

export async function tonBalance(owner: string): Promise<number> {
  if (!FRANC_TON_MASTER || FRANC_TON_MASTER.startsWith('EQ__REPLACE')) return 0
  try {
    const url = new URL(TONCENTER_BASE + '/jetton/wallets')
    url.searchParams.set('owner_address', owner)
    url.searchParams.set('jetton_address', FRANC_TON_MASTER)
    url.searchParams.set('limit', '1')
    const key = Deno.env.get('TONCENTER_API_KEY') || ''
    const res = await fetch(url, { headers: { Accept: 'application/json', ...(key ? { 'X-API-Key': key } : {}) }, signal: AbortSignal.timeout(6000) })
    if (!res.ok) { console.error('Toncenter', res.status); return -1 }
    const w = (await res.json())?.jetton_wallets?.[0]
    if (!w) return 0
    const ui = Number(w.balance ?? '0') / 10 ** Number(w.jetton?.decimals ?? 9)
    return isFinite(ui) ? ui : 0
  } catch (e) {
    console.error('Toncenter :', String(e))
    return -1
  }
}
