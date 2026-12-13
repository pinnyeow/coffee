'use client'

import { useActionState, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { updateBrew, deleteBrew, type BrewFormState } from '@/lib/actions/brews'
import { MethodRow, SettingsCard, Field, type MethodValues } from '@/components/method-fields'
import { methodOf, type BrewMethod } from '@/lib/methods'

type Defaults = {
  dose_g: string
  water_ml: string
  grind_xbloom: string
  rpm_xbloom: string
  water_temp_c: string
  time_str: string
  rating: number
  notes: string
  is_best: boolean
  is_private: boolean
  brew_method: string
  yield_g: string
  grind_setting: string
  drink_style: string
  milk_kind: string
  taste_balance: string
  pour_steps: string
}

export default function EditBrewForm({
  id,
  defaults,
}: {
  id: string
  defaults: Defaults
}) {
  const router = useRouter()
  const [state, formAction, pending] = useActionState(
    async (prev: BrewFormState, fd: FormData) => updateBrew(id, prev, fd),
    {} as BrewFormState
  )
  const [rating, setRating] = useState<number>(defaults.rating)
  const [isBest, setIsBest] = useState<boolean>(defaults.is_best)
  const [isPrivate, setIsPrivate] = useState<boolean>(defaults.is_private)
  const [method, setMethod] = useState<BrewMethod>(methodOf({ brew_method: defaults.brew_method }))
  const [values, setValues] = useState<MethodValues>({
    dose_g: defaults.dose_g,
    water_ml: defaults.water_ml,
    grind_xbloom: defaults.grind_xbloom,
    rpm_xbloom: defaults.rpm_xbloom,
    water_temp_c: defaults.water_temp_c,
    time_str: defaults.time_str,
    yield_g: defaults.yield_g,
    grind_setting: defaults.grind_setting,
    drink_style: defaults.drink_style,
    milk_kind: defaults.milk_kind,
    taste_balance: defaults.taste_balance,
    pour_steps: defaults.pour_steps,
  })
  const [deletePending, startDelete] = useTransition()
  const set = (field: keyof MethodValues, value: string) => setValues((v) => ({ ...v, [field]: value }))

  return (
    <form action={formAction} className="px-6 pb-16 space-y-5">
      {state.error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-800">
          {state.error}
        </div>
      )}

      <MethodRow method={method} onChange={setMethod} />

      <SettingsCard method={method} v={values} set={set} errors={state.fieldErrors} />

      <Field label={<span>Rating <span className="text-red-500 normal-case">*</span></span>} error={state.fieldErrors?.rating}>
        <input type="hidden" name="rating" value={rating} />
        <div className="flex gap-1 text-3xl select-none">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setRating(n)}
              className={n <= rating ? 'text-amber-500' : 'text-stone-300'}
              aria-label={`${n} star${n > 1 ? 's' : ''}`}
            >
              ★
            </button>
          ))}
        </div>
      </Field>

      <Field label="Notes">
        <textarea
          name="notes"
          rows={2}
          defaultValue={defaults.notes}
          placeholder="Taste, adjustments, observations…"
          className="w-full bg-white rounded-xl py-3 px-4 border border-stone-300 text-sm"
        />
      </Field>

      <label className="flex items-center gap-2 text-sm text-stone-700">
        <input
          type="checkbox"
          name="is_best"
          checked={isBest}
          onChange={(e) => setIsBest(e.target.checked)}
          className="w-4 h-4"
        />
        <span>★ Mark as best brew for this bean</span>
      </label>

      <label className="flex items-center gap-2 text-sm text-stone-700">
        <input
          type="checkbox"
          name="is_private"
          checked={isPrivate}
          onChange={(e) => setIsPrivate(e.target.checked)}
          className="w-4 h-4"
        />
        <span>🔒 Private — only me can see this brew</span>
      </label>

      <button
        type="submit"
        disabled={pending}
        className="w-full bg-stone-900 text-white rounded-2xl py-4 text-base font-medium disabled:opacity-50"
      >
        {pending ? 'Saving…' : 'Save changes'}
      </button>

      <button
        type="button"
        disabled={deletePending}
        onClick={() => {
          if (confirm('Delete this brew?')) {
            startDelete(async () => {
              const res = await deleteBrew(id)
              if (res.error) {
                alert(res.error)
              } else if (res.redirectTo) {
                router.push(res.redirectTo)
              }
            })
          }
        }}
        className="w-full bg-white border border-red-200 text-red-700 rounded-2xl py-3 text-sm font-medium disabled:opacity-50"
      >
        {deletePending ? 'Deleting…' : 'Delete brew'}
      </button>
    </form>
  )
}
