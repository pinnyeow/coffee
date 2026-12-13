import { z } from 'zod'
import { ROASTS, PROCESSES, PROCESS_MAX } from '@/lib/bean-details'
import { BREW_METHODS, DRINKS, MILK_KINDS, TASTES, shapeOf, isMilkDrink, hasPourRecipe, type BrewMethod } from '@/lib/methods'
import { parseStepsInput, type PourStep } from '@/lib/pour-steps'

const methodEnum = z.enum(BREW_METHODS)
const blank = z.literal('').transform(() => undefined)

/** Fields used by the non-xBloom methods. All optional at the form level. */
const methodFields = {
  yield_g: z.coerce.number().min(5, 'Yield must be 5–150 g').max(150, 'Yield must be 5–150 g').optional().or(blank),
  grind_setting: z.string().max(40, 'Keep grind under 40 characters').optional().transform((v) => v?.trim() || undefined),
  drink_style: z.enum(DRINKS).optional().or(blank),
  milk_kind: z.enum(MILK_KINDS).optional().or(blank),
  taste_balance: z.enum(TASTES).optional().or(blank),
  // Pour recipe steps (V60, Chemex), sent as JSON. Missing = an old form: leave as is.
  pour_steps: z
    .string()
    .optional()
    .transform((v, ctx): PourStep[] | null | undefined => {
      if (v === undefined) return undefined
      const r = parseStepsInput(v)
      if (!r.ok) {
        ctx.addIssue({ code: 'custom', message: r.error })
        return z.NEVER
      }
      return r.steps
    }),
}

type MethodShaped = {
  brew_method?: BrewMethod
  water_ml?: number
  grind_xbloom?: number
  rpm_xbloom?: number
  water_temp_c?: number
  yield_g?: number
  grind_setting?: string
  drink_style?: (typeof DRINKS)[number]
  milk_kind?: (typeof MILK_KINDS)[number]
  taste_balance?: (typeof TASTES)[number]
  pour_steps?: PourStep[] | null
}

/** Espresso needs a yield. (No method = old form → no extra rules.) */
function requireMethodFields(v: MethodShaped, ctx: z.RefinementCtx) {
  if (v.brew_method && shapeOf(v.brew_method) === 'espresso' && v.yield_g == null) {
    ctx.addIssue({ code: 'custom', path: ['yield_g'], message: 'Add the shot weight (yield)' })
  }
}

/** Drop fields that don't belong to the brew's method, so nothing stray is saved. */
function keepMethodFields<T extends MethodShaped>(v: T): T {
  if (!v.brew_method) return v
  const out = { ...v }
  const shape = shapeOf(v.brew_method)
  if (!hasPourRecipe(v.brew_method)) out.pour_steps = null
  if (shape === 'xbloom') {
    out.yield_g = out.grind_setting = out.drink_style = out.milk_kind = out.taste_balance = undefined
  } else if (shape === 'filter') {
    out.grind_xbloom = out.rpm_xbloom = out.yield_g = undefined
    out.drink_style = out.milk_kind = undefined
  } else {
    out.water_ml = out.water_temp_c = out.grind_xbloom = out.rpm_xbloom = undefined
    if (!isMilkDrink(out.drink_style)) out.milk_kind = undefined
  }
  return out
}

// Brew form validation. Kept out of the 'use server' actions file so it can be unit tested.

export const UpdateBrewSchema = z
  .object({
  ...methodFields,
  // Optional: an edit from an old form keeps the brew's existing method.
  brew_method: methodEnum.optional(),
  dose_g: z.coerce.number().positive().max(100),
  water_ml: z.coerce.number().int().positive().max(2000).optional().or(z.literal('').transform(() => undefined)),
  grind_xbloom: z.coerce.number().min(1).max(100).optional().or(z.literal('').transform(() => undefined)),
  rpm_xbloom: z.coerce.number().int().min(1).max(200).optional().or(z.literal('').transform(() => undefined)),
  water_temp_c: z.coerce.number().min(60).max(100).optional().or(z.literal('').transform(() => undefined)),
  time_str: z.string().optional().transform((v) => v?.trim() || ''),
  rating: z.coerce.number().int().min(1).max(5),
  notes: z.string().max(2000).optional().transform((v) => v?.trim() || null),
  is_best: z
    .union([z.literal('on'), z.literal('true'), z.literal('false'), z.literal('')])
    .optional()
    .transform((v) => v === 'on' || v === 'true'),
  is_private: z
    .union([z.literal('on'), z.literal('true'), z.literal('false'), z.literal('')])
    .optional()
    .transform((v) => v === 'on' || v === 'true'),
  })
  .superRefine(requireMethodFields)
  .transform(keepMethodFields)

export const BrewInputSchema = z
  .object({
  ...methodFields,
  // Old forms (open during a deploy) send no method → xBloom.
  brew_method: methodEnum.default('xBloom'),
  bean_name: z.string().min(1, 'Bean name required').max(120),
  roaster: z.string().max(120).optional().transform((v) => v?.trim() || null),
  origin: z.string().max(120).optional().transform((v) => v?.trim() || null),
  purchased_country: z.string().max(80).optional().transform((v) => v?.trim() || null),
  purchased_city: z.string().max(80).optional().transform((v) => v?.trim() || null),
  purchased_at: z.string().max(120).optional().transform((v) => v?.trim() || null),
  roast_level: z.enum(ROASTS).optional().or(blank),
  // A preset, or a custom process typed under "Other". Typed presets ("Natural") store as the preset.
  process: z
    .string()
    .max(PROCESS_MAX + 10)
    .optional()
    .transform((v) => {
      const t = v?.trim()
      if (!t) return undefined
      const preset = PROCESSES.find((p) => p === t.toLowerCase())
      return preset ?? t
    })
    .refine((v) => v == null || v.length <= PROCESS_MAX, `Keep process under ${PROCESS_MAX} characters`),
  dose_g: z.coerce.number().positive().max(100),
  water_ml: z.coerce.number().int().positive().max(2000).optional().or(z.literal('').transform(() => undefined)),
  grind_xbloom: z.coerce.number().min(1).max(100).optional().or(z.literal('').transform(() => undefined)),
  rpm_xbloom: z.coerce.number().int().min(1).max(200).optional().or(z.literal('').transform(() => undefined)),
  water_temp_c: z.coerce.number().min(60).max(100).optional().or(z.literal('').transform(() => undefined)),
  time_str: z.string().optional().transform((v) => v?.trim() || ''),
  rating: z.coerce.number().int().min(1).max(5),
  notes: z.string().max(2000).optional().transform((v) => v?.trim() || null),
  derived_from_brew_id: z
    .string()
    .uuid()
    .optional()
    .or(z.literal('').transform(() => undefined)),
  is_private: z
    .union([z.literal('on'), z.literal('true'), z.literal('false'), z.literal('')])
    .optional()
    .transform((v) => v === 'on' || v === 'true'),
  })
  .superRefine(requireMethodFields)
  .transform(keepMethodFields)
