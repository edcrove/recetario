import { describe, it, expect } from 'vitest'
import { joinedHouseholdDiners, tableConflicts } from './tableConflicts.js'

describe('tableConflicts', () => {
  it('says what conflicts and for whom, merging people who share a restriction', () => {
    const out = tableConflicts(
      ['2 huevos', 'panceta', 'maní'],
      [
        { name: 'vos', allergens: ['huevo'], dietaryRestrictions: [] },
        { name: 'Sofi', allergens: ['Huevos', 'pescado'], dietaryRestrictions: ['vegetariano'] },
        { name: 'Tomi', allergens: null, dietaryRestrictions: null },
      ],
    )
    expect(out).toEqual([
      { restriction: 'huevo', kind: 'allergen', who: ['vos', 'Sofi'] },
      { restriction: 'vegetariano', kind: 'diet', who: ['Sofi'] },
    ])
  })

  it('a legacy free-text allergen still matches as its own word', () => {
    expect(tableConflicts(['kiwi'], [{ name: 'vos', allergens: ['kiwi'] }])).toEqual([
      { restriction: 'kiwi', kind: 'allergen', who: ['vos'] },
    ])
  })

  it('the same person listed twice is named once', () => {
    const out = tableConflicts(
      ['huevo'],
      [
        { name: 'Sofi', allergens: ['huevo'] },
        { name: 'Sofi', allergens: ['huevo'] },
      ],
    )
    expect(out[0]!.who).toEqual(['Sofi'])
  })

  it('a diet the recipe fits is not a conflict', () => {
    expect(tableConflicts(['arroz'], [{ name: 'vos', dietaryRestrictions: ['vegano'] }])).toEqual(
      [],
    )
  })

  it('nothing at the table, nothing to say', () => {
    expect(tableConflicts(['huevo'], [])).toEqual([])
  })
})

describe('joinedHouseholdDiners', () => {
  const sofi = { name: 'Sofi' }
  const tomi = { name: 'Tomi' }
  it('only households the user accepted share their diners', () => {
    const out = joinedHouseholdDiners(
      [
        { members: [{ userId: 'me', acceptedAt: '2026-01-01' }], diners: [sofi] },
        { members: [{ userId: 'me', acceptedAt: null }], diners: [tomi] },
        { members: [{ userId: 'other', acceptedAt: '2026-01-01' }], diners: [tomi] },
        { diners: [tomi] },
        { members: [{ userId: 'me', acceptedAt: '2026-01-01' }] },
      ],
      'me',
    )
    expect(out).toEqual([sofi])
  })
})
