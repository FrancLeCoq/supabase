// save-pet-state : jauges du Tamagotchi, pour les alertes de notify-pets.
// L'identité vient de la signature Telegram : personne ne peut écrire l'état
// du coq d'un autre joueur, ni lui activer les alertes.
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { telegramUser } from '../_shared/tg-user.ts'

const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
}

/** Jauge entre 0 et 100, sinon ignorée. */
const gauge = (v: unknown) => typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(100, v)) : undefined

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const headers = { 'Content-Type': 'application/json', ...CORS }
  try {
    const body = await req.json()
    const { initData, state, notifs_on, lang } = body
    const user = await telegramUser(initData)
    if (!user) return new Response(JSON.stringify({ error: 'Invalid session' }), { status: 401, headers })

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    const row: Record<string, unknown> = { telegram_id: user.id, updated_at: new Date().toISOString() }
    if (state) {
      for (const k of ['faim', 'sante', 'bonheur', 'energie', 'hygiene', 'amour', 'jeu']) {
        const v = gauge(state[k])
        if (v !== undefined) row[k] = v
      }
      row.stade = [0, 1, 2, 3, 4].includes(state.stade) ? state.stade : 0
      row.est_mort = !!state.estMort
      row.is_sleeping = !!state.isSleeping
      const at = Number(state.derniereUpdate) || Date.now()
      row.derniere_update = new Date(Math.min(at, Date.now())).toISOString()
    }
    if (typeof notifs_on === 'boolean') row.notifs_on = notifs_on
    if (lang === 'fr' || lang === 'en') row.lang = lang

    const { error } = await supabase.from('pet_state').upsert(row, { onConflict: 'telegram_id' })
    if (error) { console.error(error.message); return new Response(JSON.stringify({ error: 'Database error' }), { status: 500, headers }) }

    return new Response(JSON.stringify({ ok: true }), { headers })
  } catch (e) {
    console.error(String(e))
    return new Response(JSON.stringify({ error: 'Server error' }), { status: 500, headers })
  }
})