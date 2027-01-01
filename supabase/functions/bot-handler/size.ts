// ================================================================
//  size.ts — « Nb de caractères » de /postauto (owner) : longueur des actus ecrites par le bot.
//    bn:do:size : le reglage ; bn:size:<nombre> : un choix. admin_pending "size" : un nombre ecrit a la main.
// ================================================================
import { usualSize } from '../_shared/ai.ts'
import { xAccount } from '../_shared/buffer.ts'
import { OWNER_ID, tg } from '../_shared/publish.ts'
import { CHARS_MAX, CHARS_MIN, newsChars, saveNewsChars } from '../_shared/settings.ts'

const CHOICES = [200, 240, 280, 320, 360, 400]
export async function sizeMenu(done = false): Promise<{ text: string; reply_markup: any }> {
  const [now, x] = await Promise.all([newsChars(), xAccount()]), btn = (n: number) => ({ text: (n === now ? '✅ ' : '') + n, callback_data: 'bn:size:' + n })
  return {
    text: '🔢 <b>Nb de caractères des actus : ' + now + ' au maximum</b>' + (done ? '\n✅ C\'est réglé, dès la prochaine actu.' : '') + '\n\n📏 <b>D\'habitude</b> : environ ' + usualSize(now) + ', pour aller droit au but.\n🔝 <b>Jusqu\'à ' + now + '</b> : seulement si l\'actu est chargée en infos. Jamais plus, emoji et espaces compris, en français comme en anglais.\n\n'
      + '✅ <b>Concernés</b> : World Roost, French Coop, F1, MotoGP, actus crypto, Post X et People.\n🔒 <b>Jamais touchés</b> : pump, dump, crypto evening, Hot Wings et tes propres posts.'
      + (now > 280 && x && !x.paid ? '\n\n⚠️ X gratuit s\'arrête à 280 : il recevra une version raccourcie.' : '')
      + '\n\nTouche ton maximum, ou écris-moi le tien, entre ' + CHARS_MIN + ' et ' + CHARS_MAX + '.',
    reply_markup: { inline_keyboard: [CHOICES.slice(0, 3).map(btn), CHOICES.slice(3).map(btn), [{ text: '↩️ Retour', callback_data: 'bn:menu' }]] },
  }
}
// Nombre ecrit par le owner. false : illisible, il reste attendu.
export async function typeSize(token: string, input: string): Promise<boolean> {
  const n = Number(input.match(/\d+/)?.[0]), ok = await saveNewsChars(n)
  const m = ok ? await sizeMenu(true) : { text: '❌ Écris juste un nombre entre ' + CHARS_MIN + ' et ' + CHARS_MAX + ', par exemple 300.', reply_markup: { inline_keyboard: [[{ text: '↩️ Retour', callback_data: 'bn:do:size' }]] } }
  await tg(token, 'sendMessage', { chat_id: OWNER_ID, parse_mode: 'HTML', ...m })
  return ok
}
