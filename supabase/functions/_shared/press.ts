// ================================================================
//  _shared/press.ts — le sujet du moment d'apres la presse, sans recherche Google.
//    1. lit les titres dates des grands medias (flux RSS gratuits) ;
//    2. l'IA regroupe ceux qui racontent le meme evenement et les classe, puis une
//       deuxieme lecture, sur une liste courte, retire les titres mal ranges ;
//    3. ouvre les articles des premiers evenements : les faits viennent de la.
//  Une actu majeure deja publiee n'est pas abandonnee : followUp cherche ce qui s'est passe
//  DEPUIS. Meme chemin, en tete du classement, pour les sujets choisis avec /focus.
//  Un evenement illisible (pages fermees aux robots) devient une piste (leads)
//  pour la recherche Google, qui reste le secours.
// ================================================================
import { formatCall, isNone, type SearchResult } from './ai.ts'
import { keywords } from './article-image.ts'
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
  // Presse people et phenomenes du web, puis generalistes : un sujet people repris par eux fait vraiment parler. (verifies le 27/12/2026)
  people: ['https://www.public.fr/feed', 'https://www.closermag.fr/feed', 'https://www.bfmtv.com/rss/people/', 'https://www.cnews.fr/rss/categorie/people', 'https://www.20minutes.fr/feeds/rss-people.xml', 'https://www.parismatch.com/rss.xml',
    'https://www.toutelatele.com/spip.php?page=backend', 'https://www.telestar.fr/feed', 'https://www.melty.fr/feed', 'https://www.booska-p.com/feed/', 'https://www.konbini.com/feed/', 'https://www.vanityfair.fr/feed/rss',
    'https://www.letribunaldunet.fr/feed', 'https://www.75secondes.fr/feed', 'https://vl-media.fr/feed/', 'https://www.jeanmarcmorandini.com/rss.xml', 'https://rmc.bfmtv.com/rss/actualites/', 'https://www.bfmtv.com/rss/news-24-7/',
    'https://www.20minutes.fr/feeds/rss-une.xml', 'https://www.huffingtonpost.fr/rss/all_headline.xml', 'https://www.tf1info.fr/feeds/rss-une.xml', 'https://www.cnews.fr/rss.xml'],
  f1: F1, motogp: GP, racing: [...F1, ...GP],
}
export type Beat = keyof typeof FEEDS
// brief : ce que cherche la rubrique ; scale et skip : autre bareme et autres exclusions ; count : evenements rendus.
// focus : sujets du owner (/focus), cherches aussi dans les flux generaux de la rubrique (focusBeat).
export interface Press { beat: Beat; brief: string; scale?: string; skip?: string; count?: number; focus?: string[]; focusBeat?: Beat }

export const RACING_DAYS = 3   // F1 et MotoGP : moins d'actu qu'ailleurs, surtout hors saison
export const RACING_BRIEF = 'Formula 1 and MotoGP news for fans. First the hard facts: transfer, contract, team or staff change, regulation, controversy, injury, result. When they are rare (winter break), a new and significant statement by a rider, a driver, a team boss or an organiser about the future also fits. Never a season recap, a ranking or an old memory.'

// RANKED : evenements demandes. Les faits divers ecartes et les sujets deja publies en consomment plusieurs.
const PER_FEED = 40, EVENTS = 4, RANKED = 8, READ = 3, SIZE = 1800
const NATIONAL = 0.4   // repris par 4 medias sur 10, un fait divers est devenu un sujet national
const FLOOR = 4   // en dessous (fait divers, curiosite), mieux vaut une recherche Google
// Actu majeure : note de 9 ou 10, reprise par 3 medias sur 10 (5 au moins). Sa suite doit valoir 6 pour passer.
const MAJOR = 9, MAJOR_SHARE = 0.3, MAJOR_OUTLETS = 5, MAJORS = 2, NEXT_STEP = 6
export const FOLLOW = 'FOLLOW-UP of a running story: the news is the fact of the first line, the rest is known background.'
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

// Deuxieme lecture, sur une liste courte : dans la longue, le modele se trompe parfois de numero ou melange deux affaires voisines.
// Chaque evenement recoit ses titres et ceux qui partagent ses mots les plus rares. Reponse illisible : la premiere lecture reste.
const stems = (s: string) => new Set([...keywords(s)].map((w) => w.slice(0, 5)))
async function regroup(events: { ids: number[]; head: string }[], list: Article[]): Promise<{ items: Article[]; head: string }[]> {
  const words = list.map((a) => stems(a.title)), seen = new Map<string, number>(), short: Article[] = []
  words.forEach((w) => w.forEach((k) => seen.set(k, (seen.get(k) || 0) + 1)))
  const blocks = events.map((e, i) => {
    const mine = stems(e.head), near = words.map((w, n) => ({ n, score: [...mine].reduce((t, k) => t + (w.has(k) ? 1 / seen.get(k)! : 0), 0) })).filter((x) => x.score > 0.03).sort((a, b) => b.score - a.score).slice(0, 14).map((x) => x.n)
    const picked = [...new Set([...e.ids.map((n) => n - 1).slice(0, 14), ...near])].filter((n) => list[n])
    return ['--- ' + String.fromCharCode(65 + i) + ': ' + e.head, ...picked.map((n) => short.push(list[n]) + ' | ' + host(list[n].url) + ' | ' + list[n].title.slice(0, 160) + (list[n].desc.length > 40 ? ' (' + list[n].desc.slice(0, 160) + ')' : ''))].join(NL)
  })
  const out = events.length ? await formatCall([
    'You sort press headlines by event. Under each event below, keep ONLY the headlines that report this precise event, in French or in English (the start of the article is in brackets when known). The lists were made by a machine and hold many intruders.',
    'Two attacks, accidents, crimes, decisions or hacked systems are two different events, even on the same day, in the same place or at the same institution. A headline that only shares a name, a country or a theme is out. When in doubt, leave it out.',
    'If a label mixes two events, keep the one that most headlines report and correct the label: it must say nothing that the kept headlines do not say.', '',
    ...blocks, '---',
    'Answer with one line per event and nothing else, exactly like this (empty brackets when no headline fits):', 'A [1, 4, 9]: <the event, in English, 18 words at most>',
  ].join(NL), 0) : ''
  return events.map((e, i) => {
    const m = out.match(new RegExp('^\\W*' + String.fromCharCode(65 + i) + '\\W{1,4}\\[([\\d,\\s]*)\\]\\W*(.*)$', 'm')), ids = m ? m[1].split(',').map(Number).filter(Boolean) : []
    const items = [...new Set(m ? ids.map((n) => short[n - 1]) : e.ids.map((n) => list[n - 1]))].filter(Boolean)
    return { items: items.sort((a, b) => b.at - a.at), head: m && ids.length && m[2].length > 15 && !m[2].startsWith('<') ? m[2].replace(/[*_]+/g, '').trim().slice(0, 150) : e.head }
  })
}

// Suite d'une histoire en cours : les deux faits nouveaux les plus importants que les lecteurs n'ont pas encore lus. Vide : rien de neuf.
// brief : la suite doit concerner cette rubrique ; absent pour un sujet choisi par le owner, qui passe quoi qu'il arrive.
// told : les posts deja publies, avec leur texte et pas seulement leur titre.
async function followUp(story: string, list: Article[], told: string[], brief = ''): Promise<{ impact: number; head: string; items: Article[] }[]> {
  if (!list.length) return []
  const out = await formatCall([
    'You run the live desk of a news channel. It is ' + when(Date.now()) + ' in Paris. You follow ONE running story and tell readers what has just happened in it.',
    'THE STORY (chosen by the editor, in any language): ' + story, '',
    'WHAT READERS HAVE ALREADY BEEN TOLD (day/month, oldest first; many items are about other stories). Every fact in these items counts as told, details included:', ...(told.length ? told.slice(-70).map((c) => '- ' + c) : ['(nothing yet)']), '',
    'PRESS HEADLINES (number | outlet | published | headline):', ...list.map((a, i) => (i + 1) + ' | ' + host(a.url) + ' | ' + when(a.at).slice(5) + ' | ' + a.title.slice(0, 160)), '',
    'Find the TWO most important NEW facts of this story that no item above already tells. If no item above is about this story, the first one is its main fact.',
    'NEW means something that happened or became known since: a retaliation, another strike, a first or much heavier toll, a decision, a vote, a sanction, an emergency meeting, an evacuation, the official reaction of a government, an army or an international body, an arrest, a result, a price that jumps.',
    'A running story spreads: a consequence in ANOTHER country, region or market also counts (another power that threatens, moves its forces or takes advantage of the situation, a second front, an alliance that steps in), but only when a headline itself links it to this story. Never make that link yourself.',
    'NOT new: the same fact in other words, analysis, opinion, portraits, explainers, history, a reaction by a secondary figure, a toll that barely moves. The most important fact first, then the most recent.',
    'Each line tells ONLY what is new, with the one who acts as the subject, and never repeats what readers already know: write "Cuba breaks off diplomatic relations with Washington", not "US strikes on Cuba lead to a break in diplomatic relations".',
    ...(brief ? ['The new fact ITSELF must belong to this edition, not only the story: ' + brief] : []),
    'IMPACT is a mark out of 10 for a reader who already knows the rest of the story: 9 = the story takes a new turn, 7 = an important step, 5 = a useful detail, 3 = almost nothing new.',
    'Answer with one line per new fact and nothing else, exactly like this, with the numbers of all the headlines that report this very fact:', '1. [12, 40] IMPACT 7: <the new fact alone, in English, 18 words at most>', '2. [3] IMPACT 6: <another new fact, if there is one>',
    'If the headlines hold nothing new about this story, or nothing about it at all, reply exactly: NONE',
  ].join(NL), 0.1)
  const found = isNone(out) ? [] : readRanking(out).slice(0, 2), sorted = await regroup(found, list)
  // Le titre reste celui d'ici : la relecture ramenerait l'histoire a son fait le plus connu.
  return found.map((f, i) => ({ impact: f.impact, head: f.head, items: sorted[i].items })).filter((f) => f.items.length)
}

// Articles choisis par le owner (/postauto, People) : meme forme que pressEvents. null : aucun n'est lisible.
export async function readPages(head: string, urls: string[]): Promise<SearchResult | null> {
  const pages = (await Promise.all(urls.map(async (url) => ({ url, text: articleText((await open(url, 9000)).html) })))).filter((p) => p.text.length >= 300)
  return pages.length ? { model: 'presse', trace: ['articles lus : ' + pages.length + '/' + urls.length], sources: urls.map((uri) => ({ uri, title: host(uri) })),
    text: ['EVENT 1: ' + head, 'PRESS ARTICLES about this event:', ...pages.map((p) => '- ' + host(p.url) + ': ' + p.text)].join(NL) } : null
}
// Articles qui parlent d'un texte deja ecrit (photo d'un post X), sans IA ni recherche Google. Rubriques generales d'abord.
export async function pressPages(text: string, trace: string[]): Promise<{ uri: string; title: string; at: number }[]> {
  const mine = stems(text), general = new Set([...FEEDS.world, ...FEEDS.france, ...FEEDS.europe]), rest = new Set(Object.values(FEEDS).flat().filter((f) => !general.has(f)))
  for (const feeds of [general, rest]) {
    const list = (await Promise.all([...feeds].map(async (f) => parseFeed((await open(f, 7000)).html).slice(0, PER_FEED)))).flat().filter((a) => a.title && a.at)
    const words = list.map((a) => stems(a.title + ' ' + a.desc.slice(0, 300))), seen = new Map<string, number>()
    words.forEach((w) => w.forEach((k) => seen.set(k, (seen.get(k) || 0) + 1)))
    const near = list.map((a, i) => { const same = [...words[i]].filter((k) => mine.has(k)); return { a, n: same.length, score: same.reduce((t, k) => t + 1 / Math.sqrt(seen.get(k)!), 0) } })
      .filter((x, i, all) => x.n >= 3 && all.findIndex((y) => y.a.url === x.a.url) === i).sort((x, y) => y.score - x.score).slice(0, 8)
    trace.push('flux: ' + near.length + ' articles sur ' + list.length + (near.length ? ', ' + near[0].a.title.slice(0, 90) : ''))
    if (near.length) return near.map((x) => ({ uri: x.a.url, title: host(x.a.url), at: x.a.at }))
  }
  return []
}

const weight = (e: { impact: number; outlets: number }) => e.impact + Math.min(e.outlets, 6) / 2
// found absent : rien d'exploitable, la recherche Google prend le relais avec leads.
// covered : titres deja publies ; told : les memes posts avec leur texte.
export async function pressEvents(o: Press, covered: string[], days: number, told = covered): Promise<{ found?: SearchResult; leads: string[]; trace: string[] }> {
  const count = o.count || EVENTS, general = /^(world|france|europe)$/.test(o.beat), now = Date.now(), since = now - Math.max(30, days * 24) * HOUR, seen = new Set<string>()
  const fetchAll = (feeds: string[]) => Promise.all(feeds.map(async (f) => parseFeed((await open(f, 9000)).html).filter((a) => a.title && a.at > since && a.at < now + HOUR).sort((a, b) => b.at - a.at).slice(0, PER_FEED)))
  const focus = o.focus || [], more = focus.length && o.focusBeat ? FEEDS[o.focusBeat].filter((f) => !FEEDS[o.beat].includes(f)) : []
  const [read, extra] = await Promise.all([fetchAll(FEEDS[o.beat]), fetchAll(more)])
  const list = read.flat().filter((a) => !seen.has(a.url) && seen.add(a.url)), mute = FEEDS[o.beat].filter((_, i) => !read[i].length).map(host)
  const trace = ['presse: ' + read.filter((r) => r.length).length + '/' + read.length + ' flux, ' + list.length + ' titres' + (mute.length ? ' (rien de recent : ' + mute.join(', ') + ')' : '')]
  // Titres des flux generaux, pour /focus seulement : un sujet du monde doit passer aussi dans le creneau eco ou tech.
  const wide = [...list, ...extra.flat().filter((a) => !seen.has(a.url) && seen.add(a.url))]
  if (wide.length < 5) return { leads: focus, trace }
  const [chosen, out] = await Promise.all([Promise.all(focus.map((f) => followUp(f, wide, told))), formatCall([
    'You are the news editor of a channel that publishes ONE important and fresh story at a time. It is ' + when(now) + ' in Paris.',
    'WHAT THIS EDITION WANTS: ' + o.brief, '',
    'ALREADY PUBLISHED (day/month), never again unless ' + (/^(f1|motogp|racing)$/.test(o.beat) ? 'the headlines bring a solid new fact about it (official confirmation, signature, contract terms, replacement, medical report, return date, penalty, appeal): then the event is that new fact, told alone:' : 'something important has happened since:'), ...(covered.length ? covered.slice(-70).map((c) => '- ' + c) : ['(nothing yet)']), '',
    'PRESS HEADLINES (number | outlet | published | headline):',
    ...list.map((a, i) => (i + 1) + ' | ' + host(a.url) + ' | ' + when(a.at).slice(5) + ' | ' + a.title.slice(0, 160)), '',
    'Group the headlines that report the SAME precise event, in French or in English, then give the ' + RANKED + ' most important events that fit this edition, the most important first.',
    'How to rank: first what the major outlets are leading with (the number of different outlets is the best clue), then the real impact on people, then how fresh it is.',
    'IMPACT is a mark for this edition: ' + (o.scale || '10 = a turning point for the world or for what this edition puts first, 8 = changes the life, the money or the safety of millions of people, 6 = clear national or sector-wide consequences, 3 = a local crime, accident or court case, however shocking, 2 = speeches, greetings, videos, celebrities, curiosities.'),
    ...(general ? ['Add LOCAL after the mark when it is a crime, an accident, a fire, a disappearance or a court case that only concerns the people involved or one town. Do NOT add it when the story has become national: the government or parliament reacts, it starts a national debate, protests or a new rule, the toll is exceptional, or it paralyses a large part of the country.'] : []),
    'SKIP ' + (o.skip || 'opinion, analysis, recaps, retrospectives and year reviews, interviews without a new fact, guides, reviews, rumours, adverts, gossip, forecasts') + ', and events older than ' + days + ' day(s).',
    'Always give ' + RANKED + ' events, unless the headlines hold fewer real ones. One line per event and nothing else, exactly like this:',
    '1. [12, 40, 57] IMPACT 8: <what happened, in English, 18 words at most>', '2. [3, 88] IMPACT 6: <what happened, in English, 18 words at most>', ...(general ? ['3. [21] IMPACT 3 LOCAL: <what happened, in English, 18 words at most>'] : []),
    'The brackets hold the numbers of ALL the headlines about this event. If no headline fits at all, reply exactly: NONE',
  ].join(NL), 0.1)])
  const ranked = isNone(out) ? [] : readRanking(out).slice(0, RANKED), sorted = await regroup(ranked, list), alive = read.filter((r) => r.length).length
  const events = ranked.map((e, i) => {
    const { items, head } = sorted[i], outlets = new Set(items.map((a) => host(a.url))).size, risen = e.local && outlets >= Math.max(5, alive * NATIONAL)
    return { ...e, head, items, outlets, risen, local: e.local && !risen, impact: risen ? Math.max(6, e.impact) : e.impact, follow: '' }
  }).filter((e) => e.items.length && e.impact >= FLOOR)
    // Un fait divers local passe apres tous les sujets nationaux ; ensuite l'importance, puis le nombre de medias.
  const order = () => events.sort((a, b) => Number(a.local) - Number(b.local) || weight(b) - weight(a))
  // Les actus majeures du moment, deux au plus (une crise peut en ouvrir une autre) : leur suite prend leur place
  // si elle compte. Sinon elles restent telles quelles, et le controle anti-redite tranche.
  const majors = order().filter((e) => !e.local && e.impact >= MAJOR && e.outlets >= Math.max(MAJOR_OUTLETS, alive * MAJOR_SHARE)).slice(0, MAJORS), used = new Set<string>()
  const nexts = await Promise.all(majors.map((m) => followUp(m.head, list, told, o.brief)))
  majors.forEach((major, i) => {
    // Le meme fait nouveau trouve par les deux histoires n'est garde qu'une fois.
    const steps = nexts[i].filter((n) => n.impact >= NEXT_STEP && !used.has(n.items[0].url)).map((n) => ({ ...major, ...n, follow: 'suite de « ' + major.head + ' »' }))
    steps.forEach((n) => used.add(n.items[0].url))
    if (steps.length) events.splice(events.indexOf(major), 1, ...steps)
    else trace.push('grosse actu sans suite importante : ' + major.head)
  })
  order()
  // Les sujets de /focus passent devant tout le reste.
  chosen.forEach((c, i) => { if (!c.length) trace.push('focus « ' + focus[i] + ' » : rien de nouveau') })
  events.unshift(...chosen.flatMap((list, i) => list.map((c) => ({ ...c, ids: [], outlets: new Set(c.items.map((a) => host(a.url))).size, risen: false, local: false, follow: 'focus « ' + focus[i] + ' »' }))))
  events.splice(count + 1)
  ranked.forEach((e, i) => {
    if (!sorted[i].items.length) trace.push('sans article : ' + e.head)
    else if (e.impact < FLOOR && !events.some((x) => x.items === sorted[i].items)) trace.push('ecarte (impact ' + e.impact + ', ' + new Set(sorted[i].items.map((a) => host(a.url))).size + ' medias' + (e.local ? ', fait divers local' : '') + ') : ' + sorted[i].head)
  })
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
    trace.push('[impact ' + e.impact + ', ' + e.outlets + ' medias, ' + pages.length + ' lus' + (e.local ? ', fait divers local' : e.risen ? ', fait divers devenu national' : e.follow ? ', ' + e.follow : '') + '] ' + e.head)
    if (texts.length >= count || pages.reduce((n, p) => n + p.text.length, 0) < 300) { leads.push(e.head); return }
    const head = e.head.replace(/^[^\p{L}\d$€"«]+/u, ''), sport = o.beat === 'racing' ? ['SPORT: ' + (e.items.filter((a) => /moto-?gp/i.test(a.url + ' ' + a.title)).length * 2 > e.items.length ? 'MotoGP' : 'F1')] : []
    texts.push(['EVENT ' + (texts.length + 1) + ': ' + head, ...(e.follow ? [FOLLOW] : []), ...sport, 'PRESS ARTICLES about this event (' + e.outlets + ' outlets report it):',
      ...pages.slice(0, READ).map((p) => '- ' + host(p.a.url) + ', published ' + when(p.a.at) + ': ' + p.a.title + '. ' + p.text)].join(NL))
    sources.push(...[...pages.map((p) => p.a), ...opened[i].map((p) => p.a)].filter((a, n, all) => all.indexOf(a) === n).map((a: Article) => ({ uri: a.url, title: host(a.url), head, at: a.at })))
  })
  return { found: texts.length ? { text: texts.join(NL + NL), sources, model: 'presse', trace } : undefined, leads, trace }
}
