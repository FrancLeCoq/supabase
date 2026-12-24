// ================================================================
//  gif.ts — allege un GIF en reduisant ses dimensions.
//  Telegram n'anime pas un GIF de plus de 10 Mo (mesure le 24/12/2026 :
//  9,55 Mo passe, 10,05 Mo non) et ramene les autres a 320 pixels.
//  Chaque image est reduite dans son propre cadre, avec ses couleurs, sa
//  transparence et sa duree : rien n'est recompose, donc c'est rapide.
//  Rend null si le GIF est illisible ou si le calcul depasse maxMs
//  (Supabase coupe une fonction apres 2 s de calcul).
// ================================================================
export const GIF_MAX = 9.7 * 1048576, GOAL = 7 * 1048576

// X anime un GIF de 15 Mo, 1280 x 1080 pixels et 350 images au plus.
export function fitsX(g: Uint8Array): boolean {
  if (g.length > 15 * 1000000 || (g[6] | g[7] << 8) > 1280 || (g[8] | g[9] << 8) > 1080) return false
  const skip = (i: number) => { while (i < g.length && g[i]) i += g[i] + 1; return i + 1 }
  const table = (flags: number) => flags & 128 ? 3 << (flags & 7) + 1 : 0
  let i = 13 + table(g[10]), n = 0
  while (i < g.length && (g[i] === 0x21 || g[i] === 0x2c)) i = g[i] === 0x21 ? skip(i + 2) : (n++, skip(i + 11 + table(g[i + 9])))
  return n > 0 && n <= 350
}

// limit : poids a ne pas depasser. Estime sur le debut du GIF ; s'il part trop lourd, on recommence plus petit.
export function shrinkGif(src: Uint8Array, scale = Math.sqrt(GOAL / src.length), maxMs = 1100, limit = GIF_MAX): Uint8Array | null {
  const start = Date.now(), W = src[6] | src[7] << 8, H = src[8] | src[9] << 8
  if (src.length < 14 || src[0] !== 71 || src[1] !== 73 || src[2] !== 70 || !W || !H) return null
  const w2 = Math.max(1, Math.round(W * scale)), h2 = Math.max(1, Math.round(H * scale))
  const mapX = Int32Array.from({ length: w2 }, (_, i) => Math.min(W - 1, Math.floor((i + 0.5) * W / w2)))
  const mapY = Int32Array.from({ length: h2 }, (_, i) => Math.min(H - 1, Math.floor((i + 0.5) * H / h2)))
  // Pixels gardes dont la source tombe dans [a, a+n[ ; un cadre trop petit pour en avoir un garde 1 pixel.
  const range = (map: Int32Array, a: number, n: number) => {
    let i = 0; while (i < map.length && map[i] < a) i++
    let j = i; while (j < map.length && map[j] < a + n) j++
    return j > i ? { at: i, n: j - i, from: map } : { at: Math.min(i, map.length - 1), n: 1, from: null }
  }
  let out = new Uint8Array(Math.max(4096, src.length >> 1)), o = 0, p = 0
  const room = (n: number) => { if (o + n > out.length) { const b = new Uint8Array(Math.max(out.length * 2, o + n)); b.set(out.subarray(0, o)); out = b } }
  const copy = (n: number) => { room(n); out.set(src.subarray(p, p + n), o); o += n; p += n }
  const u16 = (v: number) => { out[o++] = v & 255; out[o++] = v >> 8 }
  const table = (flags: number) => flags & 128 ? 3 << (flags & 7) + 1 : 0
  copy(6); room(4); u16(w2); u16(h2); p += 4
  copy(3 + table(src[10]))
  const prefix = new Uint16Array(4096), suffix = new Uint8Array(4096), len = new Uint16Array(4096)
  const seen = new Int32Array(1 << 20)          // cle prefixe+couleur -> passe * 4096 + code
  let checks = 0, pass = 0, px = new Uint8Array(W * H), data = new Uint8Array(65536), small = new Uint8Array(w2 * h2), frames = 0
  while (p < src.length) {
    const kind = src[p]
    if (kind === 0x3b) break
    if (kind === 0x21) {                        // duree, transparence, boucle : tels quels ; commentaires : retires
      let q = p + 2
      while (q < src.length && src[q]) q += src[q] + 1
      if (q >= src.length) break
      if (src[p + 1] === 0xf9 || src[p + 1] === 0xff) copy(q + 1 - p); else p = q + 1
      continue
    }
    if (kind !== 0x2c) break
    if (Date.now() - start > maxMs) return null
    if (frames && p > src.length * [0.06, 0.2, 0.5][checks]) {
      checks++
      const guess = o / p * src.length
      if (guess > limit * 0.95) return shrinkGif(src, scale * Math.min(0.85, Math.sqrt(GOAL / guess) * 0.92), maxMs - (Date.now() - start), limit)
    }
    const at = (i: number) => src[p + i] | src[p + i + 1] << 8
    const left = at(1), top = at(3), w = at(5), h = at(7), flags = src[p + 9], colors = table(flags), palette = p + 10
    p = palette + colors
    const min = src[p++], clear = 1 << min
    if (!w || !h || w * h > 40000000 || min < 1 || min > 8) return null
    let d = 0
    while (p < src.length && src[p]) {
      const n = src[p]
      if (d + n > data.length) { const b = new Uint8Array(data.length * 2); b.set(data); data = b }
      data.set(src.subarray(p + 1, p + 1 + n), d); d += n; p += n + 1
    }
    p++
    // -- Lecture LZW
    const total = w * h
    if (px.length < total) px = new Uint8Array(total)
    for (let i = 0; i < clear; i++) { suffix[i] = i; len[i] = 1 }
    let size = min + 1, next = clear + 2, prev = -1, acc = 0, bits = 0, i = 0, n = 0
    while (n < total) {
      while (bits < size && i < d) { acc |= data[i++] << bits; bits += 8 }
      if (bits < size) break
      const code = acc & (1 << size) - 1
      acc >>>= size; bits -= size
      if (code === clear) { size = min + 1; next = clear + 2; prev = -1; continue }
      if (code === clear + 1) break
      if (code > next || (code === next && prev < 0)) break
      const known = code < next, l = known ? len[code] : len[prev] + 1
      let c = known ? code : prev, k = n + l - (known ? 1 : 2)
      while (c >= clear) { px[k--] = suffix[c]; c = prefix[c] }
      px[k] = c
      if (!known) px[n + l - 1] = c
      if (prev >= 0 && next < 4096) {
        prefix[next] = prev; suffix[next] = c; len[next] = len[prev] + 1; next++
        if (next === 1 << size && size < 12) size++
      }
      prev = code; n += l
    }
    if (n < total) px.fill(0, n, total)
    // -- Reduction
    const X = range(mapX, left, w), Y = range(mapY, top, h), passes = [[0, 8], [4, 8], [2, 4], [1, 2]]
    let rows: Int32Array | null = null
    if (flags & 64) { rows = new Int32Array(h); let r = 0; for (const [a, s] of passes) for (let y = a; y < h; y += s) rows[y] = r++ }
    const m = X.n * Y.n
    for (let y = 0, t = 0; y < Y.n; y++) {
      const sy = Y.from ? mapY[Y.at + y] - top : 0, row = (rows ? rows[sy] : sy) * w - left
      for (let x = 0; x < X.n; x++) small[t++] = px[X.from ? row + mapX[X.at + x] : row + left]
    }
    // -- Ecriture : cadre, couleurs propres, puis LZW par blocs de 255
    const bpp = Math.max(2, min), clr = 1 << bpp
    room(12 + colors + m * 2 + 1024)
    out[o++] = 0x2c; u16(X.at); u16(Y.at); u16(X.n); u16(Y.n); out[o++] = flags & ~64
    out.set(src.subarray(palette, palette + colors), o); o += colors
    out[o++] = bpp
    let block = o++, fill = 0, wide = bpp + 1, free = clr + 2, cur = small[0]
    acc = 0; bits = 0; pass++
    const put = (code: number) => {
      acc |= code << bits; bits += wide
      while (bits >= 8) {
        out[o++] = acc & 255; acc >>>= 8; bits -= 8
        if (++fill === 255) { out[block] = 255; block = o++; fill = 0 }
      }
    }
    put(clr)
    for (let t = 1; t < m; t++) {
      const c = small[t], key = cur << 8 | c, hit = seen[key]
      if (hit >> 12 === pass) { cur = hit & 4095; continue }
      put(cur)
      if (free < 4096) {
        seen[key] = pass << 12 | free
        if (free++ === 1 << wide) wide++
      } else { put(clr); pass++; wide = bpp + 1; free = clr + 2 }
      cur = c
    }
    put(cur); put(clr + 1)
    if (bits > 0) { out[o++] = acc & 255; fill++; if (fill === 255) { out[block] = 255; block = o++; fill = 0 } }
    if (fill) { out[block] = fill; out[o++] = 0 } else out[block] = 0
    frames++
  }
  if (!frames || o >= limit) return null
  room(1); out[o++] = 0x3b
  return out.subarray(0, o)
}
