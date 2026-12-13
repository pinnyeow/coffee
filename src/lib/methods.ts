import { parseTimeToSeconds } from './slug'
import type { PourStep } from './pour-steps'
/**
 * Brew methods: single source of truth.
 * Must match the brews_brew_method_check constraint (migration 010) and
 * profiles.method's check (schema.sql).
 */
export const BREW_METHODS = [
  'xBloom',
  'V60',
  'Chemex',
  'AeroPress',
  'Espresso',
  'French press',
  'Cold brew',
] as const

export type BrewMethod = (typeof BREW_METHODS)[number]

export const DEFAULT_METHOD: BrewMethod = 'xBloom'

/** Settings groups: every method except espresso is a pour-over profile. */
export const POUR_OVER_METHODS: BrewMethod[] = BREW_METHODS.filter((m) => m !== 'Espresso')
export const ESPRESSO_METHODS: BrewMethod[] = ['Espresso']

type HasMethod = { brew_method?: string | null }
type HasMethodAndTime = HasMethod & { created_at: string }

/** A brew's method. Rows without one (pre-migration) are xBloom. */
export function methodOf(b: HasMethod): BrewMethod {
  return (b.brew_method as BrewMethod | null | undefined) ?? DEFAULT_METHOD
}

/** The method of the most recent brew — what a bean card/page shows first. */
export function primaryMethod(brews: HasMethodAndTime[]): BrewMethod | null {
  if (brews.length === 0) return null
  let latest = brews[0]
  for (const b of brews) {
    if (new Date(b.created_at).getTime() > new Date(latest.created_at).getTime()) latest = b
  }
  return methodOf(latest)
}

export function brewsForMethod<T extends HasMethod>(brews: T[], method: BrewMethod): T[] {
  return brews.filter((b) => methodOf(b) === method)
}

export function groupByMethod<T extends HasMethod>(brews: T[]): Map<BrewMethod, T[]> {
  const out = new Map<BrewMethod, T[]>()
  for (const b of brews) {
    const m = methodOf(b)
    const arr = out.get(m) ?? []
    arr.push(b)
    out.set(m, arr)
  }
  return out
}

/**
 * Which brews to un-star when a brew is marked best: same user, same bean,
 * same method (the brew's NEW method if the form changed it). Starring a V60
 * must never clear the xBloom star.
 */
export function bestScope({
  userId,
  beanId,
  newMethod,
  existingMethod,
}: {
  userId: string
  beanId: string
  newMethod: BrewMethod | undefined
  existingMethod: string | null | undefined
}): { user_id: string; bean_id: string; brew_method: BrewMethod } {
  return {
    user_id: userId,
    bean_id: beanId,
    brew_method: newMethod ?? methodOf({ brew_method: existingMethod }),
  }
}

// ── Method shapes & form vocabulary ──────────────────────────────────────

export type MethodShape = 'xbloom' | 'filter' | 'espresso'

export function shapeOf(method: BrewMethod): MethodShape {
  if (method === 'xBloom') return 'xbloom'
  if (method === 'Espresso') return 'espresso'
  return 'filter'
}

/**
 * Hand-poured brewers get a pour recipe (a list of steps). xBloom runs its
 * own preset; AeroPress, French press and cold brew steep.
 */
const POUR_RECIPE_METHODS: readonly string[] = ['V60', 'Chemex']
export function hasPourRecipe(method: BrewMethod): boolean {
  return POUR_RECIPE_METHODS.includes(method)
}

/** The method row shows these three; the rest live under "More". */
export const PRIMARY_METHODS: BrewMethod[] = ['xBloom', 'V60', 'Espresso']
export const MORE_METHODS: BrewMethod[] = ['Chemex', 'AeroPress', 'French press', 'Cold brew']

/** Least → most milk. Must match brews_drink_style_check (migration 010). */
export const DRINKS = [
  'Espresso',
  'Americano',
  'Cortado',
  'Macchiato',
  'Flat white',
  'Cappuccino',
  'Latte',
] as const
export type Drink = (typeof DRINKS)[number]

const MILK_DRINKS: readonly string[] = ['Cortado', 'Macchiato', 'Flat white', 'Cappuccino', 'Latte']
export function isMilkDrink(d: string | null | undefined): boolean {
  return d != null && MILK_DRINKS.includes(d)
}

export const MILK_KINDS = ['whole', 'oat', 'other'] as const
export type MilkKind = (typeof MILK_KINDS)[number]
export const MILK_LABELS: Record<MilkKind, string> = { whole: 'Whole', oat: 'Oat', other: 'Other' }

export const TASTES = ['sour', 'balanced', 'bitter'] as const
export type Taste = (typeof TASTES)[number]
export const TASTE_LABELS: Record<Taste, string> = { sour: 'Sour', balanced: 'Just right', bitter: 'Bitter' }

// ── Formatting & parsing ─────────────────────────────────────────────────

/**
 * Ratio label. xBloom keeps today's one decimal (1:16.7); other filter
 * methods round to a whole number (1:17); espresso keeps a decimal only
 * when it isn't whole (1:2, 1:2.1).
 */
export function formatRatio(
  method: BrewMethod,
  dose: number | null | undefined,
  out: number | null | undefined
): string | null {
  if (!dose || !out || dose <= 0 || out <= 0) return null
  const r = out / dose
  const shape = shapeOf(method)
  if (shape === 'xbloom') return `1:${r.toFixed(1)}`
  if (shape === 'filter') return `1:${Math.round(r)}`
  const one = r.toFixed(1)
  return `1:${one.endsWith('.0') ? one.slice(0, -2) : one}`
}

export function formatMinSec(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, '0')}`
}

/**
 * Time input → seconds. xBloom is parsed exactly as today (parseTimeToSeconds).
 * Other filter methods read 3–4 bare digits as m:ss ("310" → 3:10).
 * Espresso is whole seconds ("28" or "28s").
 */
export function parseTimeForMethod(method: BrewMethod, input: string): number | null {
  const t = (input ?? '').trim()
  if (!t) return null
  const shape = shapeOf(method)
  if (shape === 'espresso') {
    const m = t.match(/^(\d{1,3})\s*s?$/i)
    return m ? Number(m[1]) : parseTimeToSeconds(t)
  }
  if (shape === 'filter') {
    const m = t.match(/^(\d{1,2})(\d{2})$/)
    if (m) return Number(m[1]) * 60 + Number(m[2])
  }
  return parseTimeToSeconds(t)
}

// ── Defaults & prefill for the Log form ──────────────────────────────────

/** A recent brew as the Log page loads it (bean by name, newest first). */
export type RecentBrew = {
  bean_name: string
  brew_method: string | null
  created_at: string
  dose_g: number
  water_ml: number | null
  grind_xbloom: number | null
  rpm_xbloom: number | null
  water_temp_c: number | null
  time_seconds: number | null
  yield_g: number | null
  grind_setting: string | null
  drink_style: string | null
  milk_kind: string | null
  taste_balance: string | null
  rating: number
  pour_steps?: PourStep[] | null
}

export type ProfileLike = {
  id: string
  name: string
  method: string
  dose_g: number | null
  grind: number | null
  grind_setting?: string | null
  ratio: number | null
  rpm: number | null
  temp_c: number | null
  yield_g?: number | null
  time_s?: number | null
  pour_steps?: PourStep[] | null
  is_default: boolean
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
const newestFirst = <T extends { created_at: string }>(a: T, b: T) =>
  new Date(b.created_at).getTime() - new Date(a.created_at).getTime()

/**
 * Which method the Log form starts on: the last method used on this bean,
 * else the most frequent method in the last 14 days, else xBloom.
 */
export function defaultMethod(brews: RecentBrew[], beanName: string, now: Date): BrewMethod {
  const bean = norm(beanName ?? '')
  if (bean) {
    const onBean = brews.filter((b) => norm(b.bean_name) === bean).sort(newestFirst)
    if (onBean.length) return methodOf(onBean[0])
  }
  const since = now.getTime() - 14 * 24 * 3600 * 1000
  const counts = new Map<BrewMethod, number>()
  for (const b of brews) {
    if (new Date(b.created_at).getTime() < since) continue
    const m = methodOf(b)
    counts.set(m, (counts.get(m) ?? 0) + 1)
  }
  let best: BrewMethod = DEFAULT_METHOD
  let bestN = 0
  for (const [m, n] of counts) {
    if (n > bestN || (n === bestN && m === DEFAULT_METHOD)) {
      best = m
      bestN = n
    }
  }
  return best
}

export type MethodPrefill = {
  source: 'bean' | 'method' | 'profile' | 'none'
  profile_id: string
  dose_g: string
  water_ml: string
  water_temp_c: string
  time_str: string
  yield_g: string
  grind_setting: string
  drink_style: string
  milk_kind: string
  /** Pour recipe steps (V60, Chemex); empty for other methods. */
  pour_steps: PourStep[]
  /** The brew the prefill came from, for the "Last:" hint. */
  last: RecentBrew | null
}

const str = (v: number | string | null | undefined) => (v == null ? '' : String(v))

/**
 * Starting values for a non-xBloom method: last brew of this bean on this
 * method → last brew on this method → starred profile for the method.
 * (xBloom keeps today's buildLogDefaults behavior.)
 */
export function prefillFor(
  method: BrewMethod,
  beanName: string,
  brews: RecentBrew[],
  profiles: ProfileLike[]
): MethodPrefill {
  const onMethod = brews.filter((b) => methodOf(b) === method).sort(newestFirst)
  const bean = norm(beanName ?? '')
  const fromBean = bean ? onMethod.find((b) => norm(b.bean_name) === bean) : undefined
  const src = fromBean ?? onMethod[0]
  const shape = shapeOf(method)
  const fmtTime = (s: number | null) =>
    s == null ? '' : shape === 'espresso' ? String(s) : formatMinSec(s)

  if (src) {
    return {
      source: fromBean ? 'bean' : 'method',
      profile_id: '',
      dose_g: str(src.dose_g),
      water_ml: str(src.water_ml),
      water_temp_c: str(src.water_temp_c),
      time_str: fmtTime(src.time_seconds),
      yield_g: str(src.yield_g),
      grind_setting: src.grind_setting ?? '',
      drink_style: src.drink_style ?? '',
      milk_kind: src.milk_kind ?? '',
      pour_steps: hasPourRecipe(method) ? src.pour_steps ?? [] : [],
      last: src,
    }
  }
  const p = profiles.find((x) => x.method === method && x.is_default) ?? profiles.find((x) => x.method === method)
  if (p) {
    const out = p.dose_g != null && p.ratio != null ? String(Math.round(p.dose_g * p.ratio)) : ''
    return {
      source: 'profile',
      profile_id: p.id,
      dose_g: str(p.dose_g),
      water_ml: shape === 'espresso' ? '' : out,
      water_temp_c: shape === 'espresso' ? '' : str(p.temp_c),
      time_str: fmtTime(p.time_s ?? null),
      yield_g: shape === 'espresso' ? (p.yield_g != null ? str(p.yield_g) : out) : '',
      grind_setting: p.grind_setting ?? '',
      drink_style: '',
      milk_kind: '',
      pour_steps: hasPourRecipe(method) ? p.pour_steps ?? [] : [],
      last: null,
    }
  }
  return {
    source: 'none', profile_id: '', dose_g: '', water_ml: '', water_temp_c: '', time_str: '',
    yield_g: '', grind_setting: '', drink_style: '', milk_kind: '', pour_steps: [], last: null,
  }
}

export type ShotForm = {
  bean_name: string
  dose_g: string
  yield_g: string
  time_str: string
  grind_setting: string
  drink_style: string
  milk_kind: string
  taste_balance: string | null
  rating: number
  notes: string
}

/** "Log another shot": same bean, dose, grind, drink, milk; Tasted and notes cleared; rating back to 4. */
export function nextShotDefaults(saved: ShotForm): ShotForm {
  return { ...saved, taste_balance: null, rating: 4, notes: '' }
}

// ── Beans brewed more than one way ───────────────────────────────────────

/** Each method used on a bean with its brew count, most recently used first. */
export function methodCounts(brews: HasMethodAndTime[]): { method: BrewMethod; count: number }[] {
  const latest = new Map<BrewMethod, number>()
  const counts = new Map<BrewMethod, number>()
  for (const b of brews) {
    const m = methodOf(b)
    counts.set(m, (counts.get(m) ?? 0) + 1)
    latest.set(m, Math.max(latest.get(m) ?? 0, new Date(b.created_at).getTime()))
  }
  return [...counts.keys()]
    .sort((a, b) => latest.get(b)! - latest.get(a)!)
    .map((method) => ({ method, count: counts.get(method)! }))
}

type Rated = HasMethodAndTime & { rating?: number; rating_is_default?: boolean }

/** Average of the ratings you chose (imported placeholders ignored when real ones exist). */
function avgOf(brews: Rated[]): number {
  const real = brews.filter((b) => !b.rating_is_default)
  const pool = real.length ? real : brews
  return pool.length ? pool.reduce((s, b) => s + (b.rating ?? 0), 0) / pool.length : 0
}

/**
 * The method a bean is at its best with: highest average rating, then more
 * brews, then most recently used. Home cards and the bean page lead with it,
 * so one rough dial-in on another method never hides how good the bean gets.
 */
export function bestMethod(brews: Rated[]): BrewMethod | null {
  const counts = methodCounts(brews) // most recent first
  let best: { method: BrewMethod; avg: number; count: number } | null = null
  for (const { method, count } of counts) {
    const avg = avgOf(brews.filter((b) => methodOf(b) === method))
    if (!best || avg > best.avg || (avg === best.avg && count > best.count)) best = { method, avg, count }
  }
  return best?.method ?? null
}

/** Bean page method: the one asked for (if the bean has it), else the best-rated. */
export function selectMethod(brews: Rated[], requested: string | undefined): BrewMethod | null {
  const used = methodCounts(brews).map((x) => x.method)
  if (requested && (used as string[]).includes(requested)) return requested as BrewMethod
  return bestMethod(brews)
}

/** "also xBloom, V60" under a Home card whose recipe is for `shown`. */
export function otherMethodsLabel(brews: HasMethodAndTime[], shown: BrewMethod): string | null {
  const others = methodCounts(brews).map((x) => x.method).filter((m) => m !== shown)
  return others.length ? `also ${others.join(', ')}` : null
}

/**
 * Which method the Log form opens on:
 * an explicit ?method= → a recipe link without one (xBloom "Use these
 * settings", exactly as before) → the bean's last method / default rule.
 */
export function initialLogMethod(
  params: Record<string, string | undefined>,
  recent: RecentBrew[],
  now: Date
): BrewMethod {
  const m = params.method
  if (m && (BREW_METHODS as readonly string[]).includes(m)) return m as BrewMethod
  if (params.dose || params.grind) return 'xBloom'
  return defaultMethod(recent, params.bean ?? '', now)
}
