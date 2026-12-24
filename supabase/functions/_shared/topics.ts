// ================================================================
//  _shared/topics.ts — sujets Telegram proposes par /post et /postprog.
//  Le rang d'un sujet est garde dans les boutons et dans scheduled_posts
//  (voir post.ts) : en ajouter un a la fin, jamais au milieu.
// ================================================================
import type { Lang } from './publish.ts'

const COOP = 'https://t.me/LeCoqFrancis/'
export interface Topic { name: string; threadId: number; link: string; chatId?: number; home?: Lang; adult?: boolean }
export const TOPICS: Topic[] = [
  { name: '💬 General', threadId: 0, link: COOP + '1/' },
  { name: '🇫🇷 French Coop', threadId: 2290, link: COOP + '2290/', home: 'fr' },
  { name: '🌍 World Roost', threadId: 1489, link: COOP + '1489/' },
  { name: '💲 Crypto Coop', threadId: 1490, link: COOP + '1490/' },
  { name: '🔥 Hot Wings', threadId: 1488, link: COOP + '1488/', adult: true },
  { name: '🏁 Formula 1', threadId: 1631, link: COOP + '1631/' },
  { name: '🏆 MotoGP', threadId: 2259, link: COOP + '2259/' },
  { name: '🔞 Golden Rooster', threadId: 0, chatId: -1003962771717, link: 'https://t.me/c/3962771717/', adult: true },
]
export const topicOf = (mask: number) => mask >> 8
export const topic = (mask: number) => TOPICS[topicOf(mask)] || TOPICS[0]
export const isAdult = (mask: number) => !!(mask & 1) && !!topic(mask).adult
