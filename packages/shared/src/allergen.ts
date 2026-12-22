import { z } from 'zod'
import { normalizeIngredientKey } from './ingredientCanonical.js'

/**
 * The 14 major allergens (EU Reg. 1169/2011 / Codex), as stable keys shared by
 * the API, the MCP tools and the app. A user's profile stores these keys.
 */
export const ALLERGENS = [
  'gluten',
  'leche',
  'huevo',
  'pescado',
  'crustaceos',
  'moluscos',
  'mani',
  'frutos_secos',
  'soja',
  'sesamo',
  'apio',
  'mostaza',
  'sulfitos',
  'altramuces',
] as const
export type Allergen = (typeof ALLERGENS)[number]
export const AllergenSchema = z.enum(ALLERGENS)

export const ALLERGEN_LABELS: Record<Allergen, string> = {
  gluten: 'Gluten (TACC)',
  leche: 'Leche y lácteos',
  huevo: 'Huevo',
  pescado: 'Pescado',
  crustaceos: 'Crustáceos',
  moluscos: 'Moluscos',
  mani: 'Maní',
  frutos_secos: 'Frutos secos',
  soja: 'Soja',
  sesamo: 'Sésamo',
  apio: 'Apio',
  mostaza: 'Mostaza',
  sulfitos: 'Sulfitos',
  altramuces: 'Altramuces',
}

/**
 * Curated Spanish (Rioplatense first) ingredient terms that contain each
 * allergen, plus phrases that look like a match but are not (nuez moscada,
 * leche de coco). The allergen check runs client-side with no DB access, so
 * this table is pure and ships to the app. Written naturally; normalized below.
 */
const ALLERGEN_TERMS: Record<Allergen, { terms: string[]; except?: string[] }> = {
  gluten: {
    terms: [
      'milanga',
      'gall de agua',
      'pan flauta',
      'preparado para milanesa',
      'mezcla para milanesa',
      'criollitas',
      'burgol',
      'couscous',
      'kepe',
      'barquillo',
      'pappardelle',
      'cantucci',
      'wonton',
      'panettone',
      'panetone',
      'paneton',
      'roscon',
      'blini',
      'canape',
      'choripan',
      'fugazza',
      'fugazzeta',
      'torreja',
      'calamar a la romana',
      'pebete',
      'cañoncito',
      'pepa',
      'torta',
      'cupcake',
      'bola de fraile',
      'bolita de fraile',
      'medallon de pollo',
      'sopa de letra',
      'sandwich',
      'sanguche',
      'sanguchito',
      'tartaleta',
      'tarteleta',
      'croqueta',
      'pizzeta',
      'pancho',
      'rebozada',
      'agnolotti',
      'agnoloti',
      'panzotti',
      'tortelettis',
      'capeletini',
      'miñon',
      'mignon',
      'tortita negra',
      'masita seca',
      'medallon de pescado',
      'salsa de soya',
      'buñuelo',
      'conito',
      'macarron',
      'fettuccine',
      'fetuccine',
      'rigatoni',
      'farfalle',
      'linguine',
      'gnocchi',
      'chocolinas',
      'oreo',
      'brioche',
      'magdalena',
      'muffin',
      'focaccia',
      'ciabatta',
      'bagel',
      'wrap',
      'tortilla para wrap',
      'tiramisu',
      'cheesecake',
      'lemon pie',
      'chocotorta',
      'baklava',
      'naan',
      'polvoron',
      'bastoncito de pescado',
      'medallon de merluza',
      'rebozado de merluza',
      'panqueque',
      'salsa blanca',
      'bechamel',
      'besamel',
      'tagliatelle',
      'cappelletti',
      'cabello de angel',
      'dedalito',
      'municion',
      'cracker',
      'raba',
      'nugget',
      'patita de pollo',
      'sandwich de miga',
      'torta frita',
      'pastafrola',
      'palito salado',
      'teriyaki',
      'mani japones',
      'cucurucho',
      'cereal',
      'barrita de cereal',
      'gluten',
      'trigo',
      'harina',
      'pan',
      'pan rallado',
      'fideo',
      'tallarin',
      'spaghetti',
      'espagueti',
      'raviol',
      'ñoqui',
      'pasta',
      'cebada',
      'centeno',
      'avena',
      'espelta',
      'kamut',
      'semola',
      'galletita',
      'galleta',
      'bizcochuelo',
      'masa',
      'tapa de empanada',
      'tapa de tarta',
      'rebozador',
      'cerveza',
      'malta',
      'seitan',
      'cuscus',
      'bulgur',
      // Brewed soy sauce is made with wheat (tamari usually too)
      'salsa de soja',
      'shoyu',
      'tamari',
      'penne',
      'fusilli',
      'lasaña',
      'canelon',
      'sorrentino',
      'capeletti',
      'capeleti',
      'prepizza',
      'pizza',
      'panko',
      'medialuna',
      'crutones',
      'croutons',
      'grisin',
      'alfajor',
      'tempura',
      'empanado',
      'empanada',
      'pionono',
      'pan de molde',
      'milanesa',
      'tarta',
      'pastelito',
      'rebozado',
      'granola',
      'lengua de gato',
      'hojaldre',
      'tapa para pascualina',
      'tapa de pascualina',
      'pancito',
      'codito',
      'moñito',
      'tirabuzon',
      'mostachol',
      'budin',
      'crepe',
      'waffle',
      'bizcocho de grasa',
      'rapidita',
      'cous cous',
      'tortellini',
      'lasagna',
      'oblea',
      'croissant',
      'brownie',
      'bay biscuit',
      'bizcocho',
      'factura',
      'churro',
      'bollo',
      'pascualina',
      'disco de empanada',
      'semolin',
      'baguette',
      'bizcochito',
      'flautita',
      'rosca',
      'scon',
      'waffle',
      'crepe',
      'pan dulce',
      'galleton',
    ],
    except: [
      // Raw cuts bought to bread at home, not the breading itself
      'nalga para milanesa',
      'carne para milanesa',
      'peceto para milanesa',
      'cuadrada para milanesa',
      'bola de lomo para milanesa',
      'pollo para milanesa',
      'pechuga para milanesa',
      'suprema para milanesa',
      'cerdo para milanesa',
      'ternera para milanesa',
      'berenjena para milanesa',
      'merluza para milanesa',
      'pescado para milanesa',
      'cuadril para milanesa',
      'bife para milanesa',
      'lomo para milanesa',
      'carnaza para milanesa',
      'colita para milanesa',
      'filet para milanesa',
      'pasta de aji',
      'pasta de miso',
      'pan de mantequita',
      'torta de arroz',
      'tortita de arroz',
      'pan de manteca',
      'galletita de arroz',
      'pasta de curry',
      'harina de maiz',
      'harina de arroz',
      'harina de almendra',
      'harina de garbanzo',
      'harina de mandioca',
      'harina de coco',
      'harina sin tacc',
      'pan sin tacc',
      'fideo de arroz',
      'pasta de mani',
      'pasta de tomate',
      'pasta de membrillo',
      'pasta de batata',
      'pasta de sesamo',
      'pasta de aceituna',
      'trigo sarraceno',
      'harina de soja',
      'harina de quinoa',
      'harina de algarroba',
      'harina de trigo sarraceno',
      'fideo de maiz',
      'fideo de soja',
      'fideo de quinoa',
      'pasta de maiz',
      'pasta de arroz',
      'prepizza sin tacc',
      'galleta de arroz',
    ],
  },
  leche: {
    terms: [
      'muzzarela',
      'mozza',
      'musarela',
      'mozzarela',
      'cindor',
      'serenito',
      'danette',
      'finlandia',
      'yog',
      'mendicrim',
      'gorgonzola',
      'mozarela',
      'scamorza',
      'labneh',
      'manjar blanco',
      'lactosuero',
      'torreja',
      'fugazzeta',
      'torta',
      'cupcake',
      'cookie',
      'brownie',
      'rocklets',
      'napolitana',
      'budin de pan',
      'bola de fraile',
      'bolita de fraile',
      'sandwich de miga',
      'pizzeta',
      'chocolatada',
      'pure de papa instantaneo',
      'caesar',
      'croissant',
      'cobertura de chocolate',
      'chocolate cobertura',
      'baño de reposteria',
      'pure instantaneo',
      'postrecito',
      'lemon pie',
      'postre de chocolate',
      'pecorino',
      'grana padano',
      'emmental',
      'camembert',
      'philadelphia',
      'creme fraiche',
      'crema fresca',
      'stracciatella',
      'brioche',
      'tiramisu',
      'cheesecake',
      'panna cotta',
      'chocotorta',
      'salsa alfredo',
      'salsa carbonara',
      'factura',
      'bonobon',
      'raviol',
      'sorrentino',
      'canelon',
      'cappelletti',
      'capeletti',
      'panqueque',
      'crepe',
      'medialuna',
      'alfajor',
      'pan dulce',
      'chipa',
      'pesto',
      'cesar',
      'salsa holandesa',
      'scon',
      'nutella',
      'pizza',
      'nesquik',
      'toddy',
      'postre de vainilla',
      'bon o bon',
      'leche',
      'lacteo',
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
      'requeson',
      'dulce de leche',
      'suero',
      'caseina',
      'ghee',
      'chantilly',
      'caseinato',
      'bechamel',
      'besamel',
      'sardo',
      'pategras',
      'cuartirolo',
      'fontina',
      'port salut',
      'tybo',
      'cheddar',
      'feta',
      'burrata',
      'brie',
      'gruyere',
      'paneer',
      'chocolate blanco',
      'kefir',
      'flan',
      'whey',
      'helado de crema',
      'muzza',
      'mozarella',
      'muzarella',
      'provoleta',
      'gouda',
      'casancrem',
      'muzarela',
      'mozzarela',
      'salsa blanca',
      'cremoso',
      'danbo',
      'helado',
      'semiamargo',
      'dambo',
    ],
    except: [
      'leche de tigre',
      'tapa para canelon',
      'tapa de canelon',
      'crema de arroz',
      'queso de castaña',
      'queso de caju',
      'queso de soja',
      'quesito de soja',
      'torta de arroz',
      'tortita de arroz',
      'feta de',
      'jamon en feta',
      'salame en feta',
      'mortadela en feta',
      'fiambre en feta',
      'para pizza',
      'mantequilla de mani',
      'masa de pizza',
      'prepizza',
      'leche de coco',
      'leche de almendra',
      'leche de avena',
      'leche de arroz',
      'leche de soja',
      'crema de coco',
      'crema vegetal',
      'queso vegano',
      'manteca de mani',
      'manteca de cacahuate',
      'manteca de cacahuete',
      'manteca de cacao',
      'manteca vegetal',
      'manteca de coco',
      'yogur de coco',
      'yogur de soja',
      'yogur de almendra',
      'yogur vegano',
      'leche de anacardo',
      'leche de avellana',
      'leche vegetal',
      'crema de soja',
      'crema de almendra',
      'crema de anacardo',
      'queso vegetal',
      'manteca vegana',
      'crema vegana',
      'leche vegana',
    ],
  },
  huevo: {
    terms: [
      'milanga',
      'torreja',
      'vitel tone',
      'torta',
      'cupcake',
      'cookie',
      'brownie',
      'bola de fraile',
      'bolita de fraile',
      'croqueta',
      'tarta pascualina',
      'bizcocho de vainilla',
      'caesar',
      'buñuelo',
      'a la romana',
      'rosca de pascua',
      'hellmann',
      'hellmanns',
      'brioche',
      'magdalena',
      'muffin',
      'merenguito',
      'sambayon',
      'tortilla española',
      'tortilla espanola',
      'frittata',
      'tortellini',
      'lemon pie',
      'salsa carbonara',
      'cheesecake',
      'amaretti',
      'raviol',
      'sorrentino',
      'canelon',
      'cappelletti',
      'capeletti',
      'medialuna',
      'alfajor de maicena',
      'pan dulce',
      'crema pastelera',
      'chipa',
      'pastafrola',
      'flan',
      'turron',
      'factura',
      'huevo',
      'clara',
      'yema',
      'mayonesa',
      'merengue',
      'albumina',
      'alioli',
      'tortilla de papa',
      'omelette',
      'salsa golf',
      'pionono',
      'panqueque',
      'salsa holandesa',
      'tiramisu',
      'milanesa',
      'lengua de gato',
      'salsa tartara',
      'cesar',
      'bizcochuelo',
      'budin',
      'mayo',
    ],
    except: [
      'nalga para milanesa',
      'carne para milanesa',
      'peceto para milanesa',
      'cuadrada para milanesa',
      'bola de lomo para milanesa',
      'pollo para milanesa',
      'pechuga para milanesa',
      'suprema para milanesa',
      'cerdo para milanesa',
      'ternera para milanesa',
      'berenjena para milanesa',
      'merluza para milanesa',
      'pescado para milanesa',
      'cuadril para milanesa',
      'bife para milanesa',
      'lomo para milanesa',
      'carnaza para milanesa',
      'colita para milanesa',
      'filet para milanesa',
      'mayonesa vegana',
      'huevo de lino',
    ],
  },
  pescado: {
    terms: [
      'pejerreyes',
      'vitel tone',
      'cornalito',
      'ceviche',
      'bastoncito de pescado',
      'pescado',
      'atun',
      'salmon',
      'merluza',
      'bacalao',
      'anchoa',
      'sardina',
      'caballa',
      'trucha',
      'abadejo',
      'lenguado',
      'pejerrey',
      'surimi',
      'kani kama',
      'kanikama',
      'corvina',
      'brotola',
      'mero',
      'boqueron',
      'bonito',
      'pez espada',
      'pez',
      // Worcestershire sauce is made with anchovies
      'salsa inglesa',
      'worcestershire',
      'tilapia',
      'surubi',
      'pacu',
      'boga',
      'arenque',
      'besugo',
      'jurel',
      'palometa',
      'gatuzo',
      'pescadilla',
      'dashi',
      'caviar',
    ],
  },
  crustaceos: {
    terms: [
      'paella',
      'crustaceo',
      'marisco',
      'langostino',
      'camaron',
      'gamba',
      'cangrejo',
      'langosta',
      'centolla',
      'cigala',
      'bogavante',
      'krill',
      // Surimi sticks often carry crustacean extract
      'kanikama',
      'kani kama',
      'surimi',
      'fruto de mar',
    ],
  },
  moluscos: {
    terms: [
      'pulpito',
      'paella',
      'molusco',
      'marisco',
      'mejillon',
      'almeja',
      'calamar',
      'rabas',
      'pulpo',
      'ostra',
      'vieira',
      'berberecho',
      'sepia',
      'caracol',
      'chipiron',
      'navaja',
      'fruto de mar',
      'cholga',
    ],
  },
  // "maníes" singularizes to "manie", so the plural is listed too.
  mani: {
    terms: [
      'salsa satay',
      'bonobon',
      'bon o bon',
      'mani',
      'manies',
      'cacahuate',
      'cacahuete',
      'garrapiñada',
      'mantecol',
    ],
  },
  frutos_secos: {
    terms: [
      'pecana',
      'dukkah',
      'baklava',
      'amaretti',
      'amaretto',
      'nuez',
      'nogal',
      'almendra',
      'avellana',
      'castaña de caju',
      'caju',
      'anacardo',
      'pistacho',
      'pecan',
      'macadamia',
      'mazapan',
      'turron',
      'praline',
      'nougat',
      'nutella',
      'frangipane',
      'castaña de para',
      'gianduia',
    ],
    except: ['turron de mani', 'nuez moscada'],
  },
  soja: {
    terms: [
      'mani japones',
      'soja',
      'soya',
      'tofu',
      'edamame',
      'miso',
      'tempeh',
      'shoyu',
      'tamari',
      'teriyaki',
      'hoisin',
    ],
  },
  sesamo: {
    terms: [
      'dukkah',
      'baba ganoush',
      'halva',
      'halvah',
      'sesamo',
      'ajonjoli',
      'tahini',
      'tahina',
      'hummus',
      'gomasio',
      'zaatar',
      'za atar',
    ],
  },
  apio: { terms: ['apionabo', 'cubito de caldo', 'caldo en cubo', 'apio'] },
  mostaza: { terms: ['mostaza', 'dijon', 'savora'] },
  sulfitos: {
    terms: [
      'fruta abrillantada',
      'marrasquino',
      'sulfito',
      'metabisulfito',
      'vino',
      'aceto balsamico',
      'balsamico',
      'vinagre',
      'pasa de uva',
      'pasa',
      'orejon',
      'jerez',
      'sidra',
      'champagne',
      'champaña',
      'espumante',
      'vermut',
      'vermouth',
      'oporto',
      'marsala',
      'aceto',
      'vermu',
    ],
    // Distilled spirit vinegar is not made from wine
    except: ['vinagre de alcohol', 'vinagre de arroz'],
  },
  altramuces: { terms: ['altramuz', 'lupino', 'lupin'] },
}

const NORM_CACHE = new Map<string, string>()
/** normalizeIngredientKey, memoized: a line is checked once per allergen and person. */
const norm = (s: string) => {
  let out = NORM_CACHE.get(s)
  if (out === undefined) {
    out = normalizeIngredientKey(s)
    if (NORM_CACHE.size >= 10_000) NORM_CACHE.clear()
    NORM_CACHE.set(s, out)
  }
  return out
}

/**
 * Phrases normalization would lose, matched on the accent-free, lowercased raw
 * name: "vainillas" (ladyfingers, wheat) would become "vainilla" (the spice),
 * and "frutos secos" would become "fruto" (as "frutos rojos" becomes "fruto rojo").
 */
const RAW_TERMS: Partial<Record<Allergen, string[]>> = {
  // "tostada" is also a cooking word that normalization strips
  gluten: [
    'vainillas',
    // Breaded frozen shapes; "bastón" is a cut word normalization strips
    'bastoncitos de merluza',
    'bastoncito de merluza',
    'bastones de merluza',
    'formitas de merluza',
    'formitas de pollo',
    'bocaditos de pollo',
    'bocadito de pollo',
    'formita de merluza',
    'formita de pollo',
    'bastones de pescado',
    'baston de pescado',
    'sandwiches',
    'cookies',
    'bastones de muzzarella',
    'bastones de mozzarella',
    'pan tostado',
    'waffles',
    'crepes',
    'bollos',
  ],
  // "q. rallado": the cut word is stripped by normalization, the q stays
  leche: ['q rallado', 'q cremoso'],
  // Rioplatense "frutas secas" are nuts, not dried fruit
  frutos_secos: ['frutos secos', 'fruto seco', 'frutas secas', 'fruta seca'],
  // "seco" is a cooking word normalization strips: dried fruit is matched raw
  sulfitos: [
    'duraznos secos',
    'durazno seco',
    'damascos secos',
    'damasco seco',
    'ciruelas secas',
    'ciruela seca',
  ],
  // Ladyfingers ("vainillas") are made with egg; "vainilla" alone is the spice
  // "-es" plurals of loanwords lose the "e" when singularized ("crepes" → "crep")
  huevo: ['vainillas', 'crepes', 'waffles'],
}

/**
 * Labels that declare the whole product free of the allergen ("Fideos sin TACC",
 * "galletitas sin gluten", "chocolate sin leche"): such an ingredient never
 * counts as containing it. "sin <allergen>" is always one of them.
 */
const FREE_FROM_EXTRA: Partial<Record<Allergen, string[]>> = {
  gluten: [
    'sin tacc',
    'libre de gluten',
    'apto celiaco',
    'apto para celiaco',
    'apta para celiaco',
    'apta celiaco',
  ],
  leche: ['sin lacteo'],
}

/** Free-from labels written with punctuation ("S/TACC", "sin T.A.C.C."), matched on the raw name. */
const RAW_FREE_FROM: Partial<Record<Allergen, string[]>> = {
  gluten: ['s tacc', 'sin t a c c', 's t a c c'],
  // Normalization strips "seco" (a cooking word), so "sin frutos secos" would
  // also match "sin frutos rojos": these labels are read on the raw name
  frutos_secos: [
    'sin frutos secos',
    'sin fruto seco',
    'libre de frutos secos',
    'libres de frutos secos',
  ],
}

/** Allergens whose name normalization mangles, so "sin <name>" is only matched raw. */
const RAW_NAME_ONLY = new Set<Allergen>(['frutos_secos'])

interface NormalizedTerms {
  terms: string[]
  except: string[]
  /** Labels that make the whole ingredient free of the allergen. */
  productFree: string[]
  /** "sin <term>" phrases that rule out only themselves ("budín sin harina con avena"). */
  partialFree: string[]
}

const NORMALIZED: Record<Allergen, NormalizedTerms> = Object.fromEntries(
  ALLERGENS.map((a) => {
    const terms = ALLERGEN_TERMS[a].terms.map(norm)
    const productFree = [
      ...(RAW_NAME_ONLY.has(a) ? [] : [`sin ${norm(a.replace('_', ' '))}`]),
      ...(FREE_FROM_EXTRA[a] ?? []).map(norm),
    ]
    return [
      a,
      {
        terms,
        except: (ALLERGEN_TERMS[a].except ?? []).map(norm),
        productFree,
        partialFree: terms.map((t) => `sin ${t}`).filter((q) => !productFree.includes(q)),
      },
    ]
  }),
) as Record<Allergen, NormalizedTerms>

const plainLower = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

// Free-text names people (and older profiles) use for an allergen → its key.
const ALLERGEN_ALIASES: Record<string, Allergen> = {
  lacteos: 'leche',
  lacteo: 'leche',
  lactosa: 'leche',
  tacc: 'gluten',
  trigo: 'gluten',
  celiaquia: 'gluten',
  huevos: 'huevo',
  crustaceo: 'crustaceos',
  molusco: 'moluscos',
  cacahuate: 'mani',
  cacahuete: 'mani',
  nuez: 'frutos_secos',
  nueces: 'frutos_secos',
  'frutos secos': 'frutos_secos',
  'fruto seco': 'frutos_secos',
  'frutas secas': 'frutos_secos',
  'fruta seca': 'frutos_secos',
  soya: 'soja',
  ajonjoli: 'sesamo',
  sulfito: 'sulfitos',
  altramuz: 'altramuces',
  lupino: 'altramuces',
}

const KEY_BY_NAME = new Map<string, Allergen>()
for (const a of ALLERGENS) {
  KEY_BY_NAME.set(norm(a.replace('_', ' ')), a)
  KEY_BY_NAME.set(norm(ALLERGEN_LABELS[a]), a)
}
for (const [alias, a] of Object.entries(ALLERGEN_ALIASES)) KEY_BY_NAME.set(norm(alias), a)

// Everyday names that cover two allergens: "mariscos" means shrimp and also
// mussels, squid or clams, so it warns for both (never only crustaceans).
const MULTI_ALIASES: Record<string, Allergen[]> = {
  marisco: ['crustaceos', 'moluscos'],
  mariscos: ['crustaceos', 'moluscos'],
}

/** Every allergen key a stored name stands for ("mariscos" → crustaceans and molluscs). */
export function toAllergenKeys(value: string): Allergen[] {
  const multi = MULTI_ALIASES[norm(value)]
  if (multi) return multi
  const key = toAllergenKey(value)
  return key ? [key] : []
}

/** Maps a key, label or common Spanish name ("maní", "lácteos", "nueces") to its key. */
export function toAllergenKey(value: string): Allergen | null {
  if ((ALLERGENS as readonly string[]).includes(value)) return value as Allergen
  return KEY_BY_NAME.get(norm(value)) ?? null
}

/** Display label for a stored allergen; unknown legacy strings show as-is. */
export function allergenLabel(value: string): string {
  const key = toAllergenKey(value)
  return key ? ALLERGEN_LABELS[key] : value
}

/** Whole-word/phrase containment on space-padded normalized strings. */
const hasPhrase = (padded: string, phrase: string) =>
  phrase !== '' && padded.includes(` ${phrase} `)

/**
 * True when an ingredient contains the allergen. The ingredient is normalized
 * (case/accents/plurals/presentation); a free-from label ("sin TACC", "sin
 * leche") rules the allergen out, while "sin <term>" ("sin harina") only removes
 * itself, so other sources still count; known false friends are cut out
 * ("nuez moscada", "leche de coco", "manteca de maní"), and then any curated
 * term must appear as a whole word or phrase — so "panceta" is not "pan".
 * An allergen outside the enum (legacy free text) matches as its own term.
 */
const CACHE = new Map<string, boolean>()
const CACHE_MAX = 5000

/**
 * Memoized: the same ingredient is checked for every allergen of every person
 * at the table, and again on every screen. Bounded, oldest entries evicted.
 */
export function ingredientHasAllergen(ingredientName: string, allergen: string): boolean {
  // Old rows may hold anything: never throw on the recipe screen
  if (typeof ingredientName !== 'string' || typeof allergen !== 'string') return false
  const cacheKey = `${allergen}\u0000${ingredientName}`
  const hit = CACHE.get(cacheKey)
  if (hit !== undefined) return hit
  const result = detectAllergen(ingredientName, allergen)
  // Start over when full: cheaper than evicting one entry per insert
  if (CACHE.size >= CACHE_MAX) CACHE.clear()
  CACHE.set(cacheKey, result)
  return result
}

function detectAllergen(ingredientName: string, allergen: string): boolean {
  // A name made only of cooking words ("Tostadas") normalizes to nothing but
  // can still be a product: only a truly empty name says no
  if (!ingredientName.trim() || !allergen) return false
  const multi = MULTI_ALIASES[norm(allergen)]
  if (multi) return multi.some((k) => detectAllergen(ingredientName, k))
  const key = toAllergenKey(allergen)
  if (!key) return hasPhrase(` ${norm(ingredientName)} `, norm(allergen))
  // "Harina o premezcla sin TACC", "Puré sin leche con manteca": a free-from
  // label only covers its own part of the line, so each alternative or
  // addition is checked on its own and any of them is enough to warn.
  const line = resolveBrackets(ingredientName)
    // A brand that reads like an option: "Bon o Bon" is one product
    .replace(/\bbon\s+o\s+bon\b/gi, 'bonobon')
    .replace(/\só\s/gi, ' o ')
    // "2huevos", "200gr" → amount and word apart
    .replace(/(\d)(\p{L})/gu, '$1 $2')
  const pieces = line.split(SEPARATOR)
  if (pieces.length === 1) return partHasAllergen(line, key)
  // Odd indexes are the separators, even ones the parts
  const first = pieces[0]!
  const prefix = first.split(FREE_FROM_START)[0]!
  const base = headNoun(prefix)
  for (let i = 0; i < pieces.length; i += 2) {
    const part = pieces[i]!
    if (part.trim() === '') continue
    if (i === 0) {
      if (partHasAllergen(part, key)) return true
      continue
    }
    const option = OPTION_SEPARATOR.test(pieces[i - 1]!)
    const bare = part.replace(PUNCTUATION, ' ').trim()
    if (option && GENERIC_OPTION.test(bare)) {
      // "o comunes", "o los que tengas": the same product without the label
      if (partHasAllergen(base, key) || partHasAllergen(prefix, key)) return true
      continue
    }
    if (partHasAllergen(part, key)) return true
    // "Leche vegetal o de vaca", "Pan sin TACC o lactal": an option that
    // names no product is a kind of the first one
    if (option && partHasAllergen(`${base} ${bare}`, key)) return true
  }
  return false
}

/** Splits a line into the products it names: "x o y", "x con y", "x y y", "x, y". */
/**
 * Brackets, read the way people write them:
 * - "(sin TACC)", "(sin TACC certificada)": a label of the product before it;
 * - "(o premezcla sin TACC)": an option, like any other "o";
 * - "(pueden ser comunes)", "(comunes también)": "or the usual kind";
 * - anything else ("(pueden ser sin TACC)", "(opcional)") is a side note that
 *   never clears the product before it.
 */
function resolveBrackets(name: string): string {
  // "(sin TACC (certificadas))": nested brackets read as one
  let flat = name
  for (let i = 0; i < 3 && /[([{][^)\]}]*[([{]/.test(flat); i++)
    flat = flat.replace(/([([{][^)\]}([{]*)[([{]([^)\]}([{]*)[)\]}]/g, '$1 $2')
  return flat.replace(/[([{]([^)\]}]*)[)\]}]?/g, (_m, inner: string) => {
    const text = inner.trim()
    if (PURE_LABEL.test(text)) return ` ${text} `
    if (/^(?:o|u|ó)\s/i.test(text)) return ` ${text} `
    if (/\b(?:comun(?:es)?|común|normal(?:es)?|regular(?:es)?)\b/i.test(text)) return ' o comunes '
    return ` ; ${text} ; `
  })
}

const PURE_LABEL =
  /^(?:sin|s\/)\s*(?:tacc|t\.?\s*a\.?\s*c\.?\s*c\.?|gluten|lactosa|leche|lácteos|lacteos|huevo|az[uú]car|sal)(?:\s+certificad[oa]s?)?$|^(?:libres?\s+de\s+\S+|apt[oa]s?\s+(?:para\s+)?cel[ií]acos?)$/i

const ALTERNATIVES =
  /,|;|\+|&|\s+y\s*\/\s*o\s+|(?<!\d)\/(?!\d)(?!\s*t\.?\s*a\.?\s*c)|\s(?:o|u|con|y|e|más|mas)\s/i

/**
 * "Fideos sin TACC o comunes": a second option that only says "the usual kind"
 * means the first product's head noun, without its variety or free-from label.
 */
const GENERIC_OPTION =
  /^\s*(?:los |las |el |la |lo )?(?:comun(?:es)?|común|normal(?:es)?|regular(?:es)?|otros?|otras?|cualquier otr[oa]|cualquiera|tradicional(?:es)?|cl[aá]sic[oa]s?|de siempre|que tengas|(?:los |las |lo )?que tengas|a elecci[oó]n)\s*$/i
/** The same split, keeping the separators so options can be told from additions. */
const SEPARATOR = new RegExp(`(${ALTERNATIVES.source})`, 'i')
/** "x o y", "x u y", "x y/o y", "x / y": options rather than additions. */
const OPTION_SEPARATOR = /^\s*(?:o|u|y\s*\/\s*o|\/)\s*$/i
const PUNCTUATION = /[.,;:!?¡¿*"'´`]+/g
const FREE_FROM_START = /\s(?:sin|s\/|libres? de|apt[oa]s? (?:para )?)\s*/i

/** Leading amounts and measures ("200 g de", "2 tazas de", "un paquete de"). */
const MEASURE =
  /^(?:\d+(?:[.,/]\d+)?|½|¼|¾|un|una|unos|unas|medio|media|g|gr|grs|gramos?|kg|kilos?|ml|cc|l|litros?|tazas?|cdas?|cditas?|cdtas?|cucharadas?|cucharaditas?|pizcas?|puñados?|paquetes?|latas?|frascos?|sobres?|potes?|unidades?|c\/n|de|del|rebanadas?|fetas?|porci[oó]n(?:es)?)$/i

/**
 * Spanish puts the product first once the amount is set aside:
 * "200 g de fideos de arroz" → "fideos".
 */
function headNoun(text: string): string {
  const words = text.trim().split(/\s+/)
  const at = words.findIndex((w) => !MEASURE.test(w.replace(/[.,]$/, '')))
  if (at < 0) return text
  // "Tapas de empanada", "Masa de pizza", "Salsa de soja": the noun needs its "de X"
  if (KEEP_DE.test(words[at]!) && /^del?$/i.test(words[at + 1] ?? '') && words[at + 2])
    return words.slice(at, at + 3).join(' ')
  return words[at]!
}

const KEEP_DE = /^(?:tapas?|masas?|salsas?|pastas?|pan(?:es)?)$/i

/**
 * "Tostadas" the bread, not "almendras tostadas" the method: only a line that
 * starts with it (after the amount) names the product.
 */
function isToast(line: string): boolean {
  const text = plainLower(line)
  return /^tostadas?$/.test(headNoun(text)) && !/tostadas?\s+de\s+arroz/.test(text)
}

/**
 * Base nouns a diminutive may come from: "fideítos" → fide(o), "empanaditas" →
 * empanad(a), "camaroncitos" → camaron, "panecillos" → pan. Each candidate is
 * tried; a wrong one simply matches nothing.
 */
function diminutiveBases(word: string): string[] {
  const w = word.replace(/s$/, '')
  if (!/(?:it|cit|ecit|ecill)[oa]$/.test(w) || NOT_DIMINUTIVE.test(w)) return []
  const out = new Set<string>()
  // Every way the suffix can split: "nuecita" is nue+cita and nu+ecita
  for (const suffix of ['ecito', 'ecita', 'ecillo', 'ecilla', 'cito', 'cita', 'ito', 'ita']) {
    if (!w.endsWith(suffix)) continue
    const stem = w.slice(0, -suffix.length)
    if (stem.length < 2) continue
    // Spelling changes before the suffix: mante(qu)ita → manteca, nue(c)ita → nuez
    const stems = [stem]
    if (stem.endsWith('qu')) stems.push(`${stem.slice(0, -2)}c`)
    if (stem.endsWith('c')) stems.push(`${stem.slice(0, -1)}z`)
    for (const st of stems) for (const end of ['', 'o', 'a', 'e']) out.add(`${st}${end}`)
  }
  return [...out]
}

/** Common -ito/-ita words that are not diminutives of a food, and small measures. */
const NOT_DIMINUTIVE =
  /^(?:cucharadit[ao]|cucharit[ao]|pedacit[ao]|chorrit[ao]|poquit[ao]|puñadit[ao]|pizquit[ao]|ratit[ao]|bonit[ao]|pancit[ao]|cocinit[ao]|tacit[ao]|pepit[ao])$/

const TERM_RE = new Map<Allergen, RegExp>()
/** All of an allergen's terms as one whole-word alternation: one pass, not 300. */
function termRegex(key: Allergen): RegExp {
  let re = TERM_RE.get(key)
  if (!re) {
    const alts = NORMALIZED[key].terms
      .filter((t) => t !== '')
      .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .sort((a, b) => b.length - a.length)
    re = new RegExp(` (?:${alts.join('|')}) `)
    TERM_RE.set(key, re)
  }
  return re
}

const TERM_WORDS = new Map<Allergen, Set<string>>()
/** Every word of an allergen's terms (normalized), to skip useless candidates fast. */
function termWords(key: Allergen): Set<string> {
  let set = TERM_WORDS.get(key)
  if (!set) {
    set = new Set([
      ...NORMALIZED[key].terms.flatMap((t) => t.split(' ')),
      ...(RAW_TERMS[key] ?? []).flatMap((t) => t.split(' ')),
      // matched by isToast, not by the table
      ...(key === 'gluten' ? ['tostada'] : []),
    ])
    TERM_WORDS.set(key, set)
  }
  return set
}

/** "2 huevitos", "sanguchitos de miga": the same line with the diminutive undone. */
function undoDiminutives(line: string, key: Allergen): { variant: string; without: string }[] {
  const words = plainLower(line)
    .split(/[^a-z0-9ñ]+/)
    .filter(Boolean)
  const out: { variant: string; without: string }[] = []
  words.forEach((w, i) => {
    const without = [...words.slice(0, i), ...words.slice(i + 1)].join(' ')
    // Only bases that are a word of one of this allergen's terms can matter
    for (const base of diminutiveBases(w).filter(
      (b) => termWords(key).has(norm(b)) || termWords(key).has(b),
    )) {
      out.push({ variant: [...words.slice(0, i), base, ...words.slice(i + 1)].join(' '), without })
    }
  })
  return out
}

function partHasAllergen(ingredientName: string, key: Allergen, depth = 0): boolean {
  if (key === 'gluten' && isToast(ingredientName)) return true
  // "Manteca:", "Huevos!": punctuation must not hide a word
  const ing = norm(ingredientName.replace(/[^\p{L}\p{N}\s/]+/gu, ' '))
    .replace(/[^a-z0-9ñ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const { except, productFree, partialFree } = NORMALIZED[key]
  let padded = ` ${ing} `
  const raw = ` ${plainLower(ingredientName).replace(/[^a-z0-9ñ]+/g, ' ')} `
  if (productFree.some((q) => hasPhrase(padded, q))) return false
  if ((RAW_FREE_FROM[key] ?? []).some((q) => raw.includes(` ${q} `))) return false
  if (padded.includes(' sin '))
    for (const phrase of partialFree)
      if (padded.includes(` ${phrase} `)) padded = padded.split(` ${phrase} `).join('  ')
  if ((RAW_TERMS[key] ?? []).some((t) => raw.includes(` ${t} `))) return true
  for (const phrase of except)
    if (padded.includes(` ${phrase} `)) padded = padded.split(` ${phrase} `).join('  ')
  if (termRegex(key).test(padded)) return true
  // Loanwords pluralize with a bare "s" after a consonant ("croissants",
  // "yogurts") and normalization leaves them plural: try them singular too
  const singular = padded.replace(/([bcdfgjklmnpqrtvwxz])s(?= )/g, '$1')
  if (singular !== padded && termRegex(key).test(singular)) return true
  // Kids' food is written small: "fideítos", "empanaditas", "huevitos", "quesito"
  // The hit must come from the undone word itself, or "pasta de membrillo"
  // (not a diminutive) would lose its exception and read as pasta
  return (
    depth === 0 &&
    undoDiminutives(ingredientName, key).some(
      ({ variant, without }) =>
        partHasAllergen(variant, key, 1) && !partHasAllergen(without, key, 1),
    )
  )
}

/**
 * Canonical form of a stored allergen list: known names become keys, unknown
 * legacy strings are kept (never silently dropped — they still match as text),
 * duplicates removed.
 */
export function normalizeAllergens(values: readonly string[]): string[] {
  return [
    ...new Set(
      values.flatMap((v) => {
        const keys = toAllergenKeys(v)
        return keys.length > 0 ? keys : [v]
      }),
    ),
  ]
}
