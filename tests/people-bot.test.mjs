// People (/postauto) : numeros, d'autres sujets, mon sujet.
import { btn, calls, cb, clear, msg, O, ok, pend, said, tg, fin } from './outils/complet.mjs'

const runs = [], f0 = globalThis.fetch
globalThis.fetch = async (u, o = {}) => { if (String(u).includes('/functions/v1/')) { runs.push([String(u).split('/').pop(), JSON.parse(o.body)]); return new Response('ok') } return f0(u, o) }
const reset = () => { clear(); runs.length = 0 }

// Le message tel que Telegram le rend : texte nu, liens dans entities.
const blocks = ['⭐ Les actus people du moment', '1️⃣ Zaza quitte la télé 😢\nElle a tout dit\n📰 public.fr · closermag.fr', '2️⃣ Momo répond\nLe clash continue\n📰 melty.fr', 'Touche un numéro : j\'écris l\'actu']
const text = blocks.join('\n\n'), link = (h, url, from = 0) => ({ type: 'text_link', offset: text.indexOf(h, from), length: h.length, url })
const list = { text, entities: [{ type: 'bold', offset: 0, length: 5 }, link('public.fr', 'https://www.public.fr/a'), link('closermag.fr', 'https://www.closermag.fr/a'), link('melty.fr', 'https://www.melty.fr/b')],
  reply_markup: { inline_keyboard: [[{ text: '1️⃣', callback_data: 'pe:1' }, { text: '2️⃣', callback_data: 'pe:2' }], [{ text: '🔁 D\'autres sujets', callback_data: 'pe:more' }, { text: '✍️ Mon sujet', callback_data: 'pe:own' }]] } }
const keys = () => tg.find((t) => t[0] === 'editMessageReplyMarkup')?.[1].reply_markup.inline_keyboard.flat()
reset(); await cb('pe:1', O, list); ok('numero 1 : son titre et ses deux articles', runs.length === 1 && runs[0][0] === 'breaking-news' && runs[0][1].subject === 'Zaza quitte la télé 😢' && runs[0][1].urls.join() === 'https://www.public.fr/a,https://www.closermag.fr/a', runs)
ok('la liste reste, le numero est coche', keys().map((b) => b.callback_data).join() === 'noop,pe:2,pe:more,pe:own' && /n° 1/.test(said()), keys(), said())
reset(); await cb('pe:2', O, list); ok('numero 2 : le sien', runs[0][1].urls.join() === 'https://www.melty.fr/b', runs)
reset(); await cb('pe:5', O, list); ok('numero absent : rien', !runs.length && !said(), runs, said())
reset(); await cb('pe:1', 42, list); ok('un autre que le owner : rien', !runs.length, runs)
reset(); await cb('pe:more', O, list); ok('d\'autres sujets', runs[0][1].more === true && keys().map((b) => b.callback_data).join() === 'pe:1,pe:2,pe:own', runs, keys())
reset(); await cb('pe:own', O, list); ok('mon sujet : un nom suffit', pend() === 'breaking:people' && /Un nom suffit/.test(said()) && !runs.length, pend(), said())
await msg({ text: 'Miss France' }); ok('puis recherche', runs[0]?.[1].category === 'people' && runs[0][1].subject === 'Miss France' && !pend(), runs)
fin()
