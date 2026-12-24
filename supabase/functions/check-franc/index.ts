// ══════════════════════════════════════════════════════════════
//  check-franc — Edge Function Supabase  (v2 — multi-chaînes)
//  Déblocage si UNE des 3 conditions est vraie (logique OU) :
//    • holder $FRANC sur Solana   → reason "solana"
//    • holder $FRANC sur TON      → reason "ton"
//    • déblocage acheté en Stars  → reason "stars"
//
//  Réponse enrichie : { unlocked, reason, balance, ... }
//  Champs hérités conservés (hasFranc, walletLinked, lives) → rétrocompatible.
//  L'identité vient de la signature Telegram (_shared/tg-user.ts).
// ══════════════════════════════════════════════════════════════

import { createClient } from 'jsr:@supabase/supabase-js@2'
import { solanaBalance, tonBalance as tonBalanceOf } from '../_shared/franc-balance.ts'
import { telegramUser } from '../_shared/tg-user.ts'

const CACHE_SECONDS = 300

const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const headers = { 'Content-Type': 'application/json', ...CORS }

  try {
    const body = await req.json()
    const { initData, game_id = 'francrun' } = body
    // Erreurs en texte simple, pas en JSON : les jeux gardent alors le dernier
    // statut connu au lieu de lire « pas holder ».
    if (!initData) return new Response('missing initData', { status: 400, headers: CORS })

    const user = await telegramUser(initData)
    if (!user)
      return new Response('invalid session', { status: 401, headers: CORS })

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    // Upsert joueur (non bloquant)
    try {
      await supabase.rpc('upsert_player', {
        p_telegram_id: user.id, p_name: user.name,
        p_username: user.username, p_game_id: game_id,
      })
    } catch (_) {}

    // ── Lecture wallet (Solana + TON + Stars) ─────────────────
    const { data: wallet, error: walletErr } = await supabase
      .from('wallets')
      .select('wallet_address, franc_balance, has_franc, balance_checked_at, ton_address, ton_balance, has_franc_ton, ton_checked_at, stars_unlocked')
      .eq('telegram_id', user.id)
      .maybeSingle()

    // Base indisponible : surtout ne pas répondre « pas holder ».
    if (walletErr) throw new Error(walletErr.message)
    // Aucun enregistrement du tout → rien de débloqué.
    if (!wallet) {
      return new Response(JSON.stringify({
        unlocked: false, reason: null,
        hasFranc: false, balance: 0, walletLinked: false, lives: 1
      }), { headers })
    }

    // ── 1) SOLANA (avec cache 5 min, logique d'origine) ───────
    let solBalance  = wallet.franc_balance ?? 0
    let hasFrancSol = wallet.has_franc ?? false
    if (wallet.wallet_address) {
      const age = (Date.now() - new Date(wallet.balance_checked_at || 0).getTime()) / 1000
      if (age > CACHE_SECONDS) {
        const fresh = await solanaBalance(wallet.wallet_address)
        if (fresh >= 0) {
          solBalance  = fresh
          hasFrancSol = fresh > 0
          await supabase.from('wallets').update({
            franc_balance: solBalance, has_franc: hasFrancSol,
            balance_checked_at: new Date().toISOString(),
          }).eq('telegram_id', user.id)
        }
      }
    }

    // ── 2) TON (avec cache 5 min, miroir Solana) ──────────────
    let tonBalance  = wallet.ton_balance ?? 0
    let hasFrancTon = wallet.has_franc_ton ?? false
    if (wallet.ton_address) {
      const ageTon = (Date.now() - new Date(wallet.ton_checked_at || 0).getTime()) / 1000
      if (ageTon > CACHE_SECONDS) {
        const freshTon = await tonBalanceOf(wallet.ton_address)
        if (freshTon >= 0) {
          tonBalance  = freshTon
          hasFrancTon = freshTon > 0
          await supabase.from('wallets').update({
            ton_balance: tonBalance, has_franc_ton: hasFrancTon,
            ton_checked_at: new Date().toISOString(),
          }).eq('telegram_id', user.id)
        }
      }
    }

    // ── 3) STARS (flag acheté, lié au compte Telegram) ────────
    const starsUnlocked = wallet.stars_unlocked ?? false

    // ── VERDICT (logique OU) ──────────────────────────────────
    // Priorité d'affichage : holder réel d'abord (solde à montrer),
    // puis Stars en dernier (pas de solde).
    let unlocked = false
    let reason: string | null = null
    let balance = 0

    if (hasFrancSol)      { unlocked = true; reason = 'solana'; balance = solBalance }
    else if (hasFrancTon) { unlocked = true; reason = 'ton';    balance = tonBalance }
    else if (starsUnlocked){ unlocked = true; reason = 'stars'; balance = 0 }

    const walletLinked = !!(wallet.wallet_address || wallet.ton_address)
    const lives = unlocked ? 10 : 1

    // Adresse à afficher (selon la voie active)
    let walletAddress = ''
    if (reason === 'solana' && wallet.wallet_address)
      walletAddress = wallet.wallet_address.slice(0,6) + '...' + wallet.wallet_address.slice(-4)
    else if (reason === 'ton' && wallet.ton_address)
      walletAddress = wallet.ton_address.slice(0,6) + '...' + wallet.ton_address.slice(-4)

    return new Response(JSON.stringify({
      // ── Nouveaux champs (lus par les jeux patchés) ──
      unlocked,
      reason,
      balance,
      // ── Champs hérités (rétrocompatibilité totale) ──
      hasFranc: unlocked,     // = unlocked : les anciens jeux continuent de marcher
      walletLinked,
      walletAddress,
      lives,
      telegramId: user.id,
    }), { headers })

  } catch (err) {
    console.error('check-franc fatal error:', String(err))
    return new Response('server error', { status: 500, headers: CORS })
  }
})