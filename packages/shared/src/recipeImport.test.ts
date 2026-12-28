import { describe, it, expect } from 'vitest'
import { parseRecipeFromHtml, parseIsoDuration, htmlToText, firstNumber } from './recipeImport.js'
import { decodeHtmlEntities } from './htmlEntities.js'
import { parsedToCreateRecipe } from './ingredientLine.js'
import { ingredientHasAllergen } from './allergen.js'

const ldBlock = (obj: unknown) =>
  `<html><head><script type="application/ld+json">${JSON.stringify(obj)}</script></head><body>x</body></html>`

describe('parseIsoDuration', () => {
  it('parses hours and minutes', () => {
    expect(parseIsoDuration('PT1H30M')).toBe(90)
    expect(parseIsoDuration('PT45M')).toBe(45)
    expect(parseIsoDuration('PT2H')).toBe(120)
  })
  it('returns undefined for junk or non-strings', () => {
    expect(parseIsoDuration('30 minutes')).toBeUndefined()
    expect(parseIsoDuration('PT')).toBeUndefined()
    expect(parseIsoDuration(90)).toBeUndefined()
  })
})

describe('parseRecipeFromHtml', () => {
  it('extracts a full Recipe from JSON-LD', () => {
    const r = parseRecipeFromHtml(
      ldBlock({
        '@context': 'https://schema.org',
        '@type': 'Recipe',
        name: 'Guiso de lentejas',
        recipeIngredient: ['500 g lentejas', '1 cebolla', '2 chorizos'],
        recipeInstructions: [
          { '@type': 'HowToStep', text: 'Remojar las lentejas.' },
          { '@type': 'HowToStep', text: 'Rehogar la cebolla.' },
        ],
        prepTime: 'PT15M',
        cookTime: 'PT1H',
        recipeYield: '6 porciones',
        image: { url: 'https://x/img.jpg' },
        author: { '@type': 'Person', name: 'Ana' },
        nutrition: {
          calories: '420 kcal',
          proteinContent: '28 g',
          carbohydrateContent: '52 g',
          fatContent: '12 g',
        },
      }),
    )
    expect(r?.title).toBe('Guiso de lentejas')
    expect(r?.ingredients).toEqual(['500 g lentejas', '1 cebolla', '2 chorizos'])
    expect(r?.steps).toEqual(['Remojar las lentejas.', 'Rehogar la cebolla.'])
    expect(r?.prepTimeMin).toBe(15)
    expect(r?.cookTimeMin).toBe(60)
    expect(r?.servings).toBe(6)
    expect(r?.imageUrl).toBe('https://x/img.jpg')
    expect(r?.author).toBe('Ana')
    expect(r?.nutrition).toEqual({ calories: 420, protein_g: 28, carbs_g: 52, fat_g: 12 })
  })

  it('finds the Recipe inside an @graph', () => {
    const r = parseRecipeFromHtml(
      ldBlock({
        '@graph': [
          { '@type': 'WebPage', name: 'ignore' },
          {
            '@type': ['Recipe', 'Thing'],
            name: 'Tarta',
            recipeIngredient: ['masa'],
            recipeInstructions: 'Hornear.',
          },
        ],
      }),
    )
    expect(r?.title).toBe('Tarta')
    expect(r?.ingredients).toEqual(['masa'])
    expect(r?.steps).toEqual(['Hornear.'])
  })

  it('handles string instructions split by newlines and HowToSection nesting', () => {
    const nl = parseRecipeFromHtml(
      ldBlock({
        '@type': 'Recipe',
        name: 'A',
        recipeInstructions: 'Paso uno.\nPaso dos.\n\nPaso tres.',
      }),
    )
    expect(nl?.steps).toEqual(['Paso uno.', 'Paso dos.', 'Paso tres.'])

    const section = parseRecipeFromHtml(
      ldBlock({
        '@type': 'Recipe',
        name: 'B',
        recipeInstructions: [
          {
            '@type': 'HowToSection',
            itemListElement: [{ '@type': 'HowToStep', text: 'Sub uno.' }],
          },
        ],
      }),
    )
    expect(section?.steps).toEqual(['Sub uno.'])
  })

  it('returns null when there is no Recipe markup', () => {
    expect(parseRecipeFromHtml('<html><body>no json-ld</body></html>')).toBeNull()
    expect(parseRecipeFromHtml(ldBlock({ '@type': 'WebPage', name: 'x' }))).toBeNull()
  })

  it('handles an array of string instructions (skipping empties)', () => {
    const r = parseRecipeFromHtml(
      ldBlock({ '@type': 'Recipe', name: 'A', recipeInstructions: ['Paso A', '', 'Paso B'] }),
    )
    expect(r?.steps).toEqual(['Paso A', 'Paso B'])
  })

  it('returns null for a JSON-LD array with no Recipe node', () => {
    expect(
      parseRecipeFromHtml(ldBlock([{ '@type': 'WebPage' }, { '@type': 'Article' }])),
    ).toBeNull()
  })

  it('treats whitespace-only name/author and empty script blocks as absent', () => {
    const r = parseRecipeFromHtml(
      ldBlock({ '@type': 'Recipe', name: '   ', author: { name: '  ' }, recipeIngredient: ['x'] }),
    )
    expect(r?.title).toBeUndefined()
    expect(r?.author).toBeUndefined()

    // empty <script> block is skipped, then the real Recipe is found
    const html =
      '<script type="application/ld+json"></script>' +
      ldBlock({ '@type': 'Recipe', name: 'Real', recipeIngredient: [], recipeInstructions: [] })
    expect(parseRecipeFromHtml(html)?.title).toBe('Real')
  })

  it('skips non-ld+json scripts, tolerates a < in the body and a spaced close tag', () => {
    // A bare <script> (no attrs) and a plain-JS <script src> precede the recipe;
    // both must be skipped. The ld+json body contains a literal '<' and the tag
    // closes as "</script >" (trailing space) — the parser must still find it.
    const recipe = {
      '@type': 'Recipe',
      name: 'Menos < que',
      recipeIngredient: ['a'],
      recipeInstructions: ['Paso <1>'],
    }
    const html =
      '<script></script>' +
      '<script src="https://cdn.example/app.js"></script>' +
      `<script type="application/ld+json">${JSON.stringify(recipe)}</script\n bar>`
    const r = parseRecipeFromHtml(html)
    expect(r?.title).toBe('Menos < que')
    expect(r?.steps).toEqual(['Paso <1>'])
  })

  it('strips scripts whose close tag carries whitespace or junk', () => {
    // Browsers end a <script> at "</script" followed by a boundary, ignoring
    // trailing junk — the text fallback must not leak the script body.
    expect(htmlToText('<p>a</p><script>evil()</script\n foo>b')).toBe('a b')
    expect(htmlToText('<style>.x{}</style bar>c')).toBe('c')
  })

  it('ignores a JSON-LD primitive and a nutrition object with no numeric fields', () => {
    expect(
      parseRecipeFromHtml('<script type="application/ld+json">"just a string"</script>'),
    ).toBeNull()
    const r = parseRecipeFromHtml(
      ldBlock({ '@type': 'Recipe', name: 'N', nutrition: { servingSize: '1 taza' } }),
    )
    expect(r?.nutrition).toBeUndefined()
  })

  it('skips malformed JSON-LD blocks', () => {
    const html =
      '<script type="application/ld+json">{ not json }</script>' +
      ldBlock({ '@type': 'Recipe', name: 'Ok', recipeIngredient: [], recipeInstructions: [] })
    expect(parseRecipeFromHtml(html)?.title).toBe('Ok')
  })

  it('handles plain string image, array image, and missing optional fields', () => {
    const a = parseRecipeFromHtml(
      ldBlock({ '@type': 'Recipe', name: 'A', image: 'https://x/a.jpg' }),
    )
    expect(a?.imageUrl).toBe('https://x/a.jpg')
    const b = parseRecipeFromHtml(
      ldBlock({ '@type': 'Recipe', name: 'B', image: ['https://x/b.jpg'] }),
    )
    expect(b?.imageUrl).toBe('https://x/b.jpg')
    const c = parseRecipeFromHtml(
      ldBlock({ '@type': 'Recipe', name: 'C', author: 'Texto', recipeYield: 4 }),
    )
    expect(c?.author).toBe('Texto')
    expect(c?.servings).toBe(4)
    expect(c?.nutrition).toBeUndefined()
    expect(c?.imageUrl).toBeUndefined()
  })

  it('drops malformed values: yield without digits, non-string names/urls, odd steps', () => {
    const r = parseRecipeFromHtml(
      ldBlock({
        '@type': 'Recipe',
        name: 'D',
        recipeYield: 'unas porciones',
        author: { name: 42 },
        image: { url: 5 },
        recipeInstructions: [42, null, { '@type': 'HowToStep' }, { text: '   ' }, 'Paso'],
      }),
    )
    expect(r?.servings).toBeUndefined()
    expect(r?.author).toBeUndefined()
    expect(r?.imageUrl).toBeUndefined()
    expect(r?.steps).toEqual(['Paso'])
  })
})

describe('htmlToText', () => {
  it('strips tags, scripts and styles', () => {
    const t = htmlToText(
      '<html><head><style>.a{}</style><script>var x=1</script></head><body><h1>Hola</h1> <p>Mundo &amp; más</p></body></html>',
    )
    expect(t).toBe('Hola Mundo & más')
  })
})

describe('nutrition number parsing', () => {
  it('reads thousands separators and decimal commas', () => {
    expect(firstNumber('1,200 kcal')).toBe(1200)
    expect(firstNumber('1.200 kcal')).toBe(1200)
    expect(firstNumber('12,5 g')).toBe(12.5)
    expect(firstNumber('12.5 g')).toBe(12.5)
    expect(firstNumber('1.200,5')).toBe(1200.5)
    expect(firstNumber('1,200.5')).toBe(1200.5)
    expect(firstNumber('420.')).toBe(420)
    expect(firstNumber(7)).toBe(7)
    expect(firstNumber('sin dato')).toBeUndefined()
    expect(firstNumber(null)).toBeUndefined()
  })

  it('converts kJ to kcal and keeps fiber', () => {
    const r = parseRecipeFromHtml(
      ldBlock({
        '@type': 'Recipe',
        name: 'K',
        nutrition: { calories: '1674 kJ', fiberContent: '6,5 g', proteinContent: '10 g' },
      }),
    )
    expect(r?.nutrition).toEqual({ calories: 400, protein_g: 10, fiber_g: 6.5 })
  })

  it('reads sugars, saturated fat and sodium (mg, or grams converted)', () => {
    const mg = parseRecipeFromHtml(
      ldBlock({
        '@type': 'Recipe',
        name: 'S',
        nutrition: {
          calories: '300 kcal',
          sugarContent: '12 g',
          saturatedFatContent: '3,5 g',
          sodiumContent: '480 mg',
        },
      }),
    )
    expect(mg?.nutrition).toEqual({
      calories: 300,
      sugars_g: 12,
      saturated_fat_g: 3.5,
      sodium_mg: 480,
    })
    const grams = parseRecipeFromHtml(
      ldBlock({ '@type': 'Recipe', name: 'G', nutrition: { sodiumContent: '1.2 g' } }),
    )
    expect(grams?.nutrition).toEqual({ sodium_mg: 1200 })
  })
})

describe('HTML entities in a recipe page', () => {
  const page = (recipe: object) => parseRecipeFromHtml(ldBlock({ '@type': 'Recipe', ...recipe }))

  it.each(['100 g de man&iacute;', '100 g de man&#237;', '100 g de man&#xED;', 'ma&shy;n&iacute;'])(
    'an allergen written as %s still warns',
    (line) => {
      const draft = parsedToCreateRecipe(
        page({ name: 'X', recipeIngredient: [line] })!,
        'https://x',
      )
      expect(draft?.ingredients[0]?.name).toBe('maní')
      expect(ingredientHasAllergen(draft!.ingredients[0]!.name, 'mani')).toBe(true)
    },
  )

  it('decodes every text field, and the photo link', () => {
    const r = page({
      name: 'Pur&eacute; &amp; &Ntilde;oquis',
      author: { name: 'Mar&iacute;a' },
      image: 'https://x.test/a.jpg?w=1&amp;h=2',
      recipeIngredient: ['&frac12;&nbsp;taza de az&uacute;car'],
      recipeInstructions: [{ '@type': 'HowToStep', text: 'Hornear a 180&deg;C.' }],
    })
    expect(r).toMatchObject({
      title: 'Puré & Ñoquis',
      author: 'María',
      imageUrl: 'https://x.test/a.jpg?w=1&h=2',
      ingredients: ['½ taza de azúcar'],
      steps: ['Hornear a 180°C.'],
    })
  })

  it('decodes once: an escaped entity stays as the text it stands for', () => {
    const steps = ['&amp;lt;b&amp;gt;', '&amp;#60;script&amp;#62;']
    expect(page({ name: 'A', recipeInstructions: steps })?.steps).toEqual([
      '&lt;b&gt;',
      '&#60;script&#62;',
    ])
    expect(htmlToText('<p>&amp;lt;script&amp;gt;</p>')).toBe('&lt;script&gt;')
  })

  it('an encoded </script> or quote cannot break out of the JSON block', () => {
    const r = page({ name: 'A&quot;,&quot;x&quot;:&quot;', recipeIngredient: ['&lt;/script&gt;'] })
    expect(r?.title).toBe('A","x":"')
    expect(r?.ingredients).toEqual(['</script>'])
  })

  it('an encoded javascript: link is not taken as the photo', () => {
    const r = page({ name: 'A', recipeIngredient: ['x'], image: 'javascript&#58;alert(1)' })
    expect(parsedToCreateRecipe(r!, 'https://x')?.images).toEqual([])
  })

  it('the text fallback decodes too', () => {
    expect(htmlToText('<p>man&iacute;&nbsp;tostado</p>')).toBe('maní tostado')
  })
})

describe('decodeHtmlEntities', () => {
  it.each([
    ['&Aacute;&aacute;&uuml;&ntilde;&ccedil;&yuml;', 'Ááüñçÿ'],
    ['&lsquo;a&rsquo; &ldquo;b&rdquo; 2&ndash;3 &hellip;', '‘a’ “b” 2–3 …'],
    ['&#128512;', '😀'],
    ['a & b &c; AT&T', 'a & b &c; AT&T'],
    ['&constructor; &nada;', '&constructor; &nada;'],
    ['&#0; &#8; &#xD800; &#x110000;', '&#0; &#8; &#xD800; &#x110000;'],
    ['a&#10;b', 'a\nb'],
  ])('%s', (input, output) => {
    expect(decodeHtmlEntities(input)).toBe(output)
  })
  it('stays fast on a huge run of ampersands', () => {
    const start = performance.now()
    decodeHtmlEntities('&'.repeat(100_000))
    decodeHtmlEntities('&#'.repeat(100_000))
    decodeHtmlEntities(`&${'a'.repeat(100_000)}`)
    expect(performance.now() - start).toBeLessThan(500)
  })
})
