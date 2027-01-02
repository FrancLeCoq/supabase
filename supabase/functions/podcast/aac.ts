// ================================================================
//  podcast/aac.ts — son AAC-LC, 48 kHz, une voie, pour la video des reseaux (video.ts) : ils refusent le MP3.
//  Les encodeurs du commerce demandent trop de calcul pour Supabase (2 s par execution). Celui-ci va droit au but : des blocs longs,
//  une precision fixe par bande (debit variable, environ 110 kbit/s), un seul tableau de codes. Les reseaux recompressent de toute facon.
// ================================================================
const RATE = 48000, M = 1024, KEEP = 512   // KEEP : jusqu'a 12 kHz, tout ce que porte le son d'origine (24 kHz)
// Bandes de la norme (ISO 14496-3) a 48 kHz, jusqu'a KEEP ; codes : longueur (1 signe, base 36) et valeur (4 signes).
const BANDS = [0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 80, 88, 96, 108, 120, 132, 144, 160, 176, 196, 216, 240, 264, 292, 320, 352, 384, 416, 448, 480, 512]
const PAIRS = '40000500066000p7001p8004c8005i900bra00pca00qqa00rjb01k6b01kjc035nb01kcc035mc035qa00pa5000540001500086000k7001j7001u800428004v900b5900bp900c5a00pqa00qoa00pua00r1b01jq8004u6000n50007500096000o7001l7001s8003y8004j80054900bd900bw900cha00q9a00pia00qma00qy8004d7001o6000l6000m6000q7001n7001w800418004l8005a900ba900by900c9a00pta00pda00pxa00r9800448004a7001i7001k7001m7001t8003w8004b8004w8005f900bi900bv900cca00pra00pba00q1a00r3800438005b7001q7001r7001v7001x8004e8004n80055900b8900bm900ca900cja00pya00pza00qja00r88004f900bk8003z8003x80040800488004m800528005g900bj900bz900cfa00pla00qna00qca00qxa00rr8004o900c68004r8004k8004q8004y8005e8005h900bc900bo900c8a00p8a00pwa00qsa00qua00rha00rs8004ta00q7900b68005980058900b2900bb900be900bn900c1a00p9a00pka00qfa00r7a00r5a00rfb01jx80050a00ri900bt900bf900bg900bl900bu900bx900c3a00p7a00qaa00qga00r2a00rla00rkb01jmb01k580053b01k3900cb900bs900bq900c0900c2900c7a00pna00pma00qia00qda00rab01jra00rob01jsb01ka80056b01k8a00ps900cd900c4a00p6900cka00pea00q2a00q8a00qka00rbb01job01jwb01jvb01jpb01kg8005db01kra00qwa00pva00pha00ppa00q4a00q6a00qta00rca00rma00rqb01k4b01k7b01k0b01k9b01kn900b4b01kia00pf900ce900cga00pga00pja00q5a00qra00qpa00r6b01jub01jtb01jzb01kbb01kkb01kq900b9b01koa00qla00poa00q3a00q0a00qba00qha00r4a00rna00rpb01k2b01jyb01kdb01khb01kpb01ks900b7c035pa00rga00qea00qva00r0a00qza00rda00reb01jnb01k1b01keb01kfb01klb01kmc035oc035r900bh900ci800518004h800468004780045800498004g8004i8004s8004p8004x8004z800578005c900b350004'
const STEPS = 'i5m94i5m92i5m93i5m91jb8j9jb8j5jb8j1jb8jajb8j2jb8j3jb8j4jb8jgjb8jhjb8jjjb8jijb8jbjb8jcjb8jfjb8jdi5m90jb8jei5m8zh2t4fh2t4gg1ek5h2t4eg1ek2g1ek3g1ek4g1ek1f0p9yf0p9ze0cmxe0cmte0cmve0cmre0cmue0cmqd06bbd06b9c035lc035jc035ib01kpc035gb01koa00s9a00s7a00s5900e0900dz8006y8006w8006u7003d6001m6001k5000q4000b30004100004000a4000c5000r6001l6001n7003c7003e8006v8006x900dy900e1a00s4a00s6a00s8b01klb01kkb01kmb01knc035hc035kd06b8d06bad06bce0cmwe0cmsg1ek0f0p9wg1ek6f0p9xi5m8yjb8ihjb8iijb8ijjb8ikjb8iljb8imjb8igjb8iajb8ibjb8icjb8idjb8iejb8j6jb8injb8ivjb8iwjb8ixjb8iyjb8izjb8iujb8iojb8ipjb8iqjb8irjb8isjb8itjb8ifjb8j0jb8j8jb8j7'
const codes = (s: string) => { const size = new Uint8Array(s.length / 5), code = new Uint32Array(s.length / 5); for (let i = 0; i < size.length; i++) { size[i] = parseInt(s[i * 5], 36); code[i] = parseInt(s.slice(i * 5 + 1, i * 5 + 5), 36) } return { size, code } }

// Ecrit des bits. Partage avec video.ts.
export class Bits {
  bytes = new Uint8Array(1 << 16); at = 0; private hold = 0; private left = 8
  put(value: number, size: number): void {
    if (this.at + 8 > this.bytes.length) { const b = new Uint8Array(this.bytes.length * 2); b.set(this.bytes); this.bytes = b }
    while (size > 0) {
      const n = Math.min(size, this.left); size -= n; this.left -= n
      this.hold |= ((value >>> size) & ((1 << n) - 1)) << this.left
      if (!this.left) { this.bytes[this.at++] = this.hold; this.hold = 0; this.left = 8 }
    }
  }
  align(fill = 0): void { if (this.left < 8) this.put(fill ? (1 << this.left) - 1 : 0, this.left) }
  get aligned() { return this.left === 8 }
  raw(b: Uint8Array): void { while (this.at + b.length + 8 > this.bytes.length) { const n = new Uint8Array(this.bytes.length * 2); n.set(this.bytes); this.bytes = n } this.bytes.set(b, this.at); this.at += b.length }
  done(): Uint8Array { return this.bytes.slice(0, this.at) }
  reset(): void { this.at = 0; this.hold = 0; this.left = 8 }
}

// Transformee (MDCT) de 2048 valeurs deja fenetrees, par une transformee de Fourier de 512 points.
const H = M / 2, turn = (n: number) => { const c = new Float64Array(n), s = new Float64Array(n); return { c, s } }
const twist = turn(H), after = turn(H), spin = turn(H / 2), swap = new Uint16Array(H)
for (let n = 0; n < H; n++) { const a = Math.PI * (4 * n + 1) / (4 * M); twist.c[n] = Math.cos(a); twist.s[n] = -Math.sin(a); after.c[n] = Math.cos(Math.PI * n / M); after.s[n] = -Math.sin(Math.PI * n / M) }
for (let n = 0; n < H / 2; n++) { const a = 2 * Math.PI * n / H; spin.c[n] = Math.cos(a); spin.s[n] = -Math.sin(a) }
for (let i = 0, bits = Math.log2(H); i < H; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= (i >> b & 1) << (bits - 1 - b); swap[i] = r }
const re = new Float64Array(H), im = new Float64Array(H), fold = new Float64Array(M)
export function mdct(z: Float64Array, out: Float64Array): void {
  for (let n = 0; n < H; n++) { fold[n] = -z[3 * H - 1 - n] - z[3 * H + n]; fold[H + n] = z[n] - z[M - 1 - n] }
  for (let n = 0; n < H; n++) { const a = fold[2 * n], b = fold[M - 1 - 2 * n], i = swap[n]; re[i] = a * twist.c[n] - b * twist.s[n]; im[i] = a * twist.s[n] + b * twist.c[n] }
  for (let size = 2; size <= H; size *= 2) {
    const half = size / 2, jump = H / size
    for (let from = 0; from < H; from += size) for (let k = 0, t = 0; k < half; k++, t += jump) {
      const a = from + k, b = a + half, c = spin.c[t], s = spin.s[t], x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y
    }
  }
  for (let k = 0; k < H; k++) { out[2 * k] = 2 * (re[k] * after.c[k] - im[k] * after.s[k]); out[M - 1 - 2 * k] = -2 * (re[k] * after.s[k] + im[k] * after.c[k]) }
}

// sound : 24 kHz, entre -1 et 1. Rend les blocs AAC (1024 valeurs a 48 kHz chacun) et, pour l'image, la force de chaque bande a chaque bloc.
export const CONFIG = new Uint8Array([0x11, 0x88])   // AAC-LC, 48 kHz, une voie
export const BLOCK = M / RATE, COUNT = BANDS.length - 1
export function toAac(sound: Float32Array): { frames: Uint8Array[]; power: Float32Array } {
  const pair = codes(PAIRS), step = codes(STEPS), total = Math.ceil((sound.length * 2 + M) / M), frames: Uint8Array[] = [], power = new Float32Array(total * COUNT)
  const win = new Float64Array(2 * M), z = new Float64Array(2 * M), x = new Float64Array(M), q = new Int32Array(KEEP), gain = new Int32Array(COUNT), bits = new Bits()
  const lift = Float64Array.from({ length: KEEP }, (_, k) => 1 / Math.cos(Math.PI * (k + 0.5) / (4 * KEEP)) ** 2)   // la moyenne de deux voisines etouffe les aigus : on les rend
  for (let n = 0; n < 2 * M; n++) win[n] = Math.sin(Math.PI * (n + 0.5) / (2 * M)) * 32767
  for (let f = 0; f < total; f++) {
    // De 24 a 48 kHz : une valeur sur deux est la moyenne de ses voisines ; les bandes au-dessus de 12 kHz ne sont pas ecrites.
    const start = (f - 1) * H
    for (let n = 0; n < M; n++) { const i = start + n, a = i >= 0 && i < sound.length ? sound[i] : 0, b = i + 1 >= 0 && i + 1 < sound.length ? sound[i + 1] : 0; z[2 * n] = a * win[2 * n]; z[2 * n + 1] = (a + b) / 2 * win[2 * n + 1] }
    mdct(z, x); for (let k = 0; k < KEEP; k++) x[k] *= lift[k]
    let last = -1, top = 0
    for (let b = 0; b < COUNT; b++) { let s = 0; for (let k = BANDS[b]; k < BANDS[b + 1]; k++) s += x[k] * x[k]; const r = Math.sqrt(s / (BANDS[b + 1] - BANDS[b])); power[f * COUNT + b] = r; if (r > top) top = r }
    for (let b = 0; b < COUNT; b++) {
      const r = power[f * COUNT + b]; gain[b] = -1
      if (r < 60 || r < top * 0.0002) continue   // inaudible
      const fine = b < 24 ? 9 : b < 30 ? 6 : 4.5
      let g = Math.round(100 + 16 / 3 * Math.log2(Math.sqrt(r * Math.sqrt(r)) / fine))
      if (last >= 0) g = Math.max(gain[last] - 60, Math.min(gain[last] + 60, g))
      const scale = 2 ** (-3 / 16 * (g - 100))
      let some = 0
      for (let k = BANDS[b]; k < BANDS[b + 1]; k++) { const a = Math.abs(x[k]), v = Math.min(8191, Math.sqrt(a * Math.sqrt(a)) * scale + 0.4054 | 0); q[k] = x[k] < 0 ? -v : v; some |= v }
      if (some) { gain[b] = g; last = b }
    }
    bits.reset(); bits.put(0, 7)   // une voie, numero 0
    const first = last < 0 ? 100 : gain[gain.findIndex((g) => g >= 0)]
    bits.put(first, 8); bits.put(0, 4); bits.put(last + 1, 6); bits.put(0, 1)   // bloc long, fenetre sinus, nombre de bandes, pas de prediction
    for (let b = 0; b <= last;) { const on = gain[b] >= 0; let n = 1; while (b + n <= last && gain[b + n] >= 0 === on) n++; bits.put(on ? 11 : 0, 4); let k = n; while (k >= 31) { bits.put(31, 5); k -= 31 } bits.put(k, 5); b += n }
    for (let b = 0, was = first; b <= last; b++) if (gain[b] >= 0) { const d = gain[b] - was + 60; bits.put(step.code[d], step.size[d]); was = gain[b] }
    bits.put(0, 3)   // ni impulsions, ni TNS, ni reglage de gain
    for (let b = 0; b <= last; b++) if (gain[b] >= 0) for (let k = BANDS[b]; k < BANDS[b + 1]; k += 2) {
      const u = Math.abs(q[k]), v = Math.abs(q[k + 1]), i = Math.min(u, 16) * 17 + Math.min(v, 16)
      bits.put(pair.code[i], pair.size[i])
      if (u) bits.put(q[k] < 0 ? 1 : 0, 1); if (v) bits.put(q[k + 1] < 0 ? 1 : 0, 1)
      for (const w of [u, v]) if (w > 15) { const n = 31 - Math.clz32(w); bits.put((1 << n - 4) - 1, n - 4); bits.put(0, 1); bits.put(w - (1 << n), n) }
    }
    bits.put(7, 3); bits.align(); frames.push(bits.done())
  }
  return { frames, power }
}
