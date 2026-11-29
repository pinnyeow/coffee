/** Bean-level details (remembered per bean). Must match migration 010's checks. */
export const ROASTS = ['light', 'medium', 'dark'] as const
export type Roast = (typeof ROASTS)[number]
export const ROAST_LABELS: Record<Roast, string> = { light: 'Light', medium: 'Medium', dark: 'Dark' }

export const PROCESSES = ['washed', 'natural', 'honey', 'anaerobic'] as const
export type Process = (typeof PROCESSES)[number]
export const PROCESS_LABELS: Record<Process, string> = {
  washed: 'Washed',
  natural: 'Natural',
  honey: 'Honey',
  anaerobic: 'Anaerobic',
}

export type BeanDetails = {
  roast_level?: string | null
  process?: string | null
  purchased_country?: string | null
  purchased_city?: string | null
  purchased_at?: string | null
}

/** "Medium", "Washed" — roast then process, for subtitles and share text. */
export function beanTags(b: BeanDetails): string[] {
  const out: string[] = []
  if (b.roast_level && b.roast_level in ROAST_LABELS) out.push(ROAST_LABELS[b.roast_level as Roast])
  if (b.process && b.process in PROCESS_LABELS) out.push(PROCESS_LABELS[b.process as Process])
  return out
}

/** One-line summary on the collapsed "Bean details" row. */
export function beanDetailsSummary(b: BeanDetails): string {
  const where = b.purchased_city || b.purchased_country || b.purchased_at
  const parts = [...beanTags(b), ...(where ? [where] : [])]
  return parts.length ? parts.join(' · ') : 'Roast, process, where bought (optional)'
}
