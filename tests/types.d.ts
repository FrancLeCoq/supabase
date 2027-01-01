// Ce que Deno fournit et que TypeScript seul ne connait pas.
declare const Deno: any
declare const EdgeRuntime: any
declare module 'jsr:*' { export const createClient: any; const d: any; export default d }
declare module 'npm:*' { export const decode: any; export const encode: any; export const createMp3Encoder: any; const d: any; export default d }
declare module 'https:*' { export const createClient: any; export const Resvg: any; export const initWasm: any; const d: any; export default d }
declare module 'node:*' { export const Buffer: any }
