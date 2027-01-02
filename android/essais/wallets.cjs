// Dans chaque jeu, « connecter le wallet » vise la page que Jeu.kt reconnait, et un wallet deja relie debloque le jeu.
const { ouvrir, ORIGINE, ASSETS } = require('./outils.cjs'), fs = require('fs'), photos = process.argv[2]
const JEUX = new Function(fs.readFileSync(ASSETS + '/www/donnees.js', 'utf8') + ';return JEUX')(), OUI = /franclecoq\.github\.io\/Wallet|t\.me\/FrancisLeCoqBot\/wallet/
const file = [...JEUX], M = Object.fromEntries(['flccb_lang', 'flc_lang', 'cm_lang', 'flcr_lang', 'cs_lang', 'francCoqLang', 'lcfLang', 'flcmm_lang', 'francis_lang', 'hormuz_lang'].map((k) => [k, 'fr']))
const H = { flc_holder: 'true', flccb_holder: 'true', flcmm_holder: 'true', flcr_holder: 'true', flc_balance: '1200', flc_reason: 'solana', flc_walletLinked: 'true' }
Promise.all([1, 2, 3, 4].map(async () => {
  for (let j; (j = file.shift());) {
    const t = { l: j.paysage ? 860 : 400, h: j.paysage ? 390 : 840, coque: {} }, a = await ouvrir({ ...t, memoire: M }); let vu = ''
    await a.p.goto(ORIGINE + '/jeux/' + j.url); await a.p.waitForTimeout(3000)
    for (const re of [/connect(er)? (le |mon |ton )?wallet/i, /mon wallet/i, /débloque(r)? 10 vies|tape pour débloquer/i, /wallet/i]) {
      const b = a.p.getByText(re).locator('visible=true').first(); if (!(await b.count().catch(() => 0))) continue
      await b.click({ timeout: 2000 }).catch(() => {}); await a.p.waitForTimeout(700)
      const c = await a.p.evaluate(() => window.__coque.map((m) => m.url || '')).catch(() => []); vu = [...c, ...a.dehors].find((x) => OUI.test(x)) || ''; if (vu) break
    }
    const b = await ouvrir({ ...t, memoire: { ...M, ...H } }); await b.p.goto(ORIGINE + '/jeux/' + j.url); await b.p.waitForTimeout(3000); if (photos) await b.p.screenshot({ path: `${photos}/w-${j.slug}.png` })
    const txt = (await b.p.evaluate(() => document.body.innerText)).replace(/\s+/g, ' '); console.log(vu ? 'ok' : 'KO', j.slug, '|', (txt.match(/non connecté|wallet connecté|holder[^.]{0,20}|illimité|10 vies/gi) || []).slice(0, 3).join(', '), b.erreurs.join('|')); await a.nav.close(); await b.nav.close()
  }
}))
