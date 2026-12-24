// ══════════════════════════════════════════════════════════════
//  link-wallet — Edge Function Supabase
//  Lie une adresse Solana à un utilisateur Telegram
//  Universel — fonctionne pour tous les jeux Francis Le Coq
//  Appelée depuis connect-wallet.html
// ══════════════════════════════════════════════════════════════

import { createClient } from 'jsr:@supabase/supabase-js@2'
import { solanaBalance, tonBalance } from '../_shared/franc-balance.ts'
import { telegramUser } from '../_shared/tg-user.ts'

// ── Valide adresse Solana ──────────────────────────────────────
function isValidSolana(addr: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addr.trim())
}

// ── Valide adresse TON (format user-friendly EQ.../UQ...) ──────
function isValidTon(addr: string): boolean {
  return /^[EU]Q[A-Za-z0-9_-]{46}$/.test(addr.trim())
}

const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
}

// ══════════════════════════════════════════════════════════════
//  HANDLER PRINCIPAL
// ══════════════════════════════════════════════════════════════
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  const headers = { 'Content-Type': 'application/json', ...CORS }

  try {
    const body = await req.json()
    const { initData, wallet } = body

    // ── Validation (Solana OU TON) ─────────────────────────────
    if (!initData)
      return new Response(JSON.stringify({ ok: false, error: 'Missing initData' }), { headers, status: 400 })
    if (!wallet)
      return new Response(JSON.stringify({ ok: false, error: 'Missing wallet address' }), { headers, status: 400 })

    const addr  = String(wallet).trim()
    const chain = isValidTon(addr) ? 'ton' : (isValidSolana(addr) ? 'solana' : null)
    if (!chain)
      return new Response(JSON.stringify({ ok: false, error: 'Invalid wallet address' }), { headers, status: 400 })

    // ── Parse utilisateur ──────────────────────────────────────
    const tgUser = await telegramUser(initData)
    if (!tgUser)
      return new Response(JSON.stringify({ ok: false, error: 'Invalid Telegram session' }), { headers, status: 401 })

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    // ── Un wallet = un seul compte Telegram (même règle que dans le bot) ──
    const { data: taken } = await supabase.from('wallets').select('telegram_id')
      .eq(chain === 'solana' ? 'wallet_address' : 'ton_address', addr)
      .neq('telegram_id', tgUser.id).limit(1)
    if (taken?.length)
      return new Response(JSON.stringify({ ok: false, error: 'This wallet is already linked to another account' }), { headers, status: 409 })

    // ── Vérifie $FRANC sur la bonne chaîne ─────────────────────
    const read     = chain === 'solana' ? await solanaBalance(addr) : await tonBalance(addr)
    const checked  = read >= 0        // sinon échec réseau : on lie quand même
    const balance  = Math.max(0, read)
    const hasFranc = balance > 0
    const now = new Date().toISOString()
    // Pas vérifié → date ancienne, check-franc refera le contrôle au prochain appel.
    const checkedAt = checked ? now : new Date(0).toISOString()

    // ── Upsert joueur (non bloquant) ───────────────────────────
    try {
      await supabase.rpc('upsert_player', {
        p_telegram_id: tgUser.id,
        p_name:        tgUser.name,
        p_username:    tgUser.username,
        p_game_id:     'francrun'
      })
    } catch(_) {
      console.log('upsert_player skipped')
    }

    // ── Lie le wallet dans la BONNE colonne selon la chaîne ─────
    const row: Record<string, unknown> = {
      telegram_id: tgUser.id,
      updated_at:  now,
    }
    if (chain === 'solana') {
      row.wallet_address     = addr
      row.franc_balance      = balance
      row.has_franc          = hasFranc
      row.balance_checked_at = checkedAt
    } else {
      row.ton_address    = addr
      row.ton_balance    = balance
      row.has_franc_ton  = hasFranc
      row.ton_checked_at = checkedAt
    }

    const { error } = await supabase.from('wallets')
      .upsert(row, { onConflict: 'telegram_id' })

    if (error) {
      console.error('Wallet upsert error:', error)
      return new Response(
        JSON.stringify({ ok: false, error: 'Database error' }),
        { headers, status: 500 }
      )
    }

    // ── Réponse ────────────────────────────────────────────────
    return new Response(JSON.stringify({
      ok:            true,
      chain,
      hasFranc,
      balance,
      walletAddress: addr,
      lives:         hasFranc ? 10 : 1,
      message:       hasFranc
        ? `✅ Wallet linked! $FRANC detected — bonuses unlocked!`
        : checked ? `✅ Wallet linked. No $FRANC found.` : `✅ Wallet linked. Balance check pending.`
    }), { headers })

  } catch (err) {
    console.error('link-wallet error:', err)
    return new Response(JSON.stringify({ ok: false, error: 'Internal error' }), { headers, status: 500 })
  }
})