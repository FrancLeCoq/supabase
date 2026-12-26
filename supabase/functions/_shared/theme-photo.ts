// ================================================================
//  _shared/theme-photo.ts — choix de la photo d'une actu.
//
//    1. photo d'un article qui raconte l'actu (candidates deja trouvees) ;
//    2. sinon photo de THEME libre de droits : Gemini 3.5 Flash-Lite propose
//       des articles Wikipedia (lieu, institution, personne au coeur du sujet)
//       et on prend leurs images (Wikimedia Commons), plus celles d'Openverse ;
//    3. sinon rien.
//  A chaque etape le modele REGARDE les images et peut toutes les refuser.
//  Rien n'est stocke. L'auteur n'est cite (credit) que si la licence l'exige
//  (CC BY, CC BY-SA...) ; rien pour le domaine public et CC0.
// ================================================================
import { esc, formatCall, isNone, stripTags, tfetch, visionCall } from './ai.ts'

export interface Picture { url: string; bytes: Uint8Array; mime: string; page: string; credit?: string }
// skip : images deja proposees ; free : seulement celles sans auteur a citer.
export interface Only { skip?: string[]; free?: boolean }
export interface Shot { bytes: Uint8Array; mime: string; note: string }

const NL = String.fromCharCode(10)
const UA = { 'User-Agent': 'NewsImageBot/1.0' }
const API = 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&'

// Numero (a partir de 0) de la meilleure image, -1 = aucune, null = modele muet.
export async function chooseShot(story: string, shots: Shot[]): Promise<number | null> {
  if (!shots.length) return -1
  const out = await visionCall([
    'You are the photo editor of a news channel. NEWS STORY:', '---', story, '---',
    'Candidate pictures, in the order of the attached images:',
    ...shots.map((s, i) => (i + 1) + '. ' + s.note),
    'Pick the ONE picture that best illustrates this story: the event itself if possible, otherwise its place, institution, team or main person.',
    'REJECT any picture that: shows a DIFFERENT event, disaster, accident, race or conflict that readers could mistake for this one; is a portrait of a person who is NOT named in the story; is a site logo, banner, advert or text placeholder; is graphic or shocking; is a poor quality photo; shows a vintage or historic vehicle, building state or scene while the story is about today.',
    'A neutral photo of the right building, city or flag is fine. A real photo is better than an emblem. For a team, car or company, prefer the most recent date. If two are equally good, prefer the one marked "no credit needed".',
    'Prefer a real photo of the place, building, car or bike over a flag or emblem. A picture only loosely related (a truck, an advert, a shop, merchandise) is NOT suitable.',
    'Answer with the number only, or NONE if no picture is suitable.',
  ].join(NL), shots)
  if (!out) return null
  const n = Number((out.match(/\d+/) || [])[0] || 0)
  return n >= 1 && n <= shots.length ? n - 1 : -1
}

async function wiki(query: string, trace: string[]): Promise<any[]> {
  for (let i = 0; i < 2; i++) {
    try {
      const res = await tfetch(API + query, { headers: UA }, 8000)
      if (res.ok) {
        const data = await res.json()
        if (!data?.error) return data?.query?.pages || []
        trace.push('wikipedia: ' + data.error.code)
      } else { trace.push('wikipedia: HTTP ' + res.status); await res.body?.cancel() }
    } catch (e) { trace.push('wikipedia: ' + String(e).slice(0, 60)) }
    await new Promise((r) => setTimeout(r, 2000))   // saturation passagere
  }
  return []
}
const INFO = 'iiprop=url%7Csize%7Cmime%7Cextmetadata&iiurlwidth=1280&iiextmetadatafilter=LicenseShortName%7CArtist%7CDateTimeOriginal'
interface WikiImage { file: string; topic: string; url: string; small: string; date: string; credit: string }
const creditLine = (author: string, license: string, page: string) =>
  '📷 <a href="' + esc(page) + '">' + esc((author.replace(/\s+/g, ' ').trim().slice(0, 40) || 'Wikimedia Commons') + ', ' + license) + '</a>'
function readImage(p: any, topic: string, lead: boolean): WikiImage | null {
  const i = p?.imageinfo?.[0], m = i?.extmetadata || {}, file = String(p?.title || '').replace(/^File:/, '')
  // « shared » = Wikimedia Commons : uniquement des images libres.
  if (!i || p.imagerepository !== 'shared' || !/^image\/(jpeg|png|svg\+xml)$/.test(i.mime)) return null
  const ratio = i.width / i.height
  if (ratio < 0.6 || ratio > 2.6) return null
  if (!lead && (i.mime !== 'image/jpeg' || i.width < 900 || /logo|icon|map|signature|coat of arms|diagram|chart/i.test(file))) return null
  const license = stripTags(String(m.LicenseShortName?.value || '')).trim()
  if (!license) return null
  const free = /^(public domain|cc0|no restrictions|pd\b)/i.test(license)
  const url = String(i.thumburl || i.url)
  return { file, topic, url, small: url.replace('/1280px-', '/330px-'), date: stripTags(String(m.DateTimeOriginal?.value || '')).slice(0, 30),
    credit: free ? '' : creditLine(stripTags(String(m.Artist?.value || '')), license, String(i.descriptionurl || '')) }
}
// Openverse : photos libres de Flickr, musees, Commons... sans cle.
async function openverse(topic: string, trace: string[]): Promise<WikiImage[]> {
  try {
    const res = await tfetch('https://api.openverse.org/v1/images/?license=cc0,pdm,by,by-sa&page_size=10&q=' + encodeURIComponent(topic), { headers: UA }, 9000)
    if (!res.ok) { trace.push('openverse: HTTP ' + res.status); await res.body?.cancel(); return [] }
    return ((await res.json())?.results || []).filter((r: any) => !r.mature && r.width >= 900 && r.width / r.height > 0.6 && r.width / r.height < 2.6 && /^https:/.test(r.url || ''))
      .map((r: any) => ({ file: String(r.title || '').slice(0, 140), topic, url: String(r.url), small: String(r.thumbnail || r.url), date: '',
        credit: /^(cc0|pdm)$/.test(r.license) ? '' : creditLine(String(r.creator || ''), 'CC ' + String(r.license).toUpperCase() + ' ' + String(r.license_version || ''), String(r.foreign_landing_url || r.url)) }))
  } catch (e) { trace.push('openverse: ' + String(e).slice(0, 60)); return [] }
}
async function fetchImage(url: string, trace: string[]): Promise<{ bytes: Uint8Array; mime: string } | null> {
  try {
    const res = await tfetch(url, { headers: UA }, 10000)
    const mime = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
    if (!res.ok) trace.push('image HTTP ' + res.status)
    if (!res.ok || !/^image\/(jpeg|png|webp)$/.test(mime)) { await res.body?.cancel(); return null }
    const bytes = new Uint8Array(await res.arrayBuffer())
    return bytes.length < 9 * 1024 * 1024 ? { bytes, mime } : null
  } catch { return null }
}

export async function themePhoto(story: string, trace: string[], only: Only = {}): Promise<Picture | null> {
  const answer = await formatCall([
    'Find pictures to illustrate this news story:', '---', story, '---',
    'List 3 to 5 titles of EXISTING English Wikipedia articles whose photos would suit it, one per line, from the most specific to the most general.',
    'Good subjects: the building or institution involved, the city or place, the team, company or object, the flag of the country or organisation. A person ONLY if the story is mainly about that person.',
    'For a tragedy, attack, accident or disaster: only the neutral place, institution or flag. NEVER an article about another event.',
    'Example for a UN story: Headquarters of the United Nations / Flag of the United Nations.',
    'Output only the titles, nothing else.',
  ].join(NL), 0.2)
  const titles = isNone(answer) ? [] : answer.split(NL).map((l) => l.replace(/^[\s\d.*•-]+/, '').replace(/[|#<>[\]{}]/g, '').trim()).filter((l) => l && l.length < 90).slice(0, 5)
  if (!titles.length) { trace.push('theme: aucun sujet'); return null }
  trace.push('theme: ' + titles.join(' | '))

  // Image principale de chaque article + quelques photos des trois premiers.
  const freePhotos = Promise.all(titles.slice(0, 3).map((t) => openverse(t, trace)))
  const [leads, ...lists] = await Promise.all([
    wiki('redirects=1&prop=pageimages&piprop=name&pilicense=free&titles=' + titles.map(encodeURIComponent).join('%7C'), trace),
    ...titles.slice(0, 3).map((t) => wiki('redirects=1&generator=images&gimlimit=40&prop=imageinfo&' + INFO + '&titles=' + encodeURIComponent(t), trace)),
  ])
  const files = leads.filter((p: any) => p.pageimage).map((p: any) => ({ file: String(p.pageimage), topic: String(p.title) }))
  const infos = files.length ? await wiki('prop=imageinfo&' + INFO + '&titles=' + files.map((f) => encodeURIComponent('File:' + f.file)).join('%7C'), trace) : []
  const norm = (s: string) => s.replace(/_/g, ' ').trim()
  const images: WikiImage[] = []
  const add = (x: WikiImage | null) => { if (x && !images.some((y) => norm(y.file) === norm(x.file))) images.push(x) }
  for (const p of infos) add(readImage(p, files.find((f) => norm('File:' + f.file) === norm(String(p.title)))?.topic || '', true))
  lists.forEach((list, k) => list.map((p: any) => readImage(p, titles[k], false)).filter(Boolean).slice(0, 6).forEach(add))
  for (const list of await freePhotos) list.slice(0, 6).forEach(add)

  // Tri sur les noms de fichiers : jamais une personne absente de l'actu
  // (ancien pilote, ancien dirigeant). Plus fiable a part qu'avec les images.
  const list = images.slice(0, 36)
  const named = list.length ? await formatCall([
    'Today is ' + new Date().toISOString().slice(0, 10) + '.', 'NEWS STORY:', '---', story, '---', 'Image files:', ...list.map((im, i) => (i + 1) + '. ' + im.file + (im.date ? ' (dated ' + im.date + ')' : '')),
    'Which of these files must be excluded? Exclude a file if:',
    '(a) its name contains the name of a person (first name, surname, or a driver\'s car labelled with the driver\'s name) who is NOT named in the news story. Only exception: the current car or bike of the very team the story is about, photographed this year or last year;',
    '(b) it shows a vintage or historic vehicle, or a scene from another era, while the story is about today.',
    'Places, buildings, teams, companies and photographers do not count as persons.',
    'Answer ONLY with the numbers separated by commas, or NONE.',
  ].join(NL), 0) : ''
  const banned = new Set(isNone(named) ? [] : (named.match(/\d+/g) || []).map(Number))
  if (banned.size) trace.push('theme: ecartes ' + [...banned].map((n) => list[n - 1]?.file).join(' | '))
  const kept = list.filter((im, i) => !banned.has(i + 1) && !only.skip?.includes(im.url) && !(only.free && im.credit))

  const loaded = await Promise.all(kept.slice(0, 12).map(async (im) => ({ im, img: await fetchImage(im.small, trace) || (im.url !== im.small ? await fetchImage(im.url, trace) : null) })))
  const usable = loaded.filter((x) => x.img)
  trace.push('theme: ' + leads.length + ' articles, ' + lists.map((l) => l.length).join('+') + ' fichiers, ' + images.length + ' retenus, ' + usable.length + ' charges')
  if (!usable.length) { trace.push('theme: aucune image'); return null }
  const pick = await chooseShot(story, usable.map(({ im, img }) => ({ ...img!, note: 'about "' + im.topic + '", file "' + im.file + '"' + (im.date ? ', dated ' + im.date : '') + (im.credit ? '' : ', no credit needed') })))
  if (pick === null || pick < 0) { trace.push('theme: ' + usable.length + ' images, aucune retenue'); return null }
  const { im, img } = usable[pick]
  const full = await fetchImage(im.url, trace) || img!
  trace.push('theme: ' + im.file)
  return { url: im.url, ...full, page: '', credit: im.credit }
}
