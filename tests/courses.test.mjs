// Visuels F1 et MotoGP : une couleur par ecurie, commune aux coequipiers ; un tampon SPRINT par week-end sprint, et aucun autre.
import './outils/complet.mjs'
import { fin, ok } from './outils/complet.mjs'
const { parseStandings, standingsSvg, constructorsSvg, renderStandingsPng } = await import('./.build/standings.mjs')
const { calendarSvg, remainingWeekends } = await import('./.build/calendar.mjs'), { teamOf } = await import('./.build/teams.mjs'), { flagOf } = await import('./.build/flags.mjs')
const KEY = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'], key = (n) => n <= 10 ? KEY[n - 1] : String(n).split('').map((d) => d + '️⃣').join('')
const list = (rows) => rows.map((r, i) => key(i + 1) + ' ' + r).join('\n'), texts = (svg) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1])
// Balises bien fermees, aucun nombre casse, aucun degrade manquant : sinon le moteur refuse tout le dessin.
const sound = (svg) => { const open = []; for (const [, end, tag, self] of svg.matchAll(/<(\/?)([\w]+)[^>]*?(\/?)>/g)) { if (end) { if (open.pop() !== tag) return false } else if (!self) open.push(tag) } return !open.length && !/NaN|undefined|null/.test(svg) && [...svg.matchAll(/url\(#(\w+)\)/g)].every(([, id]) => svg.includes('id="' + id + '"')) }
const gap = (a, b) => Math.hypot(...[1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)))

// -- Ecuries
const F1 = { McLaren: 'McLaren Mercedes', Ferrari: 'Scuderia Ferrari HP', 'Red Bull': 'Red B.', Mercedes: 'Mercedes-AMG Petronas', 'Aston Martin': 'Aston M.', Alpine: 'BWT Alpine Mercedes', Williams: 'Atlassian Williams Mercedes', 'Racing Bulls': 'Racing B.', Haas: 'Haas Ferrari', Audi: 'Audi F1 Team', Cadillac: 'Cadillac Ferrari' }
const GP = { Ducati: 'Ducati Lenovo Team', Gresini: 'Gresini Racing Ducati', VR46: 'Pertamina Enduro VR46 Ducati', Aprilia: 'Aprilia Racing', Trackhouse: 'Trackhouse Aprilia', KTM: 'Red Bull KTM Factory', Tech3: 'Red Bull KTM Tech3', Honda: 'Honda HRC Castrol', 'LCR Honda': 'LCR Honda Idemitsu', Yamaha: 'Monster Energy Yamaha', Pramac: 'Prima Pramac Yamaha' }
for (const [sport, set, isF1] of [['F1', F1, true], ['MotoGP', GP, false]]) {
  const bad = Object.entries(set).filter(([name, full]) => teamOf(full, isF1).name !== name || teamOf(name, isF1).name !== name); ok(sport + ' : chaque ecurie reconnue, nom court ou complet', !bad.length, bad.map(([n, f]) => [n, teamOf(f, isF1).name]))
  const all = Object.keys(set).map((n) => teamOf(n, isF1)), close = all.flatMap((a, i) => all.slice(i + 1).filter((b) => gap(a.main, b.main) < 60).map((b) => a.name + '/' + b.name)); ok(sport + ' : aucune couleur ne se ressemble', !close.length, close)
}
ok('Racing Bulls : RB et Visa Cash App RB', teamOf('RB', true).name === 'Racing Bulls' && teamOf('Visa Cash App RB', true).name === 'Racing Bulls' && teamOf('Oracle Red Bull Racing', true).name === 'Red Bull')
ok('ecurie inconnue : son nom, en gris', teamOf('BMW Motorrad', false).name === 'BMW Motorrad' && teamOf('BMW Motorrad', false).main === '#5B677A')

// -- Pilotes
const WE = 'Préambule\n\n🏆 World Championship\n' + list(['K. Antonelli, Mercedes - 208p', 'L. Hamilton, Ferrari - 190p', 'G. Russell, Mercedes - 180p', 'C. Leclerc, Ferrari - 170p', 'L. Norris, McLaren - 160p', 'N. Hülkenberg, Audi - 12p', 'O. Piastri, McLaren - 9p'])
let rows = parseStandings(WE, 'we'), svg = standingsSvg(rows, 'F1', 'World Championship', true), t = texts(svg)
ok('classement lu en entier', rows.length === 7 && rows[5].name === 'N. Hülkenberg' && rows[6].points === '9', rows)
ok('dessin valide, tout le monde y est', sound(svg) && ['K. ANTONELLI', 'L. HAMILTON', 'G. RUSSELL', 'C. LECLERC', 'L. NORRIS', 'N. HÜLKENBERG', 'O. PIASTRI', '208 pts', '170', '9'].every((x) => t.includes(x)), t)
ok('coequipiers : la meme couleur, une seule fois definie', svg.split('id="eFF8000"').length === 2 && svg.split('url(#eFF8000)').length === 3, svg.split('url(#eFF8000)').length)
rows = parseStandings(list(['Kimi Antonelli (Mercedes) - 1:28.314', 'Lewis Hamilton (Ferrari) - +0.120', 'Fabio Di Giannantonio (VR46)', 'O\'Ward & <Fils> (Haas) - +0.300', 'Z (Audi) - did not set a time at all']), 'course'); svg = standingsSvg(rows, 'F1', 'Qualifying', true); t = texts(svg)
ok('qualifs : les temps sont sur l\'image', rows[0].extra === '1:28.314' && t.includes('1:28.314') && t.includes('+0.120') && t.includes('+0.300') && !rows[4].extra, rows)
ok('prenom entier au-dessus du nom', t.includes('Kimi') && t.includes('ANTONELLI') && t.includes('DI GIANNANTONIO'), t); ok('caracteres speciaux proteges', sound(svg) && svg.includes('&lt;FILS&gt;'), t)

// -- Constructeurs
rows = parseStandings(list(['McLaren - 512p | L. Norris & O. Piastri', 'Red B. - 256p | M. Verstappen & I. Hadjar', 'Haas - 1p | O. Bearman & E. Ocon', 'Cadillac - 0p | S. Pérez & V. Bottas']), 'constructors'); svg = constructorsSvg(rows, 'F1', "Constructors' Championship", true); t = texts(svg)
const bars = [...svg.matchAll(/width="([\d.]+)" height="9" rx="4.5" fill="#(\w+)"/g)].filter((m) => m[2] !== 'FFFFFF').map((m) => Number(m[1])), full = Number(svg.match(/width="(\d+)" height="9"/)[1])
ok('constructeurs : pilotes, points, barres a l\'echelle, aucune a 0 point', sound(svg) && t.includes('L. Norris &amp; O. Piastri') && t.includes('512') && t.includes('RED BULL') && bars[0] === full / 2 && bars[1] === 10 && bars.length === 2, t, bars, full)
ok('trop peu de lignes : pas d\'image, le texte reste', await renderStandingsPng(list(['A, B - 1p']), 'we', true, 'F1', 'x') === null)

// -- Calendrier
const W = (round, name, sprint, o = {}) => ({ round, name, place: 'Circuit', start: '2027-03-12', end: '2027-03-14', sprint, ...o })
const year = [W(1, 'Bahrain', true), W(2, 'Saudi Arabian', false), W(3, 'Australian', true), W(4, 'Emilia Romagna e della Riviera di Rimini', true), W(5, 'Miami', false, { start: '2027-04-30', end: '2027-05-02' }), W(6, 'Bahrain Grand Prix (Malaysia)', false), W(7, 'Qatar', true), W(8, 'Las Vegas', false)]
svg = calendarSvg(year, true, 2027); t = texts(svg)
ok('un tampon par week-end sprint, pas un de plus', sound(svg) && t.filter((x) => x === 'SPRINT').length === 4 && t.includes('8 race weekends left · 4 sprints'), t)
ok('prochain en grand, week-end a cheval sur deux mois, titres nets', t.includes('NEXT RACE') && t.includes('BAHRAIN GP') && t.includes('APR / MAY') && t.includes('30–2') && !t.some((x) => /GRAND PRIX/.test(x)), t)
// Le tampon : apres le titre, au-dessus de sa ligne, et dans la case.
const stamps = [...svg.matchAll(/translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+)\) rotate/g)].map((m) => m.slice(1).map(Number)), titles = [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>([^<]* GP|[^<]*…)</g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), name: m[3] }))
ok('tampon en haut a droite du titre, sans deborder', stamps.length === 4 && stamps.every(([x, y, s]) => titles.some((k) => k.x < x && y < k.y && k.y - y < 90) && x + 104 * s <= 1080 - 36), stamps, titles)
ok('un seul week-end restant', sound(calendarSvg([W(24, 'Abu Dhabi', false)], true, 2027)) && /1 race weekend left · 0 sprints/.test(calendarSvg([W(24, 'Abu Dhabi', false)], true, 2027)))
const lands = { Australian: 'au', Austrian: 'at', Spanish: 'es', 'United States': 'us', 'São Paulo': 'br', 'Mexico City': 'mx', British: 'gb', 'Great Britain': 'gb', 'San Marino': 'sm', Thailand: 'th', Catalunya: 'es', Portuguese: 'pt', Turkish: 'tr', 'Czech Republic': 'cz', Netherlands: 'nl', Indonesia: 'id', Azerbaijan: 'az', 'Abu Dhabi': 'ae', Chinese: 'cn', Monaco: 'mc', Belgian: 'be', Argentina: 'ar' }
const wrong = Object.entries(lands).filter(([n, c]) => flagOf(n) !== c); ok('le bon drapeau pour chaque Grand Prix', !wrong.length, wrong.map(([n]) => [n, flagOf(n)]))
ok('drapeau : le pays donne par la source d\'abord, le circuit en dernier', flagOf('Solidarity', 'Circuit Ricardo Tormo, Valencia') === 'es' && flagOf('Valencia', '', 'QA') === 'qa' && flagOf('Mystère') === '')
fin()
