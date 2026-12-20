import { describe, it, expect } from 'vitest'
import { conflictNote, suggestionNotes } from '../utils/suggestionNotes'

describe('suggestionNotes', () => {
  it('explains expiring items, rating and recency', () => {
    expect(
      suggestionNotes({ usesExpiring: ['leche', 'pollo'], avgRating: 4, recentlyCooked: true }),
    ).toEqual(['Aprovechá lo que vence: leche, pollo', '★ 4.0', 'La cocinaste hace poco'])
  })
  it('is empty without signals (older API responses included)', () => {
    expect(suggestionNotes({})).toEqual([])
    expect(suggestionNotes({ usesExpiring: [], avgRating: null, recentlyCooked: false })).toEqual(
      [],
    )
  })
})

describe('conflictNote', () => {
  const up = (s: string) => s.toUpperCase()
  it('names each allergen or diet and whom it is for ("vos" alone left unsaid)', () => {
    expect(
      conflictNote(
        [
          { restriction: 'huevo', kind: 'allergen', who: ['Sofi'] },
          { restriction: 'mani', kind: 'allergen', who: ['vos'] },
          { restriction: 'vegano', kind: 'diet', who: ['vos', 'Ana'] },
        ],
        up,
        up,
      ),
    ).toBe('⚠️ HUEVO (Sofi) · MANI · no apta VEGANO (vos, Ana)')
  })
  it('says nothing without conflicts', () => {
    expect(conflictNote(undefined, up, up)).toBe('')
    expect(conflictNote([], up, up)).toBe('')
  })
})
