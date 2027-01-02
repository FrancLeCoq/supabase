// ================================================================
//  podcast/clip.ts — la video d'un episode, en francais : carree pour Threads, Facebook et X, verticale pour Instagram et TikTok.
//  Son fond, la date, les sujets, puis video.ts. Les fonds sont sur le site (img/podcast). Un podcast du owner montre sa propre photo, deja titree.
// ================================================================
import { MPEGDecoder } from 'npm:mpg123-decoder@1.0.3'
import { tfetch } from '../_shared/ai.ts'
import { renderPixels, widthOf, write } from '../_shared/draw.ts'
import { fileUrl, type Podcast } from '../_shared/podcast.ts'
import { toAac } from './aac.ts'
import { dayOf } from './share.ts'
import { film, mp4, SQUARE, TALL } from './video.ts'

const ART = 'https://franclecoq.github.io/img/podcast/', SIZE = 1088, X = 80
const bytes = async (url: string) => { const res = await tfetch(url, {}, 25000).catch(() => null); return res?.ok ? new Uint8Array(await res.arrayBuffer()) : null }
const inline = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return 'data:image/jpeg;base64,' + btoa(s) }
// Texte sur plusieurs lignes ; la derniere se coupe s'il en reste.
function lines(text: string, size: number, max: number, wide: number): string[] {
  const out: string[] = ['']
  for (const w of text.split(/\s+/)) { const on = out[out.length - 1], more = on ? on + ' ' + w : w; if (on && out.length < max && widthOf(more, size, 'text') > wide) out.push(w); else out[out.length - 1] = more }
  return out
}
// Verticale : rien d'utile dans le bas ni tout a droite, que TikTok et Instagram couvrent de leurs boutons.
export function scene(p: Podcast, art: string, photo = '', tall = false): string {
  const H = tall ? 1920 : SIZE, wide = tall ? 880 : 928, date = dayOf(p, 'fr'), topics = p.kind === 'special' ? [] : (p.fr.topics || []).slice(0, 5), put = (x: number, y: number, text: string, size: number, fill = '#FFFFFF') => write(x, y, text, { size, fill, max: wide - (x - X) }).svg
  let text = ''
  if (topics.length) {   // un point du jour : la date et le sommaire, serre ou large selon le nombre de sujets
    const top = tall ? 810 : 528, gap = tall ? Math.min(86, 350 / topics.length) : Math.min(66, 252 / topics.length), most = Math.min(tall ? 58 : 52, gap * 0.8), size = Math.max(most * 0.7, Math.min(most, ...topics.map((t) => most * (wide - 36) / widthOf(t, most, 'text'))))   // tous a la meme taille
    text = put(X, top, 'Au sommaire ce ' + date, tall ? 46 : 40, '#FFC21A') + topics.map((t, i) => { const y = top + (tall ? 72 : 58) + i * gap; return `<circle cx="${X + 9}" cy="${y - size * 0.33}" r="8" fill="#F0267F"/>` + put(X + 36, y, t, size) }).join('')
  } else {
    const top = photo ? tall ? 850 : 668 : tall ? 830 : 540, size = tall ? 46 : 42, step = size * 1.15
    text = put(X, top, (photo ? 'Podcast, ' : '') + date, 38, '#FFC21A') + (photo ? [] : lines(p.fr.title || '', 54, 2, wide)).map((l, i) => put(X, top + 62 + i * 58, l, 54)).join('') + lines(p.fr.summary || '', size, tall ? 4 : 2, wide).map((l, i) => put(X, (photo ? top + 62 : top + 186) + i * step, l, size, '#F0CFEA')).join('')
  }
  const own = photo ? `<svg x="0" y="${tall ? 150 : 0}" width="${SIZE}" height="616"><image href="${photo}" width="${SIZE}" height="616" preserveAspectRatio="xMidYMin slice"/></svg>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${H}"><image href="${art}" width="${SIZE}" height="${H}"/>${own}${text}</svg>`
}
// null si le son, le fond ou le dessin manque : l'etape recommence.
export async function makeClip(p: Podcast, tall = false): Promise<Uint8Array | null> {
  const [mp3, art, photo] = await Promise.all([bytes(fileUrl(p.fr.audio)), bytes(ART + (tall ? 'haute-' : 'video-') + p.kind + '.jpg'), p.kind === 'special' && p.fr.photo ? bytes(fileUrl(p.fr.photo)) : null])
  if (!mp3 || !art) return null
  const picture = await renderPixels(scene(p, inline(art), photo ? inline(photo) : '', tall), SIZE, true); if (!picture) return null
  const coder = new MPEGDecoder(); await coder.ready
  const sound = coder.decode(mp3).channelData[0]; coder.free()
  const { frames, power } = toAac(sound)
  return mp4(film(picture, power, sound.length / 24000, tall ? TALL : SQUARE), frames)
}
