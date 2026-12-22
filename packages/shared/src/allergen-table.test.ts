import { describe, it, expect } from 'vitest'
import { ALLERGENS, ALLERGEN_LABELS, ingredientHasAllergen, toAllergenKey } from './allergen.js'

// The allergen table is safety data: a term that silently drops out means a
// recipe with that ingredient stops warning someone who is allergic to it.
// Mutation testing (2026-10-01) showed whole allergens (pescado, soja, maní…)
// could be emptied without any test failing, so every curated term and false
// friend is pinned here as an independent oracle.
const EXPECTED: Record<(typeof ALLERGENS)[number], { contains: string[]; notContains?: string[] }> =
  {
    gluten: {
      contains: [
        'gluten',
        'trigo',
        'harina',
        'pan',
        'pan rallado',
        'fideos',
        'tallarines',
        'spaghetti',
        'espagueti',
        'ravioles',
        'ñoquis',
        'pasta',
        'cebada',
        'centeno',
        'avena',
        'espelta',
        'kamut',
        'sémola',
        'galletitas',
        'galleta',
        'bizcochuelo',
        'vainillas',
        'masa',
        'tapa de empanada',
        'tapa de tarta',
        'rebozador',
        'cerveza',
        'malta',
        'seitán',
        'cuscús',
        'bulgur',
      ],
      notContains: [
        'harina de maíz',
        'harina de arroz',
        'harina de almendra',
        'harina de garbanzo',
        'harina de mandioca',
        'harina de coco',
        'harina sin TACC',
        'pan sin TACC',
        'fideos de arroz',
        'pasta de maní',
        'pasta de tomate',
        'pasta de membrillo',
        'pasta de batata',
        'pasta de sésamo',
        'esencia de vainilla',
        'extracto de vainilla',
        'chaucha de vainilla',
        'vaina de vainilla',
        // Auditar 2026-10-03: free-from labels and false friends
        'vainilla',
        'azúcar vainillada',
        'fideos sin TACC',
        'galletitas sin TACC',
        'pasta sin gluten',
        'rebozador sin TACC',
        'premezcla libre de gluten',
        'trigo sarraceno',
        'alforfón',
        'pasta de aceitunas',
      ],
    },
    leche: {
      contains: [
        'leche',
        'lácteos',
        'manteca',
        'mantequilla',
        'queso',
        'yogur',
        'yogurt',
        'crema',
        'nata',
        'ricota',
        'ricotta',
        'mozzarella',
        'muzzarella',
        'parmesano',
        'reggianito',
        'provolone',
        'roquefort',
        'mascarpone',
        'requesón',
        'dulce de leche',
        'suero',
        'caseína',
        'ghee',
        'chantilly',
      ],
      notContains: [
        'leche de coco',
        'leche de almendra',
        'leche de avena',
        'leche de arroz',
        'leche de soja',
        'crema de coco',
        'crema vegetal',
        'queso vegano',
        'manteca de maní',
        'manteca de cacahuate',
        'manteca de cacahuete',
        'manteca de cacao',
        'manteca vegetal',
      ],
    },
    huevo: { contains: ['huevos', 'claras', 'yemas', 'mayonesa', 'merengue', 'albúmina'] },
    pescado: {
      contains: [
        'pescado',
        'atún',
        'salmón',
        'merluza',
        'bacalao',
        'anchoas',
        'sardinas',
        'caballa',
        'trucha',
        'abadejo',
        'lenguado',
        'pejerrey',
        'surimi',
      ],
    },
    crustaceos: {
      contains: [
        'crustáceos',
        'mariscos',
        'langostinos',
        'camarones',
        'gambas',
        'cangrejo',
        'langosta',
        'centolla',
      ],
    },
    moluscos: {
      contains: [
        'moluscos',
        'mariscos',
        'mejillones',
        'almejas',
        'calamar',
        'rabas',
        'pulpo',
        'ostras',
        'vieiras',
        'berberechos',
        'sepia',
        'caracoles',
      ],
    },
    mani: { contains: ['maní', 'maníes', 'cacahuate', 'cacahuete'] },
    frutos_secos: {
      contains: [
        'nueces',
        'nogal',
        'almendras',
        'avellanas',
        'castañas de cajú',
        'cajú',
        'anacardos',
        'pistachos',
        'pecán',
        'macadamia',
      ],
      notContains: ['nuez moscada'],
    },
    soja: { contains: ['soja', 'soya', 'tofu', 'edamame', 'miso', 'tempeh'] },
    sesamo: { contains: ['sésamo', 'ajonjolí', 'tahini', 'tahina'] },
    apio: { contains: ['apio'] },
    mostaza: { contains: ['mostaza'] },
    sulfitos: { contains: ['sulfitos', 'metabisulfito', 'vino blanco'] },
    altramuces: { contains: ['altramuces', 'lupino', 'lupin'] },
  }

describe('allergen table (every curated term, every false friend)', () => {
  it('covers exactly the 14 allergens', () => {
    expect(Object.keys(EXPECTED).sort()).toEqual([...ALLERGENS].sort())
  })

  for (const allergen of ALLERGENS) {
    const { contains, notContains = [] } = EXPECTED[allergen]
    it.each(contains)(`${allergen}: "%s" contains it`, (ingredient) => {
      expect(ingredientHasAllergen(ingredient, allergen)).toBe(true)
    })
    if (notContains.length > 0) {
      it.each(notContains)(`${allergen}: "%s" does not`, (ingredient) => {
        expect(ingredientHasAllergen(ingredient, allergen)).toBe(false)
      })
    }
    it(`${allergen}: its label maps back to the key`, () => {
      expect(toAllergenKey(ALLERGEN_LABELS[allergen])).toBe(allergen)
    })
  }

  it('never throws on what old rows may hold', () => {
    expect(ingredientHasAllergen(null as never, 'leche')).toBe(false)
    expect(ingredientHasAllergen(42 as never, 'leche')).toBe(false)
    expect(ingredientHasAllergen('leche', undefined as never)).toBe(false)
  })

  it('one empty side is enough to say no', () => {
    expect(ingredientHasAllergen('', 'leche')).toBe(false)
    expect(ingredientHasAllergen('leche entera', '')).toBe(false)
  })
})

// Auditar 2026-10-03 (Nutrition): sauces, sweets and species that hide an
// allergen without naming it.
const HIDDEN: Array<[string, (typeof ALLERGENS)[number]]> = [
  ['salsa de soja', 'gluten'],
  ['salsa de soja', 'soja'],
  ['shoyu', 'gluten'],
  ['shoyu', 'soja'],
  ['tamari', 'gluten'],
  ['tamari', 'soja'],
  ['salsa inglesa', 'pescado'],
  ['salsa Worcestershire', 'pescado'],
  ['frutos secos', 'frutos_secos'],
  ['mix de frutos secos', 'frutos_secos'],
  ['fruto seco picado', 'frutos_secos'],
  ['mazapán', 'frutos_secos'],
  ['turrón', 'frutos_secos'],
  ['praliné de avellanas', 'frutos_secos'],
  ['nougat', 'frutos_secos'],
  ['garrapiñadas', 'mani'],
  ['corvina', 'pescado'],
  ['brótola', 'pescado'],
  ['mero', 'pescado'],
  ['boquerones', 'pescado'],
  ['bonito en aceite', 'pescado'],
  ['pez espada', 'pescado'],
  ['kani kama', 'pescado'],
  ['kanikama', 'pescado'],
  ['cigalas', 'crustaceos'],
  ['bogavante', 'crustaceos'],
  ['krill', 'crustaceos'],
  ['chipirones', 'moluscos'],
  ['navajas', 'moluscos'],
  ['caseinato de sodio', 'leche'],
  ['salsa bechamel', 'leche'],
  ['salsa besamel', 'leche'],
  ['alioli', 'huevo'],
]

const NOT_HIDDEN: Array<[string, (typeof ALLERGENS)[number]]> = [
  ['frutos rojos', 'frutos_secos'],
  ['galletitas sin frutos secos', 'frutos_secos'],
  ['salsa de soja sin TACC', 'gluten'],
  ['pan dorado', 'pescado'],
  ['mayonesa vegana', 'huevo'],
]

describe('allergen table: hidden sources', () => {
  it.each(HIDDEN)('"%s" contains %s', (ingredient, allergen) => {
    expect(ingredientHasAllergen(ingredient, allergen)).toBe(true)
  })
  it.each(NOT_HIDDEN)('"%s" does not contain %s', (ingredient, allergen) => {
    expect(ingredientHasAllergen(ingredient, allergen)).toBe(false)
  })
})

// Audit loop 2026-12-20: everyday Rioplatense sources the table missed, and
// free-from labels that only rule out themselves.
const EVERYDAY: Array<[string, (typeof ALLERGENS)[number]]> = [
  ['queso sardo', 'leche'],
  ['sardo rallado', 'leche'],
  ['pategrás', 'leche'],
  ['cuartirolo', 'leche'],
  ['fontina', 'leche'],
  ['port salut', 'leche'],
  ['tybo', 'leche'],
  ['cheddar', 'leche'],
  ['feta', 'leche'],
  ['burrata', 'leche'],
  ['brie', 'leche'],
  ['gruyere', 'leche'],
  ['paneer', 'leche'],
  ['chocolate blanco', 'leche'],
  ['kéfir', 'leche'],
  ['flan', 'leche'],
  ['whey', 'leche'],
  ['helado de crema', 'leche'],
  ['tortilla de papas', 'huevo'],
  ['omelette', 'huevo'],
  ['salsa golf', 'huevo'],
  ['pionono', 'huevo'],
  ['panqueques', 'huevo'],
  ['salsa holandesa', 'huevo'],
  ['tiramisú', 'huevo'],
  ['penne', 'gluten'],
  ['fusilli', 'gluten'],
  ['lasaña', 'gluten'],
  ['canelones', 'gluten'],
  ['sorrentinos', 'gluten'],
  ['capeletis', 'gluten'],
  ['capelettis', 'gluten'],
  ['prepizza', 'gluten'],
  ['pizza', 'gluten'],
  ['panko', 'gluten'],
  ['medialunas', 'gluten'],
  ['crutones', 'gluten'],
  ['croutons', 'gluten'],
  ['grisines', 'gluten'],
  ['alfajores', 'gluten'],
  ['tempura', 'gluten'],
  ['empanado', 'gluten'],
  ['empanadas', 'gluten'],
  ['pionono', 'gluten'],
  ['pan de molde', 'gluten'],
  ['tilapia', 'pescado'],
  ['surubí', 'pescado'],
  ['pacú', 'pescado'],
  ['boga', 'pescado'],
  ['arenque', 'pescado'],
  ['besugo', 'pescado'],
  ['jurel', 'pescado'],
  ['palometa', 'pescado'],
  ['gatuzo', 'pescado'],
  ['pescadilla', 'pescado'],
  ['dashi', 'pescado'],
  ['caviar', 'pescado'],
  ['hummus', 'sesamo'],
  ['gomasio', 'sesamo'],
  ['zaatar', 'sesamo'],
  ['salsa teriyaki', 'soja'],
  ['salsa hoisin', 'soja'],
  ['mostaza de Dijon', 'mostaza'],
  ['cholgas', 'moluscos'],
  ['nutella', 'frutos_secos'],
  ['frangipane', 'frutos_secos'],
  ['castañas de pará', 'frutos_secos'],
  ['mantecol', 'mani'],
  ['aceto balsámico', 'sulfitos'],
  ['vinagre de manzana', 'sulfitos'],
  ['pasas de uva', 'sulfitos'],
  ['orejones', 'sulfitos'],
  ['jerez', 'sulfitos'],
  ['sidra', 'sulfitos'],
  ['champagne', 'sulfitos'],
  ['espumante', 'sulfitos'],
  ['vermut', 'sulfitos'],
  ['vermouth', 'sulfitos'],
  ['oporto', 'sulfitos'],
  ['marsala', 'sulfitos'],
  // "sin <term>" removes only itself: the oats still carry gluten
  ['budín sin harina con avena', 'gluten'],
]

const EVERYDAY_FREE: Array<[string, (typeof ALLERGENS)[number]]> = [
  ['fideos S/TACC', 'gluten'],
  ['fideos sin T.A.C.C.', 'gluten'],
  ['canelones sin TACC', 'gluten'],
  ['galletitas sin gluten', 'gluten'],
  ['chocolate sin leche', 'leche'],
  ['postre sin lácteos', 'leche'],
  ['harina de soja', 'gluten'],
  ['harina de quinoa', 'gluten'],
  ['harina de algarroba', 'gluten'],
  ['fideos de maíz', 'gluten'],
  ['pasta de arroz', 'gluten'],
  ['yogur de coco', 'leche'],
  ['yogur de soja', 'leche'],
  ['manteca de coco', 'leche'],
  ['leche de anacardo', 'leche'],
  ['crema de almendras', 'leche'],
  ['queso vegetal', 'leche'],
  ['huevo de lino', 'huevo'],
  ['pastas', 'sulfitos'],
]

describe('allergen table: everyday Rioplatense sources', () => {
  it.each(EVERYDAY)('"%s" contains %s', (ingredient, allergen) => {
    expect(ingredientHasAllergen(ingredient, allergen)).toBe(true)
  })
  it.each(EVERYDAY_FREE)('"%s" does not contain %s', (ingredient, allergen) => {
    expect(ingredientHasAllergen(ingredient, allergen)).toBe(false)
  })
})

// Re-audit 2026-12-20: a free-from label covers only its own part of the line
const MIXED_LINES: Array<[string, (typeof ALLERGENS)[number], boolean]> = [
  ['Harina 0000 o premezcla sin TACC', 'gluten', true],
  ['Manteca o margarina sin leche', 'leche', true],
  ['Puré sin leche con manteca', 'leche', true],
  ['Granola sin frutos rojos con nueces', 'frutos_secos', true],
  ['Granola sin frutos secos', 'frutos_secos', false],
  ['galletitas libres de frutos secos', 'frutos_secos', false],
  ['Fideos sin TACC y salsa de tomate', 'gluten', false],
  ['Pan sin TACC con semillas', 'gluten', false],
  ['Sal y pimienta', 'gluten', false],
  ['Leche de coco o de almendras', 'leche', false],
  ['Leche de coco o de almendras', 'frutos_secos', true],
  ['Milanesas de carne', 'gluten', true],
  ['Milanesas de carne', 'huevo', true],
  ['Tarta de jamón y queso', 'gluten', true],
  ['Pastelitos de membrillo', 'gluten', true],
  ['Pollo rebozado', 'gluten', true],
  ['Granola', 'gluten', true],
  ['Lengua de gato', 'huevo', true],
]

describe('allergen table: lines with alternatives or additions', () => {
  it.each(MIXED_LINES)('"%s" / %s → %s', (ingredient, allergen, expected) => {
    expect(ingredientHasAllergen(ingredient, allergen)).toBe(expected)
  })
})

// Final verification 2026-12-20: more separators, and "or the usual kind"
const MORE_LINES: Array<[string, (typeof ALLERGENS)[number], boolean]> = [
  ['Rebozador sin TACC y/o pan rallado', 'gluten', true],
  ['Harina 0000 / premezcla sin TACC', 'gluten', true],
  ['Fideos y/o arroz sin TACC', 'gluten', true],
  ['Fideos sin TACC o comunes', 'gluten', true],
  ['Harina sin TACC o común', 'gluten', true],
  ['Pan sin TACC o común', 'gluten', true],
  ['Fideos sin TACC u otros', 'gluten', true],
  ['Fideos s/TACC o comunes', 'gluten', true],
  ['Fideos S/TACC', 'gluten', false],
  ['Fideos s/ TACC', 'gluten', false],
  ['Pan s/T.A.C.C.', 'gluten', false],
  ['Hojaldre', 'gluten', true],
  ['Tapas de hojaldre', 'gluten', true],
  ['Tapas para pascualina', 'gluten', true],
  ['Harina apta para celíacos', 'gluten', false],
  ['Galletitas sin TACC con chips de chocolate y leche', 'leche', true],
  ['Leche sin lactosa o común', 'leche', true],
  ['Fideos de arroz o comunes', 'gluten', true],
  ['Leche de almendras o común', 'leche', true],
  ['Fideos de arroz', 'gluten', false],
  ['200 g de fideos sin TACC o comunes', 'gluten', true],
  ['2 tazas de harina sin TACC o común', 'gluten', true],
  ['1 paquete de fideos de arroz o comunes', 'gluten', true],
  ['1/2 litro de leche de almendras o común', 'leche', true],
  ['200 g de fideos sin TACC', 'gluten', false],
  // Nothing but an amount before the label: there is no product to carry over
  ['200 g sin TACC o comunes', 'gluten', false],
]

describe('allergen table: y/o, slashes and "or the usual kind"', () => {
  it.each(MORE_LINES)('"%s" / %s → %s', (ingredient, allergen, expected) => {
    expect(ingredientHasAllergen(ingredient, allergen)).toBe(expected)
  })
})

// Verification round 4 (2026-12-20): brackets, punctuation, options that name
// only a kind of the first product, and everyday words
const ROUND4: Array<[string, (typeof ALLERGENS)[number], boolean]> = [
  ['2 cdas de aceite (o manteca)', 'leche', true],
  ['Agua (o leche)', 'leche', true],
  ['Manteca:', 'leche', true],
  ['Sal (o salsa de soja)', 'soja', true],
  ['Harina de arroz (o de trigo)', 'gluten', true],
  ['Harina*', 'gluten', true],
  ['Huevos!', 'huevo', true],
  ['Harina 0000 (o premezcla sin TACC para celíacos)', 'gluten', true],
  ['Pan rallado (o rebozador sin TACC para celíacos)', 'gluten', true],
  ['Harina 0000 ó premezcla sin TACC', 'gluten', true],
  ['Fideos sin TACC (o comunes)', 'gluten', true],
  ['Leche vegetal o de vaca', 'leche', true],
  ['Yogur de coco o natural', 'leche', true],
  ['Pan de molde s/TACC o lactal común', 'gluten', true],
  ['Pan sin TACC o integral', 'gluten', true],
  ['Galletitas sin TACC o de agua', 'gluten', true],
  ['Fideos de arroz o integrales', 'gluten', true],
  ['Leche de almendras o entera', 'leche', true],
  ['Tapas de empanada sin TACC o comunes', 'gluten', true],
  ['Salsa de soja sin TACC o común', 'gluten', true],
  ['Fideos sin TACC, o los que tengas', 'gluten', true],
  ['Frutos de mar', 'crustaceos', true],
  ['Frutos de mar', 'moluscos', true],
  ['Tostadas', 'gluten', true],
  ['Coditos', 'gluten', true],
  ['Muzza', 'leche', true],
  ['Provoleta', 'leche', true],
  ['Salsa tártara', 'huevo', true],
  ["Za'atar", 'sesamo', true],
  ['Aceto', 'sulfitos', true],
  ['Budín de limón', 'gluten', true],
  // Additions keep their labels: these stay free
  ['Fideos (sin TACC)', 'gluten', false],
  ['Fideos sin TACC y salsa de tomate', 'gluten', false],
  ['Pan sin TACC con semillas', 'gluten', false],
  ['Chocolate amargo (sin leche)', 'leche', false],
]

describe('allergen table: round 4 lines', () => {
  it.each(ROUND4)('"%s" / %s → %s', (ingredient, allergen, expected) => {
    expect(ingredientHasAllergen(ingredient, allergen)).toBe(expected)
  })
})

// Verification round 5 (2026-12-20)
const ROUND5: Array<[string, (typeof ALLERGENS)[number], boolean]> = [
  ['Fideos a elección (pueden ser sin TACC)', 'gluten', true],
  ['Avena (sin TACC opcional)', 'gluten', true],
  ['Harina leudante (también sirve sin TACC)', 'gluten', true],
  ['Galletitas de vainilla (pueden ser sin TACC)', 'gluten', true],
  ['Fideos sin TACC (pueden ser comunes)', 'gluten', true],
  ['Fideos sin TACC (comunes también sirven)', 'gluten', true],
  ['Harina sin TACC (sirve común)', 'gluten', true],
  ['Fideos sin TACC + pan rallado', 'gluten', true],
  ['Fideos sin TACC & pan rallado', 'gluten', true],
  ['Tapas de empanada sin TACC o criollas', 'gluten', true],
  ['2 croissants', 'gluten', true],
  ['Yogurts bebibles', 'leche', true],
  ['Bay biscuits', 'gluten', true],
  ['1 taza de salsa blanca', 'leche', true],
  ['200 g de cremoso', 'leche', true],
  ['Queso danbo', 'leche', true],
  ['Facturas', 'gluten', true],
  ['Churros', 'gluten', true],
  ['Bizcochos', 'gluten', true],
  ['2huevos', 'huevo', true],
  ['Kanikama', 'crustaceos', true],
  ['Helado de vainilla', 'leche', true],
  ['Chocolate sin leche o semiamargo', 'leche', true],
  ['Bizcochuelo', 'huevo', true],
  ['Vainillas (sin TACC)', 'huevo', true],
  ['Budín de limón', 'huevo', true],
  ['Muzarela', 'leche', true],
  // Round 7
  ['1 disco de pascualina', 'gluten', true],
  ['Semolín 3 cdas', 'gluten', true],
  ['Baguettes', 'gluten', true],
  ['Bizcochitos de grasa', 'gluten', true],
  ['Flautitas', 'gluten', true],
  ['Rosca de Pascua', 'gluten', true],
  ['Scones', 'gluten', true],
  ['Crepes', 'huevo', true],
  ['Aderezo César', 'huevo', true],
  ['Vermú', 'sulfitos', true],
  ['Galletas de arroz', 'gluten', false],
  // Round 8: everyday products
  ['Ravioles de ricota', 'huevo', true],
  ['Ravioles', 'leche', true],
  ['Salsa blanca', 'gluten', true],
  ['Canelones de verdura', 'huevo', true],
  ['Medialunas', 'leche', true],
  ['Crema pastelera', 'huevo', true],
  ['Chipá', 'leche', true],
  ['Pastafrola', 'gluten', true],
  ['Rabas', 'gluten', true],
  ['Sándwich de miga', 'gluten', true],
  ['Pesto', 'leche', true],
  ['Bon o Bon', 'mani', true],
  ['Halva', 'sesamo', true],
  ['Cerezas al marrasquino', 'sulfitos', true],
  ['Vinagre de alcohol', 'sulfitos', false],
  // Round 9
  ['300 g de rigatoni', 'gluten', true],
  ['500 g de macarrones', 'gluten', true],
  ['Gnocchi', 'gluten', true],
  ['1 paquete de Chocolinas', 'gluten', true],
  ['50 g de pecorino rallado', 'leche', true],
  ['1 pote de Philadelphia', 'leche', true],
  ['Pan brioche para hamburguesas', 'huevo', true],
  ['Muffins', 'gluten', true],
  ['Tortillas para wraps', 'gluten', true],
  ['Tostadas', 'gluten', true],
  ['4 tostadas', 'gluten', true],
  ['Almendras tostadas y picadas', 'gluten', false],
  ['Tostadas de arroz', 'gluten', false],
  // Round 10
  ['200 g de tostadas', 'gluten', true],
  ['1 paquete de tostadas', 'gluten', true],
  ['2 rebanadas de tostadas', 'gluten', true],
  ['100 g de tostadas integrales', 'gluten', true],
  ['Unas tostadas', 'gluten', true],
  ['Merluza rebozada', 'gluten', true],
  ['Supremas rebozadas', 'gluten', true],
  ['Aderezo Caesar', 'huevo', true],
  ['Agnolottis', 'gluten', true],
  ['Croissants', 'leche', true],
  ['Harina 000 para pizza', 'leche', false],
  ['Turrón de maní', 'frutos_secos', false],
  ['Pasta de curry', 'gluten', false],
  ['Duraznos secos', 'sulfitos', true],
  ['Duraznos', 'sulfitos', false],
  ['Ciruelas', 'sulfitos', false],
  // Round 11: diminutives
  ['Fideítos para la sopa', 'gluten', true],
  ['Empanaditas', 'gluten', true],
  ['Milanesitas', 'gluten', true],
  ['Panecillos', 'gluten', true],
  ['Medialunitas', 'leche', true],
  ['Tostaditas', 'gluten', true],
  ['Alfajorcitos', 'gluten', true],
  ['2 huevitos de codorniz', 'huevo', true],
  ['Quesito', 'leche', true],
  ['Langostinitos', 'crustaceos', true],
  ['Camaroncitos', 'crustaceos', true],
  ['Almendritas', 'frutos_secos', true],
  ['Sanguchitos de miga', 'gluten', true],
  ['Croquetas de pollo', 'huevo', true],
  ['Tartaletas', 'gluten', true],
  ['Cebollita de verdeo', 'gluten', false],
  ['Palitos de zanahoria', 'gluten', false],
  ['Jamón cocido en fetas', 'leche', false],
  ['3 fetas de queso', 'leche', true],
  ['Tortilla de maíz', 'gluten', false],
  ['Torta de cumpleaños', 'huevo', true],
  ['Sandwiches de miga', 'gluten', true],
  ['Cupcakes', 'leche', true],
  ['Bolitas de fraile', 'gluten', true],
  ['Milanesa napolitana', 'leche', true],
  // Round 12: diminutives of -e nouns and spelling changes
  ['Un chorrito de lechita', 'leche', true],
  ['Lechecita tibia', 'leche', true],
  ['Un pedacito de mantequita', 'leche', true],
  ['Nuecitas', 'frutos_secos', true],
  ['Merlucita', 'pescado', true],
  ['Pececitos', 'pescado', true],
  ['Panquequitos', 'gluten', true],
  ['1 cucharadita de sal', 'gluten', false],
  ['Pancita de cerdo', 'gluten', false],
  ['Tortitas de arroz', 'gluten', false],
  ['1 pan de manteca', 'gluten', false],
  ['Choripán', 'gluten', true],
  ['Vitel toné', 'pescado', true],
  // Round 13
  ['100 g de frutas secas picadas', 'frutos_secos', true],
  ['Mix de frutas secas', 'frutos_secos', true],
  ['Pepitas de girasol', 'gluten', false],
  ['Panettone', 'gluten', true],
  ['Lactosuero', 'leche', true],
  ['Crema de arroz', 'leche', false],
  // Round 14
  ['200 g de burgol fino', 'gluten', true],
  ['100 g de gorgonzola', 'leche', true],
  ['Labneh', 'leche', true],
  ['Pecanas', 'frutos_secos', true],
  ['Pasta de miso', 'gluten', false],
  ['Vinagre de arroz', 'sulfitos', false],
  ['Leche de tigre', 'leche', false],
  // Round 16
  ['1 caja de bastoncitos de merluza congelados', 'gluten', true],
  ['Formitas de pollo', 'gluten', true],
  ['Filet de merluza', 'gluten', false],
  // Round 17
  ['Bocadito de pollo', 'gluten', true],
  ['Bastones de pescado congelados', 'gluten', true],
  ['1 kg de nalga para milanesas', 'gluten', false],
  ['1 kg de nalga para milanesas', 'huevo', false],
  ['Milanesas de nalga', 'gluten', true],
  // Round 18: the breading mix still warns
  ['1 sobre de preparado para milanesas', 'gluten', true],
  ['Preparado para milanesas', 'huevo', true],
  ['Mezcla para milanesas', 'gluten', true],
  ['Rallado para milanesa', 'gluten', true],
  ['1 kg de carne para milanesas', 'gluten', false],
  ['1 cda de Savora', 'mostaza', true],
  // Round 19
  ['Muzzarela x 1kg', 'leche', true],
  ['Mozza', 'leche', true],
  ['Q. rallado', 'leche', true],
  ['Milangas', 'gluten', true],
  ['Cuadril para milanesas', 'gluten', false],
  // Too short to be a diminutive of anything
  ['Pito', 'gluten', false],
  ['Mantequilla de maní', 'leche', false],
  ['Masa de pizza', 'leche', false],
  ['Esencia de vainilla', 'huevo', false],
  ['Galletitas (sin TACC (certificadas))', 'gluten', false],
  ['Pan rallado ((sin TACC))', 'gluten', false],
  // Labels in brackets still clear their own product
  ['Fideos (sin TACC)', 'gluten', false],
  ['Fideos (sin TACC certificados)', 'gluten', false],
  ['Fideos sin TACC (de arroz)', 'gluten', false],
  ['Premezcla (apta celíacos)', 'gluten', false],
  ['Fideos sin TACC', 'gluten', false],
  ['Galletitas sin TACC y dulce de membrillo', 'gluten', false],
]

describe('allergen table: round 5 lines', () => {
  it.each(ROUND5)('"%s" / %s → %s', (ingredient, allergen, expected) => {
    expect(ingredientHasAllergen(ingredient, allergen)).toBe(expected)
  })
})
