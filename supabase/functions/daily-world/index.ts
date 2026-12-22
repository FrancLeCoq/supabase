// ================================================================
//  daily-world - actus programmees World Roost + French Coop.
//
//  A) RECHERCHE web : Gemini 2.5 Flash-Lite, repli Gemma (_shared/ai.ts)
//  B) REDACTION     : Gemini 3.5 Flash-Lite, repli 3.1 — EN et FR separes
//  C) PHOTO         : image de l'article cite (_shared/article-image.ts),
//                     jamais stockee. Pas de photo pertinente -> texte seul.
//
//  Format epure : "🚨 accroche" + explication. Ni titre, ni rubrique, ni avis.
//
//  Rubriques (pg_cron, corps {"kind":"..."}) :
//    wr_morning, wr_eco, wr_midday, wr_tech, wr_evening  -> World Roost (EN)
//    wr_night                                            -> recap du jour
//    fr_morning, fr_eu, fr_evening                       -> French Coop (FR)
//
//  Securite : header x-cron-secret == CRON_SECRET.
// ================================================================
import { buildNews, esc, formatCall, stripTags } from '../_shared/ai.ts'
import { type Carry, closeJob, findStory, type Next, readCarry, relay } from '../_shared/news.ts'
import { themePhoto } from '../_shared/theme-photo.ts'
import { dmOwnerCopy, logTopic, markSent, type Photo, postI18n, recentTopics, sendDraft, type Topic, withCredit } from '../_shared/publish.ts'
import { queueThreads } from '../_shared/threads.ts'

const NL = String.fromCharCode(10)
const WORLD_THREAD = 1489          // World Roost
const FRENCH_COOP_THREAD = 2290    // French Coop

// Rubrique -> cle du rapport quotidien + consigne de recherche.
const SLOTS: Record<string, { job: string; directive: string }> = {
  wr_morning: {
    job: 'world-morning',
    directive: "Recherche l'actualité INTERNATIONALE majeure des 12 dernières heures. Sélectionne UNIQUEMENT l'événement ayant le plus fort impact potentiel mondial.",
  },
  wr_eco: {
    job: 'world-eco',
    directive: "Recherche les actualités ÉCONOMIQUES mondiales des 24 dernières heures. Choisis la plus importante en termes d'impact sur les marchés ou l'économie mondiale.",
  },
  wr_midday: {
    job: 'world-midday',
    directive: "Recherche la plus grosse actualité INTERNATIONALE des 24 dernières heures (portée mondiale, tous continents). Si l'actu concerne un pays en particulier, précise-le impérativement pour que ce soit clair.",
  },
  wr_tech: {
    job: 'world-tech',
    directive: "Recherche la principale actualité TECH des 24 dernières heures. PRIORITÉ ABSOLUE à l'IA : si un nouveau MODÈLE d'IA plus puissant est sorti ou qu'un modèle a évolué (nouvelle version, capacités, benchmarks), c'est LE sujet à retenir — annonce-le clairement. Ne traite l'ESPACE ou les autres nouvelles technologies QUE s'il n'y a AUCUNE actu IA pertinente sur la période.",
  },
  wr_evening: {
    job: 'world-evening',
    directive: "Recherche l'actualité INTERNATIONALE la plus FRAÎCHE de cette FIN DE JOURNÉE (dernières 6 à 8 heures) : le développement marquant le plus récent, à fort impact mondial. Prends la meilleure actu du moment, même si le sujet est lié à un événement plus large déjà connu (donne l'angle le plus récent).",
  },
  fr_morning: {
    job: 'fr-morning',
    directive: "Recherche LA plus grosse actualité FRANÇAISE (France) des dernières 24 heures : politique, société, économie, faits marquants. Choisis l'événement au plus fort impact pour le public français.",
  },
  fr_eu: {
    job: 'fr-eu',
    directive: "Recherche LA plus grosse actualité de l'UNION EUROPÉENNE des dernières 24 heures (institutions UE, décisions de Bruxelles, actualité d'un État membre à portée européenne). Choisis l'événement au plus fort impact européen.",
  },
  fr_evening: {
    job: 'fr-evening',
    directive: "Recherche LA plus grosse actualité FRANÇAISE (France) des dernières 24 heures qui marque cette fin de journée. Choisis l'événement au plus fort impact pour le public français.",
  },
}

// == RUBRIQUES (wr_morning..wr_evening) ========================
function searchPromptWorld(directive: string, covered: string[]): string {
  const dedup = covered.length
    ? NL + "DEJA COUVERT SUR LES 36 DERNIERES HEURES (ci-dessous). Prefere FORTEMENT un SUJET VRAIMENT DIFFERENT (autre evenement/pays/dossier, pas le meme sous un autre angle). Tu ne peux revenir sur l'un de ces sujets QUE s'il y a un developpement SIGNIFICATIF et VRAIMENT NOUVEAU depuis. Sinon, ne le repete pas." + NL + covered.map((s) => '- ' + s).join(NL) + NL
    : ''
  return [
    "Tu es un chercheur d'actualité pour une chaîne Telegram grand public FRANCOPHONE.",
    directive,
    dedup,
    "Rapporte les FAITS VÉRIFIÉS trouvés : quoi, où, qui, chiffres/dates clés, pourquoi c'est important, et le média source. 3 à 6 lignes factuelles courtes, sans mise en forme.",
    'Si tu ne trouves vraiment aucune actu réelle, réponds exactement : NONE',
  ].join(NL)
}

interface Post { ok: boolean; en: string; fr: string; photo: Photo; imageUrl: string; logText: string; reason: string; trace: string[]; next?: Next; job?: number; review?: boolean; credit?: string }
const fail = (reason: string, trace: string[] = []): Post => ({ ok: false, en: '', fr: '', photo: null, imageUrl: '', logText: '', reason, trace })

async function generateNews(slot: string, carry: Carry, dry: boolean): Promise<Post> {
  // Anti-doublon : 36 h glissantes (6 h pour l'actu de fin de journee, qui
  // peut prolonger un sujet du matin).
  const covered = await recentTopics(slot.startsWith('fr_') ? 'like.fr_*' : 'like.wr_*', slot === 'wr_evening' ? 6 : 36)
  const s = await findStory({ carry, job: dry ? undefined : { fn: 'daily-world', body: { kind: slot } }, mode: 'scheduled', topic: 'general news', covered: covered.map((t) => t.summary), prompt: (c) => searchPromptWorld(SLOTS[slot].directive, c) })
  if (!s.ok) return { ...fail(s.reason, s.trace), next: s.next }
  return { ok: true, en: s.en, fr: s.fr, photo: s.picture, imageUrl: s.picture?.url || '', logText: s.logText, reason: '', trace: s.trace, job: s.job, review: s.review, credit: s.picture?.credit || '' }
}

// == RECAP DU JOUR (wr_night, sans recherche) ==================
function dayReviewPrompt(lang: 'English' | 'French', topics: Topic[]): string {
  return [
    'You are a reliable news editor. Write the end-of-day news recap IN ' + lang.toUpperCase() + ' for a general audience, in plain, natural language.',
    '', "Today's stories:",
    topics.map((t, i) => (i + 1) + '. ' + t.summary).join(NL),
    '',
    'Output EXACTLY these two lines (nothing else):',
    'TOP: <number of the biggest story> | <that story in ONE short sentence, no emoji>',
    'BRIEF: <flag or emoji> <other story, one short clause> | <flag or emoji> <other story> | ...',
    '',
    'RULES:',
    '- BRIEF = the OTHER stories only (2 to 5 items), separated by " | ". Name the country concerned.',
    '- Use ONLY the stories above. NEVER invent. Neutral: no opinion, no commentary.',
    '- Keep the markers TOP: and BRIEF: in English.',
  ].join(NL)
}
function parseReview(s: string): { num: number; text: string } | null {
  let num = 0, big = '', briefs: string[] = []
  for (const raw of (s || '').split(NL)) {
    const line = raw.trim()
    const top = line.match(/^TOP\s*:\s*#?(\d+)\s*[|.:-]\s*(.+)$/i)
    if (top) { num = Number(top[1]); big = top[2].trim() }
    else if (/^BRIEF\s*:/i.test(line)) briefs = line.replace(/^BRIEF\s*:/i, '').split('|').map((x) => x.trim()).filter(Boolean)
  }
  if (!big) return null
  return { num, text: '🚨 ' + esc(big) + (briefs.length ? NL + NL + briefs.map(esc).join(NL) : '') }
}
async function generateNight(): Promise<Post> {
  const topics = await recentTopics('like.wr_*')
  if (!topics.length) return fail('aucune actu du jour')
  const en = parseReview(await formatCall(dayReviewPrompt('English', topics)))
  const fr = parseReview(await formatCall(dayReviewPrompt('French', topics)))
  const main = en || fr
  if (!main) return fail('recap: structure vide')
  // Photo : celle deja trouvee pour l'actu principale (simple lien, relu par Telegram).
  const top = topics[main.num - 1], imageUrl = top?.image_url || '', credit = imageUrl ? top?.image_credit || '' : ''
  return { ok: true, en: withCredit(main.text, credit), fr: withCredit((fr || main).text, credit), photo: imageUrl ? { url: imageUrl } : null, imageUrl, logText: '', reason: '', trace: [] }
}

// -- Point d'entree --------------------------------------------
Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
  const token = Deno.env.get('BOT_TOKEN')
  if (!Deno.env.get('GEMINI_API_KEY') || !token) return new Response('missing config', { status: 500 })

  let kind = '', dryRun = false, preview: any = null, carry = readCarry(null)
  try { const body = await req.json(); kind = String(body?.kind || ''); preview = body?.preview; dryRun = body?.dryRun === true; carry = readCarry(body?.carry) } catch { /* corps invalide */ }
  // Essai du choix de photo sur un texte deja ecrit (aucune recherche web).
  // send: true -> apercu envoye au owner, rien n'est publie.
  if (preview) {
    const trace: string[] = [], photo = await themePhoto(preview.en.join(NL), trace)
    const text = (t: string[]) => buildNews({ theme: '', head: t[0], summary: t[1] })
    if (preview.send) await sendDraft(token, { en: withCredit(text(preview.en), photo?.credit), fr: withCredit(text(preview.fr), photo?.credit), threadId: preview.thread || WORLD_THREAD, photo, logSlot: '', label: 'essai photo', threads: true })
    return new Response(JSON.stringify({ url: photo?.url, credit: photo?.credit, kb: Math.round((photo?.bytes.length || 0) / 1024), trace }, null, 2), { status: 200 })
  }
  const night = kind === 'wr_night'
  if (!night && !SLOTS[kind]) return new Response('unknown kind', { status: 400 })
  const generate = () => night ? generateNight() : generateNews(kind, carry, dryRun)

  if (dryRun) {
    const { photo: _photo, ...r } = await generate()
    return new Response(JSON.stringify({ kind, ...r }, null, 2), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }

  const bg = (async () => {
    try {
      const r = await generate()
      if (!r.ok) { console.error('daily-world[' + kind + '] echec:', r.reason, r.trace.join(' / ')); if (r.next) await relay('daily-world', { kind }, r.next); return }
      const french = kind.startsWith('fr_')
      if (!await closeJob(r.job)) return   // deja publie par une autre execution
      const threadId = french ? FRENCH_COOP_THREAD : WORLD_THREAD
      if (r.review) {
        await sendDraft(token, { en: r.en, fr: r.fr, threadId, home: french ? 'fr' : 'en', photo: r.photo, logSlot: kind, logText: r.logText, label: '⚠️ ' + (french ? 'French Coop' : 'World Roost') + ' — aucun article retrouvé, à toi de valider', threads: true })
        console.log('daily-world[' + kind + '] a valider par le owner', r.trace.join(' / ')); return
      }
      const { id, fileId } = await postI18n(token, { threadId, home: french ? 'fr' : 'en', photo: r.photo, en: r.en, fr: r.fr })
      if (!id) { console.error('daily-world[' + kind + '] envoi Telegram refuse'); return }
      await queueThreads(r.fr, fileId)   // Threads : toujours en francais, sans effet tant que le compte n'est pas relie
      if (night) await dmOwnerCopy(token, stripTags(r.en).replace(/\n\n📷[^\n]*$/, ''))   // copie pour X
      else await logTopic(kind, r.logText, r.imageUrl, r.credit)
      await markSent(night ? 'world-night' : SLOTS[kind].job)
      console.log('daily-world[' + kind + '] poste, photo:', !!r.photo, r.trace.join(' / '))
    } catch (e) { console.error('daily-world[' + kind + '] exception:', String(e)) }
  })()
  ;(globalThis as any).EdgeRuntime?.waitUntil?.(bg)
  return new Response('accepted', { status: 202 })
})
