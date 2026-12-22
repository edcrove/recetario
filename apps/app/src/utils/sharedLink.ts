/**
 * The link to import from what the phone's share sheet sends: some apps put it
 * in `url`, others inside `text` ("Mirá esta receta https://…"). Only https.
 */
export function sharedLink(params: { url?: string; text?: string; title?: string }): string {
  for (const value of [params.url, params.text, params.title]) {
    const match = value ? /https:\/\/[^\s<>"']+/i.exec(value) : null
    if (match) return match[0].replace(/[).,;!?]+$/, '')
  }
  return ''
}

/** What to tell the user when an import fails, from the API error. */
export function importErrorMessage(error: unknown): { message: string; noRecipe: boolean } {
  const text = error instanceof Error ? error.message : String(error)
  if (/^API 422\b/.test(text))
    return {
      message:
        'Esta página no trae la receta en un formato estándar. Pedíselo a tu asistente (agente) o cargala a mano.',
      noRecipe: true,
    }
  if (/^API 400\b/.test(text))
    return {
      message: 'Ese link no se puede importar: tiene que ser una página pública https://',
      noRecipe: false,
    }
  return { message: 'No se pudo traer la página. Revisá el link y tu conexión.', noRecipe: false }
}
