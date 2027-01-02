// ================================================================
//  podcast/sound.ts — les deux voix (Gemini), le jingle, le fichier MP3. Tout se fait ici, sans service exterieur.
// ================================================================
import { createMp3Encoder } from 'npm:wasm-media-encoders@0.7.0'
import { tfetch } from '../_shared/ai.ts'
import { BASE, BEAT, DRIVE, HIT, OPEN, OUTRO, STING, STING2 } from './jingle.ts'
import { MAN, WOMEN } from '../_shared/podcast.ts'
import type { Turn } from './script.ts'

const RATE = 24000, LEVEL = 0.2   // son brut de Gemini : 24 kHz
// Dix enregistrements par jour et par modele : le suivant prend le relais.
const VOICES = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts']
// news : un point du jour, lance et rythme comme un flash ; talk : un podcast du owner, une conversation.
const STYLE: Record<string, Record<string, Record<string, string>>> = {
  news: {
    fr: { FRANCIS: 'présentateur de flash info à la radio, en direct, voix grave et assurée, lance chaque titre avec énergie, attaque nette, sans traîner, accent français de France', PAULINE: 'journaliste de flash info à la radio, en direct, débit soutenu, diction nette, phrases enchaînées sans temps mort, appuie les mots importants, ton vif et factuel, accent français de France' },
    en: { FRANCIS: 'radio news flash anchor, live on air, deep and confident voice, fires each headline with energy, crisp attack, no dragging, natural English', PAULINE: 'radio news flash reporter, live on air, brisk and steady pace, crisp diction, no dead air between sentences, stresses the key words, lively and factual, natural English' },
  },
  talk: {
    fr: { FRANCIS: 'animateur de radio, quarantaine, voix chaude et vivante, parle à une amie assise en face de lui, sourire discret, intonations variées, phrases bien liées, jamais le ton d’une lecture, accent français de France', PAULINE: 'journaliste de radio, trentaine, naturelle et spontanée, raconte sans lire, appuie les mots importants, rythme de conversation, légère complicité, accent français de France' },
    en: { FRANCIS: 'radio host in his forties, warm and lively voice, talking to a friend across the table, slight smile, varied intonation, smooth phrasing, never sounds like reading, natural English', PAULINE: 'radio journalist in her thirties, natural and spontaneous, tells the story instead of reading it, stresses the key words, conversational pace, natural English' },
  },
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

export async function speak(turns: Turn[], lang: 'fr' | 'en', trace: string[], duo = 0, news = true, faster = false): Promise<Int16Array | null> {
  const hurry = faster ? (lang === 'fr' ? ', débit très rapide' : ', very fast pace') : '', style = STYLE[news ? 'news' : 'talk'][lang]
  for (const model of VOICES) {
    const rich = model.includes('3.8'), t0 = Date.now()   // les modeles plus anciens lisent le dialogue avec les noms
    const parts = rich ? turns.map((t) => ({ text: t.text, speechMetadata: { speaker: NAME[t.who], style: style[t.who] + hurry } }))
      : [{ text: (lang === 'fr' ? 'Lis ce dialogue de podcast en français de France. Francis : ' : 'Read this podcast dialogue aloud. Francis: ') + style.FRANCIS + hurry + '. Pauline : ' + style.PAULINE + hurry + '.\n\n' + turns.map((t) => NAME[t.who] + ': ' + t.text).join('\n') }]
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

// Ou commence et finit chaque replique ? La voix est coupee a ses silences ; chaque morceau est grave (Francis) ou aigu (Pauline), et l'on cherche le
// decoupage qui respecte l'ordre des repliques et la part du texte de chacune. Rend [debut, fin] de chacune en echantillons, ou null si le compte n'y est pas.
const HOP = RATE / 20
export function cuts(voice: Int16Array, turns: { who: string; text: string }[]): [number, number][] | null {
  const n = Math.floor(voice.length / HOP), pitch = new Float32Array(n), power = new Float32Array(n); if (n < 20 || turns.length < 2) return null
  const w = new Float32Array(200)
  for (let f = 0; f < n; f++) {
    let sum = 0   // 50 ms a 4 kHz
    for (let i = 0; i < 200; i++) { let s = 0; for (let k = 0; k < 6; k++) s += voice[f * HOP + i * 6 + k]; w[i] = s / 6; sum += w[i] }
    let p = 0; for (let i = 0; i < 200; i++) { w[i] -= sum / 200; p += w[i] * w[i] }
    power[f] = p / 200
    let best = 0, lag = 0
    for (let l = 12; l <= 53; l++) { let c = 0; for (let i = 0; i + l < 200; i++) c += w[i] * w[i + l]; c *= 200 / (200 - l); if (c > best * 1.12) { best = c; lag = l } }   // pas l'octave du dessous
    pitch[f] = best > 0.55 * p ? Math.log2(4000 / lag) : 0
  }
  const loud = [...power].sort((a, b) => a - b)[Math.floor(n * 0.9)], still = (f: number) => power[f] < loud * 0.004
  const parts: { from: number; to: number; gap: number }[] = []   // morceaux de voix, et le silence qui suit
  for (let f = 0; f < n;) {
    if (still(f)) { f++; continue }
    let e = f; while (e < n && !(still(e) && (e + 1 >= n || still(e + 1)))) e++   // deux trames muettes : 100 ms
    let g = e; while (g < n && still(g)) g++
    parts.push({ from: f, to: e, gap: g - e }); f = g
  }
  const heard = [...pitch].filter((x, f) => x && power[f] > loud * 0.05).sort((a, b) => a - b); if (parts.length < turns.length || heard.length < 40) return null
  // Les deux hauteurs de voix, puis l'ecart de chaque morceau a chacune.
  let low = heard[Math.floor(heard.length * 0.15)], high = heard[Math.floor(heard.length * 0.85)]
  for (let r = 0; r < 12; r++) { let a = 0, na = 0, b = 0, nb = 0; for (const x of heard) if (Math.abs(x - low) < Math.abs(x - high)) { a += x; na++ } else { b += x; nb++ } if (na && nb) { low = a / na; high = b / nb } }
  const off = (x: number, c: number) => Math.min(1, ((x - c) / 0.35) ** 2), cost = { FRANCIS: [0], PAULINE: [0] } as Record<string, number[]>, spoken = [0]
  for (const q of parts) {
    let a = 0, b = 0; for (let f = q.from; f < q.to; f++) if (pitch[f] && power[f] > loud * 0.05) { a += off(pitch[f], low); b += off(pitch[f], high) }
    cost.FRANCIS.push(cost.FRANCIS[cost.FRANCIS.length - 1] + a); cost.PAULINE.push(cost.PAULINE[cost.PAULINE.length - 1] + b); spoken.push(spoken[spoken.length - 1] + q.to - q.from)
  }
  const size = turns.map((t) => t.text.length + 6), all = size.reduce((a, b) => a + b, 0), m = parts.length, total = spoken[m]
  let row = new Float64Array(m + 1).fill(Infinity); row[0] = 0; const back: Int16Array[] = []
  for (const [j, t] of turns.entries()) {
    const next = new Float64Array(m + 1).fill(Infinity), from = new Int16Array(m + 1), c = cost[t.who], want = total * size[j] / all
    for (let i = j + 1; i <= m - (turns.length - 1 - j); i++) for (let k = j; k < i; k++) {
      if (row[k] === Infinity) continue
      const v = row[k] + c[i] - c[k] + 9 * Math.log2((spoken[i] - spoken[k]) / want) ** 2 - (i < m ? Math.min(parts[i - 1].gap, 12) * 0.9 : 0)
      if (v < next[i]) { next[i] = v; from[i] = k }
    }
    row = next; back.push(from)
  }
  if (row[m] === Infinity) return null
  const out: [number, number][] = []
  for (let j = turns.length - 1, i = m; j >= 0; i = back[j][i], j--) out.unshift([Math.max(0, parts[back[j][i]].from * HOP - HOP / 2), Math.min(voice.length, (parts[i - 1].to + 1) * HOP)])
  return out
}

// Un octet par echantillon (loi mu) : voir outils/jingle.py.
const LAW = Float32Array.from({ length: 256 }, (_, i) => { const y = i / 127.5 - 1; return Math.sign(y) * (256 ** Math.abs(y) - 1) / 255 })
function tune(b64: string): Float32Array { const raw = atob(b64), x = new Float32Array(raw.length); for (let i = 0; i < raw.length; i++) x[i] = LAW[raw.charCodeAt(i)]; return x }
// Montage, sur une grille de BEAT. Le generique joue une mesure ; la voix entre sur son coup grave. Avant chaque titre, STING ; apres, HIT ; tout tombe sur un temps.
// Un point du jour garde le pouls d'un bout a l'autre (BASE), et la batterie sous les titres (DRIVE). Un podcast du owner n'a de musique qu'au debut et a la fin.
const ENTER = 4 * BEAT + 0.16 * RATE, AIR = { sting: BEAT + 0.2 * RATE, hit: 0.24 * RATE }
// Niveaux [sous Pauline, sous Francis, entre deux voix].
const MUSIC = { base: [0.24, 0.26, 0.55], drive: [0, 0.36, 0.8], hits: [0.38, 0.38, 0.95] }
export function mix(voice: Int16Array, turns: { who: string; text: string }[], news = true): Float32Array {
  const step = RATE / 20, power: number[] = []
  for (let i = 0; i + step <= voice.length; i += step) { let s = 0; for (let k = i; k < i + step; k++) s += (voice[k] / 32768) ** 2; power.push(s / step) }
  const top = power.reduce((a, b) => Math.max(a, b), 0), loud = power.filter((p) => p > top * 0.01)
  const first = Math.max(0, power.findIndex((p) => p > top * 0.002) - 1) * step, last = Math.min(voice.length, (power.findLastIndex((p) => p > top * 0.002) + 3) * step)
  const gain = LEVEL / Math.sqrt(loud.reduce((a, b) => a + b, 0) / (loud.length || 1) || 1), found = cuts(voice, turns)
  // Les blocs de voix : chaque replique d'un point du jour ; pour un podcast du owner, l'ouverture puis toute la suite.
  const blocks: { from: number; to: number; who: number; at: number }[] = !found ? [{ from: first, to: last, who: 0, at: 0 }]
    : news ? found.map(([from, to], i) => ({ from, to, who: turns[i].who === 'FRANCIS' ? 1 : 0, at: 0 })) : [{ from: found[0][0], to: found[0][1], who: 1, at: 0 }, { from: found[1][0], to: last, who: 0, at: 0 }]
  const hits: { sound: Float32Array; at: number }[] = [{ sound: tune(OPEN), at: 0 }], stings = [tune(STING), tune(STING2)], hit = tune(HIT), outro = tune(OUTRO), beat = (x: number) => Math.ceil(x / BEAT) * BEAT
  let at = ENTER
  for (const [i, b] of blocks.entries()) {
    b.at = Math.round(at); const end = b.at + b.to - b.from - 0.05 * RATE, on = beat(end), next = blocks[i + 1]
    if (!next) { hits.push({ sound: outro, at: on }); break }
    const title = next.who === 1 || !news
    hits.push({ sound: title ? stings[(i >> 1) % 2] : hit, at: on }); at = on + (title ? AIR.sting : AIR.hit)
  }
  const over = hits[hits.length - 1].at, out = new Float32Array(over + outro.length), base = tune(BASE), drive = tune(DRIVE), frames = Math.ceil(out.length / step) + 1
  // 0 : Pauline parle, 1 : Francis, 2 : personne. La musique descend vite sous la voix, et remonte un peu moins vite.
  const who = new Uint8Array(frames).fill(2); for (const b of blocks) who.fill(b.who, Math.floor((b.at - 0.03 * RATE) / step), Math.ceil((b.at + b.to - b.from) / step))
  const curve = (v: number[]) => { const c = new Float32Array(frames); let y = v[2]; for (let f = 0; f < frames; f++) { const x = v[who[f]]; y += (x - y) * (x < y ? 0.55 : 0.4); c[f] = y } return c }
  const level = { base: curve(MUSIC.base), drive: curve(MUSIC.drive), hits: curve(MUSIC.hits) }, at2 = (c: Float32Array, i: number) => { const f = i / step, k = f | 0; return c[k] + (c[Math.min(frames - 1, k + 1)] - c[k]) * (f - k) }
  if (news) for (let i = 4 * BEAT; i < over; i++) { const k = (i - 4 * BEAT) % base.length; out[i] = base[k] * at2(level.base, i) + drive[k] * at2(level.drive, i) }
  for (const h of hits) for (let i = 0; i < h.sound.length && h.at + i < out.length; i++) out[h.at + i] += h.sound[i] * at2(level.hits, h.at + i)
  // Voix de radio : chaque bloc au meme niveau, puis les syllabes fortes retenues, pour un son dense qui passe au-dessus de la musique.
  const edge = 0.012 * RATE
  for (const b of blocks) {
    let sum = 0, n = 0; for (let f = Math.floor(b.from / step); f < b.to / step; f++) if (power[f] > top * 0.01) { sum += power[f]; n++ }
    const own = gain * Math.max(0.7, Math.min(1.4, LEVEL / gain / Math.sqrt(sum / (n || 1) || 1))) * 1.42
    let x0 = 0, y = 0, env = 0
    for (let i = b.from, k = 0; i < b.to; i++, k++) {
      const x = voice[i] / 32768 * own; y = 0.982 * (y + x - x0); x0 = x
      const a = Math.abs(y); env = a > env ? env + (a - env) * 0.02 : env * 0.99965
      if (b.at + k < out.length) out[b.at + k] += y * (env > 0.24 ? Math.sqrt(0.24 / env) : 1) * Math.min(1, k / edge, (b.to - i) / edge)
    }
  }
  for (let i = 0; i < out.length; i++) { const a = Math.abs(out[i]); if (a > 0.42) out[i] = Math.sign(out[i]) * (0.42 + 0.24 * Math.tanh((a - 0.42) / 0.24)) }   // les pointes sont arrondies, jamais coupees ; le MP3 les remonte un peu
  return out
}
export const secondsOf = (sound: Float32Array) => Math.round(sound.length / RATE)

export async function toMp3(sound: Float32Array): Promise<Uint8Array> {
  const coder = await createMp3Encoder(), parts: Uint8Array[] = []
  coder.configure({ sampleRate: RATE, channels: 1, bitrate: 96 })
  for (let i = 0; i < sound.length; i += RATE) parts.push(coder.encode([sound.subarray(i, i + RATE)]).slice())
  parts.push(coder.finalize().slice())
  const out = new Uint8Array(parts.reduce((n, b) => n + b.length, 0)); let at = 0
  for (const b of parts) { out.set(b, at); at += b.length }
  return out
}
