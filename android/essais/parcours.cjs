// Le parcours d'un joueur dans l'appli : lancer un jeu, le wallet, la langue, la reprise des parties, le mode sans reseau.
const { ouvrir, ORIGINE } = require('./outils.cjs'), assert = require('assert'); let n = 0
const essai = async (nom, o, f) => { const s = await ouvrir(o); try { await s.p.goto(ORIGINE + '/www/index.html'); await s.p.waitForTimeout(500); await f(s.p, s); assert.deepEqual(s.erreurs, []); n++; console.log('ok', nom) } catch (e) { process.exitCode = 1; console.log('KO', nom, e.message.slice(0, 500)) } await s.nav.close() }
const ls = (p, k) => p.evaluate((k) => localStorage.getItem(k), k), dit = (p, a) => p.evaluate((a) => window.__coque.filter((m) => m.a === a), a)
const SOL = 'AacckLUizxHFpSGdcN9ppEfv2UCbdqZspEhHeR8Gpump'
const faux = (s, rep, vus) => s.ctx.route('**/functions/v1/site-wallet', (r) => { vus?.push(r.request().postData()); return rep ? r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, body: JSON.stringify(rep) }) : r.abort() })
;(async () => {
  await essai('lancer un jeu', { coque: {} }, async (p) => {
    await p.click('#nav [data-va=jeux]'); assert.equal(await p.locator('#grille button').count(), 17); await p.click('[data-jeu=fight]'); await p.click('[data-jouer=fight]')
    assert.deepEqual((await dit(p, 'jouer')).map(({ jeu, paysage }) => [jeu, paysage]), [['ChickenFight/', true]]); assert.equal(await ls(p, 'flc_lang'), 'fr')
    await p.click('#nav [data-va=accueil]'); assert.match(await p.textContent('#reprendre'), /Chicken Fight/); assert.equal(await p.evaluate(() => __retour()), false)
  })
  await essai('wallet Solana en une touche', { coque: { solana: { adresse: SOL } } }, async (p, s) => {
    const vus = []; await faux(s, { ok: true, chain: 'solana', hasFranc: true, balance: 12345.6 }, vus); await p.click('#nav [data-va=franc]'); await p.click('#solana'); await p.waitForSelector('.solde')
    assert.match(await p.textContent('.solde'), /12.345,6 \$FRANC/); assert.deepEqual(vus, [JSON.stringify({ address: SOL })]); for (const k of ['flc_holder', 'flccb_holder', 'flcmm_holder', 'flcr_holder']) assert.equal(await ls(p, k), 'true')
    await p.click('#nav [data-va=jeux]'); await p.click('[data-jeu=sudoku]'); assert.match(await p.textContent('#fiche'), /Débloqué par ton \$FRANC/); await p.evaluate(() => __retour())
    await p.click('#nav [data-va=franc]'); await p.click('#partir'); assert.equal(await ls(p, 'flc_holder'), null); assert.equal(await ls(p, 'site_wallet'), null)
  })
  await essai('wallet absent, adresse fausse, reseau coupe', { coque: { solana: { erreur: 'aucun' } } }, async (p, s) => {
    await p.click('#nav [data-va=franc]'); await p.click('#solana'); await p.waitForTimeout(150); assert.match(await p.textContent('#dit'), /Aucun wallet Solana/)
    await p.fill('#adresse', 'bonjour'); await p.click('#coller button'); assert.match(await p.textContent('#dit'), /ni une adresse Solana/)
    await p.fill('#adresse', SOL); await p.click('#coller button'); await p.waitForTimeout(300); assert.match(await p.textContent('#dit'), /Pas de réponse/); assert.equal(await ls(p, 'flc_holder'), null)
  })
  await essai('le solde n’est relu qu’une fois par heure', { coque: {}, memoire: { site_wallet: JSON.stringify({ adresse: SOL, chaine: 'solana', holder: true, solde: 5, le: Date.now() - 1000 }) } }, async (p, s) => { assert.ok(!s.dehors.some((x) => /site-wallet/.test(x))) })
  await essai('les parties reviennent sur un telephone neuf', { coque: { reprise: { appli_t: '5', appli_serie: '{"n":3,"le":"2020-01-01"}', site_lang: 'en', sudoku_test: 'grille é' } } }, async (p) => { assert.equal(await ls(p, 'sudoku_test'), 'grille é'); assert.match(await p.textContent('#nav'), /Home/) })
  await essai('une vieille copie n’ecrase pas la memoire', { memoire: { appli_t: '9', x: 'neuf', appli_serie: '{"n":1}' }, coque: { reprise: { appli_t: '5', x: 'vieux' } } }, async (p) => { assert.equal(await ls(p, 'x'), 'neuf') })
  await essai('actu : rien du groupe 18+, pas de code dans une news', { coque: {} }, async (p, s) => {
    const le = new Date().toISOString(), item = (id, rubrique, fr) => ({ id, rubrique, le, fr, en: fr, lien: 'https://t.me/LeCoqFrancis/1/' + id })
    await s.ctx.route('**/functions/v1/site-feed', (r) => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ items: [item(1, 'world', '🚨 Un titre\n\nDu <b>gras</b> <img src=x onerror="window.pirate=1"><script>window.pirate=1</script><a href="javascript:alert(1)">ici</a>'), item(2, 'hot', '🚨 INTERDIT\n\nx'), item(3, 'golden', 'INTERDIT')], podcasts: [] }) }))
    await p.click('#nav [data-va=actu]'); await p.waitForSelector('article'); const t = await p.innerHTML('#fil'); assert.equal(await p.locator('article').count(), 1); assert.ok(!/INTERDIT|onerror|javascript:|<script/.test(t)); assert.match(t, /<b>gras<\/b>/); assert.equal(await p.evaluate(() => window.pirate), undefined); assert.ok(!/INTERDIT/.test(await ls(p, 'appli_fil')))
  })
  await essai('sans reseau : le dire simplement', { coque: {} }, async (p) => { await p.click('#nav [data-va=actu]'); await p.waitForTimeout(300); assert.match(await p.textContent('#etat-actu'), /Pas de réseau/) })
  await essai('langue', { coque: { version: { nom: '0.1' } } }, async (p) => { await p.click('#reglages'); await p.click('[data-l=en]'); assert.equal(await ls(p, 'hormuz_lang'), 'en'); await p.waitForTimeout(100); assert.match(await p.textContent('#options'), /Settings[\s\S]*Version 0\.1/); assert.equal(await p.evaluate(() => __retour()), true); assert.match(await p.textContent('.scene'), /The 17 games/) })
  await essai('rien ne deborde a 320 px', { l: 320, h: 568, coque: {} }, async (p) => { for (const x of ['jeux', 'franc', 'actu', 'accueil']) { await p.click(`#nav [data-va=${x}]`); assert.ok(await p.evaluate((x) => document.getElementById(x).scrollWidth <= 320, x), x) } })
  await essai('le son d’un jeu se tait hors de l’appli', { coque: {} }, async (p) => {
    await p.goto(ORIGINE + '/jeux/EggClicker/'); await p.waitForTimeout(800)
    const r = await p.evaluate(async () => {
      const a = new Audio('/jeux/EggClicker/assets/rain.mp3'), b = new Audio('/jeux/EggClicker/assets/ferme.mp3'), c = new AudioContext(); await a.play(); await b.play(); b.pause(); await c.resume()
      const voir = (h) => { Object.defineProperty(document, 'hidden', { configurable: true, value: h }); document.dispatchEvent(new Event('visibilitychange')) }, etat = () => [a.paused, b.paused, c.state]
      voir(true); await new Promise((r) => setTimeout(r, 200)); const cache = etat(); voir(false); await new Promise((r) => setTimeout(r, 300)); return [cache, etat()]
    })
    assert.deepEqual(r, [[true, true, 'suspended'], [false, true, 'running']])
  })
  await essai('« connecter le wallet » reste dans l’appli', { coque: {}, l: 400, h: 840 }, async (p) => {
    await p.goto(ORIGINE + '/jeux/Hormuz/'); await p.waitForTimeout(2500); await p.getByText('Débloque 10 vies').click(); await p.waitForTimeout(500)
    const l = await dit(p, 'lien'); assert.ok(l.some((x) => /t\.me\/FrancisLeCoqBot\/wallet/.test(x.url)), JSON.stringify(l))
  })
  console.log(n + ' essais bons')
})()
