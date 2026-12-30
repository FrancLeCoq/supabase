// ================================================================
//  _shared/settings.ts — reglages du owner (table bot_setting). Un seul pour l'instant : la longueur
//  des actus, « Nb de caractères » dans /postauto.
// ================================================================
import { NEWS_CHARS } from './ai.ts'
import { db } from './publish.ts'

// Sous 160, une actu n'est plus comprehensible ; au-dela de 480, Threads (500) couperait la fin.
export const CHARS_MIN = 160, CHARS_MAX = 480
const inside = (n: number) => Number.isInteger(n) && n >= CHARS_MIN && n <= CHARS_MAX

export async function newsChars(): Promise<number> {
  const res = await db('bot_setting?key=eq.news_chars&select=value'), n = Number(res ? (await res.json())?.[0]?.value : 0)
  return inside(n) ? n : NEWS_CHARS
}
export async function saveNewsChars(n: number): Promise<boolean> {
  return inside(n) && !!await db('bot_setting?on_conflict=key', { method: 'POST', body: JSON.stringify({ key: 'news_chars', value: n, updated_at: new Date().toISOString() }) }, 'resolution=merge-duplicates,return=minimal')
}
