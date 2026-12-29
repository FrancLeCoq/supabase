// ================================================================
//  racing/teams.ts — une couleur par ecurie, la meme pour les deux coequipiers.
//  main : l'aplat ; trim : le lisere. Les couleurs rappellent la livree tout en restant differentes d'une ecurie
//  a l'autre : le nom de l'ecurie est toujours ecrit a cote. Aucun logo (marques deposees).
// ================================================================
export interface Team { name: string; main: string; trim: string }
const t = (name: string, main: string, trim: string): Team => ({ name, main, trim })

const F1: [RegExp, Team][] = [
  [/mclaren/, t('McLaren', '#FF8000', '#16171B')],
  [/ferrari/, t('Ferrari', '#E8002D', '#FFE14D')],
  [/red ?b(ull|\.)/, t('Red Bull', '#2450D8', '#FFC906')],
  [/mercedes/, t('Mercedes', '#1FE0C4', '#C9D2DC')],
  [/aston/, t('Aston Martin', '#0E7C5E', '#CEDC00')],
  [/alpine/, t('Alpine', '#FF7AB8', '#0A6CFF')],
  [/williams/, t('Williams', '#1EA7FF', '#0B2A6F')],
  [/racing b|visa|^\W*rb\b/, t('Racing Bulls', '#A9B8FF', '#1B2AC4')],
  [/haas/, t('Haas', '#F1F3F6', '#E8002D')],
  [/audi/, t('Audi', '#7E8794', '#FF2A1A')],
  [/sauber|kick|stake/, t('Sauber', '#52E252', '#0C1A10')],
  [/cadillac/, t('Cadillac', '#C8A24A', '#F5F5F5')],
]
// Les equipes satellites d'abord : « Ducati Gresini » n'est pas l'equipe officielle Ducati.
const GP: [RegExp, Team][] = [
  [/tech ?3/, t('Tech3', '#FFB21A', '#1B2A6B')],
  [/vr ?46/, t('VR46', '#E8F51E', '#15161A')],
  [/gresini/, t('Gresini', '#7CCBFF', '#D3122E')],
  [/trackhouse/, t('Trackhouse', '#EEF1F6', '#2447C9')],
  [/pramac/, t('Pramac', '#8A5BFF', '#FFFFFF')],
  [/lcr/, t('LCR Honda', '#12B05B', '#E2001A')],
  [/aprilia/, t('Aprilia', '#C4218E', '#16171B')],
  [/ducati/, t('Ducati', '#E8112D', '#FFFFFF')],
  [/yamaha/, t('Yamaha', '#1F49E0', '#7CF03A')],
  [/honda|hrc/, t('Honda', '#94142F', '#FFFFFF')],
  [/ktm/, t('KTM', '#FF6A00', '#1B2A6B')],
]
// F1 : le nom ecrit en premier l'emporte (« Williams Mercedes » est une Williams). MotoGP : l'ordre du tableau.
export function teamOf(name: string, isF1: boolean): Team {
  const s = String(name || '').toLowerCase()
  const found = (isF1 ? F1 : GP).map(([re, team]) => ({ team, at: s.search(re) })).filter((x) => x.at >= 0)
  if (isF1) found.sort((a, b) => a.at - b.at)
  return found[0]?.team || t(String(name || '').trim(), '#5B677A', '#A9B4C6')
}
