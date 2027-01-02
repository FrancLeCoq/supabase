// Fiches des jeux et captures d'ecran, reprises du site (clone a cote de celui-ci) : node outils/donnees.mjs
import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const ici = (x) => fileURLToPath(new URL(x, import.meta.url)), site = process.argv[2] || ici('../../../franclecoq.github.io'), www = ici('../app/src/main/assets/www')
const JEUX = new Function(readFileSync(site + '/js/jeux.js', 'utf8') + '\nreturn JEUX')()
const jeux = JEUX.map(({ slug, url, paysage, fr, en }) => ({ slug, url, ...(paysage ? { paysage: true } : {}), fr, en }))
for (const j of jeux) for (const d of ['', 'en/']) {
  const de = ['-1', '-carte', ''].map((s) => `${site}/img/jeux/${d}${j.slug}${s}.webp`).find(existsSync)
  execFileSync('convert', [de, '-resize', '900x900>', '-quality', '80', `${www}/i/vues/${d}${j.slug}.webp`])
}
writeFileSync(www + '/donnees.js', '// Genere par outils/donnees.mjs depuis js/jeux.js du site.\nconst JEUX = ' + JSON.stringify(jeux) + '\n')
console.log(jeux.length, 'jeux')
