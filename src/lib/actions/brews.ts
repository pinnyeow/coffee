'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { UpdateBrewSchema, BrewInputSchema } from '@/lib/validation/brew'
import { bestScope, parseTimeForMethod, shapeOf } from '@/lib/methods'
import { createClient } from '@/lib/supabase/server'
import { slugify } from '@/lib/slug'


export async function updateBrew(
  id: string,
  _prev: BrewFormState,
  formData: FormData
): Promise<BrewFormState> {
  const raw = Object.fromEntries(formData.entries())
  const parsed = UpdateBrewSchema.safeParse(raw)
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      fieldErrors[issue.path[0] as string] = issue.message
    }
    return { error: 'Please check the fields below.', fieldErrors }
  }

  const input = parsed.data
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not signed in.' }

  // Fetch brew to verify ownership + get bean_id for revalidation
  const { data: existing } = await supabase
    .from('brews')
    .select('id, user_id, bean_id, brew_method, rating, rating_is_default, bean:beans(slug)')
    .eq('id', id)
    .maybeSingle()

  if (!existing || existing.user_id !== user.id) {
    return { error: 'Brew not found.' }
  }

  // Clear other bests for this user + bean + method (never across methods)
  const scope = bestScope({
    userId: user.id,
    beanId: existing.bean_id,
    newMethod: input.brew_method,
    existingMethod: existing.brew_method,
  })
  const timeSeconds = parseTimeForMethod(scope.brew_method, input.time_str)
  if (input.is_best) {
    await supabase
      .from('brews')
      .update({ is_best: false })
      .eq('user_id', scope.user_id)
      .eq('bean_id', scope.bean_id)
      .eq('brew_method', scope.brew_method)
      .neq('id', id)
  }

  const { error: updateError } = await supabase
    .from('brews')
    .update({
      brew_method: scope.brew_method,
      dose_g: input.dose_g,
      water_ml: input.water_ml ?? null,
      grind_xbloom: input.grind_xbloom ?? null,
      rpm_xbloom: input.rpm_xbloom ?? null,
      water_temp_c: input.water_temp_c ?? null,
      time_seconds: timeSeconds,
      yield_g: input.yield_g ?? null,
      grind_setting: input.grind_setting ?? null,
      drink_style: input.drink_style ?? null,
      milk_kind: input.milk_kind ?? null,
      taste_balance: input.taste_balance ?? null,
      ...(input.pour_steps !== undefined ? { pour_steps: input.pour_steps } : {}),
      rating: input.rating,
      // Once the user changes a placeholder rating, it's theirs and should show.
      rating_is_default: existing.rating_is_default && input.rating === existing.rating,
      notes: input.notes,
      is_best: input.is_best,
      visibility: input.is_private ? 'self' : 'friends',
    })
    .eq('id', id)
    .eq('user_id', user.id)

  if (updateError) {
    return { error: `Could not update brew: ${updateError.message}` }
  }

  revalidatePath('/')
  const beanSlug = (existing.bean as unknown as { slug: string } | null)?.slug
  if (beanSlug) revalidatePath(`/beans/${beanSlug}`)
  redirect(beanSlug ? `/beans/${beanSlug}` : '/')
}

export async function deleteBrew(id: string): Promise<{ error?: string; redirectTo?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not signed in.' }

  const { data: existing } = await supabase
    .from('brews')
    .select('id, user_id, bean:beans(slug)')
    .eq('id', id)
    .maybeSingle()

  if (!existing || existing.user_id !== user.id) {
    return { error: 'Brew not found.' }
  }

  const { error } = await supabase.from('brews').delete().eq('id', id).eq('user_id', user.id)
  if (error) return { error: error.message }

  revalidatePath('/')
  const beanSlug = (existing.bean as unknown as { slug: string } | null)?.slug
  if (beanSlug) revalidatePath(`/beans/${beanSlug}`)
  return { redirectTo: beanSlug ? `/beans/${beanSlug}` : '/' }
}


export type BrewFormState = {
  error?: string
  fieldErrors?: Record<string, string>
}

export async function saveBrew(
  _prev: BrewFormState,
  formData: FormData
): Promise<BrewFormState> {
  const raw = Object.fromEntries(formData.entries())
  const parsed = BrewInputSchema.safeParse(raw)
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      fieldErrors[issue.path[0] as string] = issue.message
    }
    return { error: 'Please check the fields below.', fieldErrors }
  }

  const input = parsed.data
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not signed in.' }

  // Find or create bean
  const slug = slugify(input.bean_name)
  if (!slug) return { error: 'Bean name is invalid.' }

  const { data: existingBean } = await supabase
    .from('beans')
    .select('id, roaster, origin, purchased_country, purchased_city, purchased_at, roast_level, process')
    .eq('slug', slug)
    .maybeSingle()

  let beanId = existingBean?.id
  if (!beanId) {
    const { data: newBean, error: beanError } = await supabase
      .from('beans')
      .insert({
        slug,
        name: input.bean_name.trim(),
        roaster: input.roaster,
        origin: input.origin,
        purchased_country: input.purchased_country,
        purchased_city: input.purchased_city,
        purchased_at: input.purchased_at,
        roast_level: input.roast_level ?? null,
        process: input.process ?? null,
        created_by: user.id,
      })
      .select('id')
      .single()
    if (beanError || !newBean) {
      return { error: `Could not create bean: ${beanError?.message ?? 'unknown'}` }
    }
    beanId = newBean.id
  } else {
    // Update bean with any newly-provided fields (don't overwrite existing with empty)
    const updates: Record<string, string | null> = {}
    if (input.roaster && !existingBean!.roaster) updates.roaster = input.roaster
    if (input.origin && !existingBean!.origin) updates.origin = input.origin
    if (input.purchased_country && !existingBean!.purchased_country)
      updates.purchased_country = input.purchased_country
    if (input.purchased_city && !existingBean!.purchased_city)
      updates.purchased_city = input.purchased_city
    if (input.purchased_at && !existingBean!.purchased_at)
      updates.purchased_at = input.purchased_at
    if (input.roast_level && !existingBean!.roast_level) updates.roast_level = input.roast_level
    if (input.process && !existingBean!.process) updates.process = input.process
    if (Object.keys(updates).length > 0) {
      await supabase.from('beans').update(updates).eq('id', beanId)
    }
  }

  const timeSeconds = parseTimeForMethod(input.brew_method, input.time_str)

  const { error: brewError } = await supabase.from('brews').insert({
    user_id: user.id,
    bean_id: beanId,
    brew_method: input.brew_method,
    dose_g: input.dose_g,
    water_ml: input.water_ml ?? null,
    grind_xbloom: input.grind_xbloom ?? null,
    rpm_xbloom: input.rpm_xbloom ?? null,
    water_temp_c: input.water_temp_c ?? null,
    time_seconds: timeSeconds,
    yield_g: input.yield_g ?? null,
    grind_setting: input.grind_setting ?? null,
    drink_style: input.drink_style ?? null,
    milk_kind: input.milk_kind ?? null,
    taste_balance: input.taste_balance ?? null,
    ...(input.pour_steps !== undefined ? { pour_steps: input.pour_steps } : {}),
    rating: input.rating,
    notes: input.notes,
    derived_from_brew_id: input.derived_from_brew_id ?? null,
    visibility: input.is_private ? 'self' : 'friends',
  })

  if (brewError) {
    return { error: `Could not save brew: ${brewError.message}` }
  }

  revalidatePath('/')
  if (shapeOf(input.brew_method) === 'espresso') {
    // Dialing in: offer "Log another shot" with the same bean, dose, grind and drink.
    const next = new URLSearchParams({ saved: '1', method: input.brew_method, bean: input.bean_name.trim(), dose: String(input.dose_g) })
    if (input.yield_g != null) next.set('yield', String(input.yield_g))
    if (input.grind_setting) next.set('grind_text', input.grind_setting)
    if (timeSeconds != null) next.set('time', String(timeSeconds))
    if (input.drink_style) next.set('drink', input.drink_style)
    if (input.milk_kind) next.set('milk', input.milk_kind)
    redirect(`/log?${next.toString()}`)
  }
  redirect('/')
}
