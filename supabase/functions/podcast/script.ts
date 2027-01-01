// ================================================================
//  podcast/script.ts — le dialogue : ecriture en francais, controle face aux articles, version anglaise.
//  Une replique par ligne : « PAULINE: … » ou « FRANCIS: … », apres « TITRE: », « RESUME: » et « SUJETS: ».
// ================================================================
import { tfetch } from '../_shared/ai.ts'
import { type Kind, POINTS, type Podcast, type Side, wordsFor, wordsMost } from '../_shared/podcast.ts'

const NL = String.fromCharCode(10)
export interface Turn { who: 'PAULINE' | 'FRANCIS'; text: string }
export const turnsOf = (script: string): Turn[] => script.split(NL).reduce<Turn[]>((all, line) => {
  const m = line.replace(/[*_#`]/g, '').trim().match(/^(PAULINE|FRANCIS)\s*:\s*(.*)$/i), text = m ? m[2] : line.replace(/[*_#`]/g, '').trim()
  if (m) all.push({ who: m[1].toUpperCase() as Turn['who'], text }); else if (text && all.length) all[all.length - 1].text += ' ' + text
  return all
}, []).filter((t) => t.text)
export const wordsOf = (script: string) => turnsOf(script).reduce((n, t) => n + (t.text.match(/[\p{L}\d]+(?:['’-][\p{L}\d]+)*/gu) || []).length, 0)
export type Text = Pick<Side, 'title' | 'summary' | 'topics' | 'script'>
// Part des mots dits avant le premier sujet : les titres de Francis, sur la musique.
export const opening = (script: string) => { const t = turnsOf(script); return t.length ? wordsOf(t[0].who + ': ' + t[0].text) / (wordsOf(script) || 1) : 0 }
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
// Un vrai dialogue : chacun son tour, Francis ouvre et ferme, et pas une question a chaque replique d'un point du jour.
export function flows(script: string, kind: Kind): boolean {
  const t = turnsOf(script), asked = t.filter((x) => x.who === 'FRANCIS' && /\?\s*$/.test(x.text)).length
  return t.length >= 5 && t.every((x, i) => x.who === (i % 2 ? 'PAULINE' : 'FRANCIS')) && t.length % 2 === 1 && !/\?\s*$/.test(t[t.length - 1].text) && (kind === 'special' || asked <= 2)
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
export function prompt(p: Podcast, heard: string[], note = '', most = wordsMost(120)): string {
  const words = Math.min(wordsFor(p.target), most - 20), size = 'LONGUEUR : entre ' + (words - 20) + ' et ' + (words + 10) + ' mots de dialogue au total. C’est impératif : l’épisode dure ' + lasts(p.target) + '.'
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
  const o = POINTS[p.kind], next = p.kind === 'morning' ? 'à midi' : p.kind === 'midday' ? 'à dix-huit heures trente' : 'demain matin à huit heures', count = p.target < 75 ? 3 : p.target > 110 ? 5 : 4, many = ['TROIS', 'QUATRE', 'CINQ'][count - 3]
  return ['Tu écris « Le ' + o.fr.toLowerCase() + ' » du Coq Français, un podcast qui résume l’actualité en bref, dialogue entre deux voix. Nous sommes ' + today() + '.', '',
    'CHOIX : garde les ' + many + ' sujets les plus importants pour un auditeur français, de thèmes et de pays variés (deux au plus sur une même crise). Le plus important d’abord. Un fait divers local seulement si tout le pays en parle.',
    'PLAN :',
    '1. FRANCIS ouvre, sur la musique, par ces mots exacts : « ' + (p.kind === 'evening' ? 'Bonsoir' : 'Bonjour') + ' ! Dans les titres de l’actualité : », puis il annonce les ' + many.toLowerCase() + ' sujets dans l’ordre, 4 à 8 mots chacun, en une seule phrase fluide qui finit par « et … ». Pas de chiffre inutile.',
    '2. PAULINE enchaîne : « On commence avec… » et raconte le premier sujet en 30 à 45 mots. Si un fait y répond, FRANCIS peut poser UNE question sur ce premier sujet, et PAULINE y répond en 15 à 25 mots.',
    '3. Pour chacun des autres sujets : FRANCIS y amène par une phrase affirmative de 6 à 14 mots, autrement que dans les titres (« Direction l’Inde, maintenant. Les secours cherchent encore des survivants. »), puis PAULINE le raconte en 25 à 40 mots, sans répéter l’annonce. FRANCIS ne pose JAMAIS de question sur un sujet que PAULINE vient de finir.',
    '4. Après le dernier sujet, une seule réplique de FRANCIS : « C’était le ' + o.fr.toLowerCase() + ' du Coq Français. Prochain point ' + next + '. » et un au revoir très bref.',
    ...STYLE, size, ...FORM.map((l) => l.startsWith('RESUME') ? 'RESUME: <les ' + many.toLowerCase() + ' sujets, en une ou deux phrases courtes, 200 caractères au plus>' : l), ...(heard.length ? ['', 'DÉJÀ DIT dans les points précédents (ne le répète pas tel quel : soit un fait nouveau, soit un autre sujet) :', ...heard.map((h) => '- ' + h)] : []), ...fix, '', 'FAITS :', p.facts].join(NL)
}
// Un point du jour s'ouvre sur ses titres, et dit ses sujets.
const complete = (s: Text | null, kind: Kind) => !!s && flows(s.script, kind) && s.topics.length > 1 && (kind === 'special' || /titres de l.actu/i.test(turnsOf(s.script)[0].text))
export const write = (p: Podcast, heard: string[], until: number, trace: string[], note = '', most = wordsMost(120)) => ask([0, 1, 2, 3].map((i) => WRITERS[(i + p.tries) % 4]).concat(p.tries > 5 ? WRITERS[4] : []), prompt(p, heard, note, most), 0.7, until, trace, (s) => complete(parse(s), p.kind)).then((s) => s ? parse(s) : null)

// Trop long : on coupe, sans rien ajouter.
export async function tighten(s: Text, words: number, until: number, trace: string[]) {
  const out = await ask(WRITERS, ['Raccourcis ce dialogue de podcast à ' + words + ' mots au plus (il en fait ' + wordsOf(s.script) + '). Retire les détails secondaires et les répétitions, garde tous les sujets, l’ouverture et la fin. N’ajoute aucun fait. Garde exactement la même présentation, ligne par ligne.', '', head(s)].join(NL), 0.3, until, trace, (x) => flows(parse(x)?.script || '', 'special'))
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
export const repair = (s: Text, errors: string, until: number, trace: string[]) => ask(WRITERS, ['Ce dialogue de podcast contient des erreurs relevées par le vérificateur. Corrige UNIQUEMENT ces passages (ou retire-les), sans toucher au reste et sans rien ajouter. Une question sans réponse devient une phrase affirmative qui annonce la réplique suivante. Garde exactement la même présentation, ligne par ligne.', '', 'ERREURS : ' + errors, '', head(s)].join(NL), 0.2, until, trace, (x) => flows(parse(x)?.script || '', 'special')).then((x) => { const n = x ? parse(x) : null; return n ? { ...n, topics: n.topics.length ? n.topics : s.topics } : null })

export async function translate(s: Partial<Side>, until: number, trace: string[]) {
  const max = Math.round(wordsOf(s.script || '') * 1.02), lines = turnsOf(s.script || '').length
  const out = await ask(WRITERS, ['Translate this French podcast dialogue into natural spoken English for an international audience. Same facts, same order, same speakers, one line per turn (' + lines + ' turns). Short sentences. At most ' + max + ' words in the dialogue. Numbers and times in words, prices and units as in the original. Explain in two or three words a French institution or acronym that a foreigner would not know.',
    '« Le point du matin / de midi / du soir » is "the morning brief" / "the midday brief" / "the evening brief" of Le Coq Français, and « Dans les titres de l’actualité » is "In the headlines". Never add a fact.', 'Answer only with this layout, no formatting:', 'TITLE: <60 characters at most>', 'SUMMARY: <200 characters at most>', ...(s.topics?.length ? ['TOPICS: <the same ' + s.topics.length + ' topics, same order, separated by |>'] : []), 'FRANCIS: …', 'PAULINE: …', '', head(s, true)].join(NL), 0.3, until, trace, (x) => turnsOf(parse(x)?.script || '').length >= lines - 1)
  return out ? parse(out) : null
}
