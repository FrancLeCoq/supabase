// ================================================================
//  Verrou d'entree du bot : Telegram joint un code secret a chaque message
//  (secret_token du webhook). Sans lui, n'importe qui pourrait imiter le owner.
//  Le code est derive de CRON_SECRET : rien de plus a stocker.
//
//  Controle, avec x-cron-secret : { webhook: 'status' } ou { webhook: 'lock' }.
// ================================================================
import { sign } from '../_shared/social.ts'

const code = () => sign('telegram-webhook')
export const fromTelegram = async (req: Request) => req.headers.get('x-telegram-bot-api-secret-token') === await code()

export async function webhookAdmin(action: string): Promise<Response> {
  const api = 'https://api.telegram.org/bot' + Deno.env.get('BOT_TOKEN') + '/'
  const read = async () => (await (await fetch(api + 'getWebhookInfo')).json()).result
  const info = await read()
  if (action !== 'lock') return Response.json(info)
  // Memes reglages qu'avant (adresse, types de messages), avec le code en plus.
  const res = await fetch(api + 'setWebhook', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
    url: info.url, secret_token: await code(),
    ...(info.allowed_updates ? { allowed_updates: info.allowed_updates } : {}), ...(info.max_connections ? { max_connections: info.max_connections } : {}),
  }) })
  return Response.json({ set: await res.json(), before: info, after: await read() })
}
