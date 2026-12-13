'use client'

import { useActionState, useMemo, useState } from 'react'
import Link from 'next/link'
import { saveBrew, type BrewFormState } from '@/lib/actions/brews'
import { Chip } from '@/components/chip'
import type { PourStep } from '@/lib/pour-steps'
import {
  ROASTS,
  ROAST_LABELS,
  PROCESSES,
  PROCESS_LABELS,
  beanDetailsSummary,
  isPresetProcess,
  PROCESS_MAX,
  type BeanDetails,
} from '@/lib/bean-details'
import {
  MethodRow,
  SettingsCard,
  Field,
  EMPTY_METHOD_VALUES,
  type MethodValues,
} from '@/components/method-fields'
import {
  defaultMethod,
  prefillFor,
  shapeOf,
  hasPourRecipe,
  type BrewMethod,
  type RecentBrew,
  type MethodPrefill,
} from '@/lib/methods'

const initialState: BrewFormState = {}

export type LogBrewDefaults = {
  bean: string
  roaster: string
  origin: string
  purchased_country: string
  purchased_city: string
  purchased_at: string
  dose_g: string
  grind_xbloom: string
  rpm_xbloom: string
  water_ml: string
  water_temp_c: string
  time_str: string
  profile_id: string
  derived_from_brew_id: string
  brew_method: string
  yield_g: string
  grind_setting: string
  drink_style: string
  milk_kind: string
  /** JSON list of pour steps from a link ("" if none). */
  pour_steps: string
}

export type KnownBean = { name: string } & BeanDetails

export type ProfileOption = {
  id: string
  name: string
  method: string
  dose_g: number | null
  grind: number | null
  ratio: number | null
  rpm: number | null
  temp_c: number | null
  grind_setting?: string | null
  yield_g?: number | null
  time_s?: number | null
  pour_steps?: PourStep[] | null
  is_default: boolean
}

/** Today's xBloom starting values (from buildLogDefaults: URL → starred profile). */
function xbloomValues(d: LogBrewDefaults): MethodValues {
  return {
    ...EMPTY_METHOD_VALUES,
    dose_g: d.dose_g,
    grind_xbloom: d.grind_xbloom,
    rpm_xbloom: d.rpm_xbloom,
    water_ml: d.water_ml,
    water_temp_c: d.water_temp_c,
    time_str: d.time_str,
  }
}

function prefillValues(p: MethodPrefill): MethodValues {
  return {
    ...EMPTY_METHOD_VALUES,
    dose_g: p.dose_g,
    water_ml: p.water_ml,
    water_temp_c: p.water_temp_c,
    time_str: p.time_str,
    yield_g: p.yield_g,
    grind_setting: p.grind_setting,
    drink_style: p.drink_style,
    milk_kind: p.milk_kind,
    pour_steps: p.pour_steps.length ? JSON.stringify(p.pour_steps) : '',
  }
}

function prefillHint(method: BrewMethod, bean: string, p: MethodPrefill, profiles: ProfileOption[]) {
  if (p.source === 'bean') return `Prefilled from your last ${method} of ${bean}. Tweak any field before saving.`
  if (p.source === 'method') return `Prefilled from your last ${method} brew. Tweak any field before saving.`
  if (p.source === 'profile') {
    const name = profiles.find((x) => x.id === p.profile_id)?.name
    return `Prefilled from your profile: ${name}. Change profile or tweak fields below.`
  }
  return `First ${method} brew here. Fill in what you used.`
}

export default function LogBrewForm({
  defaults,
  hint,
  profiles,
  recentBrews,
  knownBeans = [],
  initialMethod,
  nowIso,
  saved,
}: {
  defaults: LogBrewDefaults
  hint: string
  profiles: ProfileOption[]
  recentBrews: RecentBrew[]
  knownBeans?: KnownBean[]
  initialMethod: BrewMethod
  nowIso: string
  saved: boolean
}) {
  const [state, formAction, pending] = useActionState(saveBrew, initialState)
  const [rating, setRating] = useState<number>(4)
  const [bean, setBean] = useState(defaults.bean)
  const [method, setMethod] = useState<BrewMethod>(initialMethod)
  const [methodTouched, setMethodTouched] = useState(false)
  const [fieldsTouched, setFieldsTouched] = useState(false)
  const [showForm, setShowForm] = useState(!saved)
  const [details, setDetails] = useState<Record<keyof BeanDetails, string>>({
    roast_level: '',
    process: '',
    purchased_country: defaults.purchased_country,
    purchased_city: defaults.purchased_city,
    purchased_at: defaults.purchased_at,
  })
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [otherProcess, setOtherProcess] = useState(false)
  const showOtherProcess = otherProcess || (!!details.process && !isPresetProcess(details.process))
  const setDetail = (k: keyof BeanDetails, v: string) => setDetails((d) => ({ ...d, [k]: v }))

  /** Known bean → fill its saved details; brand-new bean → open "Bean details". */
  function syncBeanDetails(name: string) {
    const key = name.trim().toLowerCase().replace(/\s+/g, ' ')
    if (!key) return
    const known = knownBeans.find((b) => b.name.trim().toLowerCase().replace(/\s+/g, ' ') === key)
    if (known) {
      setDetails({
        roast_level: known.roast_level ?? '',
        process: known.process ?? '',
        purchased_country: known.purchased_country ?? '',
        purchased_city: known.purchased_city ?? '',
        purchased_at: known.purchased_at ?? '',
      })
      setDetailsOpen(false)
    } else {
      setDetailsOpen(true)
    }
  }
  const fromLink = Boolean(defaults.bean || defaults.dose_g || defaults.grind_xbloom)

  const initialPrefill = useMemo(
    () => (shapeOf(initialMethod) === 'xbloom' ? null : prefillFor(initialMethod, defaults.bean, recentBrews, profiles)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )
  const [prefill, setPrefill] = useState<MethodPrefill | null>(initialPrefill)

  const [values, setValues] = useState<MethodValues>(() => {
    if (shapeOf(initialMethod) === 'xbloom') return xbloomValues(defaults)
    if (defaults.brew_method && defaults.dose_g) {
      // From a "Use these settings" link or "Log another shot"
      return {
        ...EMPTY_METHOD_VALUES,
        dose_g: defaults.dose_g,
        water_ml: defaults.water_ml,
        water_temp_c: defaults.water_temp_c,
        time_str: defaults.time_str,
        yield_g: defaults.yield_g,
        grind_setting: defaults.grind_setting,
        drink_style: defaults.drink_style,
        milk_kind: defaults.milk_kind,
        pour_steps: defaults.pour_steps,
      }
    }
    return prefillValues(initialPrefill!)
  })
  const [profileId, setProfileId] = useState(
    shapeOf(initialMethod) === 'xbloom' ? defaults.profile_id : initialPrefill?.profile_id ?? ''
  )

  const methodProfiles = profiles.filter((p) => p.method === method)

  function set(field: keyof MethodValues, value: string) {
    setFieldsTouched(true)
    setValues((v) => ({ ...v, [field]: value }))
  }

  function loadMethod(m: BrewMethod, beanName: string) {
    if (shapeOf(m) === 'xbloom') {
      setPrefill(null)
      setValues(xbloomValues(defaults))
      setProfileId(defaults.profile_id)
      return
    }
    const p = prefillFor(m, beanName, recentBrews, profiles)
    setPrefill(p)
    setValues(prefillValues(p))
    setProfileId(p.profile_id)
  }

  function chooseMethod(m: BrewMethod) {
    if (m === method) return
    setMethodTouched(true)
    const keepDose = fieldsTouched ? values.dose_g : null
    setMethod(m)
    loadMethod(m, bean)
    if (keepDose) setValues((v) => ({ ...v, dose_g: keepDose }))
  }

  function onBeanBlur() {
    syncBeanDetails(bean)
    if (fromLink) return
    if (!methodTouched) {
      const m = defaultMethod(recentBrews, bean, new Date(nowIso))
      if (m !== method) {
        setMethod(m)
        if (!fieldsTouched) loadMethod(m, bean)
        return
      }
    }
    if (!fieldsTouched && shapeOf(method) !== 'xbloom') loadMethod(method, bean)
  }

  function applyProfile(id: string) {
    setProfileId(id)
    if (!id) return
    const p = profiles.find((x) => x.id === id)
    if (!p) return
    const shape = shapeOf(method)
    setValues((v) => {
      const next = { ...v }
      if (p.dose_g != null) next.dose_g = String(p.dose_g)
      if (shape === 'xbloom') {
        if (p.grind != null) next.grind_xbloom = String(p.grind)
        if (p.rpm != null) next.rpm_xbloom = String(p.rpm)
      } else if (p.grind_setting) {
        next.grind_setting = p.grind_setting
      }
      if (shape !== 'espresso' && p.temp_c != null) next.water_temp_c = String(p.temp_c)
      if (hasPourRecipe(method) && p.pour_steps?.length) next.pour_steps = JSON.stringify(p.pour_steps)
      if (shape === 'espresso') {
        if (p.yield_g != null) next.yield_g = String(p.yield_g)
        else if (p.dose_g != null && p.ratio != null) next.yield_g = String(Math.round(p.dose_g * p.ratio))
        if (p.time_s != null) next.time_str = String(p.time_s)
      } else if (p.dose_g != null && p.ratio != null) {
        next.water_ml = String(Math.round(p.dose_g * p.ratio))
      }
      return next
    })
  }

  const shownHint =
    saved && !methodTouched
      ? 'Same bean, dose, grind and drink as your last shot. Change the grind or time, then rate it.'
      : shapeOf(method) === 'xbloom'
      ? hint
      : defaults.brew_method && defaults.dose_g && !methodTouched
      ? hint
      : prefill
      ? prefillHint(method, bean, prefill, profiles)
      : ''

  if (!showForm) {
    return (
      <div className="px-6 pb-16 space-y-4">
        <div className="bg-white rounded-2xl border border-stone-200 p-6 text-center space-y-4">
          <div className="text-lg font-semibold text-stone-900">✓ Saved</div>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="w-full bg-stone-900 text-white rounded-2xl py-4 text-base font-medium"
          >
            Log another shot
          </button>
          <Link href="/" className="block text-sm text-stone-600">
            Done
          </Link>
        </div>
      </div>
    )
  }

  return (
    <form action={formAction} className="px-6 pb-16 space-y-5">
      <MethodRow method={method} onChange={chooseMethod} />

      {shownHint && (
        <div className="rounded-xl px-3 py-2 text-xs bg-blue-50 text-blue-800 border border-blue-200 flex items-start gap-2">
          <span>✨</span>
          <span>{shownHint}</span>
        </div>
      )}

      {state.error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-800">
          {state.error}
        </div>
      )}

      {methodProfiles.length > 0 && (
        <Field label="Profile">
          <select
            value={profileId}
            onChange={(e) => applyProfile(e.target.value)}
            className="w-full bg-white rounded-xl py-3 px-4 border border-stone-300 text-sm"
          >
            <option value="">(no profile)</option>
            {methodProfiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} {p.is_default ? '★' : ''}
              </option>
            ))}
          </select>
        </Field>
      )}

      <input type="hidden" name="derived_from_brew_id" value={defaults.derived_from_brew_id} />

      <Field label="Bean" error={state.fieldErrors?.bean_name}>
        <input
          name="bean_name"
          required
          autoFocus={!defaults.bean}
          value={bean}
          onChange={(e) => setBean(e.target.value)}
          onBlur={onBeanBlur}
          placeholder="e.g., Torahebi Banana"
          className="w-full bg-white rounded-xl py-3 px-4 border border-stone-300 text-sm"
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Roaster">
          <input
            name="roaster"
            defaultValue={defaults.roaster}
            placeholder="Torahebi"
            className="w-full bg-white rounded-xl py-3 px-4 border border-stone-300 text-sm"
          />
        </Field>
        <Field label="Origin">
          <input
            name="origin"
            defaultValue={defaults.origin}
            placeholder="Ethiopia"
            className="w-full bg-white rounded-xl py-3 px-4 border border-stone-300 text-sm"
          />
        </Field>
      </div>

      <details
        open={detailsOpen}
        onToggle={(e) => setDetailsOpen((e.currentTarget as HTMLDetailsElement).open)}
        className="bg-white rounded-2xl border border-stone-200"
      >
        <summary className="px-4 py-3 text-xs text-stone-600 cursor-pointer list-none flex items-center justify-between gap-3">
          <span className="min-w-0 truncate">
            Bean details{' '}
            <span className="text-stone-400 normal-case">· {beanDetailsSummary(details)}</span>
          </span>
          <span className="text-stone-400">▾</span>
        </summary>
        <div className="px-4 pb-4 space-y-4">
          <Field label={<span>Roast <span className="text-stone-400 normal-case">optional</span></span>}>
            <input type="hidden" name="roast_level" value={details.roast_level} />
            <div className="flex flex-wrap gap-1.5">
              {ROASTS.map((r) => (
                <Chip
                  key={r}
                  label={ROAST_LABELS[r]}
                  active={details.roast_level === r}
                  onClick={() => setDetail('roast_level', details.roast_level === r ? '' : r)}
                />
              ))}
            </div>
          </Field>
          <Field label={<span>Process <span className="text-stone-400 normal-case">optional</span></span>}>
            <input type="hidden" name="process" value={details.process} />
            <div className="flex flex-wrap gap-1.5">
              {PROCESSES.map((pr) => (
                <Chip
                  key={pr}
                  label={PROCESS_LABELS[pr]}
                  active={details.process === pr}
                  onClick={() => {
                    setOtherProcess(false)
                    setDetail('process', details.process === pr ? '' : pr)
                  }}
                />
              ))}
              <Chip
                label="Other"
                active={showOtherProcess}
                onClick={() => {
                  if (showOtherProcess) {
                    setOtherProcess(false)
                    setDetail('process', '')
                  } else {
                    setOtherProcess(true)
                    if (isPresetProcess(details.process)) setDetail('process', '')
                  }
                }}
              />
            </div>
            {showOtherProcess && (
              <input
                aria-label="Other process"
                autoFocus={otherProcess}
                value={isPresetProcess(details.process) ? '' : details.process}
                maxLength={PROCESS_MAX}
                onChange={(e) => setDetail('process', e.target.value)}
                placeholder="e.g. Carbonic maceration"
                className="mt-2 w-full bg-white border-b border-stone-300 py-1 text-sm focus:outline-none"
              />
            )}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Country">
              <input
                name="purchased_country"
                value={details.purchased_country}
                onChange={(e) => setDetail('purchased_country', e.target.value)}
                placeholder="Japan"
                className="w-full bg-white border-b border-stone-300 py-1 text-sm focus:outline-none"
              />
            </Field>
            <Field label="City">
              <input
                name="purchased_city"
                value={details.purchased_city}
                onChange={(e) => setDetail('purchased_city', e.target.value)}
                placeholder="Tokyo"
                className="w-full bg-white border-b border-stone-300 py-1 text-sm focus:outline-none"
              />
            </Field>
            <div className="col-span-2">
              <Field label="Shop / Cafe">
                <input
                  name="purchased_at"
                  value={details.purchased_at}
                  onChange={(e) => setDetail('purchased_at', e.target.value)}
                  placeholder="Torahebi"
                  className="w-full bg-white border-b border-stone-300 py-1 text-sm focus:outline-none"
                />
              </Field>
            </div>
          </div>
        </div>
      </details>

      <SettingsCard
        method={method}
        v={values}
        set={set}
        errors={state.fieldErrors}
        last={prefill?.last ?? null}
      />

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

      <Field label={<span>Notes <span className="text-stone-400 normal-case">optional</span></span>}>
        <textarea
          name="notes"
          rows={2}
          placeholder="Taste, adjustments, observations…"
          className="w-full bg-white rounded-xl py-3 px-4 border border-stone-300 text-sm"
        />
      </Field>

      <label className="flex items-center gap-2 text-sm text-stone-700">
        <input type="checkbox" name="is_private" className="w-4 h-4" />
        <span>🔒 Private — only me can see this brew</span>
      </label>

      <button
        type="submit"
        disabled={pending}
        className="w-full bg-stone-900 text-white rounded-2xl py-4 text-base font-medium disabled:opacity-50"
      >
        {pending ? 'Saving…' : 'Save brew'}
      </button>
    </form>
  )
}
