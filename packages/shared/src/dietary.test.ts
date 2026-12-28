import { describe, it, expect } from 'vitest'
import { dietaryConflicts, dietaryStatus, expandDietaryTags } from './dietary.js'

const ing = (...names: string[]) => names.map((name) => ({ name }))

describe('expandDietaryTags', () => {
  it('adds what a diet implies', () => {
    expect([...expandDietaryTags(['vegano'])].sort()).toEqual([
      'sin-lactosa',
      'vegano',
      'vegetariano',
    ])
    expect([...expandDietaryTags(['keto'])]).toEqual(['keto'])
  })
})

describe('dietaryConflicts', () => {
  it('flags a vegano recipe with chorizo (the seed bug)', () => {
    expect(dietaryConflicts(ing('Lentejas', 'Chorizo colorado'), ['vegano', 'sin-gluten'])).toEqual(
      [{ tag: 'vegano', ingredient: 'Chorizo colorado' }],
    )
  })

  it('vegetariano rejects meat and seafood but not dairy or eggs', () => {
    expect(dietaryConflicts(ing('Pechuga de pollo'), ['vegetariano'])).toHaveLength(1)
    expect(dietaryConflicts(ing('Langostinos'), ['vegetariano'])).toHaveLength(1)
    expect(dietaryConflicts(ing('Merluza'), ['vegetariano'])).toHaveLength(1)
    expect(dietaryConflicts(ing('Queso', 'Huevos'), ['vegetariano'])).toEqual([])
  })

  it('vegano also rejects dairy, eggs and honey', () => {
    expect(dietaryConflicts(ing('Manteca', 'Huevo', 'Miel'), ['vegano'])).toHaveLength(3)
  })

  it('sin-gluten and sin-lactosa use the allergen derivatives', () => {
    expect(dietaryConflicts(ing('Fideos'), ['sin-gluten'])).toHaveLength(1)
    expect(dietaryConflicts(ing('Dulce de leche'), ['sin-lactosa'])).toHaveLength(1)
    expect(dietaryConflicts(ing('Leche de coco'), ['sin-lactosa'])).toEqual([])
  })

  // Auditar 2026-10-03: a celiac family couldn't tag their "Fideos sin TACC"
  // recipe sin-gluten, nor a lactose-free one sin-lactosa.
  it('free-from products fit the diet they are made for', () => {
    expect(
      dietaryConflicts(ing('Fideos sin TACC', 'Galletitas sin TACC', 'Vainilla'), ['sin-gluten']),
    ).toEqual([])
    expect(
      dietaryConflicts(ing('Leche deslactosada', 'Leche sin lactosa'), ['sin-lactosa']),
    ).toEqual([])
  })

  it('lactose-free dairy is still dairy for vegano, and wheat stays gluten', () => {
    expect(dietaryConflicts(ing('Leche deslactosada'), ['vegano'])).toHaveLength(1)
    expect(dietaryConflicts(ing('Vainillas', 'Fideos'), ['sin-gluten'])).toHaveLength(2)
    expect(dietaryConflicts(ing('Queso sin sal'), ['sin-lactosa'])).toHaveLength(1)
  })

  it('skips plant-based look-alikes and undecidable diets', () => {
    expect(dietaryConflicts(ing('Carne de soja', 'Hamburguesa de lentejas'), ['vegano'])).toEqual(
      [],
    )
    expect(dietaryConflicts(ing('Panceta'), ['keto', 'paleo'])).toEqual([])
  })
})

describe('dietaryStatus', () => {
  it('cumple when tagged, directly or by implication', () => {
    const r = { ingredients: ing('Lentejas'), dietaryTags: ['vegano'] }
    expect(dietaryStatus(r, 'vegano')).toBe('cumple')
    expect(dietaryStatus(r, 'vegetariano')).toBe('cumple')
  })

  it('sin-verificar when untagged and nothing contradicts it', () => {
    expect(dietaryStatus({ ingredients: ing('Arroz') }, 'vegano')).toBe('sin-verificar')
    expect(dietaryStatus({ ingredients: ing('Arroz'), dietaryTags: null }, 'keto')).toBe(
      'sin-verificar',
    )
  })

  it('no-cumple when an ingredient contradicts it, even if tagged', () => {
    expect(dietaryStatus({ ingredients: ing('Chorizo'), dietaryTags: ['vegano'] }, 'vegano')).toBe(
      'no-cumple',
    )
  })
})

// Audit loop 2026-12-20: everyday cuts that slipped past "vegetariano", and
// plant-based products that tripped "vegano".
describe('dietary: everyday cuts and plant-based products', () => {
  it.each([
    'tira de asado',
    'colita de cuadril',
    'bacon',
    'suprema de pollo',
    'achuras',
    'chinchulines',
    'prosciutto',
    'pepperoni',
    'milanesas',
    'albóndigas',
    'guanciale',
  ])('"%s" breaks vegetariano', (name) => {
    expect(dietaryConflicts([{ name }], ['vegetariano'])).toHaveLength(1)
  })
  it.each([
    'hamburguesas de soja',
    'hamburguesa de quinoa',
    'salchichas veganas',
    // (a milanesa is breaded with egg, so even an eggplant one isn't vegan by name)
    'yogur de coco',
    'leche de almendras',
    'manteca de coco',
    'huevo de lino',
    'miel de maple',
    'miel de agave',
  ])('"%s" fits vegano', (name) => {
    expect(dietaryConflicts([{ name }], ['vegano'])).toEqual([])
  })
  it('real honey still breaks vegano', () => {
    expect(dietaryConflicts([{ name: 'miel de abeja' }], ['vegano'])).toHaveLength(1)
  })
  it.each(['fideos de arroz', 'harina de quinoa', 'premezcla libre de gluten', 'fideos S/TACC'])(
    '"%s" fits sin-gluten',
    (name) => {
      expect(dietaryConflicts([{ name }], ['sin-gluten'])).toEqual([])
    },
  )
})

describe('dietary: asado the cut vs asado the method', () => {
  it('a rib cut breaks vegetariano', () => {
    expect(dietaryConflicts([{ name: 'tira de asado' }], ['vegetariano'])).toHaveLength(1)
  })
  it('roasted squash does not', () => {
    expect(dietaryConflicts([{ name: 'zapallo asado' }], ['vegetariano'])).toEqual([])
  })
})

describe('dietary: lengua de gato is a cookie', () => {
  it('fits vegetariano', () => {
    expect(dietaryConflicts([{ name: 'lengua de gato' }], ['vegetariano'])).toEqual([])
  })
})
