import { describe, it, expect } from 'vitest'
import { hasPourRecipe, prefillFor, type RecentBrew } from '../methods'
import { BrewInputSchema, UpdateBrewSchema } from '../validation/brew'
import { formatBrewAsText } from '../share'
import { buildUseSettingsUrl } from '../use-settings-url'
import { buildLogDefaults } from '../log-defaults'
import type { PourStep } from '../pour-steps'

const steps: PourStep[] = [
  { water_g: 40, temp_c: 93, pattern: 'spiral', time_s: 30, agitation: 'swirl' },
  { water_g: 60, temp_c: 92, pattern: 'spiral', time_s: 30, agitation: null },
]
const json = JSON.stringify(steps)

describe('which brewers get a pour recipe', () => {
  it('only hand-poured: V60 and Chemex', () => {
    expect(hasPourRecipe('V60')).toBe(true)
    expect(hasPourRecipe('Chemex')).toBe(true)
    for (const m of ['xBloom', 'AeroPress', 'French press', 'Cold brew', 'Espresso'] as const) expect(hasPourRecipe(m)).toBe(false)
  })
})

describe('saving', () => {
  const base = { bean_name: 'Guji', dose_g: '16', rating: '4' }
  it('V60 keeps the steps', () => {
    expect(BrewInputSchema.safeParse({ ...base, brew_method: 'V60', pour_steps: json }).data).toMatchObject({ pour_steps: steps })
  })
  it('no steps is fine', () => {
    const r = BrewInputSchema.safeParse({ ...base, brew_method: 'Chemex', pour_steps: '' })
    expect(r.success).toBe(true)
    expect(r.data!.pour_steps).toBeNull()
  })
  it('a bad step fails with a message naming the step', () => {
    const r = BrewInputSchema.safeParse({ ...base, brew_method: 'V60', pour_steps: JSON.stringify([{ water_g: 40 }, { water_g: 0 }]) })
    expect(r.success).toBe(false)
    expect(r.error!.issues[0].path[0]).toBe('pour_steps')
    expect(r.error!.issues[0].message).toBe('Pour 2: needs water (1–500 g)')
  })
  it('xBloom, AeroPress and espresso drop steps', () => {
    for (const m of ['xBloom', 'AeroPress'] as const) {
      expect(BrewInputSchema.safeParse({ ...base, brew_method: m, pour_steps: json }).data!.pour_steps).toBeNull()
    }
    expect(BrewInputSchema.safeParse({ ...base, brew_method: 'Espresso', yield_g: '36', pour_steps: json }).data!.pour_steps).toBeNull()
  })
  it('edit keeps steps for V60; an old edit form (no method) leaves them untouched', () => {
    expect(UpdateBrewSchema.safeParse({ dose_g: '16', rating: '4', brew_method: 'V60', pour_steps: json }).data).toMatchObject({ pour_steps: steps })
    expect(UpdateBrewSchema.safeParse({ dose_g: '16', rating: '4' }).data!.pour_steps).toBeUndefined()
  })
})

const recent = (o: Partial<RecentBrew>): RecentBrew => ({
  bean_name: 'Guji', brew_method: 'V60', created_at: '2026-12-10T08:00:00Z', dose_g: 16, water_ml: 224,
  grind_xbloom: null, rpm_xbloom: null, water_temp_c: 93, time_seconds: 150, yield_g: null, grind_setting: 'C40 22',
  drink_style: null, milk_kind: null, taste_balance: null, rating: 4, pour_steps: steps, ...o,
})

describe('prefill', () => {
  it('from your last brew of this bean', () => {
    expect(prefillFor('V60', 'Guji', [recent({})], []).pour_steps).toEqual(steps)
  })
  it('from your starred V60 profile', () => {
    const profiles = [{ id: 'p', name: 'Beta Test #1', method: 'V60', dose_g: 16, grind: null, ratio: 14, rpm: null, temp_c: 93, is_default: true, pour_steps: steps }]
    expect(prefillFor('V60', 'New', [], profiles)).toMatchObject({ source: 'profile', pour_steps: steps })
  })
  it('never for other methods', () => {
    expect(prefillFor('AeroPress', 'Guji', [recent({ brew_method: 'AeroPress' })], []).pour_steps).toEqual([])
  })
  it('a "Use these settings" link carries the steps', () => {
    const url = buildUseSettingsUrl({ bean: { name: 'Guji', roaster: null, origin: null }, brew: { brew_method: 'V60', dose_g: 16, water_ml: 224, grind_xbloom: null, rpm_xbloom: null, water_temp_c: 93, time_seconds: 150, pour_steps: steps } })
    const params = Object.fromEntries(new URL(url, 'https://x').searchParams)
    const { defaults } = buildLogDefaults({ params, allProfiles: [], fromOwnerLabel: null })
    expect(JSON.parse(defaults.pour_steps)).toEqual(steps)
  })
})

describe('share text', () => {
  it('adds one line per step after the recipe line', () => {
    const text = formatBrewAsText({ bean_name: 'Guji', origin: null, roaster: null, brew_method: 'V60', dose_g: 16, water_ml: 224, grind_xbloom: null,
      grind_setting: 'C40 22', water_temp_c: 93, time_seconds: 150, rating: 4, notes: null, pour_steps: steps }, 'universal')
    expect(text.split('\n').slice(1, 4)).toEqual([
      'V60 · 16g · 224g · 1:14 · 93°C · C40 22 · 2:30',
      'Bloom 40g · 93° · spiral · 30s · swirl',
      'Pour 2 60g · 92° · spiral · 30s',
    ])
  })
  it('xBloom share text is unchanged (baseline covers exact strings)', () => {
    const text = formatBrewAsText({ bean_name: 'Guji', origin: null, roaster: null, dose_g: 15, water_ml: 250, grind_xbloom: 55, water_temp_c: 92, time_seconds: 190, rating: 4, notes: null }, 'universal')
    expect(text).not.toContain('Bloom')
  })
})
