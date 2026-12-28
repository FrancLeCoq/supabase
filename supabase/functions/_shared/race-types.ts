// ================================================================
//  _shared/race-types.ts — rubriques F1 et MotoGP de /postauto.
//  Le bot en fait des boutons (rc:<f1|gp>:<type>), « racing » les prepare et s'en sert pour nommer ses messages.
// ================================================================
export const RACE_TYPES: Record<string, { button: string; name: string }> = {
  we:            { button: '📅 Week-end',       name: 'Programme du week-end' },
  essais:        { button: '🔧 Essais libres',  name: 'Essais libres' },
  qualifs:       { button: '⏱️ Qualifs',        name: 'Qualifications' },
  course:        { button: '🏁 Course',         name: 'Course' },
  qualifssprint: { button: '⏱️ Qualifs sprint', name: 'Qualifs sprint' },
  sprint:        { button: '⚡ Course sprint',  name: 'Course sprint' },
  constructeurs: { button: '🏆 Constructeurs',  name: 'Classement constructeurs' },
  prog:          { button: '🗓️ Calendrier',     name: 'Week-ends restants' },
  news:          { button: '📰 Potins paddock', name: 'Potins paddock' },
}
export type Series = 'f1' | 'gp'
export const raceName = (series: string, type: string): string => (series === 'f1' ? '🏎️ F1' : '🏍️ MotoGP') + ' · ' + (RACE_TYPES[type]?.name || type)
