import { methodOf, shapeOf, formatMinSec, hasPourRecipe } from './methods'
import type { PourStep } from './pour-steps'

export type UseSettingsBrew = {
  brew_method?: string | null
  dose_g: number
  water_ml: number | null
  grind_xbloom: number | null
  rpm_xbloom: number | null
  water_temp_c: number | null
  time_seconds: number | null
  yield_g?: number | null
  grind_setting?: string | null
  drink_style?: string | null
  milk_kind?: string | null
  pour_steps?: PourStep[] | null
}

/**
 * "Use these settings →" link into the Log form. xBloom links are exactly
 * what the bean and brew pages built before (same params, same order), so
 * the daily flow is unchanged. Other methods also carry the method and
 * their own fields.
 */
export function buildUseSettingsUrl({
  bean,
  brew: b,
  fromBrewId,
}: {
  bean: { name: string; roaster: string | null; origin: string | null }
  brew: UseSettingsBrew
  fromBrewId?: string
}): string {
  const p = new URLSearchParams()
  const method = methodOf(b)
  const shape = shapeOf(method)
  if (bean.name) p.set('bean', bean.name)
  if (bean.roaster) p.set('roaster', bean.roaster)
  if (bean.origin) p.set('origin', bean.origin)
  if (shape !== 'xbloom') p.set('method', method)
  p.set('dose', String(b.dose_g))
  if (shape === 'espresso') {
    if (b.yield_g != null) p.set('yield', String(b.yield_g))
  } else if (b.water_ml != null) {
    p.set('water', String(b.water_ml))
  }
  if (shape === 'xbloom') {
    if (b.grind_xbloom != null) p.set('grind', String(b.grind_xbloom))
    if (b.rpm_xbloom != null) p.set('rpm', String(b.rpm_xbloom))
  } else if (b.grind_setting) {
    p.set('grind_text', b.grind_setting)
  }
  if (shape !== 'espresso' && b.water_temp_c != null) p.set('temp', String(b.water_temp_c))
  if (b.time_seconds != null) {
    p.set('time', shape === 'espresso' ? String(b.time_seconds) : formatMinSec(b.time_seconds))
  }
  if (hasPourRecipe(method) && b.pour_steps?.length) p.set('steps', JSON.stringify(b.pour_steps))
  if (shape === 'espresso') {
    if (b.drink_style) p.set('drink', b.drink_style)
    if (b.milk_kind) p.set('milk', b.milk_kind)
  }
  if (fromBrewId) p.set('from', fromBrewId)
  return `/log?${p.toString()}`
}
