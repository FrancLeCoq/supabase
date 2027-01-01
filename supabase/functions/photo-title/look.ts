// ================================================================
//  photo-title/look.ts — ce que le titre ne doit pas cacher sur une photo : visages, geste ou objet qui fait l'actu, inscriptions.
//  L'IA donne des rectangles sur 1000 ; place.ts choisit ensuite l'endroit. IA muette : aucun repere, titre en haut a gauche.
// ================================================================
import { visionCall } from '../_shared/ai.ts'
import type { Spot } from './place.ts'

const ASK = [
  'A headline will be written on this news photo. Find what it must NOT cover, so that the photo keeps its strength.',
  'One line per element, nothing else: KIND ymin,xmin,ymax,xmax',
  'Coordinates are whole numbers from 0 to 1000, relative to the height (y) and the width (x) of the photo, origin at the top left.',
  'KIND is one of:',
  'FACE: the whole head of a person or an animal, with hair, hat, cap or helmet, down to the chin. Every head that can be recognised, the largest first, 10 at most.',
  'KEY: what tells the story besides the faces: a gesture of the hand, a trophy, a weapon, a flag, the vehicle, the building, the flames, the product. Tight boxes, 4 at most, the most important first. Never the whole photo, never a plain background, a crowd, clothes, sky, a wall or seats.',
  'TEXT: a logo or an inscription added by a media on the photo, or a large readable sign that matters. 4 at most.',
  'Example: FACE 112,430,655,702',
  'If there is nothing of the kind, reply exactly: NONE',
].join('\n')

// Un grand objet (une voiture, un batiment) occupe parfois presque tout : il ne guide alors plus rien.
export function readSpots(out: string): Spot[] {
  const count = { face: 0, key: 0, text: 0 }, most = { face: 10, key: 4, text: 4 }
  return [...out.matchAll(/^\W*(FACE|KEY|TEXT)\W+(\d{1,4})\s*,\s*(\d{1,4})\s*,\s*(\d{1,4})\s*,\s*(\d{1,4})\b/gim)].flatMap((m) => {
    const kind = m[1].toLowerCase() as Spot['kind'], [y1, x1, y2, x2] = m.slice(2, 6).map((v) => Math.min(1000, Number(v)) / 1000), w = x2 - x1, h = y2 - y1
    return w > 0.005 && h > 0.005 && (kind === 'face' || w * h < 0.6) && ++count[kind] <= most[kind] ? [{ kind, x: x1, y: y1, w, h }] : []
  })
}
export async function look(bytes: Uint8Array): Promise<Spot[]> {
  const out = await visionCall(ASK, [{ bytes, mime: bytes[0] === 0x89 ? 'image/png' : 'image/jpeg' }]), spots = readSpots(out)
  if (!spots.length && !/NONE/i.test(out)) console.warn('photo-title: aucun repere', out.slice(0, 120))
  return spots
}
