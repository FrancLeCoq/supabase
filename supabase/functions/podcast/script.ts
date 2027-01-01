// ================================================================
//  podcast/script.ts — le dialogue : ecriture en francais, controle face aux articles, version anglaise.
//  Une replique par ligne : « PAULINE: … » ou « FRANCIS: … », apres « TITRE: » et « RESUME: ».
// ================================================================
import { tfetch } from '../_shared/ai.ts'
import { LONGEST, POINTS, type Podcast, type Side, WORDS_MAX, wordsFor } from '../_shared/podcast.ts'

const NL = String.fromCharCode(10)
export interface Turn { who: 'PAULINE' | 'FRANCIS'; text: string }
export const turnsOf = (script: string): Turn[] => script.split(NL).reduce<Turn[]>((all, line) => {
  const m = line.replace(/[*_#`]/g, '').trim().match(/^(PAULINE|FRANCIS)\s*:\s*(.*)$/i), text = m ? m[2] : line.replace(/[*_#`]/g, '').trim()
  if (m) all.push({ who: m[1].toUpperCase() as Turn['who'], text }); else if (text && all.length) all[all.length - 1].text += ' ' + text
  return all
}, []).filter((t) => t.text)
export const wordsOf = (script: string) => turnsOf(script).reduce((n, t) => n + (t.text.match(/[\p{L}\d]+(?:['’-][\p{L}\d]+)*/gu) || []).length, 0)
export function parse(out: string): Pick<Side, 'title' | 'summary' | 'script'> | null {
  const line = (k: string) => out.match(new RegExp('^\\W*(?:' + k + ')\\W*:\\s*(.+)$', 'mi'))?.[1].replace(/[*_`]/g, '').trim() || ''
  const title = line('TITRE|TITLE').replace(/\.$/, ''), summary = line('R[ÉE]SUM[ÉE]|SUMMARY'), turns = turnsOf(out.slice(Math.max(0, out.search(/^\W*(PAULINE|FRANCIS)\W*:/m))))
  return title && summary && turns.length >= 4 ? { title: title.slice(0, 110), summary: summary.slice(0, 420), script: turns.map((t) => t.who + ': ' + t.text).join(NL) } : null
}

// Les meilleurs ecrivent d'abord ; satures ou muets, le suivant prend la main. A l'essai suivant, c'est lui qui commence ; le plus rapide (Flash-Lite) n'ecrit que si les autres sont satures depuis deux essais.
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
  'RESUME: <une ou deux phrases qui disent de quoi on parle, 200 caractères au plus>', 'FRANCIS: …', 'PAULINE: …', '(et ainsi de suite)',
]
const STYLE = [
  'PAULINE est journaliste : elle donne les faits et dit en une phrase ce que ça change. FRANCIS relance : il pose la question que se pose l’auditeur, ou passe au sujet suivant, en 5 à 14 mots, jamais un simple « Ah oui ? ».',
  'STYLE : français parlé, phrases courtes, droit au but, aucun remplissage. Neutre et sobre, sans blague sur un drame. Pas de liste, pas d’emoji, pas de lien. Écris les nombres et les heures en toutes lettres, et développe les sigles peu connus.',
  'FAITS : n’utilise QUE les faits donnés plus bas. Aucun chiffre, nom, citation, date ou cause qui n’y soit pas. Si deux sources se contredisent, laisse ce point de côté. Ce qui est probable reste « probable », ce qu’une personne affirme lui reste attribué. Ne cite jamais le titre « EVENT ».',
]
export function prompt(p: Podcast, heard: string[], note = ''): string {
  const words = Math.min(wordsFor(p.target), WORDS_MAX - 20), size = 'LONGUEUR : entre ' + (words - 20) + ' et ' + (words + 10) + ' mots de dialogue au total. C’est impératif : l’épisode dure ' + (p.target === 90 ? 'une minute trente' : p.target === 60 ? 'une minute' : 'deux minutes') + '.'
  const fix = note ? ['', 'LA VERSION PRÉCÉDENTE AVAIT CES ERREURS, ne les refais pas : ' + note] : []
  if (p.kind === 'special') return ['Tu écris un épisode du podcast du Coq Français, un dialogue entre deux voix. Nous sommes ' + today() + '.', 'SUJET DEMANDÉ : ' + p.subject, '',
    'PLAN : FRANCIS ouvre par une accroche d’une phrase sur ce sujet précis ; puis quatre ou cinq questions et réponses qui s’enchaînent, chacune avec un fait nouveau ; PAULINE finit par ce qu’il faut retenir, en deux phrases ; FRANCIS remercie en quelques mots et dit « à bientôt sur Le Coq Français ».',
    'PAULINE parle en 25 à 45 mots à chaque fois.', ...STYLE, size, ...FORM, ...fix, '', 'FAITS :', p.facts].join(NL)
  const o = POINTS[p.kind], next = p.kind === 'morning' ? 'à midi' : p.kind === 'midday' ? 'à dix-huit heures trente' : 'demain matin à huit heures'
  return ['Tu écris « Le ' + o.fr.toLowerCase() + ' » du Coq Français, un podcast qui résume l’actualité en bref, dialogue entre deux voix. Nous sommes ' + today() + '.', '',
    'CHOIX : garde les QUATRE sujets les plus importants pour un auditeur français, de thèmes et de pays variés (deux au plus sur une même crise). Le plus important d’abord. Un fait divers local seulement si tout le pays en parle.',
    'PLAN : FRANCIS salue (« ' + (p.kind === 'evening' ? 'Bonsoir' : 'Bonjour') + ', c’est le ' + o.fr.toLowerCase() + ' du Coq Français ») et annonce le premier sujet, en une ou deux phrases courtes ; puis, pour chaque sujet, PAULINE raconte en 25 à 45 mots, et FRANCIS enchaîne ; FRANCIS termine par « Prochain point ' + next + '. » et un au revoir très bref.',
    ...STYLE, size, ...FORM, ...(heard.length ? ['', 'DÉJÀ DIT dans les points précédents (ne le répète pas tel quel : soit un fait nouveau, soit un autre sujet) :', ...heard.map((h) => '- ' + h)] : []), ...fix, '', 'FAITS :', p.facts].join(NL)
}
export const write = (p: Podcast, heard: string[], until: number, trace: string[], note = '') => ask([0, 1, 2, 3].map((i) => WRITERS[(i + p.tries) % 4]).concat(p.tries > 3 ? WRITERS[4] : []), prompt(p, heard, note), 0.6, until, trace, (s) => !!parse(s)).then((s) => s ? parse(s) : null)

// Trop long : on coupe, sans rien ajouter.
export async function tighten(s: Pick<Side, 'title' | 'summary' | 'script'>, words: number, until: number, trace: string[]) {
  const out = await ask(WRITERS, ['Raccourcis ce dialogue de podcast à ' + words + ' mots au plus (il en fait ' + wordsOf(s.script) + '). Retire les détails secondaires et les répétitions, garde tous les sujets, l’ouverture et la fin. N’ajoute aucun fait. Garde exactement la même présentation, ligne par ligne.', '', 'TITRE: ' + s.title, 'RESUME: ' + s.summary, s.script].join(NL), 0.3, until, trace, (x) => !!parse(x))
  const short = out ? parse(out) : null
  return short && wordsOf(short.script) < wordsOf(s.script) ? short : s
}

// Chaque affirmation est comparee aux articles. '' : conforme ; null : aucun modele disponible.
export async function check(s: Pick<Side, 'title' | 'summary' | 'script'>, facts: string, until: number, trace: string[]): Promise<string | null> {
  const out = await ask(READERS, ['You are the fact-checker of a news podcast. Compare the SCRIPT (in French) with its SOURCES, statement by statement.', 'SOURCES:', '---', facts, '---', 'SCRIPT:', 'TITRE: ' + s.title, 'RESUME: ' + s.summary, s.script, '---',
    'WRONG means: a figure, name, place, date, cause or consequence that no source gives or that contradicts them; a claim or a probability told as an established fact, or given to the wrong person; a plan told as already done; two different events mixed into one.',
    'NOT wrong: rounding, numbers written in words, other words with the same meaning, a detail left out, a greeting, a transition, a mild general remark without any new fact.',
    'Reply exactly OK if nothing is WRONG. Otherwise one line per error and nothing else: WRONG: "<words of the script>" = <what the sources really say, in French, 20 words at most>'].join(NL), 0.1, until, trace, (x) => /^\W*(OK|WRONG)/im.test(x), 'medium')
  return out ? [...out.matchAll(/^\W*WRONG[*\s:]+(.+)$/gim)].slice(0, 6).map((m) => m[1].trim().slice(0, 240)).join(' | ') : null
}
export const repair = (s: Pick<Side, 'title' | 'summary' | 'script'>, errors: string, until: number, trace: string[]) => ask(WRITERS, ['Ce dialogue de podcast contient des erreurs relevées par le vérificateur. Corrige UNIQUEMENT ces passages (ou retire-les), sans toucher au reste et sans rien ajouter. Garde exactement la même présentation, ligne par ligne.', '', 'ERREURS : ' + errors, '', 'TITRE: ' + s.title, 'RESUME: ' + s.summary, s.script].join(NL), 0.2, until, trace, (x) => !!parse(x)).then((x) => x ? parse(x) : null)

export async function translate(s: Partial<Side>, until: number, trace: string[]) {
  const max = Math.min(WORDS_MAX - 25, Math.round(wordsOf(s.script || '') * 1.02)), lines = turnsOf(s.script || '').length
  const out = await ask(WRITERS, ['Translate this French podcast dialogue into natural spoken English for an international audience. Same facts, same order, same speakers, one line per turn (' + lines + ' turns). Short sentences. At most ' + max + ' words in the dialogue. Numbers and times in words, prices and units as in the original. Explain in two or three words a French institution or acronym that a foreigner would not know.',
    '« Le point du matin / de midi / du soir » is "the morning brief" / "the midday brief" / "the evening brief" of Le Coq Français. Never add a fact.', 'Answer only with this layout, no formatting:', 'TITLE: <60 characters at most>', 'SUMMARY: <200 characters at most>', 'FRANCIS: …', 'PAULINE: …', '', 'TITLE: ' + s.title, 'SUMMARY: ' + s.summary, s.script].join(NL), 0.3, until, trace, (x) => turnsOf(parse(x)?.script || '').length >= lines - 1)
  return out ? parse(out) : null
}
export const tooLong = (seconds: number) => seconds > LONGEST
