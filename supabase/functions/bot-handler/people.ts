// ================================================================
//  people.ts — /people (owner) : liste envoyee par « trends », puis choix d'un numero.
//    pe:<numero> : redige cette actu | pe:more : d'autres sujets | pe:own : un nom ou un sujet du owner
//    Le titre et les articles de chaque sujet sont relus dans le message lui-meme.
// ================================================================
import { OWNER_ID, tg } from '../_shared/publish.ts'
import { pend } from './heavy.ts'

type Run = (fn: string, body: Record<string, unknown>) => void
const say = (token: string, text: string) => tg(token, 'sendMessage', { chat_id: OWNER_ID, text, parse_mode: 'HTML' })
export const isPeople = (data: string) => /^pe:([1-6]|more|own)$/.test(data)
export async function askPeople(token: string, run: Run, more = false): Promise<void> {
  run('trends', { kind: 'people', more })
  await say(token, '⭐ <b>Actus people</b> — ⏳ je lis la presse people et ce qui fait parler sur X, une minute environ…')
}
export function subjects(message: any): { title: string; urls: string[] }[] {
  const text = String(message?.text || ''), starts = [...text.matchAll(/^[1-6]\uFE0F?\u20E3 (.+)$/gm)]
  return starts.map((m, i) => ({ title: m[1], urls: (message.entities || []).filter((e: any) => e.type === 'text_link' && e.offset > m.index && e.offset < (starts[i + 1]?.index ?? text.length)).map((e: any) => e.url) }))
}
export async function peopleButton(token: string, data: string, message: any, run: Run): Promise<void> {
  const what = data.slice(3), keyboard = (rows: any[][]) => tg(token, 'editMessageReplyMarkup', { chat_id: OWNER_ID, message_id: message.message_id, reply_markup: { inline_keyboard: rows } })
  const rows: any[][] = message.reply_markup?.inline_keyboard || []
  if (what === 'own') { await pend('breaking:people'); await say(token, '⭐ <b>Actu people</b> — sur qui, ou sur quoi ?\n\nUn nom suffit : je cherche sa dernière actu.'); return }
  // La liste reste, avec les numeros encore a prendre. Double appui : Telegram refuse un clavier inchange, rien ne part deux fois.
  if (what === 'more') { if (await keyboard(rows.map((r) => r.filter((b) => b.callback_data !== 'pe:more')).filter((r) => r.length))) await askPeople(token, run, true); return }
  const s = subjects(message)[Number(what) - 1]
  if (!s || !await keyboard(rows.map((r) => r.map((b) => b.callback_data === data ? { text: '✅ ' + what, callback_data: 'noop' } : b)))) return
  run('breaking-news', { category: 'people', subject: s.title, urls: s.urls })
  await say(token, '⭐ J\'écris l\'actu n° ' + what + ', aperçu dans une minute…')
}
