// ================================================================
//  /xp (owner) — version de X : payante (textes entiers) ou gratuite (280 caracteres).
//  Le choix est garde avec le compte X (coffre) et lu par publishX, /post, /x et les actus.
// ================================================================
import { OWNER_ID, tg } from '../_shared/publish.ts'
import { setXPaid, xAccount } from '../_shared/buffer.ts'

const PAID = { text: '💎 X payant', callback_data: 'xp:1' }, FREE = { text: '🆓 X gratuit', callback_data: 'xp:0' }

export async function askXp(token: string): Promise<void> {
  const acc = await xAccount()
  await tg(token, 'sendMessage', { chat_id: OWNER_ID, parse_mode: 'HTML', ...(acc ? {
    text: '𝕏 <b>Quelle version de X as-tu ?</b>\n\n💎 <b>Payante</b> : tout part en entier, comme sur Telegram.\n🆓 <b>Gratuite</b> : ce qui dépasse 280 caractères est raccourci.\n\nRéglage actuel : <b>' + (acc.paid ? '💎 payante' : '🆓 gratuite') + '</b>',
    reply_markup: { inline_keyboard: [[PAID, FREE]] },
  } : { text: '𝕏 Aucun compte X relié. Commence par <code>/buffer CLE_API</code>.' }) })
}
export async function xpButton(token: string, data: string, message: any): Promise<void> {
  const show = (text: string, keyboard: any[][] = []) => tg(token, 'editMessageText', { chat_id: OWNER_ID, message_id: message.message_id, parse_mode: 'HTML', text, reply_markup: { inline_keyboard: keyboard } })
  const r = await setXPaid(data === 'xp:1')
  if (r.error) await show('❌ Réglage inchangé : ' + r.error + '.', [[PAID, FREE]])
  else if (r.paid) await show('💎 <b>X payant activé</b>\n\nLes actus, /post et /postprog partent maintenant sur X en entier, tels quels.\n\n/post et /postprog acceptent jusqu\'à 4 096 caractères, le maximum d\'un message Telegram. Un réseau où ton texte ne tient pas n\'est simplement pas proposé (Threads s\'arrête à 500).\n\nPour revenir en arrière : /xp')
  else if (data === 'xp:0') await show('🆓 <b>X gratuit</b>\n\nCe qui dépasse 280 caractères est raccourci pour X, sans changer le sens.\n\nPour changer : /xp')
  else await show('⏳ <b>Pas encore : Buffer voit ton compte X comme gratuit</b>\n\nJe publie sur X par Buffer, et il refuserait les longs posts. Si tu as bien l\'abonnement :\n\n1. Ouvre publish.buffer.com, puis les réglages de ton compte X\n2. Touche <b>Refresh Connection</b> et valide sur X\n3. Reviens ici et touche « Revérifier »\n\nEn attendant, je reste à 280 caractères.', [[{ text: '🔁 Revérifier', callback_data: 'xp:1' }, FREE]])
}
