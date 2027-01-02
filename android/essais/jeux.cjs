// Les 17 jeux, sans aucun reseau : rien ne manque, aucune erreur, et le jeu s'affiche. node essais/jeux.cjs [dossier des photos]
const { ouvrir, ORIGINE, ASSETS } = require('./outils.cjs'), fs = require('fs'), path = require('path')
const JEUX = new Function(fs.readFileSync(ASSETS + '/www/donnees.js', 'utf8') + ';return JEUX')(), photos = process.argv[2], seuls = process.argv[3]?.split(',')
;(async () => {
  const file = JEUX.filter((j) => !seuls || seuls.includes(j.slug)); let mauvais = 0
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let j; (j = file.shift());) {
      const o = await ouvrir({ l: j.paysage ? 860 : 400, h: j.paysage ? 390 : 840, coque: {}, memoire: { site_lang: 'fr', flc_lang: 'fr', lcfLang: 'fr', hormuz_lang: 'fr', cm_lang: 'fr', flcr_lang: 'fr', cs_lang: 'fr', flccb_lang: 'fr', flcmm_lang: 'fr', francis_lang: 'fr', francCoqLang: 'fr' } })
      try { await o.p.goto(ORIGINE + '/jeux/' + j.url, { waitUntil: 'load', timeout: 30000 }); await o.p.waitForTimeout(4000); if (photos) await o.p.screenshot({ path: path.join(photos, 'j-' + j.slug + '.png') }) } catch (e) { o.erreurs.push(String(e).slice(0, 120)) }
      const polices = await o.p.evaluate(() => [...document.fonts].filter((f) => f.status === 'error').map((f) => f.family)).catch(() => [])
      const ko = o.erreurs.length || o.manquants.length || polices.length; if (ko) mauvais++
      console.log(ko ? 'KO ' : 'ok ', j.slug, [...new Set(o.erreurs)].slice(0, 3).join(' | '), [...new Set(o.manquants)].slice(0, 5).join(' '), polices.join(' '), 'dehors:', [...new Set(o.dehors)].slice(0, 4).join(' ') || 'rien')
      await o.nav.close()
    }
  })); process.exitCode = mauvais ? 1 : 0
})()
