// Demandes du NAS, signees avec le token du bot (qui n'est jamais transmis) :
// x-nas-time (10 min de validite) et x-nas-sign = HMAC("<fonction>:<heure>[:<suite>]").
export async function fromNas(req: Request, token: string, fn: string, rest = ''): Promise<boolean> {
  const time = req.headers.get('x-nas-time') || '', sign = req.headers.get('x-nas-sign') || ''
  if (!/^[0-9a-f]{64}$/.test(sign) || !(Math.abs(Date.now() / 1000 - Number(time)) < 600)) return false
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(token), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  return crypto.subtle.verify('HMAC', key, Uint8Array.from(sign.match(/../g)!, (h) => parseInt(h, 16)), enc.encode(fn + ':' + time + (rest ? ':' + rest : '')))
}
