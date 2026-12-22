// ================================================================
//  news.ts — actu F1 / MotoGP.
//    * /F1news et /GPnews : brouillon envoye au owner pour validation
//    * 18h05 (cron)       : la plus forte des deux, publiee directement
//  Les deux partagent le meme historique (daily_news_log) : une actu
//  publiee ces 72 dernieres heures n'est jamais reprise.
// ================================================================
import { isNone, webSearch, writeNews } from '../_shared/ai.ts'
import { keywords, overlap, type Picture, pictureFor } from '../_shared/article-image.ts'
import { logTopic, markSent, postI18n, recentTopics } from '../_shared/publish.ts'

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
// Meme histoire si l'essentiel des mots forts des deux titres coincide.
export function sameStory(a: string, b: string): boolean {
  const ka = keywords(a), kb = keywords(b), min = Math.min(ka.size, kb.size)
  return min >= 3 && overlap(ka, kb) / min >= 0.6
}
export interface RacingNews { ok: boolean; reason: string; isF1: boolean; en: string; fr: string; logText: string; picture: Picture | null; trace: string[] }
export async function makeRacingNews(sport: 'F1' | 'MotoGP' | 'any'): Promise<RacingNews> {
  const slots = sport === 'any' ? 'in.(racing_f1_news,racing_gp_news)' : 'eq.' + newsSlot(sport === 'F1')
  const covered = (await recentTopics(slots, DEDUP_HOURS)).map((t) => t.summary)
  const trace: string[] = []
  const fail = (reason: string): RacingNews => ({ ok: false, reason, isF1: sport !== 'MotoGP', en: '', fr: '', logText: '', picture: null, trace })
  for (let attempt = 0; attempt < 2; attempt++) {
    const found = await webSearch(prompt(sport, covered), sport === 'any' ? 'scheduled' : 'demand', 0.3)
    const searchSteps = found.trace.length
    trace.push(...found.trace)
    if (isNone(found.text)) return fail('aucune actu trouvee')
    const tag = found.text.match(/SPORT\W{0,6}(F1|Formula ?1|MotoGP)/i)
    if (sport === 'any' && !tag) { trace.push('sport non precise'); continue }
    const isF1 = sport === 'any' ? !/motogp/i.test(tag![1]) : sport === 'F1'
    const news = await writeNews(isF1 ? 'Formula 1 news' : 'MotoGP news', found.text)
    if (!news) return fail('redaction impossible')
    const { theme, head, summary } = news.item
    if (covered.some((c) => sameStory(c, head))) { trace.push('doublon: ' + head); covered.push(head + ' ' + summary); continue }
    const picture = await pictureFor(found, news)
    trace.push(...found.trace.slice(searchSteps))
    return { ok: true, reason: '', isF1, en: news.en, fr: news.fr, logText: (theme ? theme + ' — ' : '') + head, picture, trace }
  }
  return fail('seulement des actus deja publiees (72 h)')
}
export async function publishDailyRacingNews(token: string): Promise<void> {
  const n = await makeRacingNews('any')
  if (!n.ok) { console.error('racing-news 18h05:', n.reason, n.trace.join(' / ')); return }
  const id = await postI18n(token, { threadId: racingThread(n.isF1), photo: n.picture, en: n.en, fr: n.fr })
  if (!id) { console.error('racing-news 18h05: envoi Telegram refuse'); return }
  await logTopic(newsSlot(n.isF1), n.logText, n.picture?.url || '')
  await markSent('racing-news')
  console.log('racing-news 18h05 poste', n.isF1 ? 'F1' : 'MotoGP', n.trace.join(' / '))
}
