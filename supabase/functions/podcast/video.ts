// ================================================================
//  podcast/video.ts — video MP4 d'un episode, carree (Threads, Facebook, X) ou verticale (Instagram, TikTok) : une image, des barres qui suivent le son, l'avancement.
//  Supabase ne laisse pas le temps de calculer une vraie video. H.264 permet de s'en passer : la premiere image est rangee telle quelle
//  (I_PCM), et chaque image suivante ne fait que recopier, carre par carre, des morceaux d'une palette cachee sous le bord du bas
//  (la partie rognee a la lecture). Le resultat est un MP4 ordinaire, lu partout.
// ================================================================
import { BLOCK, Bits, CONFIG, COUNT } from './aac.ts'

export const SIDE = 1080, FPS = 24   // Threads veut 23 images par seconde au moins
const W = 68, HALF = 5, LEFT = 4, BARS = 60, ROWS = 12   // en carres de 16 ; ROWS : de la premiere barre a la ligne d'avancement
// rows : rangs de l'image (1088 points de large, 1080 visibles), suivis de deux rangs de palette ; top : premier rang des barres, que l'image de fond laisse vides ; level : niveau H.264.
export interface Shape { rows: number; height: number; top: number; level: number }
export const SQUARE: Shape = { rows: 68, height: 1080, top: 51, level: 40 }, TALL: Shape = { rows: 120, height: 1920, top: 76, level: 42 }
export const BACK = [42, 15, 51]
const COLORS = [[155, 77, 255], [240, 38, 127], [255, 122, 61], [255, 194, 26]]   // des bords vers le milieu

// -- Palette : carre de fond, puis pour chaque couleur la barre pleine, ses bouts du haut et ses bouts du bas (2 a 14 points) ; rang du dessous : l'avancement.
const FULL = (c: number) => 1 + c * 15, UP = (c: number, h: number) => 1 + c * 15 + h / 2, DOWN = (c: number, h: number) => 8 + c * 15 + h / 2
const LINE0 = W, PLAYED = W + 8   // avancement : 0 a 7 (par 2 points), puis plein
export function paint(rgba: Uint8Array, f = SQUARE): Uint8Array {   // rgba : 1088 x rows * 16. Rend l'image complete, palette comprise.
  const w = W * 16, PALETTE = f.rows, TOP = f.top, all = new Uint8Array(w * (f.rows + 2) * 16 * 4); all.set(rgba.subarray(0, w * PALETTE * 16 * 4))
  const box = (x: number, y: number, dx: number, dy: number, c: number[]) => { for (let j = y; j < y + dy; j++) for (let i = x; i < x + dx; i++) { const p = (j * w + i) * 4; all[p] = c[0]; all[p + 1] = c[1]; all[p + 2] = c[2] } }
  box(0, TOP * 16, w, (2 * HALF + 2) * 16, BACK); box(0, PALETTE * 16, w, 32, BACK)
  const y = PALETTE * 16
  COLORS.forEach((c, n) => {
    box(FULL(n) * 16 + 2, y, 12, 16, c)
    for (let h = 2; h < 16; h += 2) { const r = Math.min(4, h); box(UP(n, h) * 16 + 2, y + 16 - h, 12, h, c); box(DOWN(n, h) * 16 + 2, y, 12, h, c)
      for (let i = 0; i < r; i++) { const cut = Math.round(r - Math.sqrt(r * r - (r - i - 0.5) ** 2)); for (const side of [0, 1]) { const at = (col: number) => col * 16 + 2 + (side ? 12 - cut : 0); if (cut) { box(at(UP(n, h)), y + 16 - h + i, cut, 1, BACK); box(at(DOWN(n, h)), y + h - 1 - i, cut, 1, BACK) } } } }
  })
  const dim = [94, 62, 104]
  for (let k = 0; k <= 8; k++) { box(k * 16, y + 21, 16, 6, dim); box(k * 16, y + 21, k * 2, 6, COLORS[3]) }
  for (let i = 0; i < BARS; i++) box((LEFT + i) * 16, (TOP + ROWS - 1) * 16 + 5, 16, 6, dim)
  return all
}

// -- H.264 ------------------------------------------------------
const ue = (b: Bits, v: number) => { const n = 31 - Math.clz32(v + 1); b.put(0, n); b.put(v + 1, n + 1) }
const se = (b: Bits, v: number) => ue(b, v > 0 ? 2 * v - 1 : -2 * v)
// Un bloc pour le MP4 : sa longueur, son type, et un octet de garde partout ou une fausse marque de debut apparaitrait.
function nal(type: number, b: Bits): Uint8Array {
  b.put(1, 1); b.align()
  const d = b.bytes, n = b.at, out = new Uint8Array(n + 5 + (n >> 1)); let at = 5, zeros = 0
  out[4] = type
  for (let i = 0; i < n; i++) { if (zeros === 2 && d[i] < 4) { out[at++] = 3; zeros = 0 } out[at++] = d[i]; zeros = d[i] ? 0 : zeros + 1 }
  new DataView(out.buffer).setUint32(0, at - 4); b.reset()
  return out.subarray(0, at)
}
function headers(f: Shape): { sps: Uint8Array; pps: Uint8Array } {
  const b = new Bits()
  b.put(66, 8); b.put(0xc0, 8); b.put(f.level, 8); ue(b, 0); ue(b, 0); ue(b, 2); ue(b, 1); b.put(0, 1)   // profil de base contraint, une image de reference
  ue(b, W - 1); ue(b, f.rows + 1); b.put(1, 1); b.put(1, 1)
  b.put(1, 1); ue(b, 0); ue(b, (W * 16 - SIDE) / 2); ue(b, 0); ue(b, ((f.rows + 2) * 16 - f.height) / 2)   // rognage
  b.put(1, 1); b.put(0, 1); b.put(0, 1); b.put(1, 1); b.put(5, 3); b.put(0, 1); b.put(1, 1); for (let i = 0; i < 3; i++) b.put(1, 8)   // couleurs BT.709
  b.put(0, 1); b.put(1, 1); b.put(0, 16); b.put(1, 16); b.put(0, 16); b.put(FPS * 2, 16); b.put(1, 1); b.put(0, 4)
  const sps = nal(0x67, b)
  ue(b, 0); ue(b, 0); b.put(0, 2); ue(b, 0); ue(b, 0); ue(b, 0); b.put(0, 3); se(b, 0); se(b, 0); se(b, 0); b.put(1, 1); b.put(0, 2)   // filtre de contour : regle par image (coupe)
  return { sps, pps: nal(0x68, b) }
}
// Premiere image, telle quelle. Un carre uni, pareil a ses voisins, tient en quelques bits.
function first(rgba: Uint8Array, f: Shape): Uint8Array {
  const TALL = f.rows + 2, w = W * 16, h = TALL * 16, Y = new Uint8Array(w * h), U = new Uint8Array(w * h / 4), V = new Uint8Array(w * h / 4), b = new Bits(), flat = new Int32Array(W * TALL).fill(-1), mb = new Uint8Array(384)
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    let r = 0, g = 0, l = 0
    for (let k = 0; k < 4; k++) { const i = (y + (k >> 1)) * w + x + (k & 1), p = i * 4, R = rgba[p], G = rgba[p + 1], B = rgba[p + 2]; Y[i] = 16.5 + 0.18259 * R + 0.61423 * G + 0.06201 * B; r += R; g += G; l += B }
    const i = y / 2 * w / 2 + x / 2; U[i] = 128.5 + (-0.10064 * r - 0.33857 * g + 0.43922 * l) / 4; V[i] = 128.5 + (0.43922 * r - 0.39894 * g - 0.04027 * l) / 4
  }
  ue(b, 0); ue(b, 7); ue(b, 0); b.put(0, 4); ue(b, 0); b.put(0, 2); se(b, 0); ue(b, 1)
  const plain = new Uint8Array(W * TALL)   // 1 : carre uni deja ecrit sans ses points
  for (let n = 0; n < W * TALL; n++) {
    const x = n % W, y = n / W | 0; let at = 0
    for (let j = 0; j < 16; j++, at += 16) { const o = (y * 16 + j) * w + x * 16; mb.set(Y.subarray(o, o + 16), at) }
    for (const C of [U, V]) for (let j = 0; j < 8; j++, at += 8) { const o = (y * 8 + j) * w / 2 + x * 8; mb.set(C.subarray(o, o + 8), at) }
    let even = true
    for (let i = 1; even && i < 256; i++) even = mb[i] === mb[0]
    for (let i = 257; even && i < 320; i++) even = mb[i] === mb[256] && mb[i + 64] === mb[320]
    even &&= mb[320] === mb[383]
    flat[n] = even ? mb[0] << 16 | mb[256] << 8 | mb[320] : -1
    const a = x ? n - 1 : -1, t = y ? n - W : -1
    if (even && n && (a < 0 || flat[a] === flat[n]) && (t < 0 || flat[t] === flat[n])) {
      // Predit par ses voisins, sans reste. Le code « rien a ajouter » depend d'eux : un carre range tel quel compte pour seize.
      const near = [a, t].filter((i) => i >= 0), full = near.reduce((s, i) => s + (plain[i] ? 0 : 16), 0) / near.length
      plain[n] = 1; ue(b, 3); ue(b, 0); se(b, 0); if (full >= 8) b.put(3, 6); else b.put(1, 1)
    } else { ue(b, 25); b.align(); b.raw(mb) }
  }
  return nal(0x65, b)
}
// Image suivante : want donne le carre de palette voulu a chaque place (ROWS rangs a partir de top), had celui d'avant ; pareil, il est recopie sur place.
function next(f: Shape, b: Bits, count: number, want: Uint8Array, had: Uint8Array, vx: Int16Array, vy: Int16Array): Uint8Array {
  ue(b, 0); ue(b, 5); ue(b, 0); b.put(count & 15, 4); b.put(0, 3); se(b, 0); ue(b, 1)
  let run = f.top * W; vx.fill(0); vy.fill(0)   // le rang 0 de vx, vy est celui d'au-dessus : immobile
  const mid = (p: number, q: number, r: number) => Math.max(Math.min(p, q), Math.min(Math.max(p, q), r))
  for (let j = 0; j < ROWS; j++) for (let x = 0; x < W; x++) {
    const i = j * W + x, n = i + W, t = want[i]
    // Mouvement voulu, en quarts de point ; et celui que le lecteur devine tout seul.
    const mx = t === had[i] ? 0 : (t % W - x) * 64, my = t === had[i] ? 0 : (f.rows + (t / W | 0) - f.top - j) * 64
    const ax = x ? vx[n - 1] : 0, ay = x ? vy[n - 1] : 0, bx = vx[n - W], by = vy[n - W], c = x < W - 1 ? n - W + 1 : n - W - 1
    const px = mid(ax, bx, vx[c]), py = mid(ay, by, vy[c]), still = !x || !ax && !ay || !bx && !by
    vx[n] = mx; vy[n] = my
    if (mx === (still ? 0 : px) && my === (still ? 0 : py)) { run++; continue }
    ue(b, run); run = 0; ue(b, 0); se(b, mx - px); se(b, my - py); ue(b, 0)
  }
  ue(b, run + (f.rows + 2 - f.top - ROWS) * W)
  return nal(0x41, b)
}
// Hauteur des barres : le milieu porte les graves, les bords les aigus ; montee immediate, descente douce.
function levels(power: Float32Array, shot: number, held: Float32Array): void {
  const from = Math.floor(shot / FPS / BLOCK), to = Math.min(power.length / COUNT, Math.max(from + 1, Math.floor((shot + 1) / FPS / BLOCK)))
  for (let n = 0; n < held.length; n++) {
    const band = 2 + Math.round(n * 0.94); let p = 0
    for (let f = from; f < to; f++) p = Math.max(p, power[f * COUNT + band])
    held[n] = Math.max(held[n] * 0.78, Math.min(1, Math.max(0, (Math.log10(p + 1) - 4.35 + n * 0.019) / 2.25)) ** 1.5)
  }
}
export interface Film { shape: Shape; sps: Uint8Array; pps: Uint8Array; shots: Uint8Array[] }
export function film(picture: Uint8Array, power: Float32Array, seconds: number, f = SQUARE): Film {
  const total = Math.ceil(seconds * FPS), shots = [first(paint(picture, f), f)], b = new Bits(), held = new Float32Array(BARS / 2), vx = new Int16Array((ROWS + 1) * W), vy = new Int16Array((ROWS + 1) * W)
  const keep = 255; let had = new Uint8Array(ROWS * W).fill(keep)   // 255 : le fond de l'image, jamais touche
  for (let i = 0; i < 2 * HALF * W; i++) { const x = i % W; if (x >= LEFT && x < LEFT + BARS) had[i] = 0 }
  for (let x = LEFT; x < LEFT + BARS; x++) had[(ROWS - 1) * W + x] = LINE0
  for (let s = 1; s < total; s++) {
    const want = had.slice(); levels(power, s, held)
    for (let i = 0; i < BARS; i++) {
      const n = i < BARS / 2 ? BARS / 2 - 1 - i : i - BARS / 2, color = 3 - Math.min(3, n / (BARS / 8) | 0), tall = Math.max(4, Math.round(held[n] * HALF * 8) * 2)
      for (let j = 0; j < HALF; j++) { const h = Math.max(0, Math.min(16, tall - j * 16)), at = LEFT + i; want[(HALF - 1 - j) * W + at] = h === 16 ? FULL(color) : h ? UP(color, h) : 0; want[(HALF + j) * W + at] = h === 16 ? FULL(color) : h ? DOWN(color, h) : 0 }
    }
    const done = Math.round(s / (total - 1) * BARS * 8)
    for (let i = 0; i < BARS; i++) want[(ROWS - 1) * W + LEFT + i] = done >= (i + 1) * 8 ? PLAYED : LINE0 + Math.max(0, done - i * 8)
    shots.push(next(f, b, s, want, had, vx, vy)); had = want
  }
  return { shape: f, ...headers(f), shots }
}

// -- MP4 : une seconde d'image, une seconde de son ; le sommaire en tete.
const text = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0))
const join = (...l: (Uint8Array | number[])[]) => { const out = new Uint8Array(l.reduce((n, b) => n + b.length, 0)); let at = 0; for (const b of l) { out.set(b, at); at += b.length } return out }
const u32 = (...l: number[]) => l.flatMap((n) => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255]), u16 = (...l: number[]) => l.flatMap((n) => [n >> 8 & 255, n & 255])
const box = (type: string, ...l: (Uint8Array | number[])[]) => { const body = join(...l); return join(u32(body.length + 8), text(type), body) }
const list = (values: number[]) => { const b = new Uint8Array(values.length * 4), v = new DataView(b.buffer); values.forEach((n, i) => v.setUint32(i * 4, n)); return b }
export function mp4(v: Film, sound: Uint8Array[]): Uint8Array {
  const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000), ms = (n: number) => Math.round(n * 1000), vs = v.shots.length / FPS, as = sound.length * BLOCK
  const sps = v.sps.subarray(4), pps = v.pps.subarray(4), perBlock = Math.round(1 / BLOCK)   // 47 blocs par seconde
  const chunks = (parts: Uint8Array[], size: number) => { const l: Uint8Array[][] = []; for (let i = 0; i < parts.length; i += size) l.push(parts.slice(i, i + size)); return l }
  const pictures = chunks(v.shots, FPS), sounds = chunks(sound, perBlock), weight = (l: Uint8Array[]) => l.reduce((n, b) => n + b.length, 0)
  const head = (base: number) => {
    const vo: number[] = [], ao: number[] = []; let at = base
    for (let i = 0; i < Math.max(pictures.length, sounds.length); i++) { if (pictures[i]) { vo.push(at); at += weight(pictures[i]) } if (sounds[i]) { ao.push(at); at += weight(sounds[i]) } }
    const table = (parts: Uint8Array[], groups: Uint8Array[][], size: number, offsets: number[], length: number, entry: Uint8Array, keys: Uint8Array | number[]) => box('stbl', box('stsd', u32(0, 1), entry), box('stts', u32(0, 1, parts.length, length)), keys,
      box('stsc', u32(0), groups.at(-1)!.length === size ? u32(1, 1, size, 1) : u32(groups.length > 1 ? 2 : 1, ...(groups.length > 1 ? [1, size, 1] : []), groups.length, groups.at(-1)!.length, 1)), box('stsz', u32(0, 0, parts.length), list(parts.map((p) => p.length))), box('stco', u32(0, offsets.length), list(offsets)))
    const track = (id: number, seconds: number, scale: number, units: number, kind: string, name: string, media: Uint8Array, stbl: Uint8Array, wide: number, high: number, volume: number) => box('trak',
      box('tkhd', u32(3, 0, 0, id, 0, ms(seconds), 0, 0), u16(0, 0, volume, 0), MATRIX, u32(wide << 16 >>> 0, high << 16 >>> 0)),
      box('mdia', box('mdhd', u32(0, 0, 0, scale, units), u16(0x15c7, 0)), box('hdlr', u32(0, 0), text(kind), u32(0, 0, 0), text(name + '\0')), box('minf', media, box('dinf', box('dref', u32(0, 1), box('url ', u32(1)))), stbl)))
    const avc = box('avc1', u32(0), u16(0, 1), u32(0, 0, 0, 0), u16(SIDE, v.shape.height), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(24, 0xffff), box('avcC', [1, 66, 0xc0, v.shape.level, 0xff, 0xe1], u16(sps.length), sps, [1], u16(pps.length), pps), box('colr', text('nclx'), u16(1, 1, 1), [0]))
    const esds = box('esds', u32(0), [3, 25], u16(2), [0, 4, 17, 0x40, 0x15, 0, 0, 0], u32(192000, 128000), [5, 2], CONFIG, [6, 1, 2])
    const mp4a = box('mp4a', u32(0), u16(0, 1), u32(0, 0), u16(1, 16, 0, 0), u32(48000 * 65536), esds)
    return join(box('ftyp', text('isom'), u32(512), text('isomiso2avc1mp41')), box('moov', box('mvhd', u32(0, 0, 0, 1000, ms(Math.max(vs, as)), 0x10000), u16(0x100, 0), u32(0, 0), MATRIX, u32(0, 0, 0, 0, 0, 0, 3)),
      track(1, vs, FPS, v.shots.length, 'vide', 'Video', box('vmhd', u32(1), u16(0, 0, 0, 0)), table(v.shots, pictures, FPS, vo, 1, avc, box('stss', u32(0, 1, 1))), SIDE, v.shape.height, 0),
      track(2, as, 48000, sound.length * 1024, 'soun', 'Son', box('smhd', u32(0), u16(0, 0)), table(sound, sounds, perBlock, ao, 1024, mp4a, []), 0, 0, 0x100)))
  }
  const size = head(0).length + 8, data = weight(v.shots) + weight(sound), order: Uint8Array[] = []
  for (let i = 0; i < Math.max(pictures.length, sounds.length); i++) order.push(...pictures[i] || [], ...sounds[i] || [])
  return join(head(size), u32(data + 8), text('mdat'), ...order)
}
