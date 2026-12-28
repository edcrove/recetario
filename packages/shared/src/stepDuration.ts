/**
 * Deterministic step-duration parser — no inference. Reads the first time a
 * step names, in seconds, so cook mode can pre-load a tap-to-start timer. The
 * API stores it on save and the app falls back to it: one parser for both.
 *
 * - Spanish and English units, digits or words: "25 minutos", "una hora".
 * - A range uses its longer end: "10 a 15 min", "1 hora a 2 horas".
 * - Compound times add up: "1 h 30 min", "1h30", "1 hora y media", "una hora y cuarto".
 * - Null when the text names no time ("hasta dorar", "a 200°C").
 */

const HOUR = 3600
const UNIT_SECONDS: Array<[RegExp, number]> = [
  [/^h/i, HOUR],
  [/^m/i, 60],
  [/^s/i, 1],
]

const WORD_NUMBERS: Record<string, number> = {
  un: 1,
  una: 1,
  uno: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciseis: 16,
  dieciséis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
  veinte: 20,
  veintiun: 21,
  veintiún: 21,
  veintiuno: 21,
  veintiuna: 21,
  veintidos: 22,
  veintidós: 22,
  veintitres: 23,
  veintitrés: 23,
  veinticuatro: 24,
  veinticinco: 25,
  veintiseis: 26,
  veintiséis: 26,
  veintisiete: 27,
  veintiocho: 28,
  veintinueve: 29,
  treinta: 30,
  cuarenta: 40,
  cincuenta: 50,
  sesenta: 60,
  setenta: 70,
  ochenta: 80,
  noventa: 90,
  cien: 100,
  ciento: 100,
  media: 0.5,
}

// Digit and space runs are bounded so every pattern stays linear on any text
const WORD = Object.keys(WORD_NUMBERS).join('|')
// "cuarenta y cinco", "ciento veinte": at most four words, added up
const NUM = String.raw`(\d{1,4}(?:[.,]\d{1,2})?|(?:ciento\s{1,3})?(?:(?:treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa)\s{1,3}y\s{1,3})?(?:${WORD}))`
const UNIT = String.raw`(horas?|hours?|hrs?|hs|h|minutos?|minutes?|mins?|m|segundos?|seconds?|segs?|secs?|s)`
const SEP = String.raw`(?:a|to|o|-|–)`
const GAP = String.raw`\s{0,3}`
const END = String.raw`(?!\p{L})`
const TIME = new RegExp(
  String.raw`(?:^|[^\p{L}\d.,])${NUM}(?:${GAP}${SEP}${GAP}${NUM})?${GAP}${UNIT}${END}`,
  'iu',
)
// What may follow the first time: the far end of a range, "y media", a smaller
// unit ("30 min", ", 30 min", "y 15 minutos"), or a bare "30" after hours ("1h30")
const RANGE_END = new RegExp(String.raw`^${GAP}${SEP}${GAP}${NUM}${GAP}${UNIT}${END}`, 'iu')
const HALF = /^\s{1,3}y\s{1,3}(medi[ao]|cuarto)(?!\p{L})/iu
const MORE = new RegExp(
  String.raw`^${GAP},?${GAP}(?:(?:y|and)\s{1,3})?${NUM}${GAP}${UNIT}${END}`,
  'iu',
)
// After a comma, words that make it a time of its own: "1 hora, 10 minutos antes de sacar".
// Joined by "y" or a space it is one time: "sacar 1 hora y 30 minutos antes de servir"
const OWN_TIME =
  /^\s{1,3}(?:antes|despu[eé]s|luego|m[aá]s(?! o menos)|de reposo|de descanso|por lado|de cada lado|cada|(?:des)?tapad[ao]s?|(?:con|sin) tapa|al final|before|after|later|more|per)(?!\p{L})/iu
const BARE_MINUTES = /^(\d{1,2})(?![\d\p{L}])/u

function toNumber(raw: string): number {
  if (/^\d/.test(raw)) return Number(raw.replace(',', '.'))
  // NUM only matches words from the table, joined by "y"
  return raw
    .toLowerCase()
    .split(/\s+/)
    .reduce((sum, word) => sum + (word === 'y' ? 0 : WORD_NUMBERS[word]!), 0)
}

// UNIT only matches words that start with h, m or s
const unitSeconds = (unit: string) => UNIT_SECONDS.find(([re]) => re.test(unit))![1]

/** The smaller part of a compound time ("1 hora, 30 minutos"), in seconds; 0 when there is none. */
function smallerPart(rest: string, perUnit: number): number {
  const m = MORE.exec(rest)
  if (!m || (/^\s*,/.test(m[0]) && OWN_TIME.test(rest.slice(m[0].length)))) return 0
  const unit = unitSeconds(m[2]!)
  const seconds = toNumber(m[1]!) * unit
  // "1 hora, 90 minutos" is two times, not one written in parts
  return unit < perUnit && seconds < perUnit ? seconds : 0
}

/** @returns whole seconds (rounded), or null when the text names no time. */
export function parseStepDurationSeconds(text: string): number | null {
  const m = TIME.exec(text)
  if (!m) return null
  const perUnit = unitSeconds(m[3]!)
  let seconds = Math.max(toNumber(m[1]!), m[2] ? toNumber(m[2]) : 0) * perUnit
  const rest = text.slice(m.index + m[0].length)
  const range = RANGE_END.exec(rest)
  const half = HALF.exec(rest)
  const bare = perUnit === HOUR ? BARE_MINUTES.exec(rest) : null
  if (range) seconds = Math.max(seconds, toNumber(range[1]!) * unitSeconds(range[2]!))
  else if (half) seconds += (half[1]!.toLowerCase() === 'cuarto' ? 0.25 : 0.5) * perUnit
  else if (bare) seconds += Number(bare[1]) * 60
  else seconds += smallerPart(rest, perUnit)
  const rounded = Math.round(seconds)
  return rounded > 0 ? rounded : null
}
