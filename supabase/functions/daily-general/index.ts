// ================================================================
//  daily-general - messages "fun" de Francis le coq (Telegram).
//
//  EN RESERVE depuis janvier 2027 : les podcasts du matin et du soir ont pris
//  ces deux creneaux (fonction podcast). Plus aucun cron ne l'appelle.
//
//  Brique ISOLEE : si elle plante, Crypto/World/Hot/bot continuent.
//  Deux creneaux, corps {"kind":"..."} :
//    * gm_joke  07:00 Paris  -> bonjour, registre alterne chaque jour :
//                               blague / jeux / communaute
//    * gn       22:30 Paris  -> bonne nuit
//
//  Chaque message est genere NATIVEMENT dans chaque langue (pas une
//  traduction) pour que la blague reste drole : gemini-3.5-flash-lite (repli 3.1)
//  (500 RPD, pas de grounding = tres peu de quota).
//  La bonne nuit change de mise en scene chaque soir et evite les idees recentes.
//
//  Diffusion : dans LES DEUX groupes, topic "General" (sans thread) :
//    The Chicken Coop (General), EN + bouton « Translate in French ».
//
//  Securite : header x-cron-secret == CRON_SECRET.
// ================================================================

import { formatCall, proofread } from '../_shared/ai.ts'
import { off } from '../_shared/feeds.ts'
import { logTopic, markSent, postI18n, recentTopics } from '../_shared/publish.ts'

const NL = String.fromCharCode(10)

// Redaction commune : 3.5 Flash-Lite, repli 3.1, 2 tours (temperature elevee pour varier).
const generate = (prompt: string) => formatCall(prompt, 1.0)

// -- Prompts par langue ----------------------------------------
// Francis parle NORMALEMENT, comme une personne qui salue son groupe : pas de
// jeu de role de coq. Le bonjour alterne chaque jour (fuseau Paris) :
//   joke -> petite blague du quotidien | games -> clin d'oeil aux mini-jeux
//   community -> mot chaleureux pour la communaute (jamais de prix)
type GmTheme = 'joke' | 'games' | 'community'
// Numero du jour a Paris : fait tourner les themes.
const parisDay = () => Math.floor(Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date()) + 'T00:00:00Z') / 86400000)
function pickGmTheme(): GmTheme {
  const themes: GmTheme[] = ['joke', 'games', 'community']
  return themes[parisDay() % 3]
}
const VOICE = [
  'You write as Francis, who runs a friendly Telegram community. He talks like a normal, relaxed person: simple words, natural tone, light humour.',
  'He does NOT talk like a rooster: no rooster, hen, farm, feather, egg or crowing references, no animal puns, no "cocorico".',
]
const GM_THEME: Record<GmTheme, string> = {
  joke: 'TODAY: include ONE short, clean, genuinely funny everyday joke (work, coffee, weather, phones, weekends...).',
  games: 'TODAY: a light word about taking a break with one of the community mini-games. Suggest, never push.',
  community: 'TODAY: a warm word for the people in the group. No price talk, no numbers.',
}
function gmPrompt(lang: 'English' | 'French', theme: GmTheme): string {
  return [
    ...VOICE,
    'Write a short GOOD MORNING message to the group, IN ' + lang.toUpperCase() + '.',
    GM_THEME[theme],
    'RULES:',
    '- 2 to 4 short lines, MAX 320 characters total. 0 to 2 emojis.',
    '- No hashtags, no links, no financial talk.',
    '- Output ONLY the message.',
  ].join(NL)
}
// Une mise en scene par soir : le message la joue a fond.
const GN_SCENES = [
  'a dead-serious BREAKING NEWS flash about something ridiculous happening in a bedroom',
  'an F1 team radio exchange where the pit wall orders the driver to box, box for bed',
  'a flight captain announcing the departure to Dreamland (turbulence, seat belts, snacks)',
  'a weather forecast for the night (snoring gusts, blanket shortage, pillow warnings)',
  'the award ceremony of the day, with two or three absurd prizes for the group members',
  'the sheep you count are on strike and present their demands',
  'a live sports commentary of someone trying to plug in their phone in the dark',
  'the terms and conditions of the night, that nobody ever reads',
  'a nature documentary narrator observing a human who says "just one last video"',
  'a very bad negotiation between the reader and the fridge at midnight',
  'a customer review of the bed, five stars, with one petty complaint',
  'a MotoGP race start where the riders are all in pyjamas',
  'a recipe for the perfect night, with silly quantities',
  'the pillow finally speaks up and has a few things to say',
  'a lost and found notice for the hours of sleep that went missing',
]
function gnPrompt(lang: 'English' | 'French', scene: string, recent: string[]): string {
  return [
    ...VOICE,
    'Write the GOOD NIGHT message to the group, IN ' + lang.toUpperCase() + '. It must be REALLY funny: playful, silly, full of energy, with a real punchline that makes people reply.',
    "TONIGHT'S SCENE, play it fully: " + scene + '.',
    'RULES:',
    '- 3 to 6 short lines with line breaks, MAX 420 characters total. 3 to 5 well-placed emojis.',
    '- Each line is ONE short spoken sentence, 90 characters at most: set-up first, funny word last. Never explain the joke.',
    '- Concrete, everyday, surprising details. No clichés, no motivational talk, no "sweet dreams everyone" filler.',
    '- The LAST line literally says ' + (lang === 'French' ? '"bonne nuit"' : '"good night"') + ' to the group, still in the joke.',
    '- Clean humour, never mocking a person or a group. No first names, real people or brands: use funny descriptions instead.',
    ...(lang === 'French' ? ['- Think directly in French, with the humour and expressions French people really use. Speak to the group with "vous", or "tu" if you address one reader; never mix.'] : []),
    '- No hashtags, no links, no markdown, no financial talk.',
    ...(recent.length ? ['- Do not reuse the jokes of these recent messages:', ...recent.slice(-8).map((r) => '  * ' + r.replace(/\s+/g, ' '))] : []),
    '- Output ONLY the message.',
  ].join(NL)
}

// -- Point d'entree --------------------------------------------
Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })

  const geminiKey = Deno.env.get('GEMINI_API_KEY')
  const botToken = Deno.env.get('BOT_TOKEN')
  if (!geminiKey || !botToken) return new Response('missing config', { status: 500 })

  let kind: 'gm_joke' | 'gn' = 'gm_joke'
  let dryRun = false
  try {
    const body = await req.json()
    if (body && body.kind === 'gn') kind = 'gn'
    else if (body && body.kind === 'gm_joke') kind = 'gm_joke'
    if (body && body.dryRun === true) dryRun = true
  } catch { /* corps vide -> gm_joke */ }

  const recent = kind === 'gn' ? (await recentTopics('eq.gn', 240)).map((t) => t.summary) : []
  const scene = GN_SCENES[parisDay() % GN_SCENES.length]
  const gmTheme = pickGmTheme()   // meme registre pour EN et FR le meme jour
  const promptFor = (lang: 'English' | 'French') => (kind === 'gn') ? gnPrompt(lang, scene, recent) : gmPrompt(lang, gmTheme)

  if (dryRun) {
    const en = await generate(promptFor('English'))
    const fr = await generate(promptFor('French'))
    return new Response(JSON.stringify({ kind, en, fr }, null, 2), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }

  if (await off('general')) return new Response('stopped')   // /stop
  const bg = (async () => {
    try {
      // Les deux versions sont générées avant de poster (bascule pré-enregistrée).
      const [en, fr] = await proofread([await generate(promptFor('English')), await generate(promptFor('French'))])
      const enText = en || fr, frText = fr || en
      // EN (défaut) -> The Chicken Coop (General), bouton 🇬🇧/🇫🇷 pré-enregistré.
      // Poulailler supprimé : plus d'envoi FR séparé (FR via le bouton du Coop).
      if (!enText) { console.error('daily-general[' + kind + '] EN/FR vides'); return }
      const { id } = await postI18n(botToken, { threadId: 0, photo: null, html: false, en: enText, fr: frText })
      if (!id) { console.error('daily-general[' + kind + '] envoi Telegram refuse'); return }
      if (kind === 'gn') await logTopic('gn', enText)
      await markSent(kind === 'gn' ? 'franc-gn' : 'franc-gm-joke')
      console.log('daily-general[' + kind + '] poste', enText.slice(0, 500), '||', frText.slice(0, 500))
    } catch (e) { console.error('daily-general[' + kind + '] bg exception', String(e)) }
  })()
  ;(globalThis as any).EdgeRuntime?.waitUntil?.(bg)
  return new Response('accepted', { status: 202 })
})
