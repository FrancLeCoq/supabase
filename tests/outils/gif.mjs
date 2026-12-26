// Fabrique un GIF anime valide, sans compression : environ 1,13 octet par pixel et par image.
export function gif(width, height, frames) {
  const u16 = (n) => [n & 255, n >> 8], out = []
  out.push(Uint8Array.from([...Buffer.from('GIF89a'), ...u16(width), ...u16(height), 0xf7, 0, 0]))
  out.push(Uint8Array.from({ length: 768 }, (_, i) => (i * 37) & 255))
  out.push(Uint8Array.from([0x21, 0xff, 11, ...Buffer.from('NETSCAPE2.0'), 3, 1, 0, 0, 0]))
  for (let f = 0; f < frames; f++) {
    out.push(Uint8Array.from([0x21, 0xf9, 4, 0, 10, 0, 0, 0, 0x2c, 0, 0, 0, 0, ...u16(width), ...u16(height), 0, 8]))
    // Codes de 9 bits, remis a zero tous les 250 pixels : le dictionnaire LZW ne grandit jamais.
    const px = width * height, bytes = new Uint8Array(Math.ceil((px + Math.ceil(px / 250) + 1) * 9 / 8) + 1)
    let bit = 0
    const put = (code) => { const at = bit >> 3, v = code << (bit & 7); bytes[at] |= v & 255; bytes[at + 1] |= v >> 8; bit += 9 }
    for (let i = 0; i < px; i++) { if (i % 250 === 0) put(256); put((i * 7 + (i / width | 0) * 13 + f * 29) & 255) }
    put(257)
    const data = bytes.subarray(0, (bit + 7) >> 3)
    for (let i = 0; i < data.length; i += 255) { const part = data.subarray(i, i + 255); out.push(Uint8Array.of(part.length), part) }
    out.push(Uint8Array.of(0))
  }
  out.push(Uint8Array.of(0x3b))
  return new Uint8Array(Buffer.concat(out))
}
