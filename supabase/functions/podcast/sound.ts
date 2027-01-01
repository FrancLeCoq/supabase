// ================================================================
//  podcast/sound.ts — les deux voix (Gemini), le jingle, le fichier MP3. Tout se fait ici, sans service exterieur.
// ================================================================
import { createMp3Encoder } from 'npm:wasm-media-encoders@0.7.0'
import { tfetch } from '../_shared/ai.ts'
import { INTRO, OUTRO } from './jingle.ts'
import type { Turn } from './script.ts'

const RATE = 24000, LEAD = 3.9, LEVEL = 0.2   // son brut de Gemini : 24 kHz ; la voix entre a 3,9 s, sur la derniere note
// Dix enregistrements par jour et par modele : le suivant prend le relais.
const VOICES = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts']
const STYLE: Record<string, Record<string, string>> = {
  fr: { FRANCIS: 'voix grave et posée, complice et curieux, accent français de France', PAULINE: 'journaliste de radio, chaleureuse, parle clairement, rythme vif mais sans se presser, accent français de France' },
  en: { FRANCIS: 'deep, calm and friendly voice, curious, natural English', PAULINE: 'warm radio journalist, clear, lively but unhurried, natural English' },
}
const NAME: Record<string, string> = { FRANCIS: 'Francis', PAULINE: 'Pauline' }, VOICE: Record<string, string> = { Francis: 'Charon', Pauline: 'Sulafat' }
// Son brut, ou fichier WAV : seul le bloc « data » est du son, ce que Google range avant et apres (droits, marquage) ferait du bruit.
export function samples(b64: string): Int16Array {
  const raw = atob(b64), b = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i)
  const v = new DataView(b.buffer), tag = (i: number) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3])
  let from = 0, to = b.length
  if (b.length > 44 && tag(0) === 'RIFF') for (let i = 12; i + 8 <= b.length;) { const size = v.getUint32(i + 4, true); if (tag(i) === 'data') { from = i + 8; to = Math.min(b.length, from + size); break } i += 8 + size + size % 2 }
  return new Int16Array(b.slice(from, to - (to - from) % 2).buffer)
}

export async function speak(turns: Turn[], lang: 'fr' | 'en', trace: string[], faster = false): Promise<Int16Array | null> {
  const hurry = faster ? (lang === 'fr' ? ', débit rapide' : ', fast pace') : ''
  for (const model of VOICES) {
    const rich = model.includes('3.8'), t0 = Date.now()   // les modeles plus anciens lisent le dialogue avec les noms
    const parts = rich ? turns.map((t) => ({ text: t.text, speechMetadata: { speaker: NAME[t.who], style: STYLE[lang][t.who] + hurry } }))
      : [{ text: (lang === 'fr' ? 'Lis ce dialogue de podcast en français de France. Francis : ' : 'Read this podcast dialogue aloud. Francis: ') + STYLE[lang].FRANCIS + hurry + '. Pauline : ' + STYLE[lang].PAULINE + hurry + '.\n\n' + turns.map((t) => NAME[t.who] + ': ' + t.text).join('\n') }]
    try {
      const res = await tfetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY') || '' },
        body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { multiSpeakerVoiceConfig: { speakerVoiceConfigs: Object.entries(VOICE).map(([speaker, voiceName]) => ({ speaker, voiceConfig: { prebuiltVoiceConfig: { voiceName } } })) } } } }) }, 80000)
      const data = await res.json().catch(() => null), found = (data?.candidates?.[0]?.content?.parts || []).map((p: any) => p.inlineData?.data).filter(Boolean).map(samples) as Int16Array[]
      const all = new Int16Array(found.reduce((n, b) => n + b.length, 0)); let at = 0
      for (const b of found) { all.set(b, at); at += b.length }
      trace.push(model + ' HTTP ' + res.status + ' ' + Math.round((Date.now() - t0) / 1000) + 's, ' + Math.round(all.length / RATE) + 's de voix')
      if (all.length > RATE * 15) return all
    } catch (e) { trace.push(model + ' ' + String(e).slice(0, 60)) }
  }
  return null
}

// Voix : silences du debut et de la fin retires, graves inutiles coupes, niveau sonore des plateformes (-16 LUFS environ).
export function mix(voice: Int16Array): Float32Array {
  const step = RATE / 20, power: number[] = []
  for (let i = 0; i + step <= voice.length; i += step) { let s = 0; for (let k = i; k < i + step; k++) s += (voice[k] / 32768) ** 2; power.push(s / step) }
  const top = power.reduce((a, b) => Math.max(a, b), 0), loud = power.filter((p) => p > top * 0.01)
  const first = Math.max(0, power.findIndex((p) => p > top * 0.002) - 2) * step, last = Math.min(voice.length, (power.findLastIndex((p) => p > top * 0.002) + 4) * step)
  const gain = LEVEL / Math.sqrt(loud.reduce((a, b) => a + b, 0) / (loud.length || 1) || 1)
  const from = Math.round(LEAD * RATE), end = from + last - first + Math.round(0.1 * RATE), intro = samples(INTRO), outro = samples(OUTRO)
  const out = new Float32Array(end + outro.length)
  for (let i = 0; i < intro.length && i < out.length; i++) out[i] = intro[i] / 32768 * 0.8
  for (let i = 0; i < outro.length; i++) out[end + i] += outro[i] / 32768 * 0.7
  let x0 = 0, y = 0
  for (let i = first; i < last; i++) { const x = voice[i] / 32768 * gain; y = 0.982 * (y + x - x0); x0 = x; out[from + i - first] += y }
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
