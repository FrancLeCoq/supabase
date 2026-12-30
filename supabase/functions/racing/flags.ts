// ================================================================
//  racing/flags.ts — le drapeau d'un Grand Prix, d'apres le pays donne par la source, sinon son nom et son circuit.
// ================================================================
import { FLAGS } from '../_shared/assets.ts'

const WHERE: [string, RegExp][] = [
  ['my', /malay|sepang/], ['bh', /bahrain|sakhir/], ['sa', /saudi|jeddah|qiddiya/], ['at', /austria|spielberg|red bull ring/], ['au', /austral|melbourne|phillip|adelaide/],
  ['jp', /japan|suzuka|motegi/], ['cn', /chin(a|ese)|shanghai/], ['us', /miami|vegas|united states|austin|america|indianapolis/], ['ca', /canad|montr[eé]al/], ['mc', /monaco|monte.carlo/],
  ['pt', /portu|portim|algarve|estoril/], ['gb', /brit|silverstone|united kingdom/], ['be', /belg|francorchamps/], ['hu', /hungar|hungria|budapest|balaton/],
  ['sm', /san marino|misano/], ['it', /ital|monza|mugello|imola|emilia/], ['es', /spa(in|nish)|espa[nñ]a|madrid|barcelona|catal|jerez|arag|valencia/], ['az', /azerb|baku/], ['tr', /turk|istanbul/],
  ['sg', /singapore/], ['mx', /mexic/], ['br', /bra[zs]il|paulo|goi[aâ]n/], ['qa', /qatar|doha|lusail|losail/], ['ae', /abu dhabi|yas marina/], ['th', /thai|buriram/], ['id', /indones|mandalika/],
  ['cz', /czech|czeck|brno/], ['nl', /nether|dutch|zandvoort|assen/], ['de', /german|sachsenring|hockenheim|n[uü]rburg/], ['fr', /franc|french|le mans|castellet/], ['ar', /argent|termas|buenos/],
  ['in', /india\b|buddh/], ['kz', /kazakh|sokol/], ['fi', /finland|kymi/], ['za', /south africa|kyalami|cape town/], ['kr', /korea/],
]
export function flagOf(name: string, place = '', iso = ''): string {
  if (FLAGS[iso.toLowerCase()]) return iso.toLowerCase()
  const find = (s: string) => WHERE.find(([, re]) => re.test(s.toLowerCase()))?.[0] || ''
  return find(name) || find(place)
}
