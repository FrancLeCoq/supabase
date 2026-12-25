// ================================================================
//  _shared/press.ts — le sujet du moment d'apres la presse, sans recherche Google.
//    1. lit les titres dates des grands medias (flux RSS gratuits) ;
//    2. l'IA regroupe ceux qui racontent le meme evenement et les classe ;
//    3. ouvre les articles des premiers evenements : les faits viennent de la.
//  Un evenement illisible (pages fermees aux robots) devient une piste (leads)
//  pour la recherche Google, qui reste le secours.
// ================================================================
import { formatCall, isNone, type SearchResult } from './ai.ts'
import { type Article, decode, host, open, parseFeed } from './trends.ts'

const NL = String.fromCharCode(10), HOUR = 3600000
const BBC = 'https://feeds.bbci.co.uk/news/world/rss.xml', ALJ = 'https://www.aljazeera.com/xml/rss/all.xml', EURONEWS = 'https://www.euronews.com/rss?level=theme&name=news'
const PAIS = 'https://feeds.elpais.com/mrss-s/pages/ep/site/english.elpais.com/portada', TRIBUNE = 'https://www.latribune.fr/rss/homepage'
const F1 = ['https://www.motorsport.com/rss/f1/news/', 'https://www.autosport.com/rss/f1/news/', 'https://feeds.bbci.co.uk/sport/formula1/rss.xml', 'https://www.the-race.com/rss/', 'https://www.planetf1.com/feed', 'https://www.crash.net/rss/f1',
  'https://racingnews365.com/feed/news.xml', 'https://motorsport.nextgen-auto.com/spip.php?page=backend', 'https://www.formula1.com/en/latest/all.xml', 'https://www.skysports.com/rss/12433', 'https://dwh.lequipe.fr/api/edito/rss?path=/Formule-1/']
const GP = ['https://www.motorsport.com/rss/motogp/news/', 'https://www.autosport.com/rss/motogp/news/', 'https://www.crash.net/rss/motogp', 'https://www.gpone.com/en/rss.xml', 'https://www.paddock-gp.com/feed/', 'https://dwh.lequipe.fr/api/edito/rss?path=/Moto/']
// Flux verifies depuis Supabase (ai-check « feeds »). Google Actualites, Le Figaro, Les Echos, Politico et Jeune Afrique refusent les robots.
const FEEDS = {
  world: [BBC, 'https://www.theguardian.com/world/rss', ALJ, 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml', 'https://feeds.washingtonpost.com/rss/world', 'https://rss.dw.com/rdf/rss-en-world', 'https://feeds.skynews.com/feeds/rss/world.xml',
    'https://www.cbsnews.com/latest/rss/world', 'https://abcnews.go.com/abcnews/internationalheadlines', 'https://www.independent.co.uk/news/world/rss', 'https://www.france24.com/en/rss', 'https://feeds.npr.org/1004/rss.xml', EURONEWS, 'https://www.scmp.com/rss/91/feed', 'https://www.lemonde.fr/international/rss_full.xml',
    // Afrique, Amerique latine, Asie, Oceanie
    'https://www.rfi.fr/fr/afrique/rss', 'https://feeds.bbci.co.uk/news/world/africa/rss.xml', PAIS, 'https://en.mercopress.com/rss/', 'https://agenciabrasil.ebc.com.br/en/rss/ultimasnoticias/feed.xml', 'https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml',
    'https://www.thehindu.com/news/international/feeder/default.rss', 'https://www.abc.net.au/news/feed/51120/rss.xml'],
  eco: ['https://feeds.bbci.co.uk/news/business/rss.xml', 'https://www.theguardian.com/uk/business/rss', 'https://www.cnbc.com/id/100003114/device/rss/rss.html', 'https://www.cnbc.com/id/100727362/device/rss/rss.html', 'https://rss.nytimes.com/services/xml/rss/nyt/Business.xml',
    'https://www.ft.com/rss/home', 'https://feeds.content.dowjones.io/public/rss/RSSMarketsMain', 'https://feeds.content.dowjones.io/public/rss/mw_topstories', 'https://fortune.com/feed/', 'https://www.euronews.com/rss?level=vertical&name=business',
    'https://www.france24.com/en/business-tech/rss', 'https://feeds.skynews.com/feeds/rss/business.xml', TRIBUNE, BBC, ALJ],
  tech: ['https://www.theverge.com/rss/index.xml', 'https://feeds.arstechnica.com/arstechnica/index', 'https://techcrunch.com/feed/', 'https://feeds.bbci.co.uk/news/technology/rss.xml', 'https://www.theguardian.com/uk/technology/rss',
    'https://www.wired.com/feed/rss', 'https://www.engadget.com/rss.xml', 'https://openai.com/news/rss.xml', 'https://the-decoder.com/feed/', 'https://www.technologyreview.com/feed/', 'https://www.space.com/feeds/all',
    'https://blog.google/technology/ai/rss/', 'https://spacenews.com/feed/', 'https://www.numerama.com/feed/', 'https://www.frandroid.com/feed', 'https://next.ink/feed/'],
  france: ['https://www.francetvinfo.fr/titres.rss', 'https://www.lemonde.fr/rss/une.xml', 'https://www.bfmtv.com/rss/news-24-7/', 'https://www.20minutes.fr/feeds/rss-une.xml', 'https://www.liberation.fr/arc/outboundfeeds/rss-all/?outputType=xml',
    'https://www.tf1info.fr/feeds/rss-une.xml', 'https://www.huffingtonpost.fr/rss/all_headline.xml', 'https://www.france24.com/fr/france/rss', 'https://www.rfi.fr/fr/france/rss', 'https://www.ouest-france.fr/rss/une', 'https://www.europe1.fr/rss.xml', 'https://www.cnews.fr/rss.xml',
    'https://www.la-croix.com/RSS/UNIVERS', 'https://www.lexpress.fr/arc/outboundfeeds/rss/alaune.xml', TRIBUNE, 'https://www.sudouest.fr/rss.xml', 'https://www.ladepeche.fr/rss.xml', 'https://www.leprogres.fr/rss', 'https://www.nicematin.com/rss'],
  europe: ['https://www.euractiv.com/feed/', 'https://www.theguardian.com/world/europe-news/rss', 'https://feeds.bbci.co.uk/news/world/europe/rss.xml', 'https://www.lemonde.fr/europe/rss_full.xml', 'https://www.france24.com/fr/europe/rss',
    'https://rss.dw.com/rdf/rss-en-eu', 'https://rss.nytimes.com/services/xml/rss/nyt/Europe.xml', 'https://www.rfi.fr/fr/europe/rss', 'https://www.spiegel.de/international/index.rss', PAIS, EURONEWS],
  crypto: ['https://cointelegraph.com/rss', 'https://decrypt.co/feed', 'https://www.theblock.co/rss.xml', 'https://bitcoinmagazine.com/.rss/full/', 'https://cryptoslate.com/feed/', 'https://beincrypto.com/feed/', 'https://crypto.news/feed/',
    'https://www.dlnews.com/arc/outboundfeeds/rss/', 'https://blockworks.co/feed', 'https://protos.com/feed/', 'https://journalducoin.com/feed/', 'https://cryptoast.fr/feed/'],
  f1: F1, motogp: GP, racing: [...F1, ...GP],
}
export type Beat = keyof typeof FEEDS
export interface Press { beat: Beat; brief: string }   // brief : ce que cherche la rubrique

export const RACING_BRIEF = 'Formula 1 and MotoGP news for fans. First the hard facts: transfer, contract, team or staff change, regulation, controversy, injury, result. When they are rare (winter break), a new and significant statement by a rider, a driver, a team boss or an organiser about the future also fits. Never a season recap, a ranking or an old memory.'

const PER_FEED = 40, EVENTS = 4, READ = 3, SIZE = 1800
const NATIONAL = 5   // repris par autant de medias, un fait divers est devenu un sujet national
const FLOOR = 4   // en dessous (fait divers, curiosite), mieux vaut une recherche Google
const when = (at: number) => new Date(at).toLocaleString('sv-SE', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' })
const JUNK = /cookie|newsletter|s['’]abonner|abonnez|navigateur|n['’]est plus disponible|your browser|subscribe|sign up|copyright|all rights reserved|droits réservés|javascript/i
// Texte d'un article : donnees structurees, sinon ses paragraphes.
export function articleText(html: string): string {
  let text = ''
  const body = html.match(/"articleBody"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/)?.[1]
  if (body) try { text = decode(JSON.parse('"' + body.replace(/[\n\r\t]/g, ' ') + '"')) } catch { /* illisible */ }
  if (text.length < 400) {
    const main = html.replace(/<(script|style|noscript|aside|nav|footer|form|figure)\b[\s\S]*?<\/\1>/gi, ' ')
    const paragraphs = [...main.slice(Math.max(0, main.search(/<article\b|<main\b/i))).matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((m) => decode(m[1]).replace(/\s+/g, ' ')).filter((p) => p.length >= 50 && (p.length > 300 || !JUNK.test(p))).join(' ')
    if (paragraphs.length > text.length) text = paragraphs
  }
  return text.replace(/\s+/g, ' ').slice(0, SIZE)
}
// "2. [4, 17] IMPACT 8: titre" ou "... IMPACT 6 LOCAL: titre" -> numeros des titres, importance, fait divers local ou non, evenement.
export const readRanking = (out: string) => [...out.matchAll(/^\W*\d+\W{1,6}\[([\d,\s]+)\]\W*(?:IMPACT\W*(\d+)(?:\/10)?)?\W*(.+)$/gim)]
  .map((m) => ({ ids: [...new Set(m[1].split(',').map(Number))], impact: Math.min(10, Number(m[2] || 5)), local: /^LOCAL\b/.test(m[3]), head: m[3].replace(/^LOCAL\b\W*/, '').replace(/[*_]+/g, '').trim().replace(/^([\s\S]{1,150})(?:\s[\s\S]*)?$/, '$1') }))

const weight = (e: { impact: number; outlets: number }) => e.impact + Math.min(e.outlets, 6) / 2
// found absent : rien d'exploitable, la recherche Google prend le relais avec leads.
export async function pressEvents(o: Press, covered: string[], days: number): Promise<{ found?: SearchResult; leads: string[]; trace: string[] }> {
  const general = /^(world|france|europe)$/.test(o.beat), now = Date.now(), since = now - Math.max(30, days * 24) * HOUR, seen = new Set<string>()
  const read = await Promise.all(FEEDS[o.beat].map(async (f) => parseFeed((await open(f, 9000)).html).filter((a) => a.title && a.at > since && a.at < now + HOUR).sort((a, b) => b.at - a.at).slice(0, PER_FEED)))
  const list = read.flat().filter((a) => !seen.has(a.url) && seen.add(a.url)), mute = FEEDS[o.beat].filter((_, i) => !read[i].length).map(host)
  const trace = ['presse: ' + read.filter((r) => r.length).length + '/' + read.length + ' flux, ' + list.length + ' titres' + (mute.length ? ' (rien de recent : ' + mute.join(', ') + ')' : '')]
  if (list.length < 5) return { leads: [], trace }
  const out = await formatCall([
    'You are the news editor of a channel that publishes ONE important and fresh story at a time. It is ' + when(now) + ' in Paris.',
    'WHAT THIS EDITION WANTS: ' + o.brief, '',
    'ALREADY PUBLISHED (day/month), never again unless something important has happened since:', ...(covered.length ? covered.slice(-70).map((c) => '- ' + c) : ['(nothing yet)']), '',
    'PRESS HEADLINES (number | outlet | published | headline):',
    ...list.map((a, i) => (i + 1) + ' | ' + host(a.url) + ' | ' + when(a.at).slice(5) + ' | ' + a.title.slice(0, 160)), '',
    'Group the headlines that report the SAME precise event, in French or in English, then give the ' + (EVENTS + 1) + ' most important events that fit this edition, the most important first.',
    'How to rank: first what the major outlets are leading with (the number of different outlets is the best clue), then the real impact on people, then how fresh it is.',
    'IMPACT is a mark for this edition: 10 = a turning point for the world or for what this edition puts first, 8 = changes the life, the money or the safety of millions of people, 6 = clear national or sector-wide consequences, 3 = a local crime, accident or court case, however shocking, 2 = speeches, greetings, videos, celebrities, curiosities.',
    ...(general ? ['Add LOCAL after the mark when it is a crime, an accident, a fire, a disappearance or a court case that only concerns the people involved or one town. Do NOT add it when the story has become national: the government or parliament reacts, it starts a national debate, protests or a new rule, the toll is exceptional, or it paralyses a large part of the country.'] : []),
    'SKIP opinion, analysis, recaps, retrospectives and year reviews, interviews without a new fact, guides, reviews, rumours, adverts, gossip, forecasts, and events older than ' + days + ' day(s).',
    'Always give ' + (EVENTS + 1) + ' events, unless the headlines hold fewer real ones. One line per event and nothing else, exactly like this:',
    '1. [12, 40, 57] IMPACT 8: <what happened, in English, 18 words at most>', '2. [3, 88] IMPACT 6: <what happened, in English, 18 words at most>', ...(general ? ['3. [21] IMPACT 3 LOCAL: <what happened, in English, 18 words at most>'] : []),
    'The brackets hold the numbers of ALL the headlines about this event. If no headline fits at all, reply exactly: NONE',
  ].join(NL), 0.1)
  const events = isNone(out) ? [] : readRanking(out).slice(0, EVENTS + 1).map((e) => {
    const items = e.ids.map((n) => list[n - 1]).filter(Boolean).sort((a, b) => b.at - a.at)
    const outlets = new Set(items.map((a) => host(a.url))).size, risen = e.local && outlets >= NATIONAL
    return { ...e, items, outlets, risen, local: e.local && !risen, impact: risen ? Math.max(6, e.impact) : e.impact }
  }).filter((e) => e.items.length && e.impact >= FLOOR)
    // Un fait divers local passe apres tous les sujets nationaux ; ensuite l'importance, puis le nombre de medias.
    .sort((a, b) => Number(a.local) - Number(b.local) || weight(b) - weight(a))
  const leads: string[] = [], texts: string[] = [], sources: SearchResult['sources'] = []
  // Un article par media d'abord : des sources differentes valent mieux que plusieurs pages du meme site.
  const opened = await Promise.all(events.map(async ({ items }) => {
    const first = new Set<string>()
    const order = [...items.filter((a) => !first.has(host(a.url)) && first.add(host(a.url))), ...items].filter((a, i, all) => all.indexOf(a) === i).slice(0, 6)
    return await Promise.all(order.map(async (a) => ({ a, text: articleText((await open(a.url, 9000)).html) })))
  }))
  events.forEach((e, i) => {
    // Page fermee aux robots : le resume du flux suffit parfois.
    const pages = opened[i].map((p) => ({ a: p.a, text: p.text.length >= 400 ? p.text : p.a.desc.length >= 100 ? p.a.desc : '' })).filter((p) => p.text).sort((x, y) => Number(y.text.length >= 400) - Number(x.text.length >= 400))
    trace.push('[impact ' + e.impact + ', ' + e.outlets + ' medias, ' + pages.length + ' lus' + (e.local ? ', fait divers local' : e.risen ? ', fait divers devenu national' : '') + '] ' + e.head)
    if (texts.length >= EVENTS || pages.reduce((n, p) => n + p.text.length, 0) < 300) { leads.push(e.head); return }
    const head = e.head.replace(/^[^\p{L}\d$€"«]+/u, ''), sport = o.beat === 'racing' ? ['SPORT: ' + (e.items.filter((a) => /moto-?gp/i.test(a.url + ' ' + a.title)).length * 2 > e.items.length ? 'MotoGP' : 'F1')] : []
    texts.push(['EVENT ' + (texts.length + 1) + ': ' + head, ...sport, 'PRESS ARTICLES about this event (' + e.outlets + ' outlets report it):',
      ...pages.slice(0, READ).map((p) => '- ' + host(p.a.url) + ', published ' + when(p.a.at) + ': ' + p.a.title + '. ' + p.text)].join(NL))
    sources.push(...[...pages.map((p) => p.a), ...opened[i].map((p) => p.a)].filter((a, n, all) => all.indexOf(a) === n).map((a: Article) => ({ uri: a.url, title: host(a.url), head, at: a.at })))
  })
  return { found: texts.length ? { text: texts.join(NL + NL), sources, model: 'presse', trace } : undefined, leads, trace }
}
