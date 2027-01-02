// Fait tourner les pages de l'appli dans Chromium, a la meme adresse et avec les memes remplacements que JeuxLocaux.kt.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path')
const ASSETS = path.join(__dirname, '../app/src/main/assets'), ORIGINE = 'https://appassets.androidplatform.net'
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', mp3: 'audio/mpeg', mp4: 'video/mp4', woff2: 'font/woff2', glb: 'model/gltf-binary', gif: 'image/gif', ico: 'image/x-icon', wasm: 'application/wasm' }
const servir = (route, voie) => {
  let f = path.join(ASSETS, decodeURIComponent(voie)); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html')
  if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: '' })
  return route.fulfill({ body: fs.readFileSync(f), contentType: TYPES[f.split('.').pop()] || 'application/octet-stream', headers: { 'Access-Control-Allow-Origin': '*' } })
}
async function ouvrir({ l = 412, h = 915, reseau = false, heure, langue = 'fr-FR', memoire = {}, echelle = 1, coque = null } = {}) {
  const nav = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
  const ctx = await nav.newContext({ viewport: { width: l, height: h }, deviceScaleFactor: echelle, hasTouch: true, isMobile: true, locale: langue, timezoneId: 'Europe/Paris', userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36' })
  const dehors = [], manquants = []
  await ctx.route('**/*', async (route) => {
    const u = new URL(route.request().url())
    if (u.origin === ORIGINE) { const v = path.join(ASSETS, decodeURIComponent(u.pathname)); if (!fs.existsSync(v)) !u.pathname.endsWith('/sw.js') && manquants.push(u.pathname); return servir(route, u.pathname) }
    if (u.href.startsWith('https://telegram.org/js/telegram-web-app.js')) return servir(route, '/www/telegram.js')
    if (u.host === 'fonts.googleapis.com') return servir(route, '/www/polices/polices.css')
    dehors.push(route.request().method() + ' ' + u.origin + u.pathname)
    if (!reseau || (route.request().method() !== 'GET' && !(reseau === 'wallet' && u.pathname.endsWith('/site-wallet')))) return route.abort()
    return route.continue()
  })
  await ctx.addInitScript(({ memoire, heure, coque }) => {
    if (!sessionStorage.getItem('__mis')) { sessionStorage.setItem('__mis', 1); for (const [k, v] of Object.entries(memoire)) localStorage.setItem(k, v) }
    if (heure != null) { const D = Date, d = new D(); d.setHours(heure, 12); const ecart = d - D.now(); window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + ecart) } static now() { return D.now() + ecart } } }
    window.__coque = []
    if (coque) window.Coque = { postMessage(x) { const m = JSON.parse(x); window.__coque.push(m); if (m.id) setTimeout(() => window.Coque.onmessage?.({ data: JSON.stringify({ id: m.id, r: coque[m.a] ?? null }) }), 30) } }
  }, { memoire, heure, coque })
  const p = await ctx.newPage(), erreurs = []
  p.on('pageerror', (e) => erreurs.push(String(e.message).slice(0, 200))); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|404|net::/.test(m.text())) erreurs.push('console: ' + m.text().slice(0, 200)) })
  return { nav, ctx, p, dehors, manquants, erreurs }
}
module.exports = { ouvrir, ORIGINE, ASSETS }
