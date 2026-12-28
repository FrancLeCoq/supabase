// ================================================================
//  Verrou d'entree du bot : Telegram joint un code secret a chaque message
//  (secret_token du webhook). Sans lui, n'importe qui pourrait imiter le owner.
//  Le code est derive de CRON_SECRET : rien de plus a stocker.
//
//  Controle, avec x-cron-secret : { webhook: 'status' } ou { webhook: 'lock' }.
//  Mode secretaire (/stop) : le webhook doit aussi recevoir les messages de Telegram Business.
// ================================================================
import { sign } from '../_shared/social.ts'

const code = () => sign('telegram-webhook')
export const fromTelegram = async (req: Request) => req.headers.get('x-telegram-bot-api-secret-token') === await code()

const api = () => 'https://api.telegram.org/bot' + Deno.env.get('BOT_TOKEN') + '/'
const read = async () => (await (await fetch(api() + 'getWebhookInfo')).json()).result
// Memes reglages qu'avant (adresse, types de messages), toujours avec le code : sans lui, le bot refuserait tout.
const write = async (info: any, types: string[] | undefined) => (await fetch(api() + 'setWebhook', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
  url: info.url, secret_token: await code(), ...(types ? { allowed_updates: types } : {}), ...(info.max_connections ? { max_connections: info.max_connections } : {}),
}) })).json()

export async function webhookAdmin(action: string): Promise<Response> {
  const info = await read()
  if (action !== 'lock') return Response.json(info)
  return Response.json({ set: await write(info, info.allowed_updates), before: info, after: await read() })
}

const BUSINESS = ['business_connection', 'business_message', 'edited_business_message', 'deleted_business_messages']
export const hearsBusiness = async (): Promise<boolean> => { const types = (await read().catch(() => null))?.allowed_updates; return !types?.length || BUSINESS.every((t) => types.includes(t)) }
// '' si c'est fait, sinon la raison.
export async function hearBusiness(): Promise<string> {
  try {
    const info = await read()
    if (!info?.url) return 'adresse du bot introuvable'
    const out = await write(info, [...new Set([...(info.allowed_updates?.length ? info.allowed_updates : ['message', 'edited_message', 'callback_query', 'channel_post', 'chat_member']), ...BUSINESS])])
    return out?.ok ? '' : String(out?.description || 'réponse illisible').slice(0, 200)
  } catch (_) { return 'il ne répond pas' }
}
