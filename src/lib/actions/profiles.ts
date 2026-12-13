'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { hasPourRecipe, type BrewMethod } from '@/lib/methods'
import { parseStepsInput } from '@/lib/pour-steps'

const methodEnum = z.enum([
  'xBloom',
  'V60',
  'Chemex',
  'AeroPress',
  'Espresso',
  'French press',
  'Cold brew',
])

const optionalNum = z
  .union([z.string(), z.number()])
  .transform((v) => (v === '' || v == null ? null : Number(v)))
  .pipe(z.number().nullable())

const ProfileSchema = z.object({
  name: z.string().min(1, 'Name required').max(80),
  method: methodEnum,
  dose_g: optionalNum.refine((v) => v === null || v > 0, 'Dose must be positive'),
  grind: optionalNum,
  ratio: optionalNum,
  rpm: optionalNum,
  temp_c: optionalNum,
  time_s: optionalNum,
  yield_g: optionalNum,
  // Non-xBloom grinders, e.g. 'Niche 14'. xBloom keeps the numeric dial in `grind`.
  grind_setting: z.string().max(40).optional().transform((v) => v?.trim() || null),
  // Pour recipe steps (V60, Chemex) as JSON; other methods never keep them.
  pour_steps: z.string().optional().transform((v, ctx) => {
    const r = parseStepsInput(v)
    if (!r.ok) {
      ctx.addIssue({ code: 'custom', message: r.error })
      return z.NEVER
    }
    return r.steps
  }),
}).transform((p) => (hasPourRecipe(p.method as BrewMethod) ? p : { ...p, pour_steps: null }))

export type ProfileFormState = {
  error?: string
  fieldErrors?: Record<string, string>
}

function parseProfileForm(formData: FormData) {
  const raw = Object.fromEntries(formData.entries())
  return ProfileSchema.safeParse(raw)
}

export async function createProfile(
  _prev: ProfileFormState,
  formData: FormData
): Promise<ProfileFormState> {
  const parsed = parseProfileForm(formData)
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      fieldErrors[issue.path[0] as string] = issue.message
    }
    return { error: 'Check fields below.', fieldErrors }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not signed in.' }

  const { error } = await supabase.from('profiles').insert({
    user_id: user.id,
    ...parsed.data,
  })

  if (error) return { error: `Could not create profile: ${error.message}` }

  revalidatePath('/settings')
  redirect('/settings')
}

export async function updateProfile(
  id: string,
  _prev: ProfileFormState,
  formData: FormData
): Promise<ProfileFormState> {
  const parsed = parseProfileForm(formData)
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      fieldErrors[issue.path[0] as string] = issue.message
    }
    return { error: 'Check fields below.', fieldErrors }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not signed in.' }

  const { error } = await supabase
    .from('profiles')
    .update(parsed.data)
    .eq('id', id)
    .eq('user_id', user.id)

  if (error) return { error: `Could not update profile: ${error.message}` }

  revalidatePath('/settings')
  redirect('/settings')
}

export async function deleteProfile(id: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  await supabase.from('profiles').delete().eq('id', id).eq('user_id', user.id)
  revalidatePath('/settings')
}

export async function setDefaultProfile(id: string, method: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  // Clear existing default for this method, then set the new one
  await supabase
    .from('profiles')
    .update({ is_default: false })
    .eq('user_id', user.id)
    .eq('method', method)

  await supabase
    .from('profiles')
    .update({ is_default: true })
    .eq('id', id)
    .eq('user_id', user.id)

  revalidatePath('/settings')
  revalidatePath('/log')
}
