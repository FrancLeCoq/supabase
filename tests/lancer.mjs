// ================================================================
//  Tests du bot, lances avant chaque mise en ligne (.github/workflows/deploy-functions.yml).
//  Le vrai code est assemble dans .build/, puis execute avec un faux Telegram, une fausse base
//  et une fausse IA : aucun appel reel, aucun quota consomme.
//    npm ci && npm test            tout
//    node lancer.mjs fun media     seulement ces fichiers
// ================================================================
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const here = fileURLToPath(new URL('.', import.meta.url)), F = fileURLToPath(new URL('../supabase/functions/', import.meta.url)), out = here + '.build/'
const only = process.argv.slice(2), start = Date.now(), seconds = (since) => ((Date.now() - since) / 1000).toFixed(1) + ' s'

// -- Assemblage : chaque fonction, plus les modules testes a part.
const functions = readdirSync(F).filter((d) => d !== '_shared' && existsSync(F + d + '/index.ts'))
const parts = { ai: '_shared/ai', podbot: 'bot-handler/podcast', 'pod-script': 'podcast/script', 'pod-sound': 'podcast/sound', 'pod-aac': 'podcast/aac', 'pod-video': 'podcast/video', titled: '_shared/photo-title', tag: 'photo-title/tag', place: 'photo-title/place', look: 'photo-title/look', press: '_shared/press', trendslib: '_shared/trends', social: '_shared/social', gif: '_shared/gif', 'buffer-lib': '_shared/buffer',
  post: 'bot-handler/post', prog: 'bot-handler/prog', setups: 'bot-handler/setups', menus: 'bot-handler/menus', 'rules-fr': 'bot-handler/rules-fr', xp: 'bot-handler/xp', standings: 'racing/standings-image', calendar: 'racing/calendar', teams: 'racing/teams', flags: 'racing/flags' }
const images = { name: 'images', setup: (b) => { b.onResolve({ filter: /^npm:wasm-media-encoders/ }, () => ({ path: here + 'node_modules/wasm-media-encoders/dist/es/index.mjs' })); b.onResolve({ filter: /^npm:(jpeg-js|mpg123)|esm\.sh\/.*resvg/ }, () => ({ path: here + 'outils/images.mjs' })) } }
const bundle = (entry) => build({ ...entry, outdir: out, outExtension: { '.js': '.mjs' }, bundle: true, format: 'esm', platform: 'node', external: ['jsr:*', 'npm:*', 'node:*', 'https:*'], plugins: [images], logLevel: 'error' })
rmSync(out, { recursive: true, force: true })
await Promise.all([
  bundle({ entryPoints: Object.fromEntries([...functions.map((d) => [d, F + d + '/index.ts']), ...Object.entries(parts).map(([name, path]) => [name, F + path + '.ts'])]) }),
  // Un seul module pour ce qui doit partager le meme etat.
  bundle({ stdin: { resolveDir: F, sourcefile: 'nm.ts', loader: 'ts', contents: ['bot-handler/post', 'bot-handler/prog', '_shared/news', '_shared/publish', '_shared/topics'].map((p, i) => `export * as ${['post', 'prog', 'news', 'pub', 'topics'][i]} from './${p}.ts'`).join('\n') }, entryNames: 'nm' }),
])
console.log(functions.length + ' fonctions assemblées en ' + seconds(start))

const run = (name, args) => new Promise((done) => {
  const at = Date.now(), p = spawn(process.execPath, args, { cwd: here }); let text = ''
  const stop = setTimeout(() => { text += '\nARRÊTÉ : plus de 100 s'; p.kill('SIGKILL') }, 100000)
  p.stdout.on('data', (d) => { text += d }); p.stderr.on('data', (d) => { text += d })
  p.on('close', (code) => {
    clearTimeout(stop)
    const good = code === 0 && !/^KO\b/m.test(text) && (!name.endsWith('.mjs') || /TOUT OK/.test(text))
    console.log((good ? '✅ ' : '❌ ') + name + ' (' + seconds(at) + ')')
    if (!good) console.log((text.split('\n').filter((l) => /^KO\b|rror|ARRÊTÉ|ECHECS/.test(l)).join('\n') || text).slice(0, 6000))
    done(good)
  })
})
const jobs = readdirSync(here).filter((f) => f.endsWith('.test.mjs') && (!only.length || only.includes(f.replace('.test.mjs', '')))).map((f) => () => run(f, ['--expose-gc', f]))
if (!only.length || only.includes('types')) jobs.unshift(() => run('types', ['node_modules/typescript/bin/tsc', '--noEmit', '--allowImportingTsExtensions', '--target', 'esnext', '--module', 'esnext', '--moduleResolution', 'bundler', '--strict', '--noImplicitAny', 'false', '--skipLibCheck', '--lib', 'esnext,dom,dom.iterable', 'types.d.ts', ...functions.map((d) => F + d + '/index.ts')]))
const results = [], next = async () => { while (jobs.length) results.push(await jobs.shift()()) }
await Promise.all(Array.from({ length: Math.max(2, availableParallelism()) }, next))
const failed = results.filter((r) => !r).length
console.log(failed ? '\n❌ ' + failed + ' sur ' + results.length + ' en échec : rien n\'est mis en ligne' : '\n✅ ' + results.length + ' sur ' + results.length + ' en ' + seconds(start))
process.exit(failed ? 1 : 0)
