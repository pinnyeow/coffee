import { describe, it, expect } from 'vitest'
import { recipeParts, brewStats, recipeTitle } from '../brew-display'

const xb = { dose_g: 15, water_ml: 250, grind_xbloom: 55, rpm_xbloom: 80, water_temp_c: 92, time_seconds: 190 }

describe('recipeParts (Home cards, brew rows)', () => {
  it('xBloom: exactly today’s card line', () => {
    expect(recipeParts(xb).map((p) => p.text)).toEqual(['15g', '250ml', '1:16.7', '92°C', 'grind 55', '3:10'])
    expect(recipeParts(xb).at(-1)!.strong).toBe(true)
  })
  it('V60', () => {
    expect(
      recipeParts({ brew_method: 'V60', dose_g: 15, water_ml: 250, grind_xbloom: null, water_temp_c: 93, time_seconds: 190, grind_setting: 'Comandante 22' }).map((p) => p.text)
    ).toEqual(['15g', '250g', '1:17', '93°C', 'Comandante 22', '3:10'])
  })
  it('espresso', () => {
    expect(
      recipeParts({ brew_method: 'Espresso', dose_g: 18, yield_g: 36, water_ml: null, grind_xbloom: null, water_temp_c: null, time_seconds: 28, grind_setting: 'Niche 14', drink_style: 'Cortado', milk_kind: 'oat' }).map((p) => p.text)
    ).toEqual(['18g → 36g', '1:2', '28s', 'Niche 14', 'Cortado, oat'])
  })
})

describe('brewStats (brew page)', () => {
  it('xBloom: today’s stats', () => {
    expect(brewStats(xb)).toEqual([
      { label: 'DOSE', value: '15g' }, { label: 'WATER', value: '250ml' }, { label: 'RATIO', value: '1:16.7' },
      { label: 'TEMP', value: '92°C' }, { label: 'GRIND', value: '55' }, { label: 'RPM', value: '80' }, { label: 'TIME', value: '3:10' },
    ])
  })
  it('espresso', () => {
    expect(brewStats({ brew_method: 'Espresso', dose_g: 18, yield_g: 36, water_ml: null, grind_xbloom: null, water_temp_c: null, time_seconds: 28, grind_setting: 'Niche 14', drink_style: 'Latte' })).toEqual([
      { label: 'DOSE', value: '18g' }, { label: 'YIELD', value: '36g' }, { label: 'RATIO', value: '1:2' },
      { label: 'TIME', value: '28s' }, { label: 'GRIND', value: 'Niche 14' }, { label: 'DRINK', value: 'Latte' },
    ])
  })
})

describe('recipeTitle (card label)', () => {
  it('xBloom keeps "Best recipe" / "Latest recipe"', () => {
    expect(recipeTitle('Best', 'xBloom')).toBe('Best recipe')
    expect(recipeTitle('Latest', 'xBloom')).toBe('Latest recipe')
  })
  it('other methods name the method', () => {
    expect(recipeTitle('Best', 'Espresso')).toBe('Best espresso')
    expect(recipeTitle('Latest', 'V60')).toBe('Latest V60')
  })
})
