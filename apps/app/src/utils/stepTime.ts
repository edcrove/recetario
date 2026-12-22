import { parseStepDurationSeconds } from '@recetario/shared'

/**
 * A step's timer: its stored duration (the API fills it from the text on save),
 * else the time its text names, for recipes saved before the API did that.
 */
export function stepTimerSeconds(step: {
  text: string
  durationSeconds?: number | null
}): number | null {
  return step.durationSeconds ?? parseStepDurationSeconds(step.text)
}
