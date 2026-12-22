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
  diez: 10,
  quince: 15,
  veinte: 20,
  treinta: 30,
  media: 0.5,
}

// Digit and space runs are bounded so every pattern stays linear on any text
const NUM = String.raw`(\d{1,4}(?:[.,]\d{1,2})?|${Object.keys(WORD_NUMBERS).join('|')})`
const UNIT = String.raw`(horas?|hours?|hrs?|hs|h|minutos?|minutes?|mins?|m|segundos?|seconds?|segs?|secs?|s)`
const SEP = String.raw`(?:a|to|o|-|–)`
const GAP = String.raw`\s{0,3}`
const END = String.raw`(?!\p{L})`
const TIME = new RegExp(
  String.raw`(?:^|[^\p{L}\d.,])${NUM}(?:${GAP}${SEP}${GAP}${NUM})?${GAP}${UNIT}${END}`,
  'iu',
)
// What may follow the first time: the far end of a range, "y media", a smaller
// unit ("30 min", "y 15 minutos"), or a bare "30" after hours ("1h30")
const RANGE_END = new RegExp(String.raw`^${GAP}${SEP}${GAP}${NUM}${GAP}${UNIT}${END}`, 'iu')
const HALF = /^\s{1,3}y\s{1,3}(media|cuarto)(?!\p{L})/iu
const MORE = new RegExp(String.raw`^${GAP}(?:y\s{1,3})?${NUM}${GAP}${UNIT}${END}`, 'iu')
const BARE_MINUTES = /^(\d{1,2})(?![\d\p{L}])/u

function toNumber(raw: string): number {
  return WORD_NUMBERS[raw.toLowerCase()] ?? Number(raw.replace(',', '.'))
}

// UNIT only matches words that start with h, m or s
const unitSeconds = (unit: string) => UNIT_SECONDS.find(([re]) => re.test(unit))![1]

/** @returns whole seconds (rounded), or null when the text names no time. */
export function parseStepDurationSeconds(text: string): number | null {
  const m = TIME.exec(text)
  if (!m) return null
  const perUnit = unitSeconds(m[3]!)
  let seconds = Math.max(toNumber(m[1]!), m[2] ? toNumber(m[2]) : 0) * perUnit
  const rest = text.slice(m.index + m[0].length)
  const range = RANGE_END.exec(rest)
  const half = HALF.exec(rest)
  const more = MORE.exec(rest)
  const bare = perUnit === HOUR ? BARE_MINUTES.exec(rest) : null
  if (range) seconds = Math.max(seconds, toNumber(range[1]!) * unitSeconds(range[2]!))
  else if (half) seconds += (half[1]!.toLowerCase() === 'media' ? 0.5 : 0.25) * perUnit
  else if (more && unitSeconds(more[2]!) < perUnit)
    seconds += toNumber(more[1]!) * unitSeconds(more[2]!)
  else if (bare) seconds += Number(bare[1]) * 60
  const rounded = Math.round(seconds)
  return rounded > 0 ? rounded : null
}
