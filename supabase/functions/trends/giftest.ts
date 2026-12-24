// Essai temporaire : a partir de quel poids Telegram refuse-t-il d'animer un GIF ?
import { tfetch } from '../_shared/ai.ts'
import { shrinkGif } from '../_shared/gif.ts'
import { OWNER_ID, tg } from '../_shared/publish.ts'

function make(w: number, h: number, n: number): Uint8Array {
  const px = w * h, codes = px + Math.ceil(px / 250) + 2, lzw = Math.ceil(codes * 9 / 8), out = new Uint8Array(900 + n * (lzw + Math.ceil(lzw / 255) + 40))
  let o = 0
  const b = (...v: number[]) => { for (const x of v) out[o++] = x }
  b(71, 73, 70, 56, 57, 97, w & 255, w >> 8, h & 255, h >> 8, 0xf7, 0, 0)
  for (let i = 0; i < 256; i++) b(i, (i * 2) & 255, 255 - i)
  b(0x21, 0xff, 11, 78, 69, 84, 83, 67, 65, 80, 69, 50, 46, 48, 3, 1, 0, 0, 0)
  const data = new Uint8Array(lzw + 4)
  for (let f = 0; f < n; f++) {
    b(0x21, 0xf9, 4, 4, 10, 0, 0, 0, 0x2c, 0, 0, 0, 0, w & 255, w >> 8, h & 255, h >> 8, 0, 8)
    let acc = 0, bits = 0, d = 0
    const put = (c: number) => { acc |= c << bits; bits += 9; while (bits >= 8) { data[d++] = acc & 255; acc >>>= 8; bits -= 8 } }
    for (let i = 0; i < px; i++) { if (i % 250 === 0) put(256); put(((i % w) + ((i / w) | 0) * 2 + f * 11) >> 2 & 255) }
    put(257); if (bits) data[d++] = acc & 255
    for (let i = 0; i < d; i += 255) { const s = Math.min(255, d - i); out[o++] = s; out.set(data.subarray(i, i + s), o); o += s }
    b(0)
  }
  b(0x3b)
  return out.subarray(0, o)
}
export async function gifTest(token: string, q: any): Promise<unknown> {
  let bytes = q.url ? new Uint8Array(await (await tfetch(q.url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NewsImageBot/1.0; link preview)' } }, 25000)).arrayBuffer()) : make(q.w, q.h, q.n)
  const full = bytes.length, s = Date.now()
  if (q.shrink) bytes = (shrinkGif(bytes, Math.sqrt(7 * 1048576 / full), 5000) || new Uint8Array(0)) as any
  const calc = Date.now() - s
  const form = new FormData()
  form.append('chat_id', String(OWNER_ID)); form.append('disable_notification', 'true'); form.append('caption', 'Essai automatique, efface aussitot')
  form.append('animation', new Blob([bytes], { type: 'image/gif' }), 'essai.gif')
  const t = Date.now(), sent = await tg(token, 'sendAnimation', form), a = sent?.animation
  if (sent?.message_id) await tg(token, 'deleteMessage', { chat_id: OWNER_ID, message_id: sent.message_id })
  return { avant: +(full / 1048576).toFixed(2), calc, mo: +(bytes.length / 1048576).toFixed(2), head: String.fromCharCode(...bytes.subarray(0, 6)), dims: (bytes[6] | bytes[7] << 8) + 'x' + (bytes[8] | bytes[9] << 8), ms: Date.now() - t,
    rendu: a ? 'animation ' + a.mime_type + ' ' + a.width + 'x' + a.height + ' ' + a.duration + 's ' + a.file_size : sent ? 'fichier ' + sent.document?.mime_type : 'refus' }
}
