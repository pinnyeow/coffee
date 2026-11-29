import { methodOf, shapeOf, formatRatio, formatMinSec, isMilkDrink, type BrewMethod } from './methods'

export type DisplayBrew = {
  brew_method?: string | null
  dose_g: number
  water_ml: number | null
  grind_xbloom: number | null
  rpm_xbloom?: number | null
  water_temp_c: number | null
  time_seconds: number | null
  yield_g?: number | null
  grind_setting?: string | null
  drink_style?: string | null
  milk_kind?: string | null
}

export type Part = { text: string; strong?: boolean }

function drinkLabel(b: DisplayBrew): string | null {
  if (!b.drink_style) return null
  return isMilkDrink(b.drink_style) && b.milk_kind ? `${b.drink_style}, ${b.milk_kind}` : b.drink_style
}

/** One-line recipe for Home cards and brew rows. xBloom matches today's line exactly. */
export function recipeParts(b: DisplayBrew): Part[] {
  const method = methodOf(b)
  const shape = shapeOf(method)
  const out: Part[] = []
  if (shape === 'espresso') {
    out.push({ text: b.yield_g != null ? `${b.dose_g}g → ${b.yield_g}g` : `${b.dose_g}g` })
    const r = formatRatio(method, b.dose_g, b.yield_g)
    if (r) out.push({ text: r })
    if (b.time_seconds != null) out.push({ text: `${b.time_seconds}s`, strong: true })
    if (b.grind_setting) out.push({ text: b.grind_setting })
    const d = drinkLabel(b)
    if (d) out.push({ text: d })
    return out
  }
  out.push({ text: `${b.dose_g}g` })
  if (b.water_ml != null) out.push({ text: `${b.water_ml}${shape === 'xbloom' ? 'ml' : 'g'}` })
  const r = formatRatio(method, b.dose_g, b.water_ml)
  if (r) out.push({ text: r })
  if (b.water_temp_c != null) out.push({ text: `${b.water_temp_c}°C` })
  if (shape === 'xbloom') {
    if (b.grind_xbloom != null) out.push({ text: `grind ${b.grind_xbloom}` })
  } else if (b.grind_setting) {
    out.push({ text: b.grind_setting })
  }
  if (b.time_seconds != null) out.push({ text: formatMinSec(b.time_seconds), strong: true })
  return out
}

/** Stat tiles on the brew page. xBloom matches today's tiles exactly. */
export function brewStats(b: DisplayBrew): { label: string; value: string }[] {
  const method = methodOf(b)
  const shape = shapeOf(method)
  const s: { label: string; value: string }[] = [{ label: 'DOSE', value: `${b.dose_g}g` }]
  if (shape === 'espresso') {
    if (b.yield_g != null) s.push({ label: 'YIELD', value: `${b.yield_g}g` })
    const r = formatRatio(method, b.dose_g, b.yield_g)
    if (r) s.push({ label: 'RATIO', value: r })
    if (b.time_seconds != null) s.push({ label: 'TIME', value: `${b.time_seconds}s` })
    if (b.grind_setting) s.push({ label: 'GRIND', value: b.grind_setting })
    const d = drinkLabel(b)
    if (d) s.push({ label: 'DRINK', value: d })
    return s
  }
  if (b.water_ml != null) s.push({ label: 'WATER', value: `${b.water_ml}${shape === 'xbloom' ? 'ml' : 'g'}` })
  const r = formatRatio(method, b.dose_g, b.water_ml)
  if (r) s.push({ label: 'RATIO', value: r })
  if (b.water_temp_c != null) s.push({ label: 'TEMP', value: `${b.water_temp_c}°C` })
  if (shape === 'xbloom') {
    if (b.grind_xbloom != null) s.push({ label: 'GRIND', value: String(b.grind_xbloom) })
    if (b.rpm_xbloom != null) s.push({ label: 'RPM', value: String(b.rpm_xbloom) })
  } else if (b.grind_setting) {
    s.push({ label: 'GRIND', value: b.grind_setting })
  }
  if (b.time_seconds != null) s.push({ label: 'TIME', value: formatMinSec(b.time_seconds) })
  return s
}

/** Card label: xBloom keeps "Best recipe"; other methods name the method. */
export function recipeTitle(label: 'Best' | 'Latest', method: BrewMethod): string {
  if (method === 'xBloom') return `${label} recipe`
  return `${label} ${method === 'Espresso' ? 'espresso' : method}`
}
