import type { LogBrewDefaults, ProfileOption } from '@/app/log/log-brew-form'

/**
 * Builds the Log form's starting values and hint.
 * Priority: URL params (e.g. "Use these settings →") → starred profile → empty.
 * Pure so it can be unit tested; the page does the data fetching.
 */
export function buildLogDefaults({
  params,
  allProfiles,
  fromOwnerLabel,
}: {
  params: Record<string, string | undefined>
  allProfiles: ProfileOption[]
  fromOwnerLabel: string | null
}): { defaults: LogBrewDefaults; hint: string; profiles: ProfileOption[] } {
  const pick = (k: string) => params[k]

  // Every method is supported now, so no profile is hidden.
  const profiles = allProfiles
  // xBloom fills from the starred xBloom profile (as today, when that's the starred one).
  const starred =
    profiles.find((p) => p.method === 'xBloom' && p.is_default) ?? profiles.find((p) => p.is_default)

  const prefillFromUrl = Boolean(pick('bean') || pick('dose') || pick('grind'))

  const water =
    pick('water') ??
    (starred?.dose_g != null && starred?.ratio != null
      ? String(Math.round(starred.dose_g * starred.ratio))
      : '')

  const defaults: LogBrewDefaults = {
    bean: pick('bean') ?? '',
    roaster: pick('roaster') ?? '',
    origin: pick('origin') ?? '',
    purchased_country: pick('country') ?? '',
    purchased_city: pick('city') ?? '',
    purchased_at: pick('shop') ?? '',
    dose_g: pick('dose') ?? (starred?.dose_g != null ? String(starred.dose_g) : ''),
    grind_xbloom: pick('grind') ?? (starred?.grind != null ? String(starred.grind) : ''),
    rpm_xbloom: pick('rpm') ?? (starred?.rpm != null ? String(starred.rpm) : ''),
    water_ml: water,
    water_temp_c: pick('temp') ?? (starred?.temp_c != null ? String(starred.temp_c) : ''),
    time_str: pick('time') ?? '',
    profile_id: starred?.id ?? '',
    derived_from_brew_id: pick('from') ?? '',
    // Non-xBloom fields from a "Use these settings" link (empty otherwise).
    brew_method: pick('method') ?? '',
    yield_g: pick('yield') ?? '',
    grind_setting: pick('grind_text') ?? '',
    drink_style: pick('drink') ?? '',
    milk_kind: pick('milk') ?? '',
    pour_steps: pick('steps') ?? '',
  }

  const hint = fromOwnerLabel
    ? `Trying ${fromOwnerLabel}'s recipe for ${defaults.bean || 'this bean'}. We'll credit them on your brew.`
    : prefillFromUrl
    ? `Prefilled from best brew of ${defaults.bean || 'this bean'}. Tweak any field before saving.`
    : starred
    ? `Prefilled from your profile: ${starred.name}. Change profile or tweak fields below.`
    : profiles.length === 0
    ? 'No profile set. Create one in Settings to auto-fill future brews.'
    : ''

  return { defaults, hint, profiles }
}
