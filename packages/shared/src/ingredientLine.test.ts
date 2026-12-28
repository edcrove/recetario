import { describe, it, expect } from 'vitest'
import { parseIngredientLine, parsedToCreateRecipe } from './ingredientLine.js'

describe('parseIngredientLine', () => {
  it.each([
    ['200 g de harina', { name: 'harina', quantity: 200, unit: 'g' }],
    ['1 kg papas', { name: 'papas', quantity: 1, unit: 'kg' }],
    ['2 dientes de ajo', { name: 'ajo', quantity: 2, unit: 'clove' }],
    ['1/2 taza de leche', { name: 'leche', quantity: 0.5, unit: 'cup' }],
    ['1 1/2 cdas. de aceite', { name: 'aceite', quantity: 1.5, unit: 'tbsp' }],
    ['½ cdita de sal', { name: 'sal', quantity: 0.5, unit: 'tsp' }],
    ['1½ l de caldo', { name: 'caldo', quantity: 1.5, unit: 'l' }],
    ['0,5 kg de carne', { name: 'carne', quantity: 0.5, unit: 'kg' }],
    ['2-3 tomates', { name: 'tomates', quantity: 2, unit: 'unit' }],
    ['1,5-2,5 kg de asado', { name: 'asado', quantity: 1.5, unit: 'kg' }],
    ['2 – 3 zanahorias', { name: 'zanahorias', quantity: 2, unit: 'unit' }],
    [',5 l de leche', { name: 'leche', quantity: 0.5, unit: 'l' }],
    ['3 huevos', { name: 'huevos', quantity: 3, unit: 'unit' }],
    ['1 pizca de nuez moscada', { name: 'nuez moscada', quantity: 1, unit: 'pinch' }],
    ['4 fetas de jamón', { name: 'jamón', quantity: 4, unit: 'slice' }],
    ['250 ml crema', { name: 'crema', quantity: 250, unit: 'ml' }],
    ['2 u. cebolla', { name: 'cebolla', quantity: 2, unit: 'unit' }],
  ])('"%s"', (line, expected) => {
    expect(parseIngredientLine(line)).toEqual(expected)
  })

  it.each(['Sal y pimienta a gusto', 'Aceite c/n', '  Perejil  picado '])(
    '"%s" keeps the whole line as the name',
    (line) => {
      const out = parseIngredientLine(line)
      expect(out.quantity).toBeNull()
      expect(out.unit).toBeNull()
      expect(out.name).toBe(line.replace(/\s+/g, ' ').trim())
    },
  )

  // CodeQL js/polynomial-redos: a page can send a line as long as it wants
  it.each(['9'.repeat(100_000), `9-${'9'.repeat(100_000)}`])(
    'reads a huge run of digits in linear time',
    (line) => {
      const start = performance.now()
      parseIngredientLine(line)
      expect(performance.now() - start).toBeLessThan(500)
    },
  )

  it('an amount with nothing after it stays as text', () => {
    expect(parseIngredientLine('2')).toEqual({ name: '2', quantity: null, unit: null })
    expect(parseIngredientLine('2 g de')).toEqual({ name: '2 g de', quantity: null, unit: null })
  })
})

describe('parsedToCreateRecipe', () => {
  const base = {
    title: ' Tarta de choclo ',
    ingredients: ['1 tapa de tarta', '2 choclos', ' '],
    steps: ['Rellenar.', ' ', 'Hornear.'],
    prepTimeMin: 20,
    cookTimeMin: 40,
    servings: 6,
    imageUrl: 'https://x.test/tarta.jpg',
  }
  it('maps a structured recipe to a create payload', () => {
    const out = parsedToCreateRecipe(base, 'https://x.test/tarta')!
    expect(out.title).toBe('Tarta de choclo')
    expect(out.servings).toBe(6)
    expect(out.ingredients).toHaveLength(2)
    expect(out.steps).toEqual([{ text: 'Rellenar.' }, { text: 'Hornear.' }])
    expect(out.images).toEqual(['https://x.test/tarta.jpg'])
    expect(out.source).toEqual({ type: 'url', url: 'https://x.test/tarta' })
    expect(out.category).toBe('Otro')
  })
  it('drops implausible numbers and non-https images', () => {
    const out = parsedToCreateRecipe(
      { ...base, servings: 0, prepTimeMin: 99_999, cookTimeMin: 1.5, imageUrl: 'http://x/y.jpg' },
      'https://x.test/t',
    )!
    expect(out.servings).toBe(4)
    expect(out.prepTimeMin).toBeUndefined()
    expect(out.cookTimeMin).toBeUndefined()
    expect(out.images).toEqual([])
  })
  it('defaults servings and has no image when the page has none', () => {
    const { servings: _s, imageUrl: _i, ...rest } = base
    const out = parsedToCreateRecipe(rest, 'https://x.test/t')!
    expect(out.servings).toBe(4)
    expect(out.images).toEqual([])
  })
  it('no title or no ingredients is not a recipe', () => {
    expect(parsedToCreateRecipe({ ...base, title: ' ' }, 'https://x')).toBeNull()
    expect(parsedToCreateRecipe({ ...base, title: undefined }, 'https://x')).toBeNull()
    expect(parsedToCreateRecipe({ ...base, ingredients: [' '] }, 'https://x')).toBeNull()
  })
})
