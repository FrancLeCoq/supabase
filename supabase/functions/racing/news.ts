// ================================================================
//  news.ts — actu F1 / MotoGP de 14h20 (cron) : la plus forte des deux, publiee directement.
//  A la demande : « Actu auto » de /postauto, fonction « breaking-news ». Les deux partagent la meme
//  memoire (daily_news_log) : une actu publiee ces 7 derniers jours ne revient que par un vrai complement (news.ts, COMPLEMENT).
// ================================================================
import type { Picture } from '../_shared/article-image.ts'
import { focusOn, stopped } from '../_shared/feeds.ts'
import { type Carry, closeJob, findStory, type Job, type Next, published, readCarry, relay } from '../_shared/news.ts'
import { RACING_BRIEF, RACING_DAYS } from '../_shared/press.ts'
import { enTitle, frTitle, type Tag, titled } from '../_shared/photo-title.ts'
import { logTopic, markSent, noCredit, postI18n, quietPhoto, sendDraft } from '../_shared/publish.ts'

const NL = String.fromCharCode(10)
const newsSlot = (isF1: boolean) => isF1 ? 'racing_f1_news' : 'racing_gp_news'
export const racingThread = (isF1: boolean) => isF1 ? 1631 : 2259

function prompt(sport: 'F1' | 'MotoGP' | 'any'): string {
  const name = sport === 'F1' ? 'Formula 1' : sport === 'MotoGP' ? 'MotoGP' : 'motorsport (Formula 1 OR MotoGP only)'
  return [
    'Use Google Search. Report ONLY verified facts, in English, as raw notes (no styling).',
    'Find the SINGLE freshest and MOST IMPACTFUL ' + name + ' story from the LAST ' + RACING_DAYS + ' DAYS (transfer, contract, team news, regulation, controversy, injury, result).',
    ...(sport === 'any' ? ['Compare the current news of BOTH championships and rank them together. Under the DATE line of each event, add a line that is exactly "SPORT: F1" or "SPORT: MotoGP".'] : []),
    'Give 3 to 6 short factual lines: who, what, when, key numbers, why it matters, and the media source.',
    'If you find nothing real, reply exactly: NONE',
  ].join(NL)
}
export interface RacingNews { ok: boolean; reason: string; isF1: boolean; en: string; fr: string; tag: Tag; logText: string; picture: Picture | null; trace: string[]; next?: Next; job?: number; review?: boolean; doubt?: string }
// Publiee sans relecture ; suit aussi les sujets de /focus.
export async function makeRacingNews(sport: 'F1' | 'MotoGP' | 'any', carry: Carry = readCarry(null), job?: Job): Promise<RacingNews> {
  const focus = (await Promise.all([...(sport !== 'MotoGP' ? ['f1'] : []), ...(sport !== 'F1' ? ['motogp'] : [])].map(focusOn))).flat()
  const s = await findStory({ carry, job, mode: 'scheduled', covered: await published('racing'), prompt: prompt(sport), maxAge: RACING_DAYS, press: { beat: sport === 'any' ? 'racing' : sport === 'F1' ? 'f1' : 'motogp', brief: RACING_BRIEF, focus },
    topic: sport === 'any' ? 'motorsport (Formula 1 / MotoGP) news' : sport === 'F1' ? 'Formula 1 news' : 'MotoGP news' })
  // 14h20 : le sport choisi est annonce en tete des faits, sinon deduit du texte.
  const tag = s.facts.match(/SPORT\W{0,6}(F1|Formula ?1|MotoGP)/i)?.[1] || (/motogp/i.test(s.facts) ? 'MotoGP' : 'F1')
  const { ok, reason, en, fr, tag: title, logText, picture, trace, next, review, doubt } = s
  return { ok, reason, isF1: sport === 'any' ? !/motogp/i.test(tag) : sport === 'F1', en, fr, tag: title, logText, picture, trace, next, review, doubt, job: s.job }
}
export async function publishDailyRacingNews(token: string, carry: Carry): Promise<void> {
  // /stop : un sport arrete laisse la place a l'autre ; les deux arretes, rien ne part.
  const off = await stopped(), sport = off.has('f1') ? off.has('motogp') ? '' : 'MotoGP' : off.has('motogp') ? 'F1' : 'any'
  if (!sport) { await closeJob(carry.job); return }
  // Actu des deux sports deja en main, puis un sport arrete : on repart de zero pour l'autre.
  if (sport !== 'any' && /^SPORT: /m.test(carry.found?.text || '')) { await closeJob(carry.job); carry = { ...carry, found: undefined, job: undefined } }
  const n = await makeRacingNews(sport, carry, { fn: 'racing', body: { action: 'daily_news' } })
  if (!n.ok) { console.error('racing-news 14h20:', n.reason, n.trace.join(' / ')); await relay('racing', { action: 'daily_news' }, n.next); return }
  if (!await closeJob(n.job)) return   // deja publie par une autre execution
  if (n.review) {
    await sendDraft(token, { en: n.en, fr: n.fr, threadId: racingThread(n.isF1), photo: n.picture, tag: n.tag, logSlot: newsSlot(n.isF1), logText: n.logText, label: '⚠️ ' + (n.isF1 ? 'F1' : 'MotoGP') + ' — aucun article retrouvé, à toi de valider' })
    return
  }
  // La version francaise de la photo est pour le site web.
  const [photo, french] = await titled(token, n.picture, [enTitle(n.tag), frTitle(n.tag) || null], n.picture?.credit), fr = french ? await quietPhoto(token, french) : ''
  const { id } = await postI18n(token, { threadId: racingThread(n.isF1), photo: photo || n.picture, ...(fr ? { photos: { fr } } : {}), en: photo ? noCredit(n.en) : n.en, fr: photo ? noCredit(n.fr) : n.fr })
  if (!id) { console.error('racing-news 14h20: envoi Telegram refuse'); return }
  await logTopic(newsSlot(n.isF1), n.logText, n.picture?.url || '', n.picture?.credit || '')
  await markSent('racing-news')
  console.log('racing-news 14h20 poste', n.isF1 ? 'F1' : 'MotoGP', n.trace.join(' / '))
}
