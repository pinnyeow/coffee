import { z } from 'zod'

/**
 * A pour recipe is an ordered list of steps; step 1 is the bloom.
 * Used by hand-poured brewers (V60, Chemex). Mirrors how the xBloom app
 * describes a recipe: water, temperature, pattern, time and agitation per pour.
 */

export const PATTERNS = ['center', 'spiral', 'circle'] as const
export type Pattern = (typeof PATTERNS)[number]
export const PATTERN_LABELS: Record<Pattern, string> = { center: 'Center', spiral: 'Spiral', circle: 'Circle' }

export const AGITATIONS = ['none', 'swirl', 'stir'] as const
export type Agitation = (typeof AGITATIONS)[number]
export const AGITATION_LABELS: Record<Agitation, string> = { none: 'None', swirl: 'Swirl', stir: 'Stir' }

export const MAX_STEPS = 10

export type PourStep = {
  water_g: number
  /** Blank = the brew's temperature. */
  temp_c: number | null
  pattern: Pattern | null
  /** How long this step lasts before the next pour. */
  time_s: number | null
  agitation: Agitation | null
}

const blankToNull = (v: unknown) => (v === '' || v === undefined ? null : v)

const StepSchema = z.object({
  water_g: z.coerce.number().int().min(1, 'needs water (1–500 g)').max(500, 'needs water (1–500 g)'),
  temp_c: z.preprocess(blankToNull, z.coerce.number().min(60, 'temp must be 60–100°').max(100, 'temp must be 60–100°').nullable()),
  pattern: z.preprocess(blankToNull, z.enum(PATTERNS).nullable()),
  time_s: z.preprocess(blankToNull, z.coerce.number().int().min(1, 'time must be 1–300 s').max(300, 'time must be 1–300 s').nullable()),
  agitation: z.preprocess(blankToNull, z.enum(AGITATIONS).nullable()),
})

export const PourStepsSchema = z.array(StepSchema).max(MAX_STEPS, `Up to ${MAX_STEPS} pours`)

export function stepName(index: number): string {
  return index === 0 ? 'Bloom' : `Pour ${index + 1}`
}

export function totalWater(steps: PourStep[] | null | undefined): number {
  return (steps ?? []).reduce((s, p) => s + (p.water_g || 0), 0)
}

/** The form sends the list as JSON in one hidden field. Empty list = no recipe. */
export function parseStepsInput(
  raw: string | undefined | null
): { ok: true; steps: PourStep[] | null } | { ok: false; error: string } {
  if (raw == null || raw.trim() === '') return { ok: true, steps: null }
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return { ok: false, error: 'The pour steps could not be read. Try again.' }
  }
  const r = PourStepsSchema.safeParse(data)
  if (!r.success) {
    const issue = r.error.issues[0]
    const i = typeof issue.path[0] === 'number' ? issue.path[0] : null
    return { ok: false, error: i == null ? issue.message : `${stepName(i)}: ${issue.message}` }
  }
  return { ok: true, steps: r.data.length ? (r.data as PourStep[]) : null }
}

function details(step: PourStep, label: (p: Pattern) => string, agit: (a: Agitation) => string): string[] {
  const out: string[] = []
  if (step.temp_c != null) out.push(`${step.temp_c}°`)
  if (step.pattern) out.push(label(step.pattern))
  if (step.time_s != null) out.push(`${step.time_s}s`)
  if (step.agitation && step.agitation !== 'none') out.push(agit(step.agitation))
  return out
}

/** One row in the step list: "40 g · 93° · Spiral · 30s · Swirl". */
export function stepSummary(step: PourStep): string {
  return [`${step.water_g} g`, ...details(step, (p) => PATTERN_LABELS[p], (a) => AGITATION_LABELS[a])].join(' · ')
}

/** "＋ Add pour" copies the last step; the first step starts empty. */
export function nextStep(steps: PourStep[]): PourStep {
  const last = steps[steps.length - 1]
  return last ? { ...last } : { water_g: 0, temp_c: null, pattern: null, time_s: null, agitation: null }
}

/** One line per step for share text. */
export function stepsShareText(steps: PourStep[] | null | undefined): string {
  if (!steps?.length) return ''
  return steps
    .map((s, i) => [`${stepName(i)} ${s.water_g}g`, ...details(s, (p) => p, (a) => a)].join(' · '))
    .join('\n')
}
