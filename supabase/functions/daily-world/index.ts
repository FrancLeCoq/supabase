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
//    fr_morning, fr_eu, fr_evening                       -> French Coop (FR)
//
//  Securite : header x-cron-secret == CRON_SECRET.
// ================================================================
import { buildNews } from '../_shared/ai.ts'
import { focusOn, off } from '../_shared/feeds.ts'
import { type Carry, closeJob, findStory, type Next, published, readCarry, relay } from '../_shared/news.ts'
import type { Beat } from '../_shared/press.ts'
import { themePhoto } from '../_shared/theme-photo.ts'
import { logTopic, markSent, type Photo, sendDraft, withCredit } from '../_shared/publish.ts'
import { publishNews } from '../_shared/social.ts'

const NL = String.fromCharCode(10)
const WORLD_THREAD = 1489          // World Roost
const FRENCH_COOP_THREAD = 2290    // French Coop

// Rubrique -> cle du rapport quotidien + consigne de recherche.
const SLOTS: Record<string, { job: string; beat: Beat; directive: string }> = {
  wr_morning: {
    job: 'world-morning', beat: 'world',
    directive: "Recherche l'actualité INTERNATIONALE majeure des 12 dernières heures. Classe en premier l'événement ayant le plus fort impact potentiel mondial.",
  },
  wr_eco: {
    job: 'world-eco', beat: 'eco',
    directive: "Recherche les actualités ÉCONOMIQUES mondiales des 24 dernières heures. Choisis la plus importante en termes d'impact sur les marchés ou l'économie mondiale.",
  },
  wr_midday: {
    job: 'world-midday', beat: 'world',
    directive: "Recherche la plus grosse actualité INTERNATIONALE des 24 dernières heures (portée mondiale, tous continents). Si l'actu concerne un pays en particulier, précise-le impérativement pour que ce soit clair.",
  },
  wr_tech: {
    job: 'world-tech', beat: 'tech',
    directive: "Recherche la principale actualité TECH des 24 dernières heures. PRIORITÉ ABSOLUE à l'IA : si un nouveau MODÈLE d'IA plus puissant est sorti ou qu'un modèle a évolué (nouvelle version, capacités, benchmarks), c'est LE sujet à placer en premier — annonce-le clairement. Les autres actus IA viennent ensuite, puis l'ESPACE et les autres nouvelles technologies.",
  },
  wr_evening: {
    job: 'world-evening', beat: 'world',
    directive: "Recherche l'actualité INTERNATIONALE la plus FRAÎCHE de cette FIN DE JOURNÉE (dernières 6 à 8 heures) : le fait marquant le plus récent, à fort impact mondial.",
  },
  fr_morning: {
    job: 'fr-morning', beat: 'france',
    directive: "Recherche LA plus grosse actualité FRANÇAISE (France) des dernières 24 heures : politique, société, économie, faits marquants. Choisis l'événement au plus fort impact pour le public français.",
  },
  fr_eu: {
    job: 'fr-eu', beat: 'europe',
    directive: "Recherche LA plus grosse actualité de l'UNION EUROPÉENNE des dernières 24 heures (institutions UE, décisions de Bruxelles, actualité d'un État membre à portée européenne). Choisis l'événement au plus fort impact européen.",
  },
  fr_evening: {
    job: 'fr-evening', beat: 'france',
    directive: "Recherche LA plus grosse actualité FRANÇAISE (France) des dernières 24 heures qui marque cette fin de journée. Choisis l'événement au plus fort impact pour le public français.",
  },
}

// == RUBRIQUES (wr_morning..wr_evening) ========================
function searchPromptWorld(directive: string): string {
  return [
    "Tu es un chercheur d'actualité pour une chaîne Telegram grand public FRANCOPHONE.",
    directive,
    "Un fait divers local (crime, accident, incendie, procès) passe après tout sujet national ou mondial, sauf s'il est devenu un sujet national : réaction du gouvernement, débat dans tout le pays, bilan exceptionnel, une de tous les grands médias.",
    "Rapporte les FAITS VÉRIFIÉS trouvés : quoi, où, qui, chiffres/dates clés, pourquoi c'est important, et le média source. 3 à 6 lignes factuelles courtes, sans mise en forme.",
    'Si tu ne trouves vraiment aucune actu réelle, réponds exactement : NONE',
  ].join(NL)
}

const areaOf = (slot: string) => slot.startsWith('fr_') ? 'fr' : 'world'   // rubrique de /stop et /focus
interface Post { ok: boolean; en: string; fr: string; photo: Photo; imageUrl: string; logText: string; reason: string; trace: string[]; next?: Next; job?: number; review?: boolean; credit?: string; tag?: { en: string; fr: string } }
const fail = (reason: string, trace: string[] = []): Post => ({ ok: false, en: '', fr: '', photo: null, imageUrl: '', logText: '', reason, trace })

async function generateNews(slot: string, carry: Carry, dry: boolean): Promise<Post> {
  const s = await findStory({ carry, job: dry ? undefined : { fn: 'daily-world', body: { kind: slot } }, mode: 'scheduled', topic: 'general news', covered: await published('news'), prompt: searchPromptWorld(SLOTS[slot].directive), press: { beat: SLOTS[slot].beat, brief: SLOTS[slot].directive, focus: await focusOn(areaOf(slot)), focusBeat: areaOf(slot) === 'fr' ? 'france' : 'world' } })
  if (!s.ok) return { ...fail(s.reason, s.trace), next: s.next }
  return { ok: true, en: s.en, fr: s.fr, photo: s.picture, imageUrl: s.picture?.url || '', logText: s.logText, reason: '', trace: s.trace, job: s.job, review: s.review, credit: s.picture?.credit || '', tag: s.tag }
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
    if (preview.send) await sendDraft(token, { en: withCredit(text(preview.en), photo?.credit), fr: withCredit(text(preview.fr), photo?.credit), threadId: preview.thread || WORLD_THREAD, photo, logSlot: '', label: 'essai photo' })
    return new Response(JSON.stringify({ url: photo?.url, credit: photo?.credit, kb: Math.round((photo?.bytes.length || 0) / 1024), trace }, null, 2), { status: 200 })
  }
  if (!SLOTS[kind]) return new Response('unknown kind', { status: 400 })
  const generate = () => generateNews(kind, carry, dryRun)

  if (dryRun) {
    const { photo: _photo, ...r } = await generate()
    return new Response(JSON.stringify({ kind, ...r }, null, 2), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }

  // /stop : une recherche deja commencee s'arrete aussi.
  if (await off(areaOf(kind))) { await closeJob(carry.job); return new Response('stopped') }
  const bg = (async () => {
    try {
      const r = await generate()
      if (!r.ok) { console.error('daily-world[' + kind + '] echec:', r.reason, r.trace.join(' / ')); if (r.next) await relay('daily-world', { kind }, r.next); return }
      const french = kind.startsWith('fr_')
      if (!await closeJob(r.job)) return   // deja publie par une autre execution
      const threadId = french ? FRENCH_COOP_THREAD : WORLD_THREAD
      if (r.review) {
        await sendDraft(token, { en: r.en, fr: r.fr, threadId, home: french ? 'fr' : 'en', photo: r.photo, tag: r.tag, logSlot: kind, logText: r.logText, label: '⚠️ ' + (french ? 'French Coop' : 'World Roost') + ' — aucun article retrouvé, à toi de valider' })
        console.log('daily-world[' + kind + '] a valider par le owner', r.trace.join(' / ')); return
      }
      // Les reseaux : 5 a 40 min plus tard.
      if (!await publishNews(token, areaOf(kind), { threadId, home: french ? 'fr' : 'en', photo: r.photo, tag: r.tag, credit: r.credit, en: r.en, fr: r.fr })) { console.error('daily-world[' + kind + '] envoi Telegram refuse, ou rubrique arretee'); return }
      await logTopic(kind, r.logText, r.imageUrl, r.credit)
      await markSent(SLOTS[kind].job)
      console.log('daily-world[' + kind + '] poste, photo:', !!r.photo, r.trace.join(' / '))
    } catch (e) { console.error('daily-world[' + kind + '] exception:', String(e)) }
  })()
  ;(globalThis as any).EdgeRuntime?.waitUntil?.(bg)
  return new Response('accepted', { status: 202 })
})
