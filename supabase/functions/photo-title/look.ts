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
  'BODY: a person or an animal, everything that is visible of them.',
  'FACE: the head of that same person only: from the top of the hair, hat, cap or helmet to the chin, from ear to ear. It stops at the chin: no neck, no collar, no shoulders, no chest. Much smaller than the BODY, unless the photo is a close-up.',
  'For each person, one BODY line, then their FACE line. The most visible people first, 10 people at most. Nobody whose head is hidden or seen from behind.',
  'KEY: what tells the story besides the faces: a gesture of the hand, a trophy, a weapon, a flag, the vehicle, the building, the flames, the product. Tight boxes, 4 at most, the most important first. Never the whole photo, never a plain background, a crowd, clothes, sky, a wall or seats.',
  'TEXT: a logo or an inscription added by a media on the photo, or a large readable sign that matters. 4 at most.',
  'Example, a man standing at a desk:',
  'BODY 90,310,1000,700',
  'FACE 95,440,290,545',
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
// ask : autre consigne, pour les essais d'ai-check.
export async function look(bytes: Uint8Array, ask = ASK): Promise<Spot[]> {
  const out = await visionCall(ask, [{ bytes, mime: bytes[0] === 0x89 ? 'image/png' : 'image/jpeg' }]), spots = readSpots(out)
  if (!spots.length && !/NONE/i.test(out)) console.warn('photo-title: aucun repere', out.slice(0, 120))
  return spots
}
