// Instagram en direct : Meta annonce parfois un refus alors que le post est en ligne. Le profil fait foi.
import { F, fin, ok, tg } from './outils/complet.mjs'

const REFUS = 'Nous restreignons certaines activités afin de protéger notre communauté. Si vous pensez que nous avons fait erreur, faites-le-nous savoir.'
let publish, feed, looks, sent, logs, late
const f0 = globalThis.fetch, J = (o, s = 200) => Response.json(o, { status: s }), ago = (s) => new Date(Date.now() - s * 1000).toISOString()
globalThis.fetch = async (u, o = {}) => {
  u = String(u); const m = o.method || 'GET', path = u.split('?')[0]
  if (path.startsWith('https://graph.facebook.com')) {
    if (path.endsWith('/media_publish')) { sent.push('publish'); return publish ? J(publish) : J({ error: { message: REFUS, code: 4 } }, 400) }
    if (path.endsWith('/media') && m === 'POST') { sent.push('media'); return J({ id: 'C' }) }
    if (path.endsWith('/media')) { looks++; return J({ data: looks > late ? feed : [] }) }
    if (path.endsWith('/C')) return J({ status_code: 'FINISHED' })
    return J({ permalink: 'https://insta/direct' })
  }
  if (u.includes('api.buffer.com')) sent.push('buffer')
  return f0(u, o)
}
const log = console.log
const post = async (text) => {
  looks = 0; sent = []; logs = []; tg.length = 0; const jobs = []; const W = globalThis.EdgeRuntime.waitUntil; globalThis.EdgeRuntime.waitUntil = (p) => jobs.push(p); console.log = (...a) => logs.push(a.join(' '))
  await F.buffer(new Request('http://x', { method: 'POST', headers: { 'x-cron-secret': 'cs' }, body: JSON.stringify({ text, fileId: 'PHOTO', to: 'instagram' }) })); await Promise.all(jobs); console.log = log; globalThis.EdgeRuntime.waitUntil = W
}
const alerts = () => tg.filter((t) => t[0] === 'sendMessage').map((t) => t[1].text), NEWS = '🚨 <b>Trump</b> prévient.\n\nLa suite &amp; la fin.'

late = 0; publish = { id: 'P' }; feed = []; await post(NEWS); ok('publie normalement : pas de relecture du profil', logs.includes('Instagram https://insta/direct') && !looks && !alerts().length, logs)
publish = null; feed = [{ caption: 'Autre actu', timestamp: ago(5), permalink: 'https://insta/autre' }, { caption: '🚨 Trump prévient.\n\nLa suite & la fin.', timestamp: ago(2), permalink: 'https://insta/bon' }]
await post(NEWS); ok('refus annonce, mais le post est en ligne : aucune alerte, le bon lien', logs.includes('Instagram https://insta/bon') && !alerts().length, logs, alerts())
ok('jamais publie deux fois', sent.join() === 'media,publish', sent)
late = 2; await post(NEWS); ok('le post tarde a apparaitre : on regarde encore', looks === 3 && !alerts().length, looks, alerts())
late = 0; feed = [{ caption: 'Autre actu', timestamp: ago(5), permalink: 'https://insta/autre' }]; await post(NEWS)
ok('vrai refus : une alerte qui le dit, sans repasser par Buffer', alerts().length === 1 && /faites-le-nous savoir \(vérifié : le post n'est pas en ligne\)\.\n\n/.test(alerts()[0]) && sent.join() === 'media,publish', alerts(), sent)
feed = [{ caption: '🚨 Trump prévient.\n\nLa suite & la fin.', timestamp: ago(7200), permalink: 'https://insta/vieux' }]; await post(NEWS); ok('le meme texte, mais publie il y a deux heures : ce n\'est pas lui', alerts().length === 1, alerts())
fin()
