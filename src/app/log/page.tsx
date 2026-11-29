import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import LogBrewForm, { type ProfileOption } from './log-brew-form'
import { buildLogDefaults } from '@/lib/log-defaults'
import type { BeanDetails } from '@/lib/bean-details'
import type { KnownBean } from './log-brew-form'
import { BREW_METHODS, defaultMethod, type BrewMethod, type RecentBrew } from '@/lib/methods'

export default async function LogBrewPage({
  searchParams,
}: {
  searchParams: Promise<{ [k: string]: string | string[] | undefined }>
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/sign-in')

  const params = await searchParams
  const pick = (k: string) => {
    const v = params[k]
    return Array.isArray(v) ? v[0] : v
  }

  const { data: allProfilesData } = await supabase
    .from('profiles')
    .select('id, name, method, dose_g, grind, grind_setting, ratio, rpm, temp_c, yield_g, time_s, is_default')
    .eq('user_id', user.id)
    .order('is_default', { ascending: false })
    .order('name')

  const allProfiles = (allProfilesData ?? []) as ProfileOption[]
  const fromBrewId = pick('from') ?? ''

  // If we have a "from" id, look up the source brew's owner display info for attribution hint
  let fromOwnerLabel: string | null = null
  if (fromBrewId) {
    const { data: src } = await supabase
      .from('brews')
      .select('user:users(username, display_name)')
      .eq('id', fromBrewId)
      .maybeSingle()
    const u = (src?.user as unknown) as { username: string | null; display_name: string | null } | null
    if (u) fromOwnerLabel = u.display_name ?? (u.username ? `@${u.username}` : 'a friend')
  }

  const flatParams: Record<string, string | undefined> = {}
  for (const k of Object.keys(params)) flatParams[k] = pick(k)
  const { defaults, hint, profiles } = buildLogDefaults({
    params: flatParams,
    allProfiles,
    fromOwnerLabel,
  })

  // Recent brews drive the default method, prefill and the "Last:" hint.
  const { data: recentData } = await supabase
    .from('brews')
    .select(
      'brew_method, created_at, dose_g, water_ml, grind_xbloom, rpm_xbloom, water_temp_c, time_seconds, yield_g, grind_setting, drink_style, milk_kind, taste_balance, rating, bean:beans(name, roast_level, process, purchased_country, purchased_city, purchased_at)'
    )
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(200)
  type BeanJoin = { name: string } & BeanDetails
  const rows = (recentData ?? []) as unknown as (Omit<RecentBrew, 'bean_name'> & { bean: BeanJoin | null })[]
  const recentBrews: RecentBrew[] = rows.map(({ bean, ...b }) => ({ ...b, bean_name: bean?.name ?? '' }))
  // Details of beans you've logged, so "Bean details" fills in when you pick one again.
  const knownBeans: KnownBean[] = []
  const seenBeans = new Set<string>()
  for (const r of rows) {
    if (!r.bean || seenBeans.has(r.bean.name)) continue
    seenBeans.add(r.bean.name)
    knownBeans.push(r.bean)
  }

  const now = new Date()
  const urlMethod = (BREW_METHODS as readonly string[]).includes(defaults.brew_method)
    ? (defaults.brew_method as BrewMethod)
    : null
  const fromLink = Boolean(pick('bean') || pick('dose') || pick('grind'))
  // A link from an xBloom brew carries no method → xBloom, exactly as today.
  const initialMethod: BrewMethod =
    urlMethod ?? (fromLink ? 'xBloom' : defaultMethod(recentBrews, defaults.bean, now))

  return (
    <main className="max-w-md mx-auto min-h-screen bg-stone-50 border-x border-stone-200">
      <header className="px-6 pt-8 pb-4 flex items-center justify-between">
        <Link href="/" className="text-sm text-stone-600">← Back</Link>
        <h1 className="font-semibold">New brew</h1>
        <div className="w-12" />
      </header>

      <LogBrewForm
        defaults={defaults}
        hint={hint}
        profiles={profiles}
        recentBrews={recentBrews}
        knownBeans={knownBeans}
        initialMethod={initialMethod}
        nowIso={now.toISOString()}
        saved={pick('saved') === '1'}
      />
    </main>
  )
}
