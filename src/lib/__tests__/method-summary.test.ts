import { describe, it, expect } from 'vitest'
import { methodCounts, otherMethodsLabel, selectMethod } from '../methods'

const b = (brew_method: string | null, created_at: string) => ({ brew_method, created_at })
const brews = [
  b('xBloom', '2026-11-01T08:00:00Z'),
  b('Espresso', '2026-11-29T08:00:00Z'),
  b(null, '2026-11-10T08:00:00Z'), // legacy → xBloom
  b('Espresso', '2026-11-20T08:00:00Z'),
  b('V60', '2026-11-15T08:00:00Z'),
]

describe('methodCounts', () => {
  it('lists each method with its brew count, most recently used first', () => {
    expect(methodCounts(brews)).toEqual([
      { method: 'Espresso', count: 2 },
      { method: 'V60', count: 1 },
      { method: 'xBloom', count: 2 },
    ])
  })
  it('one method → one entry (no toggle needed)', () => {
    expect(methodCounts([b('xBloom', '2026-11-01T08:00:00Z')])).toEqual([{ method: 'xBloom', count: 1 }])
  })
  it('no brews → empty', () => {
    expect(methodCounts([])).toEqual([])
  })
})

describe('selectMethod (bean page ?method=)', () => {
  it('uses the requested method when the bean has it', () => {
    expect(selectMethod(brews, 'xBloom')).toBe('xBloom')
  })
  it('falls back to the most recently used method', () => {
    expect(selectMethod(brews, undefined)).toBe('Espresso')
    expect(selectMethod(brews, 'Chemex')).toBe('Espresso')
    expect(selectMethod(brews, 'nonsense')).toBe('Espresso')
  })
  it('null with no brews', () => {
    expect(selectMethod([], 'xBloom')).toBeNull()
  })
})

describe('otherMethodsLabel (Home card)', () => {
  it('names the other methods, most recent first', () => {
    expect(otherMethodsLabel(brews, 'Espresso')).toBe('also V60, xBloom')
  })
  it('nothing for a bean brewed one way', () => {
    expect(otherMethodsLabel([b('xBloom', '2026-11-01T08:00:00Z')], 'xBloom')).toBeNull()
  })
})

import { initialLogMethod, type RecentBrew } from '../methods'

const rb = (bean_name: string, brew_method: string, created_at: string) =>
  ({ bean_name, brew_method, created_at }) as unknown as RecentBrew
const NOW = new Date('2026-11-29T08:00:00Z')
const recent = [rb('Guji', 'Espresso', '2026-11-28T08:00:00Z'), rb('Kenya', 'xBloom', '2026-11-27T08:00:00Z')]

describe('initialLogMethod (which method the Log form opens on)', () => {
  it('an explicit ?method= wins', () => {
    expect(initialLogMethod({ method: 'V60', bean: 'Guji' }, recent, NOW)).toBe('V60')
  })
  it('a recipe link from an xBloom brew (dose/grind, no method) opens on xBloom, as today', () => {
    expect(initialLogMethod({ bean: 'Guji', dose: '15', grind: '55' }, recent, NOW)).toBe('xBloom')
  })
  it('a bean-only link ("+ New brew") opens on that bean’s last method', () => {
    expect(initialLogMethod({ bean: 'Guji' }, recent, NOW)).toBe('Espresso')
    expect(initialLogMethod({ bean: 'Kenya' }, recent, NOW)).toBe('xBloom')
  })
  it('no link → default method rule', () => {
    expect(initialLogMethod({}, [rb('A', 'xBloom', '2026-11-28T08:00:00Z')], NOW)).toBe('xBloom')
  })
  it('ignores an unknown ?method=', () => {
    expect(initialLogMethod({ method: 'Moka', bean: 'Kenya' }, recent, NOW)).toBe('xBloom')
  })
})

import { bestMethod } from '../methods'
import { pickBestMethodRecipe } from '../recipe-picker'

const r = (brew_method: string, rating: number, created_at: string, extra: Record<string, unknown> = {}) => ({
  id: `${brew_method}-${created_at}`, brew_method, rating, created_at, dose_g: 15, water_ml: 250, grind_xbloom: 55,
  water_temp_c: 92, time_seconds: 190, notes: null, is_best: false, ...extra,
})

describe('bestMethod (which method a bean card and bean page lead with)', () => {
  it('the method you rate highest on average, even if another was used more recently', () => {
    const brews = [r('xBloom', 5, '2026-11-01T08:00:00Z'), r('xBloom', 5, '2026-11-02T08:00:00Z'), r('Espresso', 2, '2026-11-29T08:00:00Z')]
    expect(bestMethod(brews)).toBe('xBloom')
  })
  it('switches once the other method overtakes it', () => {
    const brews = [r('xBloom', 4, '2026-11-01T08:00:00Z'), r('Espresso', 5, '2026-11-28T08:00:00Z'), r('Espresso', 5, '2026-11-29T08:00:00Z')]
    expect(bestMethod(brews)).toBe('Espresso')
  })
  it('tie → more brews, then most recent', () => {
    expect(bestMethod([r('xBloom', 4, '2026-11-01T08:00:00Z'), r('xBloom', 4, '2026-11-02T08:00:00Z'), r('V60', 4, '2026-11-29T08:00:00Z')])).toBe('xBloom')
    expect(bestMethod([r('xBloom', 4, '2026-11-01T08:00:00Z'), r('V60', 4, '2026-11-29T08:00:00Z')])).toBe('V60')
  })
  it('ignores imported placeholder ratings when a method has real ones', () => {
    const brews = [r('xBloom', 3, '2026-10-01T08:00:00Z', { rating_is_default: true }), r('xBloom', 5, '2026-10-02T08:00:00Z'), r('Espresso', 4, '2026-11-29T08:00:00Z')]
    expect(bestMethod(brews)).toBe('xBloom')
  })
  it('one method / none', () => {
    expect(bestMethod([r('xBloom', 3, '2026-11-01T08:00:00Z')])).toBe('xBloom')
    expect(bestMethod([])).toBeNull()
  })
})

describe('pickBestMethodRecipe', () => {
  it('leads with the best-rated method and only uses its brews', () => {
    const rec = pickBestMethodRecipe([r('xBloom', 5, '2026-11-01T08:00:00Z'), r('Espresso', 2, '2026-11-29T08:00:00Z')])!
    expect(rec.method).toBe('xBloom')
    expect(rec.methodBrews.map((b) => b.brew_method)).toEqual(['xBloom'])
  })
})

describe('selectMethod falls back to the best-rated method', () => {
  it('opens on the best method when none is requested', () => {
    const brews = [r('xBloom', 5, '2026-11-01T08:00:00Z'), r('Espresso', 2, '2026-11-29T08:00:00Z')]
    expect(selectMethod(brews, undefined)).toBe('xBloom')
    expect(selectMethod(brews, 'Espresso')).toBe('Espresso')
  })
})
