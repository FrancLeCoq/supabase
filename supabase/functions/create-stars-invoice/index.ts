// ══════════════════════════════════════════════════════════════
//  create-stars-invoice — Edge Function Supabase
//  Génère un lien de facture Telegram Stars pour débloquer l'univers.
//  Appelée par connect-wallet.html (option 3).
//
//  Le PRIX (100 ⭐) vit ICI, jamais dans le frontend.
//  L'adresse de cashback collée par l'utilisateur est transmise
//  dans le "payload" de la facture, pour être récupérée au paiement.
// ══════════════════════════════════════════════════════════════

import { telegramUser } from '../_shared/tg-user.ts'

const STARS_PRICE    = 100   // ⭐ pour débloquer tout l'univers
const CASHBACK_STARS = 50    // ⭐ d'équivalent remboursés (info, payé à la main)

const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
}

function isValidSolana(a: string){ return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a.trim()) }
function isValidTon(a: string){ return /^(UQ|EQ)[A-Za-z0-9_-]{46}$/.test(a.trim()) }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const headers = { 'Content-Type': 'application/json', ...CORS }

  try {
    const { initData, chain, address } = await req.json()

    if (!initData)
      return new Response(JSON.stringify({ ok: false, error: 'Missing initData' }), { status: 400, headers })

    if (!await telegramUser(initData))
      return new Response(JSON.stringify({ ok: false, error: 'Invalid session' }), { status: 401, headers })

    // ── Valide la chaîne (l'adresse est OPTIONNELLE) ──
    const ch = (chain === 'ton') ? 'ton' : (chain === 'sol' || chain === 'solana') ? 'solana' : null
    if (!ch)
      return new Response(JSON.stringify({ ok: false, error: 'Invalid chain' }), { status: 400, headers })

    // Adresse facultative : si fournie, elle doit être valide ; sinon on continue.
    const addr = (address || '').trim()
    if (addr.length > 0) {
      const addrOk = ch === 'ton' ? isValidTon(addr) : isValidSolana(addr)
      if (!addrOk)
        return new Response(JSON.stringify({ ok: false, error: 'Invalid payout address' }), { status: 400, headers })
    }

    // ── Payload : "cb|<chain>|<address>" (address vide si non fournie) ──
    // Récupéré tel quel au moment du paiement réussi.
    const payload = `cb|${ch}|${addr}`

    const token = Deno.env.get('BOT_TOKEN')!

    // ── Crée le lien de facture Stars (currency XTR) ──
    const res = await fetch(`https://api.telegram.org/bot${token}/createInvoiceLink`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Francis Le Coq — Full Unlock',
        description: `Unlock the whole Francis universe forever + receive ${CASHBACK_STARS} ⭐ worth of $FRANC cashback.`,
        payload,
        currency: 'XTR',                                  // Telegram Stars
        prices: [{ label: 'Full Unlock', amount: STARS_PRICE }]
      })
    })
    const data = await res.json()

    if (!data.ok) {
      console.error('createInvoiceLink failed:', JSON.stringify(data))
      return new Response(JSON.stringify({ ok: false, error: 'Could not create invoice', detail: data.description }), { status: 500, headers })
    }

    return new Response(JSON.stringify({
      ok: true,
      invoiceLink: data.result,   // URL à ouvrir côté client
      stars: STARS_PRICE
    }), { headers })

  } catch (err) {
    console.error('create-stars-invoice error:', String(err))
    return new Response(JSON.stringify({ ok: false, error: 'Server error' }), { status: 500, headers })
  }
})