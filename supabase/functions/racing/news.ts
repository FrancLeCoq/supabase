// ================================================================
//  news.ts — actu F1 / MotoGP.
//    * /F1news et /GPnews : brouillon envoye au owner pour validation
//    * 18h55 (cron)       : la plus forte des deux, publiee directement
//  Les deux partagent le meme historique (daily_news_log) : une actu
//  publiee ces 72 dernieres heures n'est jamais reprise.
// ================================================================
import type { Picture } from '../_shared/article-image.ts'
import { type Carry, closeJob, findStory, type Job, type Next, readCarry, relay } from '../_shared/news.ts'
import { logTopic, markSent, postI18n, recentTopics, sendDraft } from '../_shared/publish.ts'

const NL = String.fromCharCode(10)
export const newsSlot = (isF1: boolean) => isF1 ? 'racing_f1_news' : 'racing_gp_news'
export const racingThread = (isF1: boolean) => isF1 ? 1631 : 2259
const DEDUP_HOURS = 72

function prompt(sport: 'F1' | 'MotoGP' | 'any', covered: string[]): string {
  const name = sport === 'F1' ? 'Formula 1' : sport === 'MotoGP' ? 'MotoGP' : 'motorsport (Formula 1 OR MotoGP only)'
  return [
    'Use Google Search. Report ONLY verified facts, in English, as raw notes (no styling).',
    'Find the SINGLE freshest and MOST IMPACTFUL ' + name + ' story from the LAST 48 HOURS (transfer, contract, team news, regulation, controversy, injury, result).',
    ...(sport === 'any' ? ['Compare the current news of BOTH championships and keep only the stronger story. The FIRST line must be exactly "SPORT: F1" or "SPORT: MotoGP".'] : []),
    'Give 3 to 6 short factual lines: who, what, when, key numbers, why it matters, and the media source.',
    ...(covered.length ? ['ALREADY PUBLISHED — these stories are forbidden, even from another angle. Pick a DIFFERENT one:', ...covered.map((c) => '- ' + c)] : []),
    'If you find nothing real, reply exactly: NONE',
  ].join(NL)
}
export interface RacingNews { ok: boolean; reason: string; isF1: boolean; en: string; fr: string; logText: string; picture: Picture | null; trace: string[]; next?: Next; job?: number; review?: boolean }
export async function makeRacingNews(sport: 'F1' | 'MotoGP' | 'any', carry: Carry = readCarry(null), job?: Job): Promise<RacingNews> {
  const slots = sport === 'any' ? 'in.(racing_f1_news,racing_gp_news)' : 'eq.' + newsSlot(sport === 'F1')
  const covered = (await recentTopics(slots, DEDUP_HOURS)).map((t) => t.summary)
  const s = await findStory({ carry, job, mode: sport === 'any' ? 'scheduled' : 'demand', covered, prompt: (c) => prompt(sport, c),
    topic: sport === 'any' ? 'motorsport (Formula 1 / MotoGP) news' : sport === 'F1' ? 'Formula 1 news' : 'MotoGP news' })
  // 18h55 : le sport choisi est annonce en tete des faits, sinon deduit du texte.
  const tag = s.facts.match(/SPORT\W{0,6}(F1|Formula ?1|MotoGP)/i)?.[1] || (/motogp/i.test(s.facts) ? 'MotoGP' : 'F1')
  const { ok, reason, en, fr, logText, picture, trace, next, review } = s
  return { ok, reason, isF1: sport === 'any' ? !/motogp/i.test(tag) : sport === 'F1', en, fr, logText, picture, trace, next, review, job: s.job }
}
export async function publishDailyRacingNews(token: string, carry: Carry): Promise<void> {
  const n = await makeRacingNews('any', carry, { fn: 'racing', body: { action: 'daily_news' } })
  if (!n.ok) { console.error('racing-news 18h55:', n.reason, n.trace.join(' / ')); await relay('racing', { action: 'daily_news' }, n.next); return }
  if (!await closeJob(n.job)) return   // deja publie par une autre execution
  if (n.review) {
    await sendDraft(token, { en: n.en, fr: n.fr, threadId: racingThread(n.isF1), photo: n.picture, logSlot: newsSlot(n.isF1), logText: n.logText, label: '⚠️ ' + (n.isF1 ? 'F1' : 'MotoGP') + ' — aucun article retrouvé, à toi de valider' })
    return
  }
  const { id } = await postI18n(token, { threadId: racingThread(n.isF1), photo: n.picture, en: n.en, fr: n.fr })
  if (!id) { console.error('racing-news 18h55: envoi Telegram refuse'); return }
  await logTopic(newsSlot(n.isF1), n.logText, n.picture?.url || '', n.picture?.credit || '')
  await markSent('racing-news')
  console.log('racing-news 18h55 poste', n.isF1 ? 'F1' : 'MotoGP', n.trace.join(' / '))
}
