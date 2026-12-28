/** Short Spanish notes explaining why a suggestion ranks where it does. */
export function suggestionNotes(r: {
  usesExpiring?: string[]
  recentlyCooked?: boolean
  avgRating?: number | null
}): string[] {
  const notes: string[] = []
  if (r.usesExpiring?.length) notes.push(`Aprovechá lo que vence: ${r.usesExpiring.join(', ')}`)
  if (r.avgRating != null) notes.push(`★ ${r.avgRating.toFixed(1)}`)
  if (r.recentlyCooked) notes.push('La cocinaste hace poco')
  return notes
}

interface ConflictLike {
  restriction: string
  kind: 'allergen' | 'diet'
  who: string[]
}

/**
 * "⚠️ Huevo (Sofi) · no apta Vegano (vos)": what a suggestion breaks for
 * someone at the table. Empty when nothing conflicts (or the API is older).
 */
export function conflictNote(
  conflicts: readonly ConflictLike[] | undefined,
  allergenName: (key: string) => string,
  dietName: (tag: string) => string,
): string {
  if (!conflicts?.length) return ''
  const who = (c: ConflictLike) => (c.who.join() === 'vos' ? '' : ` (${c.who.join(', ')})`)
  const parts = conflicts.map((c) =>
    c.kind === 'allergen'
      ? `${allergenName(c.restriction)}${who(c)}`
      : `no apta ${dietName(c.restriction)}${who(c)}`,
  )
  return `⚠️ ${parts.join(' · ')}`
}
