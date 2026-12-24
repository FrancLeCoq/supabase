// Joueur Telegram d'un mini-jeu. L'identite n'est JAMAIS lue telle quelle :
// initData est signe par Telegram avec BOT_TOKEN (HMAC-SHA256, methode officielle).
// Sans cette verification, n'importe qui pouvait se faire passer pour un autre joueur.

export interface TgUser { id: string; name: string; username: string | null }

// Une session de jeu peut rester ouverte plusieurs jours dans Telegram.
const MAX_AGE_SEC = 7 * 24 * 3600

async function hmac(key: Uint8Array, msg: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg)))
}
const toHex = (u8: Uint8Array) => Array.from(u8).map((b) => b.toString(16).padStart(2, '0')).join('')

/** Comparaison a temps constant. */
function sameHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function signed(params: URLSearchParams, token: string): Promise<boolean> {
  const hash = (params.get('hash') || '').toLowerCase()
  if (!hash) return false
  const secret = await hmac(new TextEncoder().encode('WebAppData'), token)
  const entries = Array.from(params.entries()).filter(([k]) => k !== 'hash')
  // Avec puis sans le champ "signature", ajoute plus tard par Telegram.
  for (const pairs of [entries, entries.filter(([k]) => k !== 'signature')]) {
    const text = pairs.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join('\n')
    if (sameHex(toHex(await hmac(secret, text)), hash)) return true
  }
  return false
}

/** Le joueur, ou null si la session est absente, falsifiee ou trop ancienne. */
export async function telegramUser(initData: unknown, token = Deno.env.get('BOT_TOKEN') || ''): Promise<TgUser | null> {
  if (typeof initData !== 'string' || !initData || !token) return null
  const params = new URLSearchParams(initData)
  if (!await signed(params, token)) { console.warn('initData : signature refusee'); return null }
  const age = Date.now() / 1000 - Number(params.get('auth_date'))
  if (!(age >= -300 && age <= MAX_AGE_SEC)) { console.warn('initData : session trop ancienne'); return null }
  try {
    const u = JSON.parse(params.get('user') || '')
    if (u?.id === undefined || u?.id === null) return null
    return {
      id: String(u.id),
      name: [u.first_name, u.last_name].filter(Boolean).join(' ') || 'Player',
      username: u.username ?? null,
    }
  } catch { return null }
}
