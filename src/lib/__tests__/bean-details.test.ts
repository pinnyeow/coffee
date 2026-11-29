import { describe, it, expect } from 'vitest'
import { ROASTS, PROCESSES, ROAST_LABELS, PROCESS_LABELS, beanDetailsSummary, beanTags, isPresetProcess } from '../bean-details'
import { BrewInputSchema } from '../validation/brew'
import { formatBrewAsText } from '../share'

describe('bean details vocabulary', () => {
  it('roast and process options match the DB checks (migration 010)', () => {
    expect(ROASTS).toEqual(['light', 'medium', 'dark'])
    expect(PROCESSES).toEqual(['washed', 'natural', 'honey', 'anaerobic'])
    expect(ROAST_LABELS.medium).toBe('Medium')
    expect(PROCESS_LABELS.anaerobic).toBe('Anaerobic')
  })
})

describe('beanTags', () => {
  it('labels roast then process, skipping blanks', () => {
    expect(beanTags({ roast_level: 'medium', process: 'washed' })).toEqual(['Medium', 'Washed'])
    expect(beanTags({ roast_level: null, process: 'natural' })).toEqual(['Natural'])
    expect(beanTags({})).toEqual([])
  })
  it('shows a custom process as typed', () => {
    expect(beanTags({ roast_level: 'light', process: 'Carbonic maceration' })).toEqual(['Light', 'Carbonic maceration'])
  })
  it('knows which processes are presets', () => {
    expect(isPresetProcess('washed')).toBe(true)
    expect(isPresetProcess('Wet-hulled')).toBe(false)
    expect(isPresetProcess('')).toBe(false)
  })
})

describe('beanDetailsSummary (collapsed "Bean details" row)', () => {
  it('shows what is saved', () => {
    expect(
      beanDetailsSummary({ roast_level: 'medium', process: 'washed', purchased_city: 'Tokyo', purchased_country: 'Japan', purchased_at: 'Torahebi' })
    ).toBe('Medium · Washed · Tokyo')
  })
  it('falls back to country, then shop', () => {
    expect(beanDetailsSummary({ purchased_country: 'Japan' })).toBe('Japan')
    expect(beanDetailsSummary({ purchased_at: 'Torahebi' })).toBe('Torahebi')
  })
  it('says what can go there when empty', () => {
    expect(beanDetailsSummary({})).toBe('Roast, process, where bought (optional)')
  })
})

describe('validation', () => {
  const base = { bean_name: 'Guji', dose_g: '15', rating: '4' }
  it('roast and process are optional', () => {
    const r = BrewInputSchema.safeParse({ ...base, roast_level: '', process: '' })
    expect(r.success).toBe(true)
    expect(r.data!.roast_level).toBeUndefined()
    expect(r.data!.process).toBeUndefined()
  })
  it('accepts preset roast and process values', () => {
    expect(BrewInputSchema.safeParse({ ...base, roast_level: 'light', process: 'anaerobic' }).data).toMatchObject({ roast_level: 'light', process: 'anaerobic' })
  })
  it('accepts a custom process (trimmed, up to 40 characters)', () => {
    expect(BrewInputSchema.safeParse({ ...base, process: '  Wet-hulled ' }).data).toMatchObject({ process: 'Wet-hulled' })
    expect(BrewInputSchema.safeParse({ ...base, process: 'x'.repeat(41) }).success).toBe(false)
  })
  it('a custom process that matches a preset is stored as the preset', () => {
    expect(BrewInputSchema.safeParse({ ...base, process: 'Natural' }).data).toMatchObject({ process: 'natural' })
  })
  it('roast stays preset-only', () => {
    expect(BrewInputSchema.safeParse({ ...base, roast_level: 'medium-light' }).success).toBe(false)
  })
})

describe('share text includes roast and process when set', () => {
  const brew = {
    bean_name: 'Ethiopia Guji', origin: 'Ethiopia', roaster: 'Onyx', dose_g: 15, water_ml: 250,
    grind_xbloom: 55, water_temp_c: 92, time_seconds: 190, rating: 4, notes: null,
  }
  it('xBloom', () => {
    expect(formatBrewAsText({ ...brew, roast_level: 'medium', process: 'washed' }, 'universal').split('\n')[0]).toBe(
      '☕ Ethiopia Guji — Ethiopia · Onyx · Medium · Washed'
    )
  })
  it('espresso', () => {
    expect(
      formatBrewAsText({ ...brew, brew_method: 'Espresso', yield_g: 36, water_ml: null, roast_level: 'dark', process: null }, 'universal').split('\n')[0]
    ).toBe('☕ Ethiopia Guji — Ethiopia · Onyx · Dark')
  })
  it('no roast/process → unchanged title line', () => {
    expect(formatBrewAsText(brew, 'universal').split('\n')[0]).toBe('☕ Ethiopia Guji — Ethiopia · Onyx')
  })
})
