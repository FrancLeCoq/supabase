// ================================================================
//  /reseaux, X (owner) — relit tout de suite l'abonnement X chez Buffer, sans attendre le
//  rapport du soir : payant (textes entiers) ou gratuit (280 caracteres). L'API de Buffer
//  ne sait pas actualiser la connexion : le owner le fait sur sa page, ouverte par un bouton.
// ================================================================
import { esc } from '../_shared/ai.ts'
import { OWNER_ID, tg } from '../_shared/publish.ts'
import { syncX } from '../_shared/buffer.ts'

const KEY = (text: string) => [{ text, callback_data: 'ne:key:buffer' }], BACK = [{ text: '↩️ Retour', callback_data: 'ne:menu' }]
const AGAIN = { text: '🔁 Revérifier', callback_data: 'xp' }, OPEN = { text: '🔗 Ouvrir Buffer', url: 'https://publish.buffer.com/settings/channels' }

// messageId : message a mettre a jour (bouton « Revérifier »), sinon nouveau message.
export async function checkXp(token: string, messageId = 0): Promise<void> {
  const r = await syncX()
  const at = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', timeStyle: 'medium' }).format(new Date())
  const text = r.none ? '𝕏\n\n🔴 Aucun compte relié. X passe par Buffer, un service gratuit.'
    : r.error ? '❌ Vérification impossible : ' + r.error + '.\n\nRien n\'a changé : X ' + (r.paid ? '💎 payant' : '🆓 gratuit') + '.'
    : r.paid ? '🟢 𝕏 relié par Buffer : <b>' + esc(r.name || '') + '</b>\n💎 <b>X payant</b>\n\nLes actus et tes /post partent sur X en entier, tels quels.\n\n/post accepte jusqu\'à 4 096 caractères. Un réseau où ton texte ne tient pas n\'est pas proposé (Threads s\'arrête à 500).'
    : '🟢 𝕏 relié par Buffer : <b>' + esc(r.name || '') + '</b>\n🆓 <b>X gratuit, d\'après Buffer</b>\n\nCe qui dépasse 280 caractères est raccourci pour X.\n\n<b>Tu viens de t\'abonner à X ?</b>\n1. Touche « Ouvrir Buffer »\n2. Sur ton compte X, touche <b>Refresh</b> et valide\n3. Reviens ici et touche « Revérifier »'
  await tg(token, messageId ? 'editMessageText' : 'sendMessage', { chat_id: OWNER_ID, ...(messageId ? { message_id: messageId } : {}), parse_mode: 'HTML',
    text: text + (r.none ? '' : '\n\n<i>Vérifié à ' + at + ', puis chaque soir à 22h55.</i>'),
    reply_markup: { inline_keyboard: [...(r.none ? [] : r.paid || r.error ? [[AGAIN]] : [[OPEN, AGAIN]]), KEY(r.none ? '🔑 Relier Buffer' : '🔑 Changer la clé Buffer'), BACK] } })
}
