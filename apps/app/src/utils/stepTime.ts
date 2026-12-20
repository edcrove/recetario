const UNIT_SECONDS: Record<string, number> = {
  segundo: 1,
  segundos: 1,
  seg: 1,
  minuto: 60,
  minutos: 60,
  min: 60,
  mins: 60,
  hora: 3600,
  horas: 3600,
  h: 3600,
  hs: 3600,
}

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

const NUM = String.raw`(\d+(?:[.,]\d+)?|${Object.keys(WORD_NUMBERS).join('|')})`
const UNIT = String.raw`(segundos?|seg|minutos?|mins?|horas?|hs|h)`
const END = String.raw`(?![\p{L}])`
// "10 minutos", "10 a 15 min", "10-15 min", "media hora"
const TIME = new RegExp(
  String.raw`(?:^|[^\p{L}\d])${NUM}(?:\s*(?:a|-|–|o)\s*${NUM})?\s*${UNIT}${END}`,
  'iu',
)
// What may follow the first time: "y media", "y cuarto", "30 min", "y 15 minutos",
// a bare "30" after hours ("1h30"), or the far end of a range ("1 hora a 2 horas")
const HALF = /^\s+y\s+(media|cuarto)(?![\p{L}])/iu
const MORE = new RegExp(String.raw`^\s*(?:y\s+)?${NUM}\s*${UNIT}${END}`, 'iu')
const BARE_MINUTES = /^(\d{1,2})(?!\d)(?![\p{L}])/u
const RANGE_END = new RegExp(String.raw`^\s*(?:a|-|–|o)\s*${NUM}\s*${UNIT}${END}`, 'iu')

function toNumber(raw: string): number {
  const word = WORD_NUMBERS[raw.toLowerCase()]
  return word ?? Number(raw.replace(',', '.'))
}

const unitSeconds = (unit: string) => UNIT_SECONDS[unit.toLowerCase()]!

/**
 * The first time written in a step, in seconds, so cook mode can offer a timer
 * when the recipe has no explicit duration: "hornear 25 minutos", "10 a 15 min"
 * and "1 hora a 2 horas" (the longer end), "1 hora y media", "una hora y cuarto",
 * "1 h 30 min", "1h30". Null when the text names no time.
 */
export function timeInText(text: string): number | null {
  const m = TIME.exec(text)
  if (!m) return null
  const [whole, first, second, unit] = m as unknown as [string, string, string | undefined, string]
  let seconds = Math.max(toNumber(first), second ? toNumber(second) : 0) * unitSeconds(unit)
  const rest = text.slice(m.index + whole.length)
  const range = RANGE_END.exec(rest)
  const half = HALF.exec(rest)
  const more = MORE.exec(rest)
  const bare = unitSeconds(unit) === 3600 ? BARE_MINUTES.exec(rest) : null
  if (range) seconds = Math.max(seconds, toNumber(range[1]!) * unitSeconds(range[2]!))
  else if (half) seconds += (half[1]!.toLowerCase() === 'media' ? 0.5 : 0.25) * unitSeconds(unit)
  else if (more && unitSeconds(more[2]!) < unitSeconds(unit))
    seconds += toNumber(more[1]!) * unitSeconds(more[2]!)
  else if (bare) seconds += Number(bare[1]) * 60
  const rounded = Math.round(seconds)
  return rounded > 0 ? rounded : null
}

/** A step's timer: its explicit duration, else the time its text mentions. */
export function stepTimerSeconds(step: {
  text: string
  durationSeconds?: number | null
}): number | null {
  return step.durationSeconds ?? timeInText(step.text)
}
