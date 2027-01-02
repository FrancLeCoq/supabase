// ================================================================
//  Le Coq Francais, l'appli. Les jeux tournent sur la meme adresse interne que ces pages : ils partagent la memoire du telephone.
//  « Coque » est la passerelle vers Android. Elle ne sait faire que ce que Passerelle.kt accepte.
// ================================================================
const API = 'https://mubqtnqulpyehkgubhnh.supabase.co/functions/v1', SITE = 'https://franclecoq.github.io/', $ = (id) => document.getElementById(id)
const mem = { lire(k) { try { return localStorage.getItem(k) } catch { return null } }, ecrire(k, v) { try { localStorage.setItem(k, v) } catch { /* plein */ } }, oublier(k) { localStorage.removeItem(k) }, json(k) { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } } }
const LANGUES_JEUX = ['flccb_lang', 'flc_lang', 'cm_lang', 'flcr_lang', 'cs_lang', 'francCoqLang', 'lcfLang', 'flcmm_lang', 'francis_lang', 'hormuz_lang']
const attentes = {}; let n = 0
const coque = (a, d = {}) => window.Coque?.postMessage(JSON.stringify({ a, ...d }))
const demander = (a, d = {}) => new Promise((ok) => { if (!window.Coque) return ok(null); const id = ++n; attentes[id] = ok; coque(a, { ...d, id }) })
if (window.Coque) Coque.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { attentes[m.id]?.(m.r); delete attentes[m.id] } }

let langue = mem.lire('site_lang') || (/^fr/i.test(navigator.language) ? 'fr' : 'en')
const dit = (fr, en) => (langue === 'fr' ? fr : en)
const echap = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
function mot(x) { const m = $('mot'); m.textContent = x; m.classList.add('la'); clearTimeout(mot.t); mot.t = setTimeout(() => m.classList.remove('la'), 2800) }

/* ---------- Ecrans ---------- */
const ICONES = {
  accueil: '<path d="M4 11.5L12 4l8 7.5V20H4z"/><path d="M10 20v-5h4v5"/>',
  actu: '<path d="M4 5h13v14H6a2 2 0 01-2-2zM17 9h3v8a2 2 0 01-2 2"/><path d="M8 9h5M8 13h5"/>',
  podcasts: '<path d="M12 3a3 3 0 013 3v5a3 3 0 01-6 0V6a3 3 0 013-3zM6 11a6 6 0 0012 0M12 17v4M9 21h6"/>',
  jeux: '<path d="M7 8h10a5 5 0 014.8 6.4l-.5 1.8a2.4 2.4 0 01-4.1 1L15.4 15H8.6l-1.8 2.2a2.4 2.4 0 01-4.1-1l-.5-1.8A5 5 0 017 8z"/><path d="M8 10.500v3M6.500 12h3M16 11.200h.01M17.800 12.800h.01"/>',
  franc: '<circle cx="12" cy="12" r="8.500"/><path d="M10 17V7.500h5M10 12h4M8 14.500h4.500"/>',
}
const nomEcran = (x) => ({ accueil: dit('Accueil', 'Home'), actu: dit('Actu', 'News'), podcasts: 'Podcasts', jeux: dit('Jeux', 'Games'), franc: '$FRANC' })[x]
let ecran = 'accueil'
function aller(x) {
  ecran = x
  for (const e of document.querySelectorAll('.ecran')) e.classList.toggle('la', e.id === x)
  $('nav').innerHTML = Object.keys(ICONES).map((k) => `<button data-va="${k}"${k === x ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[k]}</svg>${nomEcran(k)}</button>`).join('')
  coque('barre', { claire: x !== 'accueil' })   // heure et batterie lisibles en haut de l'ecran
  ;({ accueil, actu, podcasts, jeux, franc })[x]()
}
// Geste « retour » d'Android : ferme la feuille, puis revient a l'accueil, puis laisse Android quitter l'appli.
window.__retour = () => { const d = document.querySelector('dialog[open]'); if (d) { d.close(); return true } if (ecran !== 'accueil') { aller('accueil'); return true } return false }
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-va],[data-jeu],[data-jouer],[data-lien],[data-fermer]'); if (!b) return
  if (b.matches('dialog .x,[data-fermer]')) return b.closest('dialog').close()
  if (b.dataset.va) { b.closest('dialog')?.close(); return aller(b.dataset.va) }
  if (b.dataset.jeu) return fiche(b.dataset.jeu)
  if (b.dataset.jouer) return jouer(b.dataset.jouer)
  if (b.dataset.lien) { e.preventDefault(); coque('lien', { url: b.dataset.lien }) }
})
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', (e) => { if (e.target === d) d.close() })

/* ---------- Accueil : le poulailler suit l'heure du telephone ---------- */
const MOMENTS = [
  { de: 6, nom: 'matin', ciel: '#FFB88A', haut: '#F58E7C', astre: '#FFE08A', x: 250, y: 190, nuit: 0, jour: 1 },
  { de: 10, nom: 'jour', ciel: '#7CC6F2', haut: '#4FA9E4', astre: '#FFD75E', x: 250, y: 104, nuit: 0, jour: 1 },
  { de: 18, nom: 'soir', ciel: '#C9578F', haut: '#6B2C7E', astre: '#FF9A4D', x: 250, y: 236, nuit: .35, jour: .8 },
  { de: 21, nom: 'nuit', ciel: '#2A1C66', haut: '#140D38', astre: '#F4EFD2', x: 250, y: 110, nuit: 1, jour: .5 },
]
const moment = (d = new Date()) => MOMENTS.findLast((m) => d.getHours() >= m.de) || MOMENTS[3]
const PAROLES = {
  matin: [['Cocorico ! Bien dormi ?', 'Cock-a-doodle-doo! Slept well?'], ['Le café est chaud, l’actu aussi.', 'The coffee is hot, and so is the news.'], ['J’ai compté les poussins. Deux fois.', 'I counted the chicks. Twice.']],
  jour: [['Une petite partie avant le grain ?', 'A quick game before lunch?'], ['Le chasseur fait la sieste. Profitons-en !', 'The hunter is napping. Let’s play!'], ['Je garde ton œuf au chaud.', 'I’m keeping your egg warm.']],
  soir: [['Le renard rôde. Rentre les poussins !', 'The fox is about. Bring the chicks in!'], ['Le soleil se couche, pas moi.', 'The sun is setting. I’m not.'], ['Une dernière partie avant la nuit ?', 'One last game before dark?']],
  nuit: [['Chut… je dors. Enfin, presque.', 'Shh… I’m asleep. Well, almost.'], ['Il y a une lumière dans la grange.', 'There’s a light on in the barn.'], ['Tu joues encore ? Moi aussi.', 'Still playing? Me too.']],
}
let parole = 0
function parler(x) { const b = $('bulle'); b.textContent = x; b.classList.remove('neuf'); void b.offsetWidth; b.classList.add('neuf') }
function serie() {   // jours de suite
  const jour = (d) => d.toLocaleDateString('sv'), hier = new Date(); hier.setDate(hier.getDate() - 1)
  const s = mem.json('appli_serie') || { n: 0 }, ici = jour(new Date())
  if (s.le !== ici) { s.n = s.le === jour(hier) ? s.n + 1 : 1; s.le = ici; mem.ecrire('appli_serie', JSON.stringify(s)) }
  return s.n
}
function accueil() {
  const m = moment(), st = document.documentElement.style, s = serie(), nouvelles = fil().filter((i) => i.le > (mem.lire('appli_lu') || '')).length
  st.setProperty('--ciel', `linear-gradient(${m.haut},${m.ciel} 62%)`); st.setProperty('--nuit', m.nuit); st.setProperty('--jour', m.jour); st.setProperty('--astre', m.astre)
  $('astre').setAttribute('cx', m.x); $('astre').setAttribute('cy', m.y); $('lucarne').style.opacity = m.nuit ? 1 : 0
  $('accueil').classList.toggle('nuit', m.nom === 'nuit'); $('nuages').style.opacity = m.nom === 'nuit' ? .15 : .75
  $('suite').textContent = '🔥 ' + (s > 1 ? dit(`${s} jours de suite`, `${s} days in a row`) : dit('Premier jour', 'Day one'))
  const [a, j, f] = document.querySelectorAll('.lieu')
  a.innerHTML = dit('L’actu', 'News') + (nouvelles ? ` <i>${nouvelles > 9 ? '9+' : nouvelles}</i>` : ''); j.textContent = dit('Les 17 jeux', 'The 17 games'); f.textContent = dit('Mon $FRANC', 'My $FRANC')
  parler(PAROLES[m.nom][parole % 3][langue === 'fr' ? 0 : 1])
  const d = JEUX.find((x) => x.slug === mem.lire('appli_jeu')), r = $('reprendre')
  r.hidden = !d
  if (d) { r.dataset.jouer = d.slug; r.querySelector('img').src = `i/jeux/${d.slug}.webp`; r.querySelector('b').textContent = d[langue].nom; r.querySelector('small').textContent = dit('Reprendre la partie', 'Back to your game') }
  cadrer()
}
function cadrer() {   // la scene de 308 x 606 remplit l'ecran sans perdre Francis ni les boutons
  const r = $('accueil').getBoundingClientRect(); if (!r.height) return
  $('scene').style.transform = `translateX(-50%) scale(${Math.min(r.width / 308, r.height / 606)})`
}
addEventListener('resize', cadrer)
$('francis').addEventListener('click', () => {
  parole++; const f = $('francis'); f.classList.remove('saute'); void f.offsetWidth; f.classList.add('saute'); coque('vibre', { ms: 20 })
  parler(PAROLES[moment().nom][parole % 3][langue === 'fr' ? 0 : 1])
})
$('francis').addEventListener('animationend', (e) => { if (e.animationName === 'saute') $('francis').classList.remove('saute') })

/* ---------- Jeux ---------- */
const jeuxConnus = Object.fromEntries(JEUX.map((j) => [j.slug, j]))
function jeux() {
  document.querySelector('#jeux h1').textContent = dit('Les 17 jeux', 'The 17 games')
  $('etat-jeux').textContent = dit('Installés sur ton téléphone. Ils marchent sans réseau.', 'Installed on your phone. They work offline.')
  $('grille').innerHTML = JEUX.map((j, i) => `<button data-jeu="${j.slug}"${i ? '' : ' class="tete"'}><img src="i/jeux/${j.slug}.webp" alt="" loading="lazy">${echap(j[langue].nom)}</button>`).join('')
}
function fiche(slug) {
  const j = jeuxConnus[slug], x = j[langue], ouvert = !!wallet()?.holder, d = $('fiche')
  d.innerHTML = `<img class="vue" src="i/vues/${langue === 'en' ? 'en/' : ''}${slug}.webp" alt=""><button class="x" aria-label="${dit('Fermer', 'Close')}">✕</button><div><h1>${echap(x.nom)}</h1><p>${echap(x.accroche)}</p>
    <button class="or vert" data-jouer="${slug}">${dit('Jouer', 'Play')}</button>
    ${ouvert ? `<p class="acces ok"><b>${dit('Débloqué par ton $FRANC', 'Unlocked by your $FRANC')}</b>${echap(x.holder)}</p>` : `<p class="acces"><b>${dit('Gratuit', 'Free')}</b>${echap(x.gratuit)}</p><p class="acces"><b>${dit('Avec 1 $FRANC dans ton wallet', 'With 1 $FRANC in your wallet')}</b>${echap(x.holder)}</p>`}
    <details class="regles"><summary>${dit('Comment jouer', 'How to play')}</summary>${x.sections.map((s) => `<h3>${echap(s.t)}</h3><ul>${s.l.map((l) => `<li>${echap(l)}</li>`).join('')}</ul>`).join('')}</details></div>`
  d.showModal(); d.scrollTop = 0
}
function jouer(slug) {
  const j = jeuxConnus[slug]; mem.ecrire('appli_jeu', slug); son.pause()
  LANGUES_JEUX.forEach((k) => mem.lire(k) || mem.ecrire(k, langue)); $('fiche').close()
  if (window.Coque) coque('jouer', { jeu: j.url, paysage: !!j.paysage }); else location.href = '/jeux/' + j.url
}

/* ---------- Mon $FRANC : adresse publique seulement ---------- */
const CLES = ['flc_holder', 'flccb_holder', 'flcmm_holder', 'flcr_holder'], CHAINES = { solana: 'Solana', ton: 'TON' }
const wallet = () => mem.json('site_wallet')
function appliquer(e) {
  if (e?.holder) { CLES.forEach((k) => mem.ecrire(k, 'true')); mem.ecrire('flc_balance', String(e.solde)); mem.ecrire('flcmm_balance', String(e.solde)); mem.ecrire('flc_reason', e.chaine); mem.ecrire('flc_walletLinked', 'true') } else CLES.concat('flc_balance', 'flcmm_balance', 'flc_reason', 'flc_walletLinked').forEach((k) => mem.oublier(k))
}
async function verifier(adresse) {
  let r, d
  try { r = await fetch(API + '/site-wallet', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address: adresse }) }); d = await r.json() } catch { return 'network' }
  if (!r.ok || !d.ok) return ['address', 'rate'].includes(d?.error) ? d.error : 'network'
  const e = { adresse, chaine: d.chain, holder: !!d.hasFranc, solde: d.balance, le: Date.now() }
  mem.ecrire('site_wallet', JSON.stringify(e)); appliquer(e); if (ecran === 'franc') franc(); return ''
}
const ERREURS = () => ({
  address: dit('Cette adresse n’est ni une adresse Solana ni une adresse TON. Vérifie que tu l’as copiée en entier.', 'This is neither a Solana nor a TON address. Check that you copied all of it.'),
  rate: dit('Trop de vérifications d’un coup. Réessaie dans une minute.', 'Too many checks at once. Try again in a minute.'),
  network: dit('Pas de réponse pour l’instant. Rien n’a changé pour toi, réessaie dans quelques minutes.', 'No answer right now. Nothing has changed for you, try again in a few minutes.'),
  aucun: dit('Aucun wallet Solana trouvé sur ce téléphone. Installe Phantom ou Solflare, ou colle ton adresse ci-dessous.', 'No Solana wallet found on this phone. Install Phantom or Solflare, or paste your address below.'),
  refus: dit('La connexion n’a pas abouti. Réessaie, ou colle ton adresse ci-dessous.', 'The connection did not go through. Try again, or paste your address below.'),
})
const direW = (x, err) => { const d = $('dit'); if (d) { d.textContent = x; d.classList.toggle('err', !!err) } }
async function relier(adresse) { direW(dit('Je lis ton solde…', 'Reading your balance…')); const err = await verifier(adresse); if (err) direW(ERREURS()[err], true); else coque('vibre', { ms: 40 }) }
function franc() {
  const e = wallet(), w = $('wallet'); document.querySelector('#franc h1').textContent = dit('Mon $FRANC', 'My $FRANC')
  if (e) {
    const court = e.adresse.slice(0, 5) + '…' + e.adresse.slice(-5)
    w.innerHTML = `<div class="carte solde"><img src="i/piece.webp" alt=""><b>${Number(e.solde || 0).toLocaleString(dit('fr-FR', 'en-GB'), { maximumFractionDigits: 2 })} $FRANC</b><span>${CHAINES[e.chaine] || ''} · ${echap(court)}</span>
      <span class="plein${e.holder ? '' : ' vide'}">${e.holder ? dit('Les 17 jeux sont débloqués', 'All 17 games are unlocked') : dit('Pas encore de $FRANC ici', 'No $FRANC here yet')}</span></div>
      <p id="dit" role="status"></p><button class="nuitee" id="relire">${dit('Revérifier mon solde', 'Check my balance again')}</button><button class="pale" id="partir">${dit('Déconnecter ce wallet', 'Disconnect this wallet')}</button>
      <p class="petit">${dit('Solde lu le', 'Balance read on')} ${new Date(e.le).toLocaleString(dit('fr-FR', 'en-GB'), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.</p>`
    $('relire').onclick = (ev) => { ev.target.disabled = true; relier(e.adresse).finally(() => { ev.target.disabled = false }) }
    $('partir').onclick = async () => { mem.oublier('site_wallet'); appliquer(null); franc(); mot(dit('Wallet déconnecté', 'Wallet disconnected')); try { if (ton?.connected) await ton.disconnect() } catch { /* deja fait */ } }
  } else {
    w.innerHTML = `<p>${dit('Un seul $FRANC dans ton wallet débloque les 17 jeux. Choisis où il se trouve.', 'A single $FRANC in your wallet unlocks all 17 games. Pick where it is.')}</p>
      <button class="nuitee" id="solana">${dit('Mon wallet Solana', 'My Solana wallet')}</button><button class="nuitee" id="ton">${dit('Mon wallet TON', 'My TON wallet')}</button><p id="dit" role="status"></p>
      <h2>${dit('Ou colle ton adresse', 'Or paste your address')}</h2><form id="coller"><input id="adresse" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${dit('Adresse publique', 'Public address')}" placeholder="${dit('Solana ou TON', 'Solana or TON')}"><button>OK</button></form>
      <div class="carte" style="margin-top:20px"><h2>${dit('Ce que l’appli lit', 'What the app reads')}</h2><p style="margin:0">${dit('Ton adresse publique et ton solde, rien d’autre. Elle ne demande ni phrase secrète, ni signature, ni transaction.', 'Your public address and your balance, nothing else. It never asks for a secret phrase, a signature or a transaction.')}</p></div>`
    $('solana').onclick = async (ev) => {
      ev.target.disabled = true; direW(dit('J’ouvre ton wallet…', 'Opening your wallet…')); const r = await demander('solana'); ev.target.disabled = false
      r?.adresse ? relier(r.adresse) : direW(ERREURS()[r?.erreur || 'refus'], true)
    }
    $('ton').onclick = relierTon
    $('coller').onsubmit = (ev) => { ev.preventDefault(); const a = $('adresse').value.trim(); /^([EU]Q[A-Za-z0-9_-]{46}|[1-9A-HJ-NP-Za-km-z]{32,44})$/.test(a) ? relier(a) : direW(ERREURS().address, true) }
  }
}
// TON Connect (420 Ko) n'est charge que si on le demande. Ses liens vers les wallets passent par la passerelle.
let ton = null
async function relierTon() {
  const b = $('ton'); b.disabled = true
  try {
    if (!ton) {
      if (!window.TON_CONNECT_UI) await new Promise((ok, non) => { const s = document.createElement('script'); s.src = 'tonconnect-ui.min.js'; s.onload = ok; s.onerror = non; document.head.append(s) })
      ton = new TON_CONNECT_UI.TonConnectUI({ manifestUrl: SITE + 'tonconnect-manifest.json', language: 'en', uiPreferences: { theme: 'LIGHT' }, analytics: { mode: 'off' } })
      ton.onStatusChange((w) => { if (w?.account?.address) relier(TON_CONNECT_UI.toUserFriendlyAddress(w.account.address)) })
    }
    const w = await ton.connectionRestored.then(() => ton.wallet)
    if (w) await relier(TON_CONNECT_UI.toUserFriendlyAddress(w.account.address)); else await ton.openModal()
  } catch { direW(ERREURS().network, true) }
  b.disabled = false
}
// Apres l'accord, le wallet se referme et rend la main a l'appli (« back ») : l'adresse interne ne mene nulle part dehors.
window.open = (u) => { if (u) { const v = new URL(u, location.href); if (v.searchParams.has('ret')) v.searchParams.set('ret', 'back'); coque('lien', { url: v.href }) } return null }

/* ---------- Actu : lue sur le meme fil que le site, gardee pour lire sans reseau. Rien du groupe 18+ n'entre dans l'appli. ---------- */
const RUB = { world: ['🌍 Le Monde vu du Poulailler', '🌍 World Roost'], french: ['🇫🇷 Le Poulailler Bleu-Blanc-Rouge', '🇫🇷 French Coop'], f1: ['🏎️ Formule 1', '🏎️ F1'], motogp: ['🏍️ Moto GP', '🏍️ MotoGP'], crypto: ['🪙 La Crypto-Basse-Cour', '🪙 Crypto Coop'], francis: ['🐓 Le Micro du Coq', '🐓 Posts by Francis'] }
const POINTS = { morning: ['🌅 Point du matin', '🌅 Morning brief'], midday: ['☀️ Point de la mi-journée', '☀️ Midday brief'], evening: ['🌙 Point du soir', '🌙 Evening brief'] }
const frais = (x, h = 72) => Date.parse(x.le) > Date.now() - h * 3600000
const fil = () => (mem.json('appli_fil') || []).filter((i) => RUB[i.rubrique] && frais(i))
const pods = () => (mem.json('appli_pod') || []).filter((p) => frais(p, POINTS[p.kind] ? 72 : 1440) && p[langue]?.audio?.startsWith(API.replace('/functions/v1', '/storage/v1/object/public/podcasts/')))
// Seuls le gras, l'italique et les liens https passent ; tout le reste devient du texte simple.
function nettoyer(html) {
  const sortie = document.createDocumentFragment(), copier = (de, vers) => de.childNodes.forEach((x) => {
    if (x.nodeType === 3) return vers.append(x.textContent)
    if (x.nodeType !== 1 || ['script', 'style', 'template', 'iframe', 'object'].includes(x.localName)) return
    const lien = x.localName === 'a' && /^https:\/\//i.test(x.getAttribute('href') || ''), e = lien ? document.createElement('a') : ['b', 'strong', 'i', 'em'].includes(x.localName) ? document.createElement(x.localName) : null
    if (lien) { e.href = x.getAttribute('href'); e.dataset.lien = e.href }
    copier(x, e || vers); if (e) vers.append(e)
  })
  copier(new DOMParser().parseFromString(html, 'text/html').body, sortie); return sortie
}
const nu = (h) => nettoyer(h).textContent.trim()
function decouper(texte) {
  const blocs = String(texte || '').split(/\n\s*\n/).map((b) => b.trim()).filter((b) => b && !b.includes('📷')); let titre = ''
  if (blocs.length > 1 && /^<b>[^\n]*<\/b>$/.test(blocs[0]) && !/🚨/u.test(blocs[0])) blocs.shift()
  const lignes = blocs.map((b) => b.split('\n'))
  for (const l of lignes) { const i = l.findIndex((x) => /^🚨/u.test(x.trim())); if (i >= 0) { titre = nu(l.splice(i, 1)[0]); break } }
  if (!titre && lignes.length && !(lignes.length === 1 && lignes[0].length === 1 && lignes[0][0].length > 90)) titre = nu(lignes[0].shift())
  return { titre: titre.replace(/^🚨\s*/u, ''), corps: lignes.filter((l) => l.join('').trim()) }
}
const son = new Audio(); son.preload = 'none'; let podEnCours = 0
function etatPod() { for (const b of document.querySelectorAll('.pod')) { const ici = Number(b.dataset.pod) === podEnCours; b.classList.toggle('joue', ici && !son.paused); b.style.setProperty('--p', ici && son.duration ? son.currentTime / son.duration : 0) } }
for (const e of ['play', 'pause', 'timeupdate', 'ended']) son.addEventListener(e, etatPod)
// Android garde l'appli eveillee pendant l'ecoute ; son bouton « Arreter » appelle __taire.
for (const e of ['play', 'pause', 'ended']) son.addEventListener(e, () => { const p = pods().find((x) => x.id === podEnCours); coque('ecoute', { joue: !son.paused && !son.ended, titre: p?.[langue].title || 'Podcast', en: langue === 'en' }) })
window.__taire = () => son.pause()
son.addEventListener('error', () => { if (podEnCours) { podEnCours = 0; etatPod(); mot(dit('Le podcast a besoin du réseau.', 'The podcast needs a connection.')) } })
function boutonPod(p) {
  const x = p[langue], b = document.createElement('button'); b.className = 'pod'; b.dataset.pod = p.id
  b.innerHTML = `<i aria-hidden="true"></i><span><b>${dit('Écouter', 'Listen')}</b><small>${Math.floor(x.seconds / 60)} min ${String(Math.round(x.seconds % 60)).padStart(2, '0')} · ${dit('voix IA', 'AI voices')}</small></span>`
  b.onclick = () => { if (podEnCours === p.id) son.paused ? son.play().catch(() => {}) : son.pause(); else { podEnCours = p.id; son.src = x.audio; son.play().catch(() => {}) } etatPod() }
  return b
}
function article(i) {
  const a = document.createElement('article'), s = document.createElement('small'), h = new Date(i.le).toLocaleTimeString(dit('fr-FR', 'en-GB'), { hour: '2-digit', minute: '2-digit' })
  if (i.pod) {
    const p = i.pod, x = p[langue]; a.className = 'un-pod'; s.textContent = `${h} · ${POINTS[p.kind]?.[langue === 'fr' ? 0 : 1] || '🎙️ Podcast'}`
    const t = document.createElement('h2'); t.textContent = x.title; a.append(s, t)
    if (x.topics?.length) { const u = document.createElement('ul'); u.className = 'sujets'; for (const k of x.topics.slice(0, 6)) { const l = document.createElement('li'); l.textContent = k; u.append(l) } a.append(u) }
    a.append(boutonPod(p)); return a
  }
  const { titre, corps } = decouper(i[langue] || i.fr || i.en); s.textContent = `${h} · ${RUB[i.rubrique][langue === 'fr' ? 0 : 1]}`; a.append(s)
  if (titre) { const t = document.createElement('h2'); t.textContent = titre; a.append(t) }
  for (const l of corps) { const p = document.createElement('p'); l.forEach((x, k) => { if (k) p.append(document.createElement('br')); p.append(nettoyer(x)) }); a.append(p) }
  if (i.media === 'photo') {
    const im = new Image(), suite = [`https://raw.githubusercontent.com/FrancLeCoq/franclecoq.github.io/medias/${i.id}-${langue}.jpg`, i.photo?.[langue]].filter((u) => /^https:\/\//.test(u || '')); if (Date.now() - Date.parse(i.le) < 1200000) suite.reverse()
    im.alt = titre; im.loading = 'lazy'; im.onerror = () => { suite.length ? im.src = suite.shift() : im.remove() }; im.src = suite.shift(); a.append(im)
  } else if (i.media === 'video' && /^https:\/\/t\.me\//.test(i.lien || '')) { const p = document.createElement('p'), l = document.createElement('a'); l.href = l.dataset.lien = i.lien; l.textContent = dit('Voir la vidéo sur Telegram', 'Watch the video on Telegram'); p.append(l); a.append(p) }
  return a
}
function dessinerFil() {
  const zone = $('fil'), tout = fil().concat(pods().filter((p) => frais(p)).map((p) => ({ le: p.le, pod: p }))).sort((a, b) => (a.le < b.le ? 1 : -1)), auj = new Date().toDateString(), hier = new Date(Date.now() - 864e5).toDateString(); let jour = ''
  zone.replaceChildren()
  for (const i of tout.slice(0, 60)) {
    const d = new Date(i.le), c = d.toDateString()
    if (c !== jour) { jour = c; const h = document.createElement('h2'); h.className = 'jour'; h.textContent = c === auj ? dit('Aujourd’hui', 'Today') : c === hier ? dit('Hier', 'Yesterday') : d.toLocaleDateString(dit('fr-FR', 'en-GB'), { weekday: 'long', day: 'numeric', month: 'long' }); zone.append(h) }
    zone.append(article(i))
  }
  etatPod()
  if (tout.length && tout[0]) mem.ecrire('appli_lu', fil()[0]?.le || '')
}
let lecture = null
const lireFil = () => lecture ||= fetch(API + '/site-feed').then((r) => r.ok ? r.json() : Promise.reject()).then((d) => {
  mem.ecrire('appli_fil', JSON.stringify(d.items.filter((i) => RUB[i.rubrique]))); mem.ecrire('appli_pod', JSON.stringify(d.podcasts || [])); mem.ecrire('appli_fil_le', String(Date.now())); return true
}).catch(() => false).finally(() => { lecture = null })
async function actu() {
  document.querySelector('#actu h1').textContent = dit('L’actu du poulailler', 'News from the coop'); dessinerFil()
  if (!fil().length) $('etat-actu').textContent = dit('Je vais chercher le journal…', 'Fetching the paper…')
  const ok = await lireFil(), le = Number(mem.lire('appli_fil_le'))
  $('etat-actu').textContent = ok ? '' : le ? dit('Sans réseau. Dernière mise à jour : ', 'Offline. Last updated: ') + new Date(le).toLocaleString(dit('fr-FR', 'en-GB'), { weekday: 'long', hour: '2-digit', minute: '2-digit' }) + '.' : dit('Pas de réseau. L’actu arrivera dès que tu seras connecté.', 'No connection. The news will arrive once you are online.')
  if (ok && ecran === 'actu') dessinerFil()
}

/* ---------- Podcasts : le dernier en grand, l'actu de 72 h jour par jour, puis les podcasts a theme (deux mois) ---------- */
const nomJour = (d) => { const c = d.toDateString(); return c === new Date().toDateString() ? dit('Aujourd’hui', 'Today') : c === new Date(Date.now() - 864e5).toDateString() ? dit('Hier', 'Yesterday') : d.toLocaleDateString(dit('fr-FR', 'en-GB'), { weekday: 'long', day: 'numeric', month: 'long' }) }
function cartePod(p, grand) {
  const x = p[langue], d = new Date(p.le), h = d.toLocaleTimeString(dit('fr-FR', 'en-GB'), { hour: '2-digit', minute: '2-digit' }), a = document.createElement('div'), nom = (POINTS[p.kind]?.[langue === 'fr' ? 0 : 1] || '🎙️ Podcast').replace(/^\S+ /, '')
  const photo = String(x.photo || '').startsWith(API.replace('/functions/v1', '/storage/v1/object/public/podcasts/')) ? x.photo : `i/pod/carte-${POINTS[p.kind] ? p.kind : 'special'}.webp`
  a.className = 'carte-pod' + (grand ? ' grand' : ''); a.innerHTML = `<div class="tete-pod"><img src="${echap(photo)}" alt="" loading="lazy"><span><b>${echap(nom)}</b><small>${POINTS[p.kind] ? (grand ? nomJour(d) + ', ' : '') + h : d.toLocaleDateString(dit('fr-FR', 'en-GB'), { day: 'numeric', month: 'long' })}</small></span></div><div class="corps-pod"><h3>${echap(x.title)}</h3>${POINTS[p.kind] && x.topics?.length ? `<ul class="sujets">${x.topics.slice(0, 6).map((s) => `<li>${echap(s)}</li>`).join('')}</ul>` : `<p>${echap(x.summary)}</p>`}</div>`
  a.lastChild.append(boutonPod(p)); return a
}
function dessinerPods() {
  const zone = $('liste-pod'), tout = pods().sort((a, b) => (a.le < b.le ? 1 : -1)), [une, ...suite] = tout, points = suite.filter((p) => POINTS[p.kind]), themes = suite.filter((p) => !POINTS[p.kind])
  const titre = (x, c = 'jour') => { const h = document.createElement('h2'); h.className = c; h.textContent = x; zone.append(h) }
  zone.replaceChildren(); if (une) zone.append(cartePod(une, true))
  for (const j of [...new Set(points.map((p) => new Date(p.le).toDateString()))]) {
    const du = points.filter((p) => new Date(p.le).toDateString() === j), r = document.createElement('div'); titre(nomJour(new Date(du[0].le)))
    r.className = 'rang'; r.append(...du.map((p) => cartePod(p))); zone.append(r)
  }
  if (themes.length) { titre(dit('Podcasts à thème', 'Special podcasts')); const r = document.createElement('div'); r.className = 'rang'; r.append(...themes.map((p) => cartePod(p))); zone.append(r) }
  etatPod()
}
async function podcasts() {
  dessinerPods(); direReveil(); const avant = JSON.stringify(pods()), vide = () => !pods().length
  $('etat-pod').textContent = vide() ? dit('Je vais chercher les podcasts…', 'Fetching the podcasts…') : ''
  const ok = await lireFil()
  $('etat-pod').textContent = vide() ? ok ? dit('Le prochain point d’actu arrive bientôt : 7h00, 14h00 et 22h30.', 'The next brief is coming soon: 7:00, 14:00 and 22:30, Paris time.') : dit('Pas de réseau. Les podcasts arriveront dès que tu seras connecté.', 'No connection. The podcasts will arrive once you are online.') : ''
  if (ok && ecran === 'podcasts' && avant !== JSON.stringify(pods())) dessinerPods()
}

/* ---------- Reveil : tout est garde et sonne cote Android (Reveils.kt) ; la page ne fait que regler ---------- */
let R = null
const SONNERIES = () => ({ cocorico: dit('Cocorico de Francis', 'Francis’ cock-a-doodle-doo'), douce: dit('Douce', 'Gentle'), alerte: dit('Alerte info', 'News alert') })
const JOURS = () => dit(['L', 'M', 'M', 'J', 'V', 'S', 'D'], ['M', 'T', 'W', 'T', 'F', 'S', 'S']), JOURS_LONGS = () => dit(['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'], ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'])
const hm = (h, m) => dit(`${h}h${String(m).padStart(2, '0')}`, `${h}:${String(m).padStart(2, '0')}`)
const direJours = (j) => j === 0 ? dit('Une fois', 'Once') : j === 127 ? dit('Tous les jours', 'Every day') : j === 31 ? dit('Du lundi au vendredi', 'Monday to Friday') : j === 96 ? dit('Le week-end', 'Weekends') : JOURS_LONGS().filter((_, i) => j >> i & 1).map((x) => x.slice(0, 3)).join(', ')
function direPour() {   // « demain à 7h00, dans 9 h 20 »
  const q = R?.prochain?.quand; if (!q) return ''
  const d = new Date(q), m = Math.max(1, Math.round((q - Date.now()) / 60000)), demain = new Date(Date.now() + 864e5).toDateString(), jour = d.toDateString() === new Date().toDateString() ? dit('aujourd’hui', 'today') : d.toDateString() === demain ? dit('demain', 'tomorrow') : d.toLocaleDateString(dit('fr-FR', 'en-GB'), { weekday: 'long' })
  return `${jour} ${dit('à', 'at')} ${hm(d.getHours(), d.getMinutes())}, ${dit('dans', 'in')} ${m < 60 ? m + ' min' : m < 1440 ? Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') : Math.round(m / 1440) + dit(' j', ' d')}`
}
const ACCORDS = () => [['exact', dit('Sonner à l’heure exacte', 'Ring at the exact time')], ['notif', dit('Afficher le réveil', 'Show the alarm')], ['plein', dit('S’ouvrir sur l’écran verrouillé', 'Open on the lock screen')]].filter(([k]) => R && !R[k])
function direReveil() {
  const q = R?.prochain?.quand, d = q && new Date(q), b = $('heure'), v = $('vers-reveil')
  b.textContent = '⏰' + (q ? ' ' + hm(d.getHours(), d.getMinutes()) : ''); b.setAttribute('aria-label', dit('Réveil', 'Alarm') + (q ? ' ' + direPour() : '')); b.hidden = v.hidden = !!window.Coque && !R
  v.innerHTML = `<i aria-hidden="true">⏰</i><span><b>${q ? dit('Réveil ', 'Alarm ') + echap(direPour()) : dit('Te réveiller avec l’actu', 'Wake up to the news')}</b><small>${q ? R.prochain.actu ? dit('Le dernier point d’actu, puis ta sonnerie', 'The latest brief, then your ringtone') : dit('Avec ta sonnerie', 'With your ringtone') : dit('Francis lance le dernier point d’actu à l’heure que tu veux', 'Francis plays the latest brief at the time you choose')}</small></span>`
}
async function lireReveils() { const r = await demander('reveils'); if (r) { R = r; direReveil() } return R }
async function regler(f) {
  f?.(R); R = await demander('reveil_regler', { tout: { heures: R.heures, son: R.son, vibre: R.vibre, langue } }) || R; dessinerReveil(); direReveil()
}
let ouvert = 0; const apercu = new Audio()
const taireApercu = () => { apercu.pause(); document.querySelectorAll('.son.joue').forEach((x) => x.classList.remove('joue')) }
apercu.addEventListener('ended', taireApercu)
$('reveil').addEventListener('close', () => { taireApercu(); ouvert = 0 })
$('heure').onclick = $('vers-reveil').onclick = async () => { await lireReveils(); R ||= { heures: [], son: 'cocorico', vibre: true, nom: '', exact: true, notif: true, plein: true, volume: 5 }; dessinerReveil(); $('reveil').showModal(); $('reveil').scrollTop = 0 }
function dessinerReveil() {
  const d = $('reveil'), y = d.scrollTop, actifs = R.heures.some((h) => h.actif), manque = actifs ? ACCORDS() : []
  d.innerHTML = `<button class="x" data-fermer aria-label="${dit('Fermer', 'Close')}">✕</button><div><h1>${dit('Réveil', 'Alarm')}</h1><p class="petit">${R.prochain ? dit('Il sonne ', 'It rings ') + echap(direPour()) + '.' : dit('Aucun réveil allumé.', 'No alarm is on.')}</p>
    ${manque.length ? `<div class="accords"><b>${dit('Android demande ton accord', 'Android needs your permission')}</b>${manque.map(([k, x]) => `<button data-accord="${k}"><span>${x}</span><u>${dit('Autoriser', 'Allow')}</u></button>`).join('')}</div>` : ''}
    ${actifs && R.volume === 0 ? `<div class="accords"><b>${dit('Le volume des alarmes est à zéro', 'Alarm volume is at zero')}</b><button data-accord="volume"><span>${dit('Sans lui, ton réveil restera muet.', 'Your alarm will stay silent.')}</span><u>${dit('Régler', 'Change')}</u></button></div>` : ''}
    ${[...R.heures].sort((a, b) => a.h * 60 + a.m - b.h * 60 - b.m).map((h) => `<div class="heure${h.actif ? '' : ' off'}" data-id="${h.id}">
      <button class="voir" aria-expanded="${ouvert === h.id}"><b>${hm(h.h, h.m)}</b><small>${direJours(h.jours)} · ${h.actu ? dit('avec l’actu', 'with the news') : dit('avec la sonnerie', 'with the ringtone')}</small></button><button class="inter" role="switch" aria-checked="${h.actif}" aria-label="${dit('Allumer', 'Turn on')} ${hm(h.h, h.m)}"></button>
      ${ouvert !== h.id ? '' : `<div class="detail"><label class="ligne"><b>${dit('Heure', 'Time')}</b><input type="time" value="${String(h.h).padStart(2, '0')}:${String(h.m).padStart(2, '0')}"></label>
        <div class="jours" role="group" aria-label="${dit('Jours', 'Days')}">${JOURS().map((j, i) => `<button data-jour="${i}" aria-pressed="${!!(h.jours >> i & 1)}" aria-label="${JOURS_LONGS()[i]}">${j}</button>`).join('')}</div><p class="petit">${h.jours ? dit('Il revient chaque semaine.', 'It repeats every week.') : dit('Aucun jour choisi : il sonne une seule fois.', 'No day chosen: it rings just once.')}</p>
        <div class="modes"><button data-actu="1" aria-pressed="${h.actu}"><b>${dit('L’actu', 'The news')}</b><small>${dit('Le dernier podcast, puis la sonnerie. Sans réseau, la sonnerie directement.', 'The latest podcast, then the ringtone. With no connection, straight to the ringtone.')}</small></button><button data-actu="" aria-pressed="${!h.actu}"><b>${dit('La sonnerie', 'The ringtone')}</b><small>${dit('Toujours elle, tous les matins.', 'Always, every morning.')}</small></button></div>
        <button class="retirer">${dit('Supprimer ce réveil', 'Delete this alarm')}</button></div>`}</div>`).join('')}
    ${R.heures.length < 8 ? `<button class="or vert" id="ajouter">${R.heures.length ? dit('Ajouter un réveil', 'Add an alarm') : dit('Régler mon réveil', 'Set my alarm')}</button>` : ''}
    <h2>${dit('Ma sonnerie', 'My ringtone')}</h2><p class="petit">${dit('Elle sonne aussi en secours, si l’actu ne se charge pas.', 'It also rings as a backup when the news cannot load.')}</p>
    <div class="sons">${Object.entries(SONNERIES()).map(([k, x]) => `<button class="son" data-son="${k}" aria-pressed="${R.son === k}">${x}</button>`).join('')}${R.nom ? `<button class="son" data-son="perso" aria-pressed="${R.son === 'perso'}">${echap(R.nom)}</button>` : ''}</div>
    <button class="pale" data-ou="telephone">${dit('Une sonnerie du téléphone', 'A phone ringtone')}</button><button class="pale" data-ou="fichier">${dit('Un de mes fichiers audio', 'One of my audio files')}</button>
    <div class="ligne"><b>${dit('Vibrer', 'Vibrate')}</b><button class="inter" id="vibrer" role="switch" aria-checked="${R.vibre}" aria-label="${dit('Vibrer', 'Vibrate')}"></button></div>
    <button class="nuitee" id="essai" style="margin-top:12px">${dit('Essayer dans 10 secondes', 'Try it in 10 seconds')}</button><p class="petit">${dit('Verrouille ton téléphone juste après, pour voir comme demain matin. Laisse-le allumé la nuit : un téléphone éteint ne sonne pas.', 'Lock your phone right after to see it like tomorrow morning. Leave it on overnight: a phone that is off cannot ring.')}</p></div>`
  d.scrollTop = y
  for (const z of d.querySelectorAll('.heure')) {
    const id = Number(z.dataset.id), un = (r) => r.heures.find((h) => h.id === id), q = (s) => z.querySelector(s)
    q('.voir').onclick = () => { ouvert = ouvert === id ? 0 : id; dessinerReveil() }
    q('.inter').onclick = () => regler((r) => { un(r).actif = !un(r).actif }).then(demanderAccord)
    if (ouvert !== id) continue
    q('input').onchange = (e) => { const [h, m] = e.target.value.split(':').map(Number); if (h >= 0) regler((r) => { Object.assign(un(r), { h, m, actif: true }) }) }
    for (const b of z.querySelectorAll('[data-jour]')) b.onclick = () => regler((r) => { un(r).jours ^= 1 << b.dataset.jour })
    for (const b of z.querySelectorAll('[data-actu]')) b.onclick = () => regler((r) => { un(r).actu = !!b.dataset.actu })
    q('.retirer').onclick = () => { ouvert = 0; regler((r) => { r.heures = r.heures.filter((h) => h.id !== id) }) }
  }
  if ($('ajouter')) $('ajouter').onclick = () => { const id = Math.max(0, ...R.heures.map((h) => h.id)) + 1; ouvert = id; regler((r) => { r.heures.push({ id, h: 7, m: 0, jours: 31, actif: true, actu: true }) }).then(demanderAccord) }
  for (const b of d.querySelectorAll('[data-accord]')) b.onclick = () => coque('reveil_accord', { quoi: b.dataset.accord })
  for (const b of d.querySelectorAll('.son')) b.onclick = async () => {
    const joue = !apercu.paused && apercu.dataset.k === b.dataset.son; await regler((r) => { r.son = b.dataset.son }); taireApercu(); if (joue || b.dataset.son === 'perso') return
    son.pause(); apercu.dataset.k = b.dataset.son; apercu.src = `/sons/${b.dataset.son}.mp3`; apercu.play().catch(() => {}); d.querySelector(`[data-son=${b.dataset.son}]`).classList.add('joue')
  }
  for (const b of d.querySelectorAll('[data-ou]')) b.onclick = async () => {
    taireApercu(); const r = await demander('sonnerie', { ou: b.dataset.ou, titre: dit('Ma sonnerie', 'My ringtone') }); if (!r) return
    R = r; dessinerReveil(); if (r.ratee) mot(dit('Cette sonnerie ne se lit pas. Essaie un autre fichier.', 'This ringtone cannot be played. Try another file.'))
  }
  $('vibrer').onclick = () => regler((r) => { r.vibre = !r.vibre })
  $('essai').onclick = async () => { taireApercu(); son.pause(); R = await demander('reveil_essai', { actu: R.heures.length ? R.heures.some((h) => h.actu) : true }) || R; mot(dit('Dans 10 secondes… verrouille ton téléphone !', 'In 10 seconds… lock your phone!')); direReveil() }
}
// Le premier accord qui manque est demande tout de suite ; les autres restent affiches en haut de la feuille.
function demanderAccord() { const [k] = R.heures.some((h) => h.actif) ? ACCORDS().map(([k]) => k).sort((a) => (a === 'notif' ? -1 : 1)) : []; if (k === 'notif') coque('reveil_accord', { quoi: k }) }

/* ---------- Reglages ---------- */
$('reglages').onclick = () => reglages()
async function reglages() {
  const d = $('options')
  d.innerHTML = `<button class="x" data-fermer aria-label="${dit('Fermer', 'Close')}">✕</button><div><h1>${dit('Réglages', 'Settings')}</h1>
    <div class="ligne"><b>${dit('Langue', 'Language')}</b><span class="choix"><button data-l="fr" aria-pressed="${langue === 'fr'}">Français</button><button data-l="en" aria-pressed="${langue === 'en'}">English</button></span></div>
    <div class="ligne"><span><b>${dit('Tes parties', 'Your saves')}</b><br><span class="petit">${dit('Gardées dans la mémoire privée de l’appli, avec une copie de secours. Android peut aussi les retrouver si tu changes de téléphone.', 'Kept in the app’s private storage, with a backup copy. Android can also restore them if you change phones.')}</span></span></div>
    <div class="ligne"><span><b>${dit('Vie privée', 'Privacy')}</b><br><span class="petit">${dit('Pas de compte, pas de publicité, pas de suivi.', 'No account, no ads, no tracking.')}</span></span></div>
    <button class="pale" data-lien="${SITE}" style="margin-top:12px">${dit('Ouvrir le site', 'Open the website')}</button><p class="petit" id="version"></p></div>`
  if (!d.open) d.showModal()
  for (const b of d.querySelectorAll('[data-l]')) b.onclick = () => { langue = b.dataset.l; document.documentElement.lang = langue; mem.ecrire('site_lang', langue); LANGUES_JEUX.forEach((k) => mem.ecrire(k, langue)); son.pause(); podEnCours = 0; aller(ecran); if (R) regler(); reglages() }
  const v = await demander('version'); if (v) $('version').textContent = `Version ${v.nom}. Le Coq Français © Francis Le Coq.`
}

/* ---------- Demarrage ---------- */
window.__marges = (haut, bas) => { const s = document.documentElement.style; s.setProperty('--haut', haut + 'px'); s.setProperty('--bas', bas + 'px'); cadrer() }
window.__reveil = () => { if (ecran === 'accueil') accueil(); else if (ecran === 'franc') franc(); suivre(); lireReveils().then(() => { if ($('reveil').open) dessinerReveil() }) }   // retour dans l'appli, ou fin d'un jeu
window.__wallet = () => aller('franc')   // demande par un jeu
function suivre() {
  const e = wallet(); if (e && Date.now() - e.le > 3600000) verifier(e.adresse)   // solde relu au plus une fois par heure
  if (Date.now() - Number(mem.lire('appli_fil_le')) > 600000) lireFil().then((ok) => { if (ok && ecran === 'accueil') accueil() })
}
(async () => {
  // La copie de secours est plus recente que la memoire (nouveau telephone, memoire effacee, appli coupee avant l'ecriture) : on remet les parties.
  const s = await demander('reprise')
  if (s && Number(s.appli_t || 0) > Number(mem.lire('appli_t') || 0)) { for (const [k, v] of Object.entries(s)) mem.ecrire(k, v); langue = mem.lire('site_lang') || langue }
  document.documentElement.lang = langue; aller('accueil'); suivre(); direReveil(); lireReveils(); coque('pret')
  setInterval(() => { if (ecran === 'accueil' && !document.hidden) accueil() }, 600000)
})()
