import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import {
  pickRecipe,
  pickBestMethodRecipe,
  avgRating,
  brewsHaveUserRating,
  formatRelative,
  type BrewForPicker,
} from '@/lib/recipe-picker'
import BookmarkToggle from './bookmark-toggle'
import { beanTags } from '@/lib/bean-details'
import { brewStats, recipeParts, recipeTitle } from '@/lib/brew-display'
import { buildUseSettingsUrl } from '@/lib/use-settings-url'
import { methodOf, methodCounts, selectMethod, brewsForMethod, TASTE_LABELS, type Taste } from '@/lib/methods'

type BrewRow = BrewForPicker & {
  yield_g?: number | null
  grind_setting?: string | null
  drink_style?: string | null
  milk_kind?: string | null
  taste_balance?: string | null
}

function formatTime(seconds: number | null) {
  if (seconds == null) return '—'
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

function formatStars(rating: number) {
  const rounded = Math.round(rating)
  return '★'.repeat(rounded) + '☆'.repeat(5 - rounded)
}

function prefillUrl(
  b: BrewRow,
  beanName: string,
  roaster: string | null,
  origin: string | null,
  attributeFromOwnerId?: string
) {
  // Only attribute when the source brew is from someone *else*.
  // Reusing your own settings is just iteration, not "adapted from".
  return buildUseSettingsUrl({
    bean: { name: beanName, roaster, origin },
    brew: { ...b, rpm_xbloom: null },
    fromBrewId: attributeFromOwnerId ? b.id : undefined,
  })
}

export default async function BeanDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ method?: string }>
}) {
  const { slug } = await params
  const { method: requestedMethod } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/sign-in')

  const { data: bean } = await supabase
    .from('beans')
    .select('id, name, roaster, origin, slug, purchased_country, purchased_city, purchased_at, roast_level, process')
    .eq('slug', slug)
    .maybeSingle()

  if (!bean) notFound()

  const { data: bookmarkRow } = await supabase
    .from('bean_bookmarks')
    .select('user_id')
    .eq('user_id', user.id)
    .eq('bean_id', bean.id)
    .maybeSingle()
  const isBookmarked = Boolean(bookmarkRow)

  // My brews
  const { data: myBrewsData } = await supabase
    .from('brews')
    .select(
      'id, brew_method, yield_g, grind_setting, drink_style, milk_kind, taste_balance, dose_g, water_ml, grind_xbloom, water_temp_c, time_seconds, rating, rating_is_default, notes, is_best, visibility, created_at'
    )
    .eq('bean_id', bean.id)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  type MyBrewRow = BrewRow & { visibility: string }
  const brews = (myBrewsData ?? []) as MyBrewRow[]
  // Beans brewed more than one way get a method switch (?method=); everything
  // below (best recipe, average, friends, brew list) follows the selected method.
  const methodList = methodCounts(brews)
  const multiMethod = methodList.length > 1
  const selected = selectMethod(brews, requestedMethod)
  const recipe = selected
    ? { ...pickRecipe(brewsForMethod(brews, selected))!, method: selected, methodBrews: brewsForMethod(brews, selected) }
    : null
  const methodBrews = recipe?.methodBrews ?? brews
  const hasUserRating = brewsHaveUserRating(methodBrews)
  const avg = avgRating(methodBrews)

  // Friend's brews for this bean (RLS gates the rest)
  const [{ data: outF }, { data: inF }] = await Promise.all([
    supabase.from('friendships').select('friend_id').eq('user_id', user.id).eq('status', 'accepted'),
    supabase.from('friendships').select('user_id').eq('friend_id', user.id).eq('status', 'accepted'),
  ])
  const friendIds = [
    ...(outF ?? []).map((r) => r.friend_id),
    ...(inF ?? []).map((r) => r.user_id),
  ]

  type FriendBrewRow = BrewRow & {
    user: { id: string; username: string | null; display_name: string | null } | null
  }
  let friendBrews: FriendBrewRow[] = []
  if (friendIds.length > 0) {
    const { data: fData } = await supabase
      .from('brews')
      .select(
        'id, brew_method, yield_g, grind_setting, drink_style, milk_kind, taste_balance, dose_g, water_ml, grind_xbloom, water_temp_c, time_seconds, rating, notes, is_best, created_at, user:users(id, username, display_name)'
      )
      .eq('bean_id', bean.id)
      .in('user_id', friendIds)
      .eq('visibility', 'friends')
      .order('created_at', { ascending: false })
    friendBrews = (fData ?? []) as unknown as FriendBrewRow[]
  }

  // Build per-friend recipe (one card per friend who brewed this bean)
  type FriendRecipe = {
    user: { id: string; username: string | null; display_name: string | null }
    brew: BrewRow
    label: 'Best' | 'Latest'
  }
  const friendRecipes: FriendRecipe[] = []
  const seen = new Set<string>()
  for (const fb of friendBrews) {
    if (!fb.user || seen.has(fb.user.id)) continue
    const ofUser = friendBrews.filter(
      (b) => b.user?.id === fb.user!.id && (!multiMethod || !selected || methodOf(b) === selected)
    )
    if (ofUser.length === 0) continue
    const r = pickBestMethodRecipe(ofUser)
    if (r) {
      friendRecipes.push({ user: fb.user, brew: r.brew as BrewRow, label: r.label })
      seen.add(fb.user.id)
    }
  }

  // Friends who have THIS bean on their Want-to-try list (RLS gates by share_want_to_try flag)
  type FriendBookmarker = { username: string | null; display_name: string | null }
  let friendBookmarkers: FriendBookmarker[] = []
  if (friendIds.length > 0) {
    const { data: fbms } = await supabase
      .from('bean_bookmarks')
      .select('user:users(username, display_name)')
      .eq('bean_id', bean.id)
      .in('user_id', friendIds)
    friendBookmarkers = ((fbms ?? []) as unknown as { user: FriendBookmarker | null }[])
      .map((r) => r.user)
      .filter((u): u is FriendBookmarker => Boolean(u))
  }

  const best = recipe?.brew

  return (
    <main className="max-w-md mx-auto min-h-screen bg-stone-50 border-x border-stone-200">
      <header className="px-6 pt-8 pb-4 flex items-center justify-between">
        <Link href="/" className="text-sm text-stone-600">← Back</Link>
        <div className="w-12" />
      </header>

      <div className="px-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-xs text-stone-500">
              {[bean.roaster, bean.origin, ...beanTags(bean)].filter(Boolean).join(' · ') || ' '}
            </div>
            <h1 className="text-2xl font-semibold text-stone-900 mt-1">{bean.name}</h1>
          </div>
          <div className="shrink-0">
            <BookmarkToggle beanId={bean.id} initialBookmarked={isBookmarked} />
          </div>
        </div>
        {(bean.purchased_country || bean.purchased_city || bean.purchased_at) && (
          <div className="text-xs text-stone-500 mt-1">
            Bought in{' '}
            {[bean.purchased_city, bean.purchased_country].filter(Boolean).join(', ')}
            {bean.purchased_at && <> · {bean.purchased_at}</>}
          </div>
        )}
        <div className="text-sm text-stone-500 mt-1">
          {brews.length} brew{brews.length === 1 ? '' : 's'}
          {hasUserRating && (
            <>
              {' · '}
              <span className="text-amber-500">{formatStars(avg)}</span> avg
            </>
          )}
        </div>
      </div>

      {multiMethod && selected && (
        <nav aria-label="Brew method" className="px-6 mt-4">
          <div
            className="grid gap-1.5"
            style={{ gridTemplateColumns: `repeat(${methodList.length}, minmax(0, 1fr))` }}
          >
            {methodList.map(({ method: m, count }) => (
              <Link
                key={m}
                href={`/beans/${bean.slug}?method=${encodeURIComponent(m)}`}
                aria-current={m === selected ? 'page' : undefined}
                replace
                scroll={false}
                className={`h-11 rounded-xl text-sm font-medium border flex items-center justify-center truncate px-2 ${
                  m === selected
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-white text-stone-700 border-stone-200 hover:border-stone-300'
                }`}
              >
                {m} · {count}
              </Link>
            ))}
          </div>
        </nav>
      )}

      {recipe && best && (
        <div className="px-6 mt-5">
          <div className="bg-gradient-to-br from-amber-50 to-amber-100 border border-amber-200 rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-900 text-xs font-semibold">
                <span>✨</span>
                {recipeTitle(recipe.label, recipe.method).toUpperCase()}
              </div>
              <div className="text-xs text-amber-800">
                {recipe.hasExplicitStar
                  ? 'Starred'
                  : recipe.label === 'Best'
                  ? 'Highest-rated'
                  : 'Most recent'}
                {' · '}
                {formatRelative(best.created_at)}
              </div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-3 text-center">
              {brewStats({ ...best, rpm_xbloom: null }).map((st) => (
                <Stat key={st.label} label={st.label} value={st.value} />
              ))}
            </div>
            {best.notes && (
              <div className="mt-3 text-xs text-amber-900/80 italic text-center">
                &ldquo;{best.notes}&rdquo;
              </div>
            )}
            <Link
              href={prefillUrl(best, bean.name, bean.roaster, bean.origin)}
              className="mt-4 block w-full bg-stone-900 text-white rounded-xl py-3 text-sm font-medium text-center"
            >
              Use these settings →
            </Link>
          </div>
        </div>
      )}

      {friendBookmarkers.length > 0 && (
        <div className="px-6 mt-4">
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
            ★ Want-to-try by{' '}
            {friendBookmarkers
              .map((u) => u.display_name ?? (u.username ? `@${u.username}` : 'a friend'))
              .join(', ')}
          </div>
        </div>
      )}

      {friendRecipes.length > 0 && (
        <section className="px-6 mt-5">
          <div className="text-[11px] uppercase tracking-wider text-stone-500 mb-2">
            Friends&apos; recipes
          </div>
          <div className="space-y-2">
            {friendRecipes.map((fr) => {
              const handle = fr.user.username ?? '?'
              const displayName = fr.user.display_name ?? handle
              return (
                <div
                  key={fr.user.id}
                  className="bg-white rounded-2xl p-3 border border-stone-200"
                >
                  <div className="text-xs text-stone-500">
                    <b className="text-stone-700">{displayName}</b>&apos;s {fr.label.toLowerCase()}
                    {methodOf(fr.brew) !== 'xBloom' && <> {methodOf(fr.brew)}</>} ·{' '}
                    {formatStars(fr.brew.rating)}
                  </div>
                  <div className="text-xs big-num mt-0.5 text-stone-700 flex gap-2 flex-wrap">
                    {recipeParts(fr.brew).map((part, k) => (
                      <span key={k} className="contents">
                        {k > 0 && <span className="text-stone-300">·</span>}
                        <span>{part.text}</span>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2 mt-2">
                    <Link
                      href={prefillUrl(fr.brew, bean.name, bean.roaster, bean.origin, fr.user.id)}
                      className="flex-1 bg-stone-900 text-white rounded-lg py-2 text-xs font-medium text-center"
                    >
                      Use these settings →
                    </Link>
                    <Link
                      href={`/brews/${fr.brew.id}`}
                      className="bg-stone-100 rounded-lg py-2 px-3 text-xs text-stone-700"
                    >
                      View
                    </Link>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      <section className="px-6 mt-6 pb-10">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-medium text-stone-800">
            {multiMethod && selected ? `${selected} brews` : 'All brews'}
          </h2>
          <Link
            href={
              `/log?bean=${encodeURIComponent(bean.name)}` +
              (bean.roaster ? `&roaster=${encodeURIComponent(bean.roaster)}` : '') +
              (bean.origin ? `&origin=${encodeURIComponent(bean.origin)}` : '') +
              (bean.purchased_country
                ? `&country=${encodeURIComponent(bean.purchased_country)}`
                : '') +
              (bean.purchased_city ? `&city=${encodeURIComponent(bean.purchased_city)}` : '') +
              (bean.purchased_at ? `&shop=${encodeURIComponent(bean.purchased_at)}` : '') +
              // Only when you picked a side; otherwise Log opens on the bean's last-used method.
              (multiMethod && requestedMethod === selected && selected ? `&method=${encodeURIComponent(selected)}` : '')
            }
            className="text-xs text-stone-900 font-medium"
          >
            + New brew
          </Link>
        </div>

        {brews.length === 0 && (
          <div className="rounded-2xl bg-white border border-stone-200 p-6 text-center text-sm text-stone-600">
            No brews yet for this bean.
          </div>
        )}

        <div className="space-y-3">
          {(multiMethod ? methodBrews : brews).map((b) => (
            <Link
              key={b.id}
              href={`/brews/${b.id}`}
              className="block bg-white rounded-2xl p-4 border border-stone-200 hover:border-stone-300 active:bg-stone-50"
            >
              <div className="flex items-start justify-between">
                <div className="text-xs text-stone-500 flex items-center gap-2">
                  {b.id === best?.id && <span className="text-amber-500">★</span>}
                  {b.visibility === 'self' && <span title="Private">🔒</span>}
                  {formatRelative(b.created_at)}
                  {methodOf(b) !== 'xBloom' && <span>· {methodOf(b)}</span>}
                </div>
                {!b.rating_is_default && (
                  <div className="text-sm text-amber-500">{formatStars(b.rating)}</div>
                )}
              </div>
              {methodOf(b) === 'xBloom' ? (
              <div className="flex gap-2 mt-2 text-sm text-stone-700 flex-wrap">
                <span>{b.dose_g}g</span>
                {b.water_ml != null && (
                  <>
                    <span className="text-stone-300">·</span>
                    <span>{b.water_ml}ml</span>
                  </>
                )}
                {b.grind_xbloom != null && (
                  <>
                    <span className="text-stone-300">·</span>
                    <span>grind {b.grind_xbloom}</span>
                  </>
                )}
                {b.water_temp_c != null && (
                  <>
                    <span className="text-stone-300">·</span>
                    <span>{b.water_temp_c}°C</span>
                  </>
                )}
                {b.time_seconds != null && (
                  <>
                    <span className="text-stone-300">·</span>
                    <span className="font-medium">{formatTime(b.time_seconds)}</span>
                  </>
                )}
              </div>
              ) : (
                <div className="flex gap-2 mt-2 text-sm text-stone-700 flex-wrap">
                  {[
                    ...recipeParts(b),
                    ...(b.taste_balance ? [{ text: TASTE_LABELS[b.taste_balance as Taste] }] : []),
                  ].map((part, k) => (
                    <span key={k} className="contents">
                      {k > 0 && <span className="text-stone-300">·</span>}
                      <span className={'strong' in part && part.strong ? 'font-medium' : undefined}>{part.text}</span>
                    </span>
                  ))}
                </div>
              )}
              {b.notes && (
                <div className="text-xs text-stone-600 mt-1 italic">&ldquo;{b.notes}&rdquo;</div>
              )}
            </Link>
          ))}
        </div>
      </section>
    </main>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] text-amber-800">{label}</div>
      <div className="font-semibold text-stone-900">{value}</div>
    </div>
  )
}
