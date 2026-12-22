// ================================================================
//  _shared/fit.ts — met une photo JPEG aux proportions d'Instagram (de 4:5 a
//  1,91:1). Trop large ou trop haute, elle est posee entiere sur un fond flou
//  tire de ses propres couleurs : rien n'est coupe.
// ================================================================
import { Buffer } from 'node:buffer'
import jpeg from 'npm:jpeg-js@0.4.4'

const MIN = 0.81, MAX = 1.9   // un peu a l'interieur des limites
// Taille lue dans l'en-tete, sans decoder l'image.
function jpegSize(b: Uint8Array): { w: number; h: number } | null {
  for (let i = 2; i + 9 < b.length && b[i] === 0xff;) {
    const m = b[i + 1]
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: b[i + 5] << 8 | b[i + 6], w: b[i + 7] << 8 | b[i + 8] }
    i += 2 + (b[i + 2] << 8 | b[i + 3])
  }
  return null
}
export function fitInstagram(bytes: Uint8Array): Uint8Array {
  const s = jpegSize(bytes)
  if (!s || !s.w || !s.h || (s.w / s.h >= MIN && s.w / s.h <= MAX)) return bytes
  const { data: src } = jpeg.decode(bytes, { useTArray: true, maxMemoryUsageInMB: 200 })
  const { w, h } = s, W = Math.max(w, Math.ceil(h * MIN)), H = Math.max(h, Math.ceil(w / MAX))
  // Fond : grille 12 x 12 de couleurs moyennes, agrandie en douceur et assombrie.
  const N = 12, grid = new Float32Array(N * N * 3)
  for (let gy = 0; gy < N; gy++) for (let gx = 0; gx < N; gx++) for (let k = 0; k < 64; k++) {
    const x = Math.floor((gx + (k % 8 + 0.5) / 8) * w / N), y = Math.floor((gy + ((k >> 3) + 0.5) / 8) * h / N)
    for (let c = 0; c < 3; c++) grid[(gy * N + gx) * 3 + c] += src[(y * w + x) * 4 + c] / 64 * 0.7
  }
  const out = Buffer.alloc(W * H * 4, 255), left = (W - w) >> 1, top = (H - h) >> 1
  for (let y = 0; y < H; y++) {
    const inside = y >= top && y < top + h
    if (inside) out.set(src.subarray((y - top) * w * 4, (y - top + 1) * w * 4), (y * W + left) * 4)
    const fy = Math.min(N - 1.001, Math.max(0, (y + 0.5) * N / H - 0.5)), y0 = Math.floor(fy), v = fy - y0
    for (let x = 0; x < W; x++) {
      if (inside && x === left) { x += w - 1; continue }
      const fx = Math.min(N - 1.001, Math.max(0, (x + 0.5) * N / W - 0.5)), x0 = Math.floor(fx), u = fx - x0
      const a = (y0 * N + x0) * 3, b = a + N * 3, o = (y * W + x) * 4
      for (let c = 0; c < 3; c++) out[o + c] = (grid[a + c] * (1 - u) + grid[a + 3 + c] * u) * (1 - v) + (grid[b + c] * (1 - u) + grid[b + 3 + c] * u) * v
    }
  }
  return jpeg.encode({ data: out, width: W, height: H }, 88).data
}
