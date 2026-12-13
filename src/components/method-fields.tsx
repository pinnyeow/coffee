'use client'

import { useState } from 'react'
import { Chip } from '@/components/chip'
import {
  PATTERNS,
  PATTERN_LABELS,
  AGITATIONS,
  AGITATION_LABELS,
  MAX_STEPS,
  nextStep,
  stepName,
  stepSummary,
  totalWater,
  type PourStep,
} from '@/lib/pour-steps'
import {
  PRIMARY_METHODS,
  MORE_METHODS,
  DRINKS,
  MILK_KINDS,
  MILK_LABELS,
  TASTES,
  TASTE_LABELS,
  hasPourRecipe,
  shapeOf,
  formatRatio,
  formatMinSec,
  isMilkDrink,
  type BrewMethod,
  type RecentBrew,
} from '@/lib/methods'

export type MethodValues = {
  dose_g: string
  water_ml: string
  grind_xbloom: string
  rpm_xbloom: string
  water_temp_c: string
  time_str: string
  yield_g: string
  grind_setting: string
  drink_style: string
  milk_kind: string
  taste_balance: string
  /** JSON list of pour steps (V60, Chemex), or "". */
  pour_steps: string
}

export const EMPTY_METHOD_VALUES: MethodValues = {
  dose_g: '', water_ml: '', grind_xbloom: '', rpm_xbloom: '', water_temp_c: '', time_str: '',
  yield_g: '', grind_setting: '', drink_style: '', milk_kind: '', taste_balance: '', pour_steps: '',
}

const bigInput =
  'w-24 text-2xl font-semibold bg-transparent border-b border-stone-300 focus:outline-none'
const textInput =
  'w-full text-lg font-semibold bg-transparent border-b border-stone-300 focus:outline-none'

/** xBloom · V60 · Espresso · More▾ — a 4-slot segmented row. */
export function MethodRow({
  method,
  onChange,
}: {
  method: BrewMethod
  onChange: (m: BrewMethod) => void
}) {
  const inMore = MORE_METHODS.includes(method)
  const slot = (active: boolean) =>
    `h-11 rounded-xl text-sm font-medium border ${
      active
        ? 'bg-stone-900 text-white border-stone-900'
        : 'bg-white text-stone-700 border-stone-200 hover:border-stone-300'
    }`
  return (
    <div role="radiogroup" aria-label="Brew method" className="grid grid-cols-4 gap-1.5">
      {PRIMARY_METHODS.map((m) => (
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={method === m}
          onClick={() => onChange(m)}
          className={slot(method === m)}
        >
          {m}
        </button>
      ))}
      <label className="relative">
        <span className="sr-only">More methods</span>
        <select
          aria-label="More methods"
          value={inMore ? method : ''}
          onChange={(e) => e.target.value && onChange(e.target.value as BrewMethod)}
          className={`${slot(inMore)} w-full appearance-none px-2 pr-5 text-center truncate`}
        >
          <option value="" disabled>
            More
          </option>
          {MORE_METHODS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <span
          aria-hidden
          className={`pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs ${
            inMore ? 'text-white' : 'text-stone-400'
          }`}
        >
          ▾
        </span>
      </label>
    </div>
  )
}

/** Muted "Last: …" line so you can see what you're correcting from. */
export function lastHint(method: BrewMethod, last: RecentBrew | null): string | null {
  if (!last) return null
  const parts: string[] = []
  if (last.grind_setting) parts.push(last.grind_setting)
  if (shapeOf(method) === 'espresso' && last.yield_g != null) parts.push(`${last.dose_g}→${last.yield_g}`)
  if (last.time_seconds != null)
    parts.push(shapeOf(method) === 'espresso' ? `${last.time_seconds}s` : formatMinSec(last.time_seconds))
  if (hasPourRecipe(method) && last.pour_steps?.length)
    parts.push(last.pour_steps.length === 1 ? '1 pour' : `${last.pour_steps.length} pours`)
  if (last.taste_balance && last.taste_balance in TASTE_LABELS)
    parts.push(TASTE_LABELS[last.taste_balance as keyof typeof TASTE_LABELS])
  parts.push('★'.repeat(last.rating))
  return `Last: ${parts.join(' · ')}`
}

/**
 * The settings card. Its fields change with the method; xBloom renders
 * exactly today's fields, labels and placeholders.
 */
export function SettingsCard({
  method,
  v,
  set,
  errors,
  last,
}: {
  method: BrewMethod
  v: MethodValues
  set: (field: keyof MethodValues, value: string) => void
  errors?: Record<string, string>
  last?: RecentBrew | null
}) {
  const shape = shapeOf(method)
  const ratio = formatRatio(
    method,
    Number(v.dose_g),
    Number(shape === 'espresso' ? v.yield_g : v.water_ml)
  )
  const hint = shape === 'xbloom' ? null : lastHint(method, last ?? null)
  const num = (field: keyof MethodValues, label: string, opts: { step?: string; placeholder?: string; mode?: 'decimal' | 'numeric' }) => (
    <Field label={label} error={errors?.[field]}>
      <input
        name={field}
        type="number"
        step={opts.step}
        value={v[field]}
        onChange={(e) => set(field, e.target.value)}
        placeholder={opts.placeholder}
        inputMode={opts.mode ?? 'decimal'}
        className={bigInput}
      />
    </Field>
  )

  return (
    <div className="bg-white rounded-2xl p-4 border border-stone-200">
      <div className="text-xs text-stone-500 mb-3">{method} settings</div>
      {hint && <div className="text-xs text-stone-400 mb-3">{hint}</div>}
      <input type="hidden" name="brew_method" value={method} />

      {shape === 'xbloom' && (
        <div className="grid grid-cols-2 gap-4">
          {num('dose_g', 'Dose (g)', { step: '0.1' })}
          {num('grind_xbloom', 'Grind', { step: '0.5', placeholder: '55' })}
          {num('water_ml', 'Water (ml)', { placeholder: '225', mode: 'numeric' })}
          {num('water_temp_c', 'Temp (°C)', { step: '0.5', placeholder: '92' })}
          {num('rpm_xbloom', 'RPM', { placeholder: '80', mode: 'numeric' })}
          <Field label="Time">
            <input
              name="time_str"
              value={v.time_str}
              onChange={(e) => set('time_str', e.target.value)}
              placeholder="3:14"
              className={bigInput}
            />
          </Field>
          <Ratio value={ratio} />
        </div>
      )}

      {shape === 'filter' && (
        <div className="grid grid-cols-2 gap-4">
          {num('dose_g', 'Dose (g)', { step: '0.1' })}
          {num('water_ml', 'Water (g)', { placeholder: '250', mode: 'numeric' })}
          <div className="col-span-2">
            <GrindText v={v} set={set} errors={errors} placeholder="e.g. Comandante 22" />
          </div>
          {num('water_temp_c', 'Temp (°C)', { step: '0.5', placeholder: '93' })}
          <Field label="Time">
            <input
              name="time_str"
              value={v.time_str}
              onChange={(e) => set('time_str', e.target.value)}
              onBlur={(e) => {
                const m = e.target.value.trim().match(/^(\d{1,2})(\d{2})$/)
                if (m) set('time_str', `${Number(m[1])}:${m[2]}`)
              }}
              placeholder="3:10"
              inputMode="numeric"
              className={bigInput}
            />
          </Field>
          <Ratio value={ratio} />
          {hasPourRecipe(method) && (
            <div className="col-span-2">
              <PourSteps
                value={v.pour_steps}
                onChange={(json) => set('pour_steps', json)}
                water={Number(v.water_ml) || null}
                error={errors?.pour_steps}
              />
            </div>
          )}
          <div className="col-span-2">
            <Tasted v={v} set={set} />
          </div>
        </div>
      )}

      {shape === 'espresso' && (
        <div className="grid grid-cols-2 gap-4">
          {num('dose_g', 'Dose (g)', { step: '0.1', placeholder: '18' })}
          {num('yield_g', 'Yield (g)', { step: '0.1', placeholder: '36' })}
          <div className="col-span-2">
            <GrindText v={v} set={set} errors={errors} placeholder="e.g. Niche 14" />
          </div>
          <Field label="Time (s)">
            <input
              name="time_str"
              value={v.time_str}
              onChange={(e) => set('time_str', e.target.value.replace(/[^\d]/g, ''))}
              placeholder="28"
              inputMode="numeric"
              className={bigInput}
            />
          </Field>
          <Ratio value={ratio} />
          <div className="col-span-2">
            <Field label="Drink">
              <select
                name="drink_style"
                value={v.drink_style}
                onChange={(e) => set('drink_style', e.target.value)}
                className="w-full bg-white rounded-xl py-2.5 px-3 border border-stone-300 text-sm"
              >
                <option value="">Espresso (straight)</option>
                {DRINKS.filter((d) => d !== 'Espresso').map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {isMilkDrink(v.drink_style) && (
            <div className="col-span-2">
              <Field label={<span>Milk <span className="text-stone-400 normal-case">optional</span></span>}>
                <input type="hidden" name="milk_kind" value={v.milk_kind} />
                <div className="flex flex-wrap gap-1.5">
                  {MILK_KINDS.map((k) => (
                    <Chip
                      key={k}
                      label={MILK_LABELS[k]}
                      active={v.milk_kind === k}
                      onClick={() => set('milk_kind', v.milk_kind === k ? '' : k)}
                    />
                  ))}
                </div>
              </Field>
            </div>
          )}
          <div className="col-span-2">
            <Tasted v={v} set={set} />
          </div>
        </div>
      )}
    </div>
  )
}

function readSteps(json: string): PourStep[] {
  if (!json) return []
  try {
    const v = JSON.parse(json)
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

/**
 * Pour steps editor (V60, Chemex): one row per pour, tap a row to edit it.
 * The list travels to the server as JSON in a hidden "pour_steps" field.
 */
export function PourSteps({
  value,
  onChange,
  water,
  error,
  name = 'pour_steps',
}: {
  value: string
  onChange: (json: string) => void
  /** The brew's total water, for the "adds up" check. */
  water: number | null
  error?: string
  name?: string
}) {
  const steps = readSteps(value)
  const [open, setOpen] = useState<number | null>(null)
  const write = (next: PourStep[]) => onChange(next.length ? JSON.stringify(next) : '')
  const update = (i: number, patch: Partial<PourStep>) => write(steps.map((s, j) => (j === i ? { ...s, ...patch } : s)))
  const num = (s: string) => (s.trim() === '' ? null : Number(s))
  const total = totalWater(steps)

  return (
    <Field label={<span>Pours <span className="text-stone-400 normal-case">optional</span></span>} error={error}>
      <input type="hidden" name={name} value={value} />
      <ol className="space-y-1.5">
        {steps.map((s, i) => (
          <li key={i} className="rounded-xl border border-stone-200">
            <button
              type="button"
              aria-expanded={open === i}
              onClick={() => setOpen(open === i ? null : i)}
              className="w-full flex items-baseline justify-between gap-3 px-3 py-2 text-left"
            >
              <span className="text-xs font-medium text-stone-500 w-14 shrink-0">{stepName(i)}</span>
              <span className="flex-1 min-w-0 text-sm text-stone-800 truncate">
                {s.water_g ? stepSummary(s) : 'Tap to set water'}
              </span>
              <span aria-hidden className="text-stone-400 text-xs">{open === i ? '▴' : '▾'}</span>
            </button>
            {open === i && (
              <div className="px-3 pb-3 space-y-3 border-t border-stone-100 pt-3">
                <div className="grid grid-cols-3 gap-3">
                  <StepNumber label="Water" unit="g" value={s.water_g || ''} placeholder="60" onChange={(x) => update(i, { water_g: num(x) ?? 0 })} />
                  <StepNumber label="Temp" unit="°" value={s.temp_c ?? ''} placeholder="brew" onChange={(x) => update(i, { temp_c: num(x) })} />
                  <StepNumber label="Time" unit="s" value={s.time_s ?? ''} placeholder="30" onChange={(x) => update(i, { time_s: num(x) })} />
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${stepName(i)} pattern`}>
                  {PATTERNS.map((p) => (
                    <Chip key={p} label={PATTERN_LABELS[p]} active={s.pattern === p} onClick={() => update(i, { pattern: s.pattern === p ? null : p })} />
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${stepName(i)} agitation`}>
                  {AGITATIONS.map((a) => (
                    <Chip key={a} label={AGITATION_LABELS[a]} active={s.agitation === a} onClick={() => update(i, { agitation: s.agitation === a ? null : a })} />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    write(steps.filter((_, j) => j !== i))
                    setOpen(null)
                  }}
                  className="text-xs text-stone-500 underline"
                >
                  Remove {stepName(i).toLowerCase()}
                </button>
              </div>
            )}
          </li>
        ))}
      </ol>
      <div className="mt-2 flex items-center justify-between text-xs">
        <button
          type="button"
          disabled={steps.length >= MAX_STEPS}
          onClick={() => {
            write([...steps, nextStep(steps)])
            setOpen(steps.length)
          }}
          className="font-medium text-stone-900 disabled:text-stone-300"
        >
          ＋ {steps.length === 0 ? 'Add bloom' : 'Add pour'}
        </button>
        {steps.length > 0 && (
          <span className={water != null && total !== water ? 'text-amber-700' : 'text-stone-500'}>
            {total} g total
            {water != null && (total === water ? ' ✓' : ` · water is ${water} g`)}
          </span>
        )}
      </div>
    </Field>
  )
}

function StepNumber({
  label,
  unit,
  value,
  placeholder,
  onChange,
}: {
  label: string
  unit: string
  value: number | string
  placeholder: string
  onChange: (v: string) => void
}) {
  return (
    <label className="block">
      <span className="text-[11px] uppercase tracking-wider text-stone-500">{label}</span>
      <span className="flex items-baseline gap-1">
        <input
          type="number"
          aria-label={label}
          value={value}
          placeholder={placeholder}
          inputMode="numeric"
          onChange={(e) => onChange(e.target.value)}
          className="w-full text-lg font-semibold bg-transparent border-b border-stone-300 focus:outline-none"
        />
        <span className="text-stone-400 text-sm">{unit}</span>
      </span>
    </label>
  )
}

function GrindText({
  v,
  set,
  errors,
  placeholder,
}: {
  v: MethodValues
  set: (field: keyof MethodValues, value: string) => void
  errors?: Record<string, string>
  placeholder: string
}) {
  return (
    <Field label="Grind" error={errors?.grind_setting}>
      <input
        name="grind_setting"
        value={v.grind_setting}
        maxLength={40}
        onChange={(e) => set('grind_setting', e.target.value)}
        placeholder={placeholder}
        className={textInput}
      />
    </Field>
  )
}

function Tasted({
  v,
  set,
}: {
  v: MethodValues
  set: (field: keyof MethodValues, value: string) => void
}) {
  return (
    <Field label={<span>Tasted <span className="text-stone-400 normal-case">optional</span></span>}>
      <input type="hidden" name="taste_balance" value={v.taste_balance} />
      <div className="flex flex-wrap gap-1.5">
        {TASTES.map((t) => (
          <Chip
            key={t}
            label={TASTE_LABELS[t]}
            active={v.taste_balance === t}
            onClick={() => set('taste_balance', v.taste_balance === t ? '' : t)}
          />
        ))}
      </div>
    </Field>
  )
}

function Ratio({ value }: { value: string | null }) {
  if (!value) return null
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wider text-stone-500 mb-1">Ratio</div>
      <div className="text-2xl font-semibold text-stone-700">{value}</div>
    </div>
  )
}

export function Field({
  label,
  error,
  children,
}: {
  label: React.ReactNode
  error?: string
  children: React.ReactNode
}) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wider text-stone-500 mb-1">{label}</div>
      {children}
      {error && <div className="text-xs text-red-600 mt-1">{error}</div>}
    </div>
  )
}
