import { beanTags } from './bean-details'
import { methodOf, shapeOf, formatRatio, isMilkDrink, hasPourRecipe, type BrewMethod } from './methods'
import { stepsShareText, type PourStep } from './pour-steps'

export function xbloomGrindToDescription(g: number | null): string | null {
  if (g == null) return null
  if (g <= 48) return 'Fine'
  if (g <= 54) return 'Medium-fine'
  if (g <= 60) return 'Medium'
  if (g <= 68) return 'Medium-coarse'
  return 'Coarse'
}

export type ShareableBrew = {
  bean_name: string
  origin: string | null
  roaster: string | null
  dose_g: number
  water_ml: number | null
  grind_xbloom: number | null
  water_temp_c: number | null
  time_seconds: number | null
  rating: number
  notes: string | null
  /** Missing → xBloom (today's format, unchanged). */
  brew_method?: string | null
  yield_g?: number | null
  grind_setting?: string | null
  drink_style?: string | null
  milk_kind?: string | null
  roast_level?: string | null
  process?: string | null
  pour_steps?: PourStep[] | null
}

function formatTime(seconds: number | null) {
  if (seconds == null) return null
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

/** Recipe line for non-xBloom methods. */
function methodRecipeLine(b: ShareableBrew, method: BrewMethod): string {
  const t = b.time_seconds
  if (shapeOf(method) === 'espresso') {
    const drink = b.drink_style || 'Espresso'
    const head = isMilkDrink(b.drink_style) && b.milk_kind ? `${drink}, ${b.milk_kind}` : drink
    const ratio = formatRatio(method, b.dose_g, b.yield_g)
    const parts = [head]
    parts.push(b.yield_g != null ? `${b.dose_g}g → ${b.yield_g}g${ratio ? ` (${ratio})` : ''}` : `${b.dose_g}g`)
    if (t != null) parts.push(`${t}s`)
    if (b.grind_setting) parts.push(b.grind_setting)
    return parts.join(' · ')
  }
  const parts: string[] = [method, `${b.dose_g}g`]
  if (b.water_ml != null) parts.push(`${b.water_ml}g`)
  const ratio = formatRatio(method, b.dose_g, b.water_ml)
  if (ratio) parts.push(ratio)
  if (b.water_temp_c != null) parts.push(`${b.water_temp_c}°C`)
  if (b.grind_setting) parts.push(b.grind_setting)
  const ft = formatTime(t)
  if (ft) parts.push(ft)
  return parts.join(' · ')
}

export function formatBrewAsText(b: ShareableBrew, mode: 'universal' | 'xbloom') {
  const method = methodOf(b)
  if (method !== 'xBloom') {
    const subtitle = [b.origin, b.roaster, ...beanTags(b)].filter(Boolean).join(' · ')
    const lines = [
      `☕ ${b.bean_name}${subtitle ? ` — ${subtitle}` : ''}`,
      methodRecipeLine(b, method),
      ...(hasPourRecipe(method) && b.pour_steps?.length ? [stepsShareText(b.pour_steps)] : []),
      '★'.repeat(b.rating) + '☆'.repeat(5 - b.rating),
    ]
    if (b.notes) lines.push('', `"${b.notes}"`)
    lines.push('', '— via Pour')
    return lines.join('\n')
  }
  const subtitle = [b.origin, b.roaster, ...beanTags(b)].filter(Boolean).join(' · ')
  const ratio =
    b.water_ml != null && b.dose_g > 0
      ? `1:${(b.water_ml / b.dose_g).toFixed(1)}`
      : null

  const parts: string[] = []
  parts.push(`${b.dose_g}g`)
  if (b.water_ml != null) parts.push(`${b.water_ml}ml`)
  if (ratio) parts.push(ratio)
  if (b.water_temp_c != null) parts.push(`${b.water_temp_c}°C`)

  if (mode === 'xbloom') {
    if (b.grind_xbloom != null) parts.push(`grind ${b.grind_xbloom}`)
  } else {
    const desc = xbloomGrindToDescription(b.grind_xbloom)
    if (desc) parts.push(`${desc} grind`)
  }
  const t = formatTime(b.time_seconds)
  if (t) parts.push(t)

  const stars = '★'.repeat(b.rating) + '☆'.repeat(5 - b.rating)

  const lines = [
    `☕ ${b.bean_name}${subtitle ? ` — ${subtitle}` : ''}`,
    parts.join(' · '),
    stars,
  ]
  if (b.notes) {
    lines.push('')
    lines.push(`"${b.notes}"`)
  }
  lines.push('')
  lines.push(mode === 'xbloom' ? '— xBloom recipe via Pour' : '— via Pour')
  return lines.join('\n')
}
