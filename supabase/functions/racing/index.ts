// ================================================================
//  racing - F1 + MotoGP (The Chicken Coop, topics 1631 et 2259).
//
//  A LA DEMANDE (/postauto, F1 ou MotoGP, owner) : rien n'est publie directement. Le
//  owner recoit un apercu et valide (table publish_drafts, boutons pd:*
//  geres par bot-handler).
//    essais, qualifs, qualifssprint, sprint, course, we, constructeurs,
//    prog = calendrier restant (calendar.ts, sans IA)
//  AUTOMATIQUE : {"action":"daily_news"} a 14h20, voir news.ts.
//
//  Recherche : Gemma puis Gemini 2.5 Flash-Lite a la demande, l'inverse a
//  14h20. Redaction : Gemini 3.5 Flash-Lite, repli 3.1 (_shared/ai.ts).
//  Les images ne sont jamais stockees dans Supabase.
//
//  Securite : header x-cron-secret == CRON_SECRET.
// ================================================================
import { formatCall, isNone, stripTags } from '../_shared/ai.ts'
import { dmOwner, type Draft, sendDraft } from '../_shared/publish.ts'
import { renderCalendar } from './calendar.ts'
import { RACE_TYPES, raceName } from '../_shared/race-types.ts'
import { type Carry, type Next, readCarry, relay, searchStep } from '../_shared/news.ts'
import { makeRacingNews, publishDailyRacingNews, racingThread } from './news.ts'
import { flagOf } from './flags.ts'
import { isStandingLine, parseStandings, renderStandingsPng, type StKind } from './standings-image.ts'
import { teamOf } from './teams.ts'

const NL = String.fromCharCode(10)

// -- Rubriques avec recherche + mise en forme ------------------
type RType = 'essais' | 'qualifs' | 'qualifssprint' | 'sprint' | 'course' | 'we' | 'constructeurs'

function searchPrompt(sportLong: string, type: RType): string {
  const base = 'Use Google Search to find accurate, up-to-date facts. Report ONLY verified facts, in English, as raw notes (no styling). If you genuinely cannot find the information, reply with exactly: NONE.' + NL + NL
  const q: Record<RType, string> = {
    essais: 'Find the results and highlights of the most recent ' + sportLong + ' FREE PRACTICE sessions of the current or upcoming race weekend (usually held on Friday). Who was fastest, notable lap times, incidents, surprises, weather.',
    qualifs: 'Find the QUALIFYING results that set the grid for the MAIN Grand Prix (the standard qualifying, usually Saturday) of the most recent ' + sportLong + ' race weekend. Give the FULL qualifying classification in order (position, driver/rider name + team, and pole time or gaps), plus key highlights (surprises, crashes, penalties). Do NOT report the sprint qualifying/shootout here.',
    qualifssprint: 'Find the SPRINT QUALIFYING results (the session that sets the grid for the SPRINT race - in F1 called Sprint Shootout / Sprint Qualifying) of the most recent ' + sportLong + ' sprint race weekend. Give the FULL classification in order (position, driver/rider name + team, and time or gaps), plus key highlights. If this race weekend has NO sprint format, reply with exactly: NONE.',
    sprint: 'Find the results of the most recent ' + sportLong + ' SPRINT race. Give the winner, the podium, and the finishing order (top positions with name + team), plus key highlights and incidents.',
    course: 'Find the results of the most recent ' + sportLong + ' main RACE (Grand Prix). Give the winner, the podium, and the finishing order (top positions with name + team), plus key highlights and incidents.',
    we: 'TWO things about ' + sportLong + '. (1) The NEXT upcoming race weekend: the Grand Prix name and circuit/location (city, country), and the FULL session schedule for each day (practice, qualifying, sprint if any, race) with their start times, converted to UTC. (2) The CURRENT ' + sportLong + ' World Drivers/Riders Championship standings AS OF TODAY: the FULL classification IN ORDER with, for EACH entry, the position, the driver/rider FULL name (first + last), their team/constructor NAME, and their points total. Label this section STANDINGS and keep every position.',
    constructeurs: 'Find the CURRENT ' + sportLong + " Constructors'/Manufacturers' Championship standings AS OF TODAY: the FULL classification IN ORDER with, for EACH constructor/team, the position, the constructor/team NAME, their points total, AND the names of that team's TWO regular race drivers/riders (for a manufacturer, its two leading works riders). Give each driver/rider as first-name INITIAL + last name. Label this STANDINGS and keep every position.",
  }
  // La couleur suit l'ecurie : une moto satellite ne doit pas passer pour l'equipe officielle.
  const teams = sportLong === 'MotoGP' && type !== 'constructeurs' && type !== 'essais' ? ' For EACH rider give the actual TEAM he races for this season, not only the bike brand: a satellite team (for example Gresini, VR46, Pramac, LCR, Trackhouse, Tech3) must be named as such.' : ''
  return base + q[type] + teams
}

function formatPrompt(lang: 'English' | 'French', sportShort: string, type: RType, facts: string): string {
  const satellites = sportShort === 'MotoGP' && type !== 'constructeurs' ? ['- Team = the rider\'s real team from the facts, in short ("Ducati", "Gresini", "VR46", "LCR Honda", "Tech3"...), never the bike brand alone for a satellite team.'] : []
  // Meme modele de classement pour F1 et MotoGP : pilote - ecurie - points.
  // (Telegram n'affiche pas de vrais logos dans un message texte.)
  const standingsFmt = '<rank emoji> <first-name initial>. <Last name>, <Team> - <points>p'
  // Les points doivent s'afficher en entiers : "208p" et jamais "208.00p".
  const task: Record<RType, string> = {
    essais: 'Write a punchy summary of the PRACTICE highlights. HARD LIMIT: 280 characters. Lead with the standout fact (fastest driver/rider + key moment). No standings.',
    qualifs: 'Write TWO blocks: (1) a short punchy preamble, MAX 280 CHARACTERS, with the key highlights and who took pole; then a blank line; then (2) the FULL qualifying classification, ONE line per position, each line STARTING with the position as keycap number emojis, like "1️⃣ Name (Team) - time/gap", then "2️⃣ ...", "3️⃣ ...". Use 🔟 for tenth; for positions above ten combine digit emojis (e.g. 1️⃣1️⃣, 1️⃣2️⃣). Never write "P1"/"P2".',
    qualifssprint: 'Write TWO blocks: (1) a short punchy preamble, MAX 280 CHARACTERS, with the key highlights and who took sprint pole; then a blank line; then (2) the FULL sprint qualifying classification, ONE line per position, each line STARTING with the position as keycap number emojis, like "1️⃣ Name (Team) - time/gap", then "2️⃣ ...". Use 🔟 for tenth; above ten combine digit emojis (e.g. 1️⃣1️⃣). Never write "P1"/"P2".',
    sprint: 'Write TWO blocks: (1) a short preamble, MAX 280 CHARACTERS, with the highlights and the winner; then a blank line; then (2) the finishing order, ONE line per position, each line STARTING with the position as keycap number emojis, like "1️⃣ Name (Team)", then "2️⃣ ...". Use 🔟 for tenth; above ten combine digit emojis (e.g. 1️⃣1️⃣). Never write "P1"/"P2".',
    course: 'Write TWO blocks: (1) a short preamble, MAX 280 CHARACTERS, with the race highlights and the winner; then a blank line; then (2) the finishing order, ONE line per position, each line STARTING with the position as keycap number emojis, like "1️⃣ Name (Team)", then "2️⃣ ...". Use 🔟 for tenth; above ten combine digit emojis (e.g. 1️⃣1️⃣). Never write "P1"/"P2".',
    we: 'Write the upcoming ' + sportShort + ' race weekend, THEN the current world standings. Plain text, follow this STRUCTURE EXACTLY: '
      + '(1) A line "📍 <circuit name> <country FLAG emoji>" (one space after the pin, e.g. "📍 Silverstone Circuit 🇬🇧"). '
      + '(2) The next line "🏆 <Grand Prix name>" (e.g. "🏆 Great Britain GP" / "🏆 GP de Grande-Bretagne"). '
      + '(3) A blank line. '
      + '(4) The schedule GROUPED BY DAY, in chronological order. For EACH day that has sessions: first a line "📅 <Weekday> • <day number> <Month>" (e.g. "📅 Friday • 9 August" / "📅 Vendredi • 9 août"), then directly below it ONE line per session formatted "🕐 <HH:MM> UTC — <Session name>" using 24-hour UTC times (e.g. "🕐 08:45 UTC — FP1"). IMPORTANT: the MAIN RACE session line (and only it) MUST start with "🏁" instead of "🕐" (e.g. "🏁 12:00 UTC — Race"). Separate each day block from the next with ONE blank line. '
      + '(5) A blank line, then a header line exactly "🏆 World Championship". '
      + '(6) Then the FULL current standings from the facts, ONE line per driver/rider IN ORDER, each line STARTING with the position as keycap number emojis (1️⃣ 2️⃣ 3️⃣ …, 🔟 for tenth, and combine digits above ten e.g. 1️⃣1️⃣, 1️⃣2️⃣), formatted EXACTLY like this: "' + standingsFmt + '". For the driver/rider name use ONLY the first-name INITIAL + "." + the FULL last name (e.g. "K. Antonelli", "L. Hamilton"). '
      + 'Keep the exact order, teams and points from the facts. Write the points as WHOLE INTEGERS with NO decimals and NO trailing ".0"/".00" (e.g. "208p", never "208.00p"; "87p", never "87.0p"). Shorten these team names: "Racing Bulls" -> "Racing B.", "Aston Martin" -> "Aston M.", "Red Bull" -> "Red B.". NO 280-character limit here.',
    constructeurs: "Write ONLY the constructors' standings, with NO preamble and NO extra text. ONE line per constructor IN ORDER, each line STARTING with the position as keycap number emojis (1️⃣ 2️⃣ 3️⃣ …, 🔟 for tenth, and combine digits above ten e.g. 1️⃣1️⃣), formatted EXACTLY like this: \"<rank emoji> <Constructor/Team> - <points>p | <Driver1> & <Driver2>\". Use the driver/rider first-name INITIAL + \".\" + full last name (e.g. \"1️⃣ McLaren - 512p | L. Norris & O. Piastri\"). Write the points as WHOLE INTEGERS with no decimals. Shorten these team names: \"Racing Bulls\" -> \"Racing B.\", \"Aston Martin\" -> \"Aston M.\", \"Red Bull\" -> \"Red B.\". Keep the exact order and points from the facts. NO 280-character limit.",
  }
  return [
    'You are a clear, reliable motorsport reporter for a Telegram community. Plain, natural language.',
    'Below are VERIFIED FACTS (already researched) about ' + sportShort + ':',
    '---',
    facts,
    '---',
    'Write the final Telegram message IN ' + lang.toUpperCase() + '.',
    task[type],
    '',
    'RULES:',
    '- Base it ONLY on the facts above. NEVER invent names, positions, times or results.',
    '- Do NOT add any title or hook (a header is added automatically). No markdown, plain text.',
    '- Keep driver/rider and team names, numbers and times exactly as in the facts.',
    ...satellites,
    '- If the facts are NONE or clearly insufficient, reply with exactly: NONE',
    '',
    'Output ONLY the final message (or NONE).',
  ].join(NL)
}

const HOOK_EN: Record<RType, string> = {
  essais: 'Practice highlights', qualifs: 'Qualifying', qualifssprint: 'Sprint Qualifying',
  sprint: 'Sprint race', course: 'Race', we: 'Next race weekend',
  constructeurs: "Constructors' Championship",
}
const HOOK_FR: Record<RType, string> = {
  essais: 'Essais : temps forts', qualifs: 'Qualifications', qualifssprint: 'Qualifs Sprint',
  sprint: 'Course Sprint', course: 'Course', we: 'Prochain week-end',
  constructeurs: 'Classement constructeurs',
}

function raceHeader(type: RType, lang: 'en' | 'fr', sportShort: string, sportEmoji: string): string {
  if (type === 'we') return sportEmoji + ' ' + sportShort + ' | ' + (lang === 'en' ? 'Next Race' : 'Prochaine course') + ' 🏁'
  return sportEmoji + ' ' + sportShort + ' — ' + (lang === 'en' ? HOOK_EN[type] : HOOK_FR[type])
}

// Sessions dont le classement s'affiche en PNG (et disparaît du texte).
const IMG_CFG: Partial<Record<RType, { kind: StKind; subtitle: string }>> = {
  we: { kind: 'we', subtitle: 'World Championship' },
  course: { kind: 'course', subtitle: 'Race classification' },
  sprint: { kind: 'course', subtitle: 'Sprint classification' },
  qualifs: { kind: 'course', subtitle: 'Qualifying' },
  qualifssprint: { kind: 'course', subtitle: 'Sprint qualifying' },
  constructeurs: { kind: 'constructors', subtitle: "Constructors' Championship" },
}
// Retire le bloc classement du texte (lignes en keycap + en-tête « 🏆 … »).
// Le classement ne vit plus que dans le PNG (langue-neutre, pas de traduction).
function stripStandings(text: string): string {
  const kept = (text || '').split(NL).filter((l) => {
    const t = l.trim()
    if (isStandingLine(l)) return false
    // On retire l'en-tête du classement (mais PAS la ligne « 🏆 <Nom du GP> »).
    if (/world championship/i.test(t) || /championnat du monde/i.test(t)) return false
    return true
  })
  return kept.join(NL).replace(/\n{3,}/g, NL + NL).trim()
}
// Raccourcit les noms d'écuries trop longs (garanti, en plus de la consigne IA).
function shortenTeams(s: string): string {
  return (s || '').split('Racing Bulls').join('Racing B.').split('Aston Martin').join('Aston M.').split('Red Bull').join('Red B.')
    // Points en entiers : "208.00p" / "87.0 p" -> "208p" / "87p".
    .replace(/(\d+)\.\d+(\s*p\b)/g, '$1$2')
}


// -- Coeur : prepare le brouillon d'une commande ---------------
// table : ce qui est dessine, pour l'essai a blanc.
interface Prepared { draft: Draft | null; error: string; trace: string[]; next?: Next; table?: string[] }
async function prepare(command: string, carry: Carry): Promise<Prepared> {
  const isF1 = command.startsWith('f1')
  const sportShort = isF1 ? 'F1' : 'MotoGP'
  const sportEmoji = isF1 ? '🏎️' : '🏍️'
  const type = command.slice(2)
  const threadId = racingThread(isF1)
  const label = raceName(command.slice(0, 2), type)
  const ko = (error: string, trace: string[] = [], next?: Next): Prepared => ({ draft: null, error, trace, next })

  if (type === 'prog') {
    const { png, year, list } = await renderCalendar(isF1)
    if (!png) return ko(list.length ? 'image indisponible' : 'calendrier indisponible')
    const n = list.length, s = list.filter((w) => w.sprint).length
    return { error: '', trace: [year + ': ' + n + ' week-ends'], table: list.map((w) => [w.start, w.end, w.name, w.place, flagOf(w.name, w.place, w.iso) || 'SANS DRAPEAU', w.sprint ? 'sprint' : ''].join(' | ')), draft: {
      en: sportEmoji + ' ' + sportShort + ' ' + year + ' — ' + n + ' race weekend' + (n > 1 ? 's' : '') + ' left, ' + s + ' with a sprint 🏁',
      fr: sportEmoji + ' ' + sportShort + ' ' + year + ' — ' + n + ' week-end' + (n > 1 ? 's' : '') + ' de course à venir, dont ' + s + ' avec sprint 🏁',
      html: false, threadId, photo: { bytes: png, mime: 'image/png' }, visual: true, label } }
  }

  const t = type as RType
  const step = await searchStep(searchPrompt(isF1 ? 'Formula 1' : 'MotoGP', t), 'demand', carry)
  const found = step.found
  if (!found) return ko('recherche indisponible', step.trace, step.next)
  if (isNone(found.text)) return ko('aucune info trouvée (course pas encore courue ?)', found.trace)
  const en = shortenTeams(await formatCall(formatPrompt('English', sportShort, t, found.text), 0.3))
  if (isNone(en)) return ko('mise en forme impossible', found.trace)
  // Classement constructeurs : image seule, la langue n'y change rien.
  const frRaw = t === 'constructeurs' ? en : shortenTeams(await formatCall(formatPrompt('French', sportShort, t, found.text), 0.3))
  const fr = isNone(frRaw) ? en : frRaw
  const cfg = IMG_CFG[t]
  const png = cfg ? await renderStandingsPng(en, cfg.kind, isF1, sportShort, cfg.subtitle) : null
  const full = (lang: 'en' | 'fr', body: string) => [raceHeader(t, lang, sportShort, sportEmoji), body].filter(Boolean).join(NL + NL)
  // Avec l'image, le classement sort du texte ; sans image (ou legende trop
  // longue pour Telegram), il reste ecrit en entier.
  let enMsg = full('en', stripStandings(en)), frMsg = full('fr', stripStandings(fr))
  const visual = !!png && enMsg.length <= 1024 && frMsg.length <= 1024
  if (!visual) { enMsg = full('en', en); frMsg = full('fr', fr) }
  const table = cfg ? parseStandings(en, cfg.kind).map((r) => [r.pos, r.name, r.team + ' = ' + teamOf(r.team, isF1).name, r.points || r.extra || '', r.sub || ''].join(' | ')) : []
  return { error: '', trace: found.trace, table, draft: { en: enMsg, fr: frMsg, html: false, threadId, photo: visual ? { bytes: png!, mime: 'image/png' } : null, visual, pin: t === 'we', label } }
}
async function runCommand(token: string, command: string, carry: Carry): Promise<void> {
  const name = raceName(command.slice(0, 2), command.slice(2))
  const { draft, error, trace, next } = await prepare(command, carry)
  console.log('racing[' + command + ']', error || 'brouillon pret', trace.join(' / '))
  if (draft) { await sendDraft(token, draft); return }
  if (next && await relay('racing', { command }, next)) {
    if (next.waitMs && next.carry.retry === 1 && !next.carry.wait) await dmOwner(token, '⏳ ' + name + ' : les modèles de recherche sont saturés, je continue d\'essayer.')
    return
  }
  await dmOwner(token, name + ' : ' + error + '. Réessaie plus tard avec /postauto.')
}

// -- Point d'entree --------------------------------------------
Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
  const token = Deno.env.get('BOT_TOKEN')
  if (!token) return new Response('missing config', { status: 500 })
  let body: any = {}
  try { body = await req.json() } catch { /* corps invalide */ }
  const command = String(body?.command || '').toLowerCase().replace(/[^a-z0-9]/g, '')
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o, null, 2), { status, headers: { 'Content-Type': 'application/json' } })
  const daily = body?.action === 'daily_news'
  if (!daily && !(/^(f1|gp)/.test(command) && Object.hasOwn(RACE_TYPES, command.slice(2)))) return json({ error: 'unknown command', command }, 400)

  // Essai a blanc : genere tout, ne publie ni n'enregistre rien.
  if (body?.dryRun === true) {
    if (daily) { const { picture, ...n } = await makeRacingNews('any', readCarry(null)); return json({ ...n, image: picture?.url || '' }) }
    const { draft, error, trace, table } = await prepare(command, readCarry(null))
    const photo = draft?.photo
    return json({ command, error, trace, table, en: stripTags(draft?.en || ''), fr: stripTags(draft?.fr || ''), visual: draft?.visual, pngBytes: photo && 'bytes' in photo ? photo.bytes.length : 0 })
  }
  const bg = (daily ? publishDailyRacingNews(token, readCarry(body?.carry)) : runCommand(token, command, readCarry(body?.carry))).catch(async (e) => {
    console.error('racing bg exception', String(e))
    if (!daily) await dmOwner(token, raceName(command.slice(0, 2), command.slice(2)) + ' : erreur inattendue, réessaie avec /postauto.')
  })
  ;(globalThis as any).EdgeRuntime?.waitUntil?.(bg)
  return new Response('accepted', { status: 202 })
})
