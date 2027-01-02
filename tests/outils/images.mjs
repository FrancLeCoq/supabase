// Remplace les bibliotheques d'images et de lecture du son (jpeg-js, resvg, mpg123), inutiles aux tests.
export default {}
export const decode = () => ({}), encode = () => ({}), Resvg = class { constructor(svg) { this.svg = svg } render() { globalThis.dessins?.push(this.svg); const width = 1088; return { width, pixels: globalThis.dessins ? new Uint8Array(width * width * 4).fill(90).map((v, i) => i % 4 === 3 ? 255 : i % 7 ? v : i % 251) : undefined, asPng: () => new Uint8Array(9) } } }, initWasm = async () => {}
// Deux secondes de son.
export class MPEGDecoder { ready = Promise.resolve(); decode() { if (globalThis.illisible) throw new Error('son illisible'); return { channelData: [Float32Array.from({ length: 48000 }, (_, i) => Math.sin(i / 9) * 0.4)] } } free() {} }
