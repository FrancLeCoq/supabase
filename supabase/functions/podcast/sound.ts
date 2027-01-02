// ================================================================
//  podcast/sound.ts — les deux voix (Gemini), le jingle, le fichier MP3. Tout se fait ici, sans service exterieur.
// ================================================================
import { createMp3Encoder } from 'npm:wasm-media-encoders@0.7.0'
import { tfetch } from '../_shared/ai.ts'
import { BAR, BED, OPEN, OUTRO, TAG } from './jingle.ts'
import { MAN, WOMEN } from '../_shared/podcast.ts'
import type { Turn } from './script.ts'

const RATE = 24000, LEVEL = 0.2   // son brut de Gemini : 24 kHz
// Le generique : trois coups, la voix entre aussitot, la musique s'efface dessous (UNDER) ; apres les titres, elle remonte (OVER), joue sa signature, et le premier sujet part sur le dernier accord.
const LEAD = 0.9, UNDER = 0.24, OVER = 1, AFTER = 2.25 * BAR
// Dix enregistrements par jour et par modele : le suivant prend le relais.
const VOICES = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts']
const STYLE: Record<string, Record<string, string>> = {
  fr: { FRANCIS: 'animateur de radio, quarantaine, voix chaude et vivante, parle à une amie assise en face de lui, sourire discret, intonations variées, phrases bien liées, jamais le ton d’une lecture, accent français de France', PAULINE: 'journaliste de radio, trentaine, naturelle et spontanée, raconte sans lire, appuie les mots importants, rythme de conversation, légère complicité, accent français de France' },
  en: { FRANCIS: 'radio host in his forties, warm and lively voice, talking to a friend across the table, slight smile, varied intonation, smooth phrasing, never sounds like reading, natural English', PAULINE: 'radio journalist in her thirties, natural and spontaneous, tells the story instead of reading it, stresses the key words, conversational pace, natural English' },
}
const NAME: Record<string, string> = { FRANCIS: 'Francis', PAULINE: 'Pauline' }

// Son brut, ou fichier WAV : seul le bloc « data » est du son, ce que Google range avant et apres (droits, marquage) ferait du bruit.
export function samples(b64: string): Int16Array {
  const raw = atob(b64), b = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i)
  const v = new DataView(b.buffer), tag = (i: number) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3])
  let from = 0, to = b.length
  if (b.length > 44 && tag(0) === 'RIFF') for (let i = 12; i + 8 <= b.length;) { const size = v.getUint32(i + 4, true); if (tag(i) === 'data') { from = i + 8; to = Math.min(b.length, from + size); break } i += 8 + size + size % 2 }
  return new Int16Array(b.slice(from, to - (to - from) % 2).buffer)
}

export async function speak(turns: Turn[], lang: 'fr' | 'en', trace: string[], duo = 0, faster = false): Promise<Int16Array | null> {
  const hurry = faster ? (lang === 'fr' ? ', débit rapide' : ', fast pace') : ''
  for (const model of VOICES) {
    const rich = model.includes('3.8'), t0 = Date.now()   // les modeles plus anciens lisent le dialogue avec les noms
    const parts = rich ? turns.map((t) => ({ text: t.text, speechMetadata: { speaker: NAME[t.who], style: STYLE[lang][t.who] + hurry } }))
      : [{ text: (lang === 'fr' ? 'Lis ce dialogue de podcast en français de France. Francis : ' : 'Read this podcast dialogue aloud. Francis: ') + STYLE[lang].FRANCIS + hurry + '. Pauline : ' + STYLE[lang].PAULINE + hurry + '.\n\n' + turns.map((t) => NAME[t.who] + ': ' + t.text).join('\n') }]
    try {
      const res = await tfetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY') || '' },
        body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { multiSpeakerVoiceConfig: { speakerVoiceConfigs: [['Francis', MAN], ['Pauline', WOMEN[duo] || WOMEN[0]]].map(([speaker, voiceName]) => ({ speaker, voiceConfig: { prebuiltVoiceConfig: { voiceName } } })) } } } }) }, 80000)
      const data = await res.json().catch(() => null), found = (data?.candidates?.[0]?.content?.parts || []).map((p: any) => p.inlineData?.data).filter(Boolean).map(samples) as Int16Array[]
      const all = new Int16Array(found.reduce((n, b) => n + b.length, 0)); let at = 0
      for (const b of found) { all.set(b, at); at += b.length }
      trace.push(model + ' HTTP ' + res.status + ' ' + Math.round((Date.now() - t0) / 1000) + 's, ' + Math.round(all.length / RATE) + 's de voix')
      if (all.length > RATE * 15) return all
    } catch (e) { trace.push(model + ' ' + String(e).slice(0, 60)) }
  }
  return null
}

// Ou finissent les titres de Francis ? Au silence ou la voix passe de grave a aigue, pres de la part du texte qu'ils occupent (share).
// Rend [fin des titres, debut de la suite] en echantillons, ou null : la musique s'efface alors sans couper la voix.
export function handover(voice: Int16Array, share: number): [number, number] | null {
  const HOP = RATE / 20, guess = voice.length * share, n = Math.floor(Math.min(voice.length, guess * 1.7 + 3 * RATE) / HOP), pitch: number[] = [], power: number[] = []
  for (let f = 0; f < n; f++) {
    const w = new Float32Array(200); let sum = 0   // 50 ms a 4 kHz
    for (let i = 0; i < 200; i++) { let s = 0; for (let k = 0; k < 6; k++) s += voice[f * HOP + i * 6 + k]; w[i] = s / 6; sum += w[i] }
    let p = 0; for (let i = 0; i < 200; i++) { w[i] -= sum / 200; p += w[i] * w[i] }
    let best = 0, lag = 0
    for (let l = 12; l <= 53; l++) { let c = 0; for (let i = 0; i + l < 200; i++) c += w[i] * w[i + l]; c *= 200 / (200 - l); if (c > best * 1.12) { best = c; lag = l } }   // pas l'octave du dessous
    power.push(p / 200); pitch.push(best > 0.5 * p ? 4000 / lag : 0)
  }
  const top = Math.max(...power), still = power.map((p) => p < top * 0.003), near = (from: number, to: number) => { const v = pitch.slice(Math.max(0, from), to).filter(Boolean).sort((a, b) => a - b); return v.length > 7 ? v[v.length >> 1] : 0 }
  let found: [number, number] | null = null, score = 0.25
  for (let a = 1; a < n; a++) {
    if (!still[a] || still[a - 1]) continue
    let b = a; while (b < n && still[b]) b++
    const low = near(a - 40, a), high = near(b, b + 36), at = a * HOP
    // un silence court peut etre le creux d'un mot : les plus longs d'abord
    if (b - a >= 2 && b < n && low && high && at > guess * 0.45 && high > low * 1.2) { const s = Math.log2(high / low) - 0.35 * Math.abs(at - guess) / guess + Math.min(b - a, 12) * 0.03; if (s > score) { score = s; found = [a * HOP, b * HOP] } }
  }
  return found
}

// Voix : silences du debut et de la fin retires, graves inutiles coupes, niveau sonore des plateformes (-16 LUFS environ).
export function mix(voice: Int16Array, share = 0): Float32Array {
  const step = RATE / 20, power: number[] = []
  for (let i = 0; i + step <= voice.length; i += step) { let s = 0; for (let k = i; k < i + step; k++) s += (voice[k] / 32768) ** 2; power.push(s / step) }
  const top = power.reduce((a, b) => Math.max(a, b), 0), loud = power.filter((p) => p > top * 0.01)
  const first = Math.max(0, power.findIndex((p) => p > top * 0.002) - 2) * step, last = Math.min(voice.length, (power.findLastIndex((p) => p > top * 0.002) + 4) * step)
  const gain = LEVEL / Math.sqrt(loud.reduce((a, b) => a + b, 0) / (loud.length || 1) || 1), from = LEAD * RATE
  // La musique : melodie, boucle sous les titres, puis la fin de phrase a la mesure qui suit le dernier mot.
  const cut = share ? handover(voice.subarray(first, last), share) : null, said = from + (cut ? cut[0] : 8 * RATE), tag = BAR * Math.max(4, Math.ceil((said + 0.05 * RATE) / BAR)), resume = Math.round(tag + AFTER)
  const jump = cut ? resume - (from + cut[1] - 0.05 * RATE) : 0, end = Math.round(from + last - first + jump + 0.1 * RATE), outro = samples(OUTRO), ends = samples(TAG), open = samples(OPEN), bed = samples(BED)
  const out = new Float32Array(Math.max(end + outro.length, tag + ends.length)), ramp = (i: number, at: number, over: number) => Math.min(1, Math.max(0, (i - at) / over))
  for (let i = 0; i < tag + ends.length; i++) {
    const note = i >= tag ? ends[i - tag] : i < open.length ? open[i] : bed[(i - open.length) % bed.length]
    const level = cut ? OVER - (OVER - UNDER) * (ramp(i, from - 0.05 * RATE, 0.45 * RATE) - ramp(i, said, 0.3 * RATE) + ramp(i, resume - 0.1 * RATE, 0.4 * RATE)) : OVER - (OVER - UNDER) * ramp(i, from - 0.05 * RATE, 0.45 * RATE)
    out[i] = note / 32768 * level
  }
  for (let i = 0; i < outro.length; i++) out[end + i] += outro[i] / 32768 * 0.9
  let x0 = 0, y = 0
  for (let i = first; i < last; i++) { const x = voice[i] / 32768 * gain, k = i - first; y = 0.982 * (y + x - x0); x0 = x; out[Math.round(from) + k + (cut && k > (cut[0] + cut[1]) / 2 ? Math.round(jump) : 0)] += y }
  for (let i = 0; i < out.length; i++) { const a = Math.abs(out[i]); if (a > 0.5) out[i] = Math.sign(out[i]) * (0.5 + 0.25 * Math.tanh((a - 0.5) / 0.25)) }   // les pointes sont arrondies, jamais coupees
  return out
}
export const secondsOf = (sound: Float32Array) => Math.round(sound.length / RATE)

export async function toMp3(sound: Float32Array): Promise<Uint8Array> {
  const coder = await createMp3Encoder(), parts: Uint8Array[] = []
  coder.configure({ sampleRate: RATE, channels: 1, bitrate: 64 })
  for (let i = 0; i < sound.length; i += RATE) parts.push(coder.encode([sound.subarray(i, i + RATE)]).slice())
  parts.push(coder.finalize().slice())
  const out = new Uint8Array(parts.reduce((n, b) => n + b.length, 0)); let at = 0
  for (const b of parts) { out.set(b, at); at += b.length }
  return out
}
