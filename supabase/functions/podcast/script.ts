// ================================================================
//  podcast/script.ts — le dialogue : ecriture en francais, controle face aux articles, version anglaise.
//  Une replique par ligne : « PAULINE: … » ou « FRANCIS: … », apres « TITRE: », « RESUME: » et « SUJETS: ».
//  Un point du jour : quatre titres lances par Francis, chacun developpe par Pauline. Le salut, la date, l'heure et l'au revoir sont ecrits ici (spoken), pas par l'IA.
// ================================================================
import { tfetch } from '../_shared/ai.ts'
import { DAILY, type Kind, POINTS, type Podcast, type Settings, type Side, wordsFor, wordsMost } from '../_shared/podcast.ts'

const NL = String.fromCharCode(10)
export interface Turn { who: 'PAULINE' | 'FRANCIS'; text: string }
export const turnsOf = (script: string): Turn[] => script.split(NL).reduce<Turn[]>((all, line) => {
  const m = line.replace(/[*_#`]/g, '').trim().match(/^(PAULINE|FRANCIS)\s*:\s*(.*)$/i), text = m ? m[2] : line.replace(/[*_#`]/g, '').trim()
  if (m) all.push({ who: m[1].toUpperCase() as Turn['who'], text }); else if (text && all.length) all[all.length - 1].text += ' ' + text
  return all
}, []).filter((t) => t.text)
export const wordsOf = (script: string) => turnsOf(script).reduce((n, t) => n + (t.text.match(/[\p{L}\d]+(?:['’-][\p{L}\d]+)*/gu) || []).length, 0)
export type Text = Pick<Side, 'title' | 'summary' | 'topics' | 'script'>
// Ce que disent les voix. Un point du jour s'ouvre sur le salut, la date et l'heure de sortie, et finit sur le prochain rendez-vous actif.
const GREET = { fr: { morning: ['Bonjour', 'Bonne journée !'], midday: ['Bonjour', 'Bel après-midi !'], evening: ['Bonsoir', 'Bonne nuit !'] }, en: { morning: ['Good morning', 'Have a great day!'], midday: ['Good afternoon', 'Enjoy your afternoon!'], evening: ['Good evening', 'Good night!'] } }
const paris = (d: Date, lang: 'fr' | 'en', o: Intl.DateTimeFormatOptions) => d.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US', { timeZone: 'Europe/Paris', ...o })
function hour(h: number, m: number, lang: 'fr' | 'en'): string {
  if (lang === 'fr') return (h === 12 ? 'midi' : !h ? 'minuit' : h + (h > 1 ? ' heures' : ' heure')) + (m ? ' ' + m : '')
  return (h % 12 || 12) + (m ? ':' + String(m).padStart(2, '0') : '') + (h < 12 ? ' a.m.' : ' p.m.')
}
export function spoken(p: Podcast, lang: 'fr' | 'en', set: Settings): Turn[] {
  const body = turnsOf(p[lang].script || ''), kind = p.kind; if (kind === 'special') return body
  const at = new Date(p.publish_at || Date.now()), [h, m] = at.toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).split(':').map(Number), [hello, bye] = GREET[lang][kind]
  const day = paris(at, lang, { weekday: 'long', day: 'numeric', month: 'long' }).replace(/\b1 (?=\p{L})/u, lang === 'fr' ? '1er ' : '1 ')
  const i = DAILY.indexOf(kind), next = [...DAILY.slice(i + 1), ...DAILY.slice(0, i + 1)].find((k) => set.slots[k].on), late = !!next && DAILY.indexOf(next) <= i, [nh, nm] = next ? POINTS[next].at.split(':').map(Number) : [0, 0]
  const open = lang === 'fr' ? hello + ' ! Point sur l’essentiel de l’actualité, en ce ' + day + ', ' + hour(h, m, 'fr') + '.' : hello + '! Here is the essential news for ' + day + ', at ' + hour(h, m, 'en') + ' in Paris.'
  const then = !next ? '' : lang === 'fr' ? ' Prochain point ' + (late ? 'demain à ' : 'à ') + hour(nh, nm, 'fr') + '.' : ' Next brief ' + (late ? 'tomorrow ' : '') + 'at ' + hour(nh, nm, 'en') + '.'
  return [{ who: 'FRANCIS', text: open }, ...body, { who: 'FRANCIS', text: ((lang === 'fr' ? 'C’était l’essentiel de l’actualité, sur Le Coq Français.' : 'That was the essential news, on Le Coq Français.') + then).replace(/\.\.$/, '.') + ' ' + bye }]
}
export const head = (s: Partial<Text>, en = false) => [(en ? 'TITLE: ' : 'TITRE: ') + s.title, (en ? 'SUMMARY: ' : 'RESUME: ') + s.summary, ...(s.topics?.length ? [(en ? 'TOPICS: ' : 'SUJETS: ') + s.topics.join(' | ')] : []), s.script].join(NL)
export function parse(out: string): Text | null {
  const line = (k: string) => out.match(new RegExp('^\\W*(?:' + k + ')\\W*:\\s*(.+)$', 'mi'))?.[1].replace(/[*_`]/g, '').trim() || ''
  const title = line('TITRE|TITLE').replace(/\.$/, ''), summary = line('R[ÉE]SUM[ÉE]|SUMMARY'), topics = line('SUJETS|TOPICS').split('|').map((t) => t.trim().replace(/^[-•\d.)\s]+|\.$/g, '').slice(0, 90)).filter(Boolean).slice(0, 6), turns = turnsOf(out.slice(Math.max(0, out.search(/^\W*(PAULINE|FRANCIS)\W*:/m))))
  return title && summary && turns.length >= 4 ? { title: title.slice(0, 110), summary: summary.slice(0, 420), topics, script: turns.map((t) => t.who + ': ' + t.text).join(NL) } : null
}

// Les meilleurs ecrivent d'abord ; satures ou muets, le suivant prend la main. A l'essai suivant, c'est lui qui commence ; le plus rapide (Flash-Lite) n'ecrit que si les autres sont satures depuis quatre essais.
const WRITERS = ['gemini-helium', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite'], READERS = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']
export async function ask(models: string[], prompt: string, temperature: number, until: number, trace: string[], good: (s: string) => boolean = Boolean, think = 'low'): Promise<string> {
  for (const [i, model] of models.entries()) {
    const t0 = Date.now(), last = i === models.length - 1, left = Math.min(until - t0 - (last ? 0 : 25000), 70000); if (left < 8000) continue   // un modele lent ne prend pas le temps du dernier, toujours rapide
    try {
      const res = await tfetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY') || '' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature, maxOutputTokens: 24000, thinkingConfig: { thinkingLevel: think } } }) }, left)
      const data = await res.json().catch(() => null), out = (data?.candidates?.[0]?.content?.parts || []).filter((p: any) => p.text && !p.thought).map((p: any) => p.text).join('').trim()
      trace.push(model + ' HTTP ' + res.status + ' ' + Math.round((Date.now() - t0) / 1000) + 's' + (!out ? ' vide ' + (data?.candidates?.[0]?.finishReason || data?.error?.status || '') : good(out) ? '' : ' mal presente'))
      if (out && good(out)) return out
    } catch (e) { trace.push(model + ' ' + String(e).slice(0, 50)) }
  }
  return ''
}

const today = () => new Date(Date.now()).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const FORM = [
  'FORME : réponds uniquement avec ceci, une réplique par ligne, sans mise en forme ni indication de ton :',
  'TITRE: <le fait le plus fort, comme un titre de presse, 4 à 9 mots, 60 caractères au plus>',
  'RESUME: <une ou deux phrases qui disent de quoi on parle, 200 caractères au plus>', 'SUJETS: <les sujets développés, dans l’ordre du dialogue, séparés par | ; 3 à 8 mots chacun, compréhensibles seuls>', 'FRANCIS: …', 'PAULINE: …', '(et ainsi de suite)',
]
// Un point du jour : quatre fois un titre court de Francis puis le recit de Pauline, sans question. Un podcast du owner : un vrai dialogue, Francis ouvre et ferme.
export const STORIES = 4
export function flows(script: string, kind: Kind): boolean {
  const t = turnsOf(script); if (!t.length || !t.every((x, i) => x.who === (i % 2 ? 'PAULINE' : 'FRANCIS'))) return false
  if (kind !== 'special') return t.length === STORIES * 2 && t.every((x) => x.who === 'PAULINE' ? wordsOf('PAULINE: ' + x.text) >= 12 : !/\?/.test(x.text) && wordsOf('FRANCIS: ' + x.text) <= 16)
  return t.length >= 5 && t.length % 2 === 1 && !/\?\s*$/.test(t[t.length - 1].text)
}
const STYLE = [
  'PAULINE est journaliste : elle donne les faits, et la conséquence concrète seulement si les FAITS la disent. Jamais de phrase vague du genre « cela accentue les tensions ».',
  'DIALOGUE : deux personnes qui se parlent, pas deux personnes qui lisent. Chacun son tour, et chaque réplique part de ce que l’autre vient de dire. Si FRANCIS pose une question, la réplique de PAULINE juste après y répond dès ses premiers mots ; si les FAITS n’y répondent pas, il ne la pose pas. De temps en temps, pas à chaque fois, PAULINE enchaîne par un mot court et naturel (« Exactement. », « Oui, et ce n’est pas tout. », « Justement. »).',
  'STYLE : français parlé, phrases courtes, droit au but, aucun remplissage. Neutre et sobre, sans blague sur un drame. Pas de liste, pas d’emoji, pas de lien. Écris les nombres et les heures en toutes lettres, et développe les sigles peu connus.',
  'FAITS : n’utilise QUE les faits donnés plus bas. Aucun chiffre, nom, citation, date ou cause qui n’y soit pas. Si deux sources se contredisent, garde la plus récente ou laisse ce point de côté. Ce qui est probable reste « probable », ce qu’une personne affirme lui reste attribué. Ne cite jamais le titre « EVENT ».',
]
const TONE = [
  '« FRANCIS: Attends, ça veut dire qu’ils n’ont jamais volé avec ce moteur ?', 'PAULINE: Jamais. Au sol, oui, des dizaines de fois. En l’air, mardi, ce sera la première.',
  'FRANCIS: Donc on ne regarde pas seulement si la fusée décolle. On regarde si elle revient.', 'PAULINE: C’est exactement ça. Et elle aura onze minutes pour le faire. »',
]
const lasts = (s: number) => [['une minute', 'deux minutes'][Math.floor(s / 60) - 1] || '', ['', 'quinze', 'trente', 'quarante-cinq'][s % 60 / 15] + (s < 60 ? ' secondes' : '')].join(' ').trim()
// most : mots au plus, selon la duree maximale reglee.
export function prompt(p: Podcast, note = '', most = wordsMost(120, p.kind !== 'special')): string {
  const words = Math.min(wordsFor(p.target, p.kind !== 'special'), most - 20), size = 'LONGUEUR : entre ' + (words - 20) + ' et ' + (words + 10) + ' mots de dialogue au total. C’est impératif : l’épisode dure ' + lasts(p.target) + '.'
  const fix = note ? ['', 'LA VERSION PRÉCÉDENTE AVAIT CES ERREURS, ne les refais pas : ' + note] : []
  if (p.kind === 'special') return ['Tu écris un épisode du podcast du Coq Français, une vraie conversation entre deux voix. Nous sommes ' + today() + '.', 'DEMANDE (sujet, angle et questions à suivre) : ' + p.subject, '',
    'PLAN :',
    '1. FRANCIS ouvre, sur la musique : il salue, dit le sujet et pourquoi il vaut le détour, en deux phrases, 20 à 35 mots.',
    '2. PAULINE dit tout de suite ce qui est différent ou important cette fois.',
    '3. Trois à cinq échanges, un seul aspect à la fois, chacun avec des faits nouveaux (dates, chiffres, noms). FRANCIS varie ses relances : une vraie question d’auditeur, ou une reformulation simple de ce qu’il vient d’entendre (« Donc, si je comprends bien, tout le monde repart de zéro. »). PAULINE y rebondit, puis ajoute un fait, en 25 à 45 mots. Un mot technique est aussitôt expliqué en mots simples.',
    '4. FRANCIS demande ce qu’il faudra surveiller (ou retenir) ; PAULINE répond en trois points courts : « Trois choses. D’abord… Ensuite… Et enfin… ».',
    '5. FRANCIS ferme : le prochain rendez-vous daté si les FAITS le donnent, puis « à bientôt sur Le Coq Français ».',
    'Si la DEMANDE donne des questions ou des points à expliquer, le dialogue les suit dans l’ordre, et laisse de côté ceux auxquels les FAITS ne répondent pas. FRANCIS ne les lit jamais tels quels : ce sont des thèmes, pas ses répliques.',
    'PAS UN INTERROGATOIRE : dans tout l’épisode, FRANCIS pose au plus DEUX questions, en plus de celle du point quatre. Ses autres répliques ne sont pas des questions : il redit l’essentiel avec ses mots (« Donc… »), s’étonne, ou amène lui-même l’aspect suivant par un fait.',
    'Ne récite pas : au plus trois noms propres ou chiffres par réplique de PAULINE, les plus parlants ; les autres, tant pis. PAULINE porte UNE idée par réplique, dit à quoi elle sert ou ce qu’on verra à l’écran, et laisse de côté les détails secondaires. Une déduction simple et évidente est permise si elle n’ajoute ni chiffre, ni nom, ni cause.',
    'EXEMPLE DE TON, sur un tout autre sujet (n’en reprends ni les mots ni les faits) :', ...TONE, ...STYLE, size, ...FORM, ...fix, '', 'FAITS :', p.facts].join(NL)
  const each = Math.round(words / STORIES) - 8
  return ['Tu écris le flash info du Coq Français, à deux voix, dans le rythme d’une grande radio nationale : ça claque, ça avance, on reste accroché. Nous sommes ' + today() + '.', '',
    'CHOIX : puise dans les FAITS les QUATRE ACTUALITÉS MAJEURES du moment pour un auditeur français, celles qui ouvriraient le journal d’une grande radio. Quatre sujets distincts, le plus important d’abord, la France comme le monde. Peu importe qu’un sujet ait déjà été traité plus tôt dans la journée : s’il reste majeur, il y est, dans son état le plus récent. Un fait divers local seulement si tout le pays en parle.',
    'PLAN : exactement huit répliques, FRANCIS puis PAULINE, quatre fois de suite.',
    '- FRANCIS lance le titre : une seule phrase affirmative de 5 à 11 mots, percutante, comprise dès la première écoute, avec le lieu ou le nom qui situe tout de suite (« Tempête Éric : trois cent cinquante mille foyers sans électricité. », « Ukraine : la trêve est terminée. »). Jamais de question, jamais de formule de liaison (« Direction… », « Passons à… », « On commence avec… »).',
    '- PAULINE développe aussitôt, en ' + (each - 6) + ' à ' + (each + 6) + ' mots : elle entre directement dans les faits, sans « oui », ni « exactement », ni « justement », et sans répéter le titre. Ce qui s’est passé, où, quand, le chiffre le plus parlant, puis ce qui vient ensuite si les FAITS le disent.',
    'Pas de bonjour, pas de date d’ouverture, pas d’au revoir : ils sont ajoutés ensuite.',
    'RYTHME : phrases courtes, 5 à 16 mots, un fait par phrase, verbes d’action, au présent ou au passé composé. Varie les débuts de phrase. Aucune phrase vague du genre « cela accentue les tensions ».',
    'STYLE : français parlé de radio, neutre et sobre, sans blague sur un drame. Pas de liste, pas d’emoji, pas de lien. Écris les nombres et les heures en toutes lettres, et développe les sigles peu connus.',
    STYLE[3], size, ...FORM.map((l) => l.startsWith('RESUME') ? 'RESUME: <les quatre sujets, en une ou deux phrases courtes, 200 caractères au plus>' : l), ...fix, '', 'FAITS :', p.facts].join(NL)
}
// Un point du jour dit aussi ses quatre sujets, pour le site et la video.
const complete = (s: Text | null, kind: Kind) => !!s && flows(s.script, kind) && (kind === 'special' ? s.topics.length > 1 : s.topics.length === STORIES)
export const write = (p: Podcast, until: number, trace: string[], note = '', most?: number) => ask([0, 1, 2, 3].map((i) => WRITERS[(i + p.tries) % 4]).concat(p.tries > 5 ? WRITERS[4] : []), prompt(p, note, most), 0.7, until, trace, (s) => complete(parse(s), p.kind)).then((s) => s ? parse(s) : null)

// Trop long : on coupe, sans rien ajouter.
export async function tighten(s: Text, words: number, kind: Kind, until: number, trace: string[]) {
  const out = await ask(WRITERS, ['Raccourcis ce dialogue de podcast à ' + words + ' mots au plus (il en fait ' + wordsOf(s.script) + '). Retire les détails secondaires et les répétitions, garde tous les sujets et toutes les répliques. N’ajoute aucun fait. Garde exactement la même présentation, ligne par ligne.', '', head(s)].join(NL), 0.3, until, trace, (x) => flows(parse(x)?.script || '', kind))
  const short = out ? parse(out) : null
  return short && wordsOf(short.script) < wordsOf(s.script) ? { ...short, topics: short.topics.length ? short.topics : s.topics } : s
}

// Chaque affirmation est comparee aux articles. '' : conforme ; null : aucun modele disponible.
export async function check(s: Text, facts: string, until: number, trace: string[]): Promise<string | null> {
  const out = await ask(READERS, ['You are the fact-checker of a news podcast. Compare the SCRIPT (in French) with its SOURCES, statement by statement.', 'SOURCES:', '---', facts, '---', 'SCRIPT:', head(s), '---',
    'WRONG means: a figure, name, place, date, cause or consequence that no source gives or that contradicts them; a claim or a probability told as an established fact, or given to the wrong person; a plan told as already done; two different events mixed into one; a question by FRANCIS that the very next line of PAULINE does not answer (then give, after =, a sentence that could replace the question).',
    'NOT wrong: rounding, numbers written in words, other words with the same meaning, a detail left out, a greeting, a transition, a mild general remark without any new fact, a simple and obvious deduction that adds no figure, name or cause.',
    'Reply exactly OK if nothing is WRONG. Otherwise one line per error and nothing else: WRONG: "<words of the script>" = <what the sources really say, in French, 20 words at most>'].join(NL), 0.1, until, trace, (x) => /^\W*(OK|WRONG)/im.test(x), 'medium')
  return out ? [...out.matchAll(/^\W*WRONG[*\s:]+(.+)$/gim)].slice(0, 6).map((m) => m[1].trim().slice(0, 240)).join(' | ') : null
}
export const repair = (s: Text, errors: string, kind: Kind, until: number, trace: string[]) => ask(WRITERS, ['Ce dialogue de podcast contient des erreurs relevées par le vérificateur. Corrige UNIQUEMENT ces passages (ou retire-les), sans toucher au reste et sans rien ajouter. Une question sans réponse devient une phrase affirmative qui annonce la réplique suivante. Garde exactement la même présentation, ligne par ligne.', '', 'ERREURS : ' + errors, '', head(s)].join(NL), 0.2, until, trace, (x) => flows(parse(x)?.script || '', kind)).then((x) => { const n = x ? parse(x) : null; return n ? { ...n, topics: n.topics.length ? n.topics : s.topics } : null })

export async function translate(s: Partial<Side>, kind: Kind, until: number, trace: string[]) {
  const max = Math.round(wordsOf(s.script || '') * 1.02), lines = turnsOf(s.script || '').length
  const out = await ask(WRITERS, ['Translate this French podcast dialogue into natural spoken English for an international audience. Same facts, same order, same speakers, one line per turn (' + lines + ' turns). Short sentences. At most ' + max + ' words in the dialogue. Numbers and times in words, prices and units as in the original. Explain in two or three words a French institution or acronym that a foreigner would not know.',
    ...(kind === 'special' ? [] : ['This is a radio news flash. Each line of FRANCIS is a headline: 5 to 12 words, punchy, affirmative. Each line of PAULINE goes straight to the facts.']), 'Never add a fact.', 'Answer only with this layout, no formatting:', 'TITLE: <60 characters at most>', 'SUMMARY: <200 characters at most>', ...(s.topics?.length ? ['TOPICS: <the same ' + s.topics.length + ' topics, same order, separated by |>'] : []), 'FRANCIS: …', 'PAULINE: …', '', head(s, true)].join(NL), 0.3, until, trace, (x) => { const n = turnsOf(parse(x)?.script || '').length; return kind === 'special' ? n >= lines - 1 : n === lines })
  return out ? parse(out) : null
}
