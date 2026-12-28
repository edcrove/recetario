/**
 * What to tell the user when a single item fails to load: a 404/403 means it
 * is gone or not shared with them (retrying won't help); anything else is
 * probably the connection (retrying might).
 */
export function loadErrorInfo(
  error: unknown,
  what: string,
): { message: string; canRetry: boolean } {
  const text = error instanceof Error ? error.message : String(error)
  if (/^API 40[34]\b/.test(text))
    return {
      message: `No encontramos ${what}: puede que la hayan borrado o que no esté compartida con vos.`,
      canRetry: false,
    }
  return {
    message: `No se pudo cargar ${what}. Revisá tu conexión y probá de nuevo.`,
    canRetry: true,
  }
}
