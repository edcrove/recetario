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
// "10 minutos", "10 a 15 min", "10-15 min", "1 hora y media", "media hora"
const TIME = new RegExp(
  String.raw`(?:^|[^\p{L}\d])${NUM}(?:\s*(?:a|-|–|o)\s*${NUM})?\s*${UNIT}(\s+y\s+media)?(?![\p{L}])`,
  'iu',
)

function toNumber(raw: string): number {
  const word = WORD_NUMBERS[raw.toLowerCase()]
  return word ?? Number(raw.replace(',', '.'))
}

/**
 * The first time written in a step ("hornear 25 minutos", "10 a 15 min" → the longer end,
 * "1 hora y media"), in seconds, so cook mode can offer a timer when the recipe has no
 * explicit duration. Null when the text names no time.
 */
export function timeInText(text: string): number | null {
  const m = TIME.exec(text)
  if (!m) return null
  const [, first, second, unit, andHalf] = m as unknown as [
    string,
    string,
    string | undefined,
    string,
    string | undefined,
  ]
  const amount = Math.max(toNumber(first), second ? toNumber(second) : 0) + (andHalf ? 0.5 : 0)
  const seconds = Math.round(amount * UNIT_SECONDS[unit.toLowerCase()]!)
  return seconds > 0 ? seconds : null
}

/** A step's timer: its explicit duration, else the time its text mentions. */
export function stepTimerSeconds(step: {
  text: string
  durationSeconds?: number | null
}): number | null {
  return step.durationSeconds ?? timeInText(step.text)
}
