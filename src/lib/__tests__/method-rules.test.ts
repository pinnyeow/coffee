import { describe, it, expect } from 'vitest'
import {
  shapeOf,
  PRIMARY_METHODS,
  MORE_METHODS,
  DRINKS,
  isMilkDrink,
  formatRatio,
  parseTimeForMethod,
  defaultMethod,
  prefillFor,
  nextShotDefaults,
  type RecentBrew,
} from '../methods'
import { BrewInputSchema, UpdateBrewSchema } from '../validation/brew'
import { formatBrewAsText } from '../share'
import { buildUseSettingsUrl } from '../use-settings-url'

describe('method shapes', () => {
  it('xBloom, filter and espresso shapes', () => {
    expect(shapeOf('xBloom')).toBe('xbloom')
    for (const m of ['V60', 'Chemex', 'AeroPress', 'French press', 'Cold brew'] as const) {
      expect(shapeOf(m)).toBe('filter')
    }
    expect(shapeOf('Espresso')).toBe('espresso')
  })

  it('method row: 3 primary + the rest under More', () => {
    expect(PRIMARY_METHODS).toEqual(['xBloom', 'V60', 'Espresso'])
    expect(MORE_METHODS).toEqual(['Chemex', 'AeroPress', 'French press', 'Cold brew'])
  })

  it('drinks ordered least → most milk; milk only for milk drinks', () => {
    expect(DRINKS).toEqual(['Espresso', 'Americano', 'Cortado', 'Macchiato', 'Flat white', 'Cappuccino', 'Latte'])
    expect(isMilkDrink('Cortado')).toBe(true)
    expect(isMilkDrink('Latte')).toBe(true)
    expect(isMilkDrink('Espresso')).toBe(false)
    expect(isMilkDrink('Americano')).toBe(false)
    expect(isMilkDrink(null)).toBe(false)
  })
})

describe('formatRatio', () => {
  it('xBloom keeps one decimal, as today', () => {
    expect(formatRatio('xBloom', 15, 250)).toBe('1:16.7')
    expect(formatRatio('xBloom', 15, 255)).toBe('1:17.0')
  })
  it('filter rounds to a whole number', () => {
    expect(formatRatio('V60', 15, 250)).toBe('1:17')
    expect(formatRatio('Chemex', 30, 500)).toBe('1:17')
  })
  it('espresso drops a trailing .0', () => {
    expect(formatRatio('Espresso', 18, 36)).toBe('1:2')
    expect(formatRatio('Espresso', 18, 38)).toBe('1:2.1')
  })
  it('null until both numbers are present', () => {
    expect(formatRatio('V60', 15, null)).toBeNull()
    expect(formatRatio('Espresso', 0, 36)).toBeNull()
  })
})

describe('parseTimeForMethod', () => {
  it('xBloom parses exactly as today ("310" is 310 seconds)', () => {
    expect(parseTimeForMethod('xBloom', '3:10')).toBe(190)
    expect(parseTimeForMethod('xBloom', '310')).toBe(310)
    expect(parseTimeForMethod('xBloom', '3.14')).toBe(194)
  })
  it('filter reads 3–4 digits as m:ss', () => {
    expect(parseTimeForMethod('V60', '310')).toBe(190)
    expect(parseTimeForMethod('V60', '1030')).toBe(630)
    expect(parseTimeForMethod('V60', '3:10')).toBe(190)
    expect(parseTimeForMethod('V60', '45')).toBe(45)
  })
  it('espresso is whole seconds', () => {
    expect(parseTimeForMethod('Espresso', '28')).toBe(28)
    expect(parseTimeForMethod('Espresso', '28s')).toBe(28)
    expect(parseTimeForMethod('Espresso', '')).toBeNull()
  })
})

const recent = (o: Partial<RecentBrew>): RecentBrew => ({
  bean_name: 'Guji',
  brew_method: 'xBloom',
  created_at: '2026-11-20T08:00:00Z',
  dose_g: 15,
  water_ml: 250,
  grind_xbloom: 55,
  rpm_xbloom: 80,
  water_temp_c: 92,
  time_seconds: 190,
  yield_g: null,
  grind_setting: null,
  drink_style: null,
  milk_kind: null,
  taste_balance: null,
  rating: 4,
  ...o,
})
const NOW = new Date('2026-11-29T08:00:00Z')

describe('defaultMethod', () => {
  it('last method used on this bean wins', () => {
    const brews = [
      recent({ bean_name: 'Guji', brew_method: 'Espresso', created_at: '2026-11-25T08:00:00Z' }),
      recent({ bean_name: 'Guji', brew_method: 'xBloom', created_at: '2026-11-20T08:00:00Z' }),
      recent({ bean_name: 'Kenya', brew_method: 'V60', created_at: '2026-11-28T08:00:00Z' }),
    ]
    expect(defaultMethod(brews, 'Guji', NOW)).toBe('Espresso')
  })

  it('bean matching ignores case and spacing', () => {
    const brews = [recent({ bean_name: 'Ethiopia Guji', brew_method: 'V60' })]
    expect(defaultMethod(brews, '  ethiopia guji ', NOW)).toBe('V60')
  })

  it('new bean → most frequent method in the last 14 days (one weekend V60 does not win)', () => {
    const brews = [
      recent({ bean_name: 'A', brew_method: 'V60', created_at: '2026-11-28T08:00:00Z' }),
      recent({ bean_name: 'B', brew_method: 'xBloom', created_at: '2026-11-27T08:00:00Z' }),
      recent({ bean_name: 'C', brew_method: 'xBloom', created_at: '2026-11-26T08:00:00Z' }),
      recent({ bean_name: 'D', brew_method: 'Espresso', created_at: '2026-10-01T08:00:00Z' }),
      recent({ bean_name: 'E', brew_method: 'Espresso', created_at: '2026-10-02T08:00:00Z' }),
      recent({ bean_name: 'F', brew_method: 'Espresso', created_at: '2026-10-03T08:00:00Z' }),
    ]
    expect(defaultMethod(brews, 'Brand new bean', NOW)).toBe('xBloom')
  })

  it('no history → xBloom', () => {
    expect(defaultMethod([], '', NOW)).toBe('xBloom')
  })
})

describe('prefillFor (new methods only; xBloom keeps buildLogDefaults)', () => {
  const profiles = [
    { id: 'pv', name: 'V60 house', method: 'V60', dose_g: 15, grind: null, grind_setting: 'Comandante 22', ratio: 16, rpm: null, temp_c: 93, is_default: true },
  ]

  it('last brew of this bean on this method first', () => {
    const p = prefillFor('Espresso', 'Guji', [
      recent({ bean_name: 'Kenya', brew_method: 'Espresso', dose_g: 17, yield_g: 40, created_at: '2026-11-28T08:00:00Z' }),
      recent({ bean_name: 'Guji', brew_method: 'Espresso', dose_g: 18, yield_g: 36, time_seconds: 28, grind_setting: 'Niche 14', drink_style: 'Cortado', milk_kind: 'oat', taste_balance: 'sour', created_at: '2026-11-27T08:00:00Z' }),
    ], profiles)
    expect(p).toMatchObject({ source: 'bean', dose_g: '18', yield_g: '36', time_str: '28', grind_setting: 'Niche 14', drink_style: 'Cortado', milk_kind: 'oat' })
    expect(p.last).toMatchObject({ grind_setting: 'Niche 14', taste_balance: 'sour' })
  })

  it('then last brew on this method (any bean)', () => {
    const p = prefillFor('Espresso', 'New bean', [
      recent({ bean_name: 'Kenya', brew_method: 'Espresso', dose_g: 17, yield_g: 40, grind_setting: 'Niche 12' }),
    ], profiles)
    expect(p).toMatchObject({ source: 'method', dose_g: '17', yield_g: '40', grind_setting: 'Niche 12' })
  })

  it('then the starred profile for that method', () => {
    const p = prefillFor('V60', 'New bean', [], profiles)
    expect(p).toMatchObject({ source: 'profile', dose_g: '15', water_ml: '240', grind_setting: 'Comandante 22', water_temp_c: '93' })
  })

  it('an espresso profile fills its own yield and time', () => {
    const esp = [{ id: 'pe', name: 'Cortado 1:2', method: 'Espresso', dose_g: 18, grind: null, grind_setting: 'Niche 14', ratio: null, rpm: null, temp_c: 93, yield_g: 36, time_s: 28, is_default: true }]
    expect(prefillFor('Espresso', 'New bean', [], esp)).toMatchObject({ source: 'profile', dose_g: '18', yield_g: '36', time_str: '28', grind_setting: 'Niche 14', water_temp_c: '' })
  })

  it('else empty', () => {
    expect(prefillFor('Chemex', 'x', [], profiles)).toMatchObject({ source: 'none', dose_g: '', grind_setting: '' })
  })

  it('filter time prefill shows m:ss', () => {
    const p = prefillFor('V60', 'Guji', [recent({ bean_name: 'Guji', brew_method: 'V60', time_seconds: 190 })], profiles)
    expect(p.time_str).toBe('3:10')
  })
})

describe('nextShotDefaults ("Log another shot")', () => {
  it('keeps bean, dose, grind, drink, milk; clears Tasted; rating back to 4', () => {
    const n = nextShotDefaults({
      bean_name: 'Guji', dose_g: '18', yield_g: '36', time_str: '28', grind_setting: 'Niche 14',
      drink_style: 'Cortado', milk_kind: 'oat', taste_balance: 'sour', rating: 2, notes: 'too fast',
    })
    expect(n).toEqual({
      bean_name: 'Guji', dose_g: '18', yield_g: '36', time_str: '28', grind_setting: 'Niche 14',
      drink_style: 'Cortado', milk_kind: 'oat', taste_balance: null, rating: 4, notes: '',
    })
  })
})

describe('per-method validation', () => {
  const base = { bean_name: 'Guji', dose_g: '18', rating: '4' }

  it('espresso requires a yield between 5 and 150 g', () => {
    expect(BrewInputSchema.safeParse({ ...base, brew_method: 'Espresso' }).success).toBe(false)
    expect(BrewInputSchema.safeParse({ ...base, brew_method: 'Espresso', yield_g: '200' }).success).toBe(false)
    expect(BrewInputSchema.safeParse({ ...base, brew_method: 'Espresso', yield_g: '36' }).success).toBe(true)
  })

  it('espresso strips water, temp, RPM and xBloom grind', () => {
    const r = BrewInputSchema.safeParse({
      ...base, brew_method: 'Espresso', yield_g: '36', water_ml: '250', water_temp_c: '93',
      rpm_xbloom: '80', grind_xbloom: '55', grind_setting: 'Niche 14', time_str: '28',
    })
    expect(r.success).toBe(true)
    expect(r.data).toMatchObject({ yield_g: 36, grind_setting: 'Niche 14', time_str: '28' })
    expect(r.data!.water_ml).toBeUndefined()
    expect(r.data!.water_temp_c).toBeUndefined()
    expect(r.data!.rpm_xbloom).toBeUndefined()
    expect(r.data!.grind_xbloom).toBeUndefined()
  })

  it('milk kind only kept for milk drinks', () => {
    const latte = BrewInputSchema.safeParse({ ...base, brew_method: 'Espresso', yield_g: '36', drink_style: 'Latte', milk_kind: 'oat' })
    expect(latte.data).toMatchObject({ drink_style: 'Latte', milk_kind: 'oat' })
    const straight = BrewInputSchema.safeParse({ ...base, brew_method: 'Espresso', yield_g: '36', drink_style: 'Espresso', milk_kind: 'oat' })
    expect(straight.data!.milk_kind).toBeUndefined()
  })

  it('filter keeps water/temp/grind text/Tasted, drops RPM, xBloom grind, yield, drink, milk', () => {
    const r = BrewInputSchema.safeParse({
      ...base, dose_g: '15', brew_method: 'V60', water_ml: '250', water_temp_c: '93', grind_setting: 'Comandante 22',
      taste_balance: 'sour', rpm_xbloom: '80', grind_xbloom: '55', yield_g: '36', drink_style: 'Latte', milk_kind: 'oat',
    })
    expect(r.success).toBe(true)
    expect(r.data).toMatchObject({ water_ml: 250, water_temp_c: 93, grind_setting: 'Comandante 22', taste_balance: 'sour' })
    for (const k of ['rpm_xbloom', 'grind_xbloom', 'yield_g', 'drink_style', 'milk_kind'] as const) {
      expect(r.data![k]).toBeUndefined()
    }
  })

  it('xBloom drops the new-method fields (form unchanged)', () => {
    const r = BrewInputSchema.safeParse({ ...base, brew_method: 'xBloom', grind_xbloom: '55', grind_setting: 'x', yield_g: '36', taste_balance: 'sour' })
    expect(r.data).toMatchObject({ grind_xbloom: 55 })
    expect(r.data!.grind_setting).toBeUndefined()
    expect(r.data!.yield_g).toBeUndefined()
    expect(r.data!.taste_balance).toBeUndefined()
  })

  it('grind text is capped at 40 characters', () => {
    expect(BrewInputSchema.safeParse({ ...base, brew_method: 'V60', grind_setting: 'x'.repeat(41) }).success).toBe(false)
  })

  it('edit applies the same rules when a method is sent', () => {
    expect(UpdateBrewSchema.safeParse({ dose_g: '18', rating: '4', brew_method: 'Espresso' }).success).toBe(false)
    expect(UpdateBrewSchema.safeParse({ dose_g: '18', rating: '4', brew_method: 'Espresso', yield_g: '36' }).success).toBe(true)
  })
})

describe('share text per method', () => {
  const common = { bean_name: 'Ethiopia Guji', origin: 'Ethiopia', roaster: 'Onyx', rating: 4, notes: null }

  it('V60', () => {
    expect(
      formatBrewAsText(
        { ...common, brew_method: 'V60', dose_g: 15, water_ml: 250, grind_xbloom: null, grind_setting: 'Comandante 22', water_temp_c: 93, time_seconds: 190 },
        'universal'
      ).split('\n')[1]
    ).toBe('V60 · 15g · 250g · 1:17 · 93°C · Comandante 22 · 3:10')
  })

  it('espresso with milk', () => {
    expect(
      formatBrewAsText(
        { ...common, brew_method: 'Espresso', dose_g: 18, yield_g: 36, water_ml: null, grind_xbloom: null, grind_setting: 'Niche 14', water_temp_c: null, time_seconds: 28, drink_style: 'Cortado', milk_kind: 'oat' },
        'universal'
      ).split('\n')[1]
    ).toBe('Cortado, oat · 18g → 36g (1:2) · 28s · Niche 14')
  })

  it('straight espresso with no drink chosen says Espresso', () => {
    expect(
      formatBrewAsText(
        { ...common, brew_method: 'Espresso', dose_g: 18, yield_g: 38, water_ml: null, grind_xbloom: null, grind_setting: null, water_temp_c: null, time_seconds: 30 },
        'universal'
      ).split('\n')[1]
    ).toBe('Espresso · 18g → 38g (1:2.1) · 30s')
  })
})

describe('buildUseSettingsUrl', () => {
  it('xBloom link is exactly as today', () => {
    const url = buildUseSettingsUrl({
      bean: { name: 'Guji', roaster: 'Onyx', origin: 'Ethiopia' },
      brew: { brew_method: 'xBloom', dose_g: 15, water_ml: 250, grind_xbloom: 55, rpm_xbloom: 80, water_temp_c: 92, time_seconds: 190 },
    })
    expect(url).toBe('/log?bean=Guji&roaster=Onyx&origin=Ethiopia&dose=15&water=250&grind=55&rpm=80&temp=92&time=3%3A10')
  })

  it('xBloom link without RPM (bean page) and with attribution', () => {
    const url = buildUseSettingsUrl({
      bean: { name: 'Guji', roaster: null, origin: null },
      brew: { brew_method: 'xBloom', dose_g: 15, water_ml: 250, grind_xbloom: 55, rpm_xbloom: null, water_temp_c: null, time_seconds: null },
      fromBrewId: 'b1',
    })
    expect(url).toBe('/log?bean=Guji&dose=15&water=250&grind=55&from=b1')
  })

  it('espresso link carries method, yield, grind text, drink and milk', () => {
    const url = buildUseSettingsUrl({
      bean: { name: 'Guji', roaster: null, origin: null },
      brew: { brew_method: 'Espresso', dose_g: 18, yield_g: 36, grind_setting: 'Niche 14', time_seconds: 28, drink_style: 'Cortado', milk_kind: 'oat', water_ml: null, grind_xbloom: null, rpm_xbloom: null, water_temp_c: null },
    })
    const q = new URL(url, 'https://x').searchParams
    expect(Object.fromEntries(q)).toEqual({
      bean: 'Guji', method: 'Espresso', dose: '18', yield: '36', grind_text: 'Niche 14', time: '28', drink: 'Cortado', milk: 'oat',
    })
  })
})

import { POUR_OVER_METHODS, ESPRESSO_METHODS } from '../methods'

describe('Settings profile groups', () => {
  it('pour over profiles never offer espresso; espresso is its own group', () => {
    expect(POUR_OVER_METHODS).toEqual(['xBloom', 'V60', 'Chemex', 'AeroPress', 'French press', 'Cold brew'])
    expect(POUR_OVER_METHODS).not.toContain('Espresso')
    expect(ESPRESSO_METHODS).toEqual(['Espresso'])
  })
})
