import { describe, it, expect } from 'vitest'
import {
  PATTERNS, PATTERN_LABELS, AGITATIONS, AGITATION_LABELS,
  parseStepsInput, totalWater, stepName, stepSummary, nextStep, stepsShareText, MAX_STEPS,
  type PourStep,
} from '../pour-steps'

// The xBloom "Beta Test #1" recipe, as a V60 brewer would do it by hand
const beta: PourStep[] = [
  { water_g: 40, temp_c: 93, pattern: 'spiral', time_s: 30, agitation: 'swirl' },
  { water_g: 60, temp_c: 92, pattern: 'spiral', time_s: 30, agitation: null },
  { water_g: 60, temp_c: 91, pattern: 'spiral', time_s: 30, agitation: null },
  { water_g: 64, temp_c: 90, pattern: 'spiral', time_s: 9, agitation: 'swirl' },
]

describe('vocabulary', () => {
  it('patterns and agitation options', () => {
    expect(PATTERNS).toEqual(['center', 'spiral', 'circle'])
    expect(PATTERN_LABELS.spiral).toBe('Spiral')
    expect(AGITATIONS).toEqual(['none', 'swirl', 'stir'])
    expect(AGITATION_LABELS.stir).toBe('Stir')
    expect(MAX_STEPS).toBe(10)
  })
})

describe('step names and totals', () => {
  it('step 1 is the bloom', () => {
    expect([0, 1, 3].map(stepName)).toEqual(['Bloom', 'Pour 2', 'Pour 4'])
  })
  it('total water adds the steps', () => {
    expect(totalWater(beta)).toBe(224)
    expect(totalWater([])).toBe(0)
  })
})

describe('parseStepsInput (the form sends the list as JSON)', () => {
  it('parses a valid list', () => {
    expect(parseStepsInput(JSON.stringify(beta))).toEqual({ ok: true, steps: beta })
  })
  it('blank or empty list means no recipe', () => {
    expect(parseStepsInput('')).toEqual({ ok: true, steps: null })
    expect(parseStepsInput(undefined)).toEqual({ ok: true, steps: null })
    expect(parseStepsInput('[]')).toEqual({ ok: true, steps: null })
  })
  it('optional fields can be missing; blank strings become null', () => {
    const r = parseStepsInput(JSON.stringify([{ water_g: 45 }, { water_g: '100', temp_c: '', pattern: '', time_s: '', agitation: '' }]))
    expect(r).toEqual({ ok: true, steps: [
      { water_g: 45, temp_c: null, pattern: null, time_s: null, agitation: null },
      { water_g: 100, temp_c: null, pattern: null, time_s: null, agitation: null },
    ] })
  })
  it('rejects bad input with a readable message', () => {
    expect(parseStepsInput('not json').ok).toBe(false)
    expect(parseStepsInput(JSON.stringify([{ temp_c: 93 }])).ok).toBe(false) // water required
    expect(parseStepsInput(JSON.stringify([{ water_g: 0 }])).ok).toBe(false)
    expect(parseStepsInput(JSON.stringify([{ water_g: 40, temp_c: 120 }])).ok).toBe(false)
    expect(parseStepsInput(JSON.stringify([{ water_g: 40, pattern: 'zigzag' }])).ok).toBe(false)
    expect(parseStepsInput(JSON.stringify(Array.from({ length: 11 }, () => ({ water_g: 20 })))).ok).toBe(false)
    const bloom = parseStepsInput(JSON.stringify([{ water_g: 40, time_s: 999 }]))
    expect(bloom.ok === false && bloom.error).toBe('Bloom: time must be 1–300 s')
    const pour2 = parseStepsInput(JSON.stringify([{ water_g: 40 }, { water_g: 60, temp_c: 120 }]))
    expect(pour2.ok === false && pour2.error).toBe('Pour 2: temp must be 60–100°')
  })
})

describe('stepSummary (one row in the list)', () => {
  it('shows what was set, leaving blanks out', () => {
    expect(stepSummary(beta[0])).toBe('40 g · 93° · Spiral · 30s · Swirl')
    expect(stepSummary(beta[1])).toBe('60 g · 92° · Spiral · 30s')
    expect(stepSummary({ water_g: 100, temp_c: null, pattern: null, time_s: null, agitation: 'none' })).toBe('100 g')
  })
})

describe('nextStep ("＋ Add pour")', () => {
  it('copies the last step', () => {
    expect(nextStep(beta)).toEqual(beta[3])
  })
  it('first step is an empty bloom', () => {
    expect(nextStep([])).toEqual({ water_g: 0, temp_c: null, pattern: null, time_s: null, agitation: null })
  })
})

describe('stepsShareText', () => {
  it('one line per step a friend can follow', () => {
    expect(stepsShareText(beta)).toBe([
      'Bloom 40g · 93° · spiral · 30s · swirl',
      'Pour 2 60g · 92° · spiral · 30s',
      'Pour 3 60g · 91° · spiral · 30s',
      'Pour 4 64g · 90° · spiral · 9s · swirl',
    ].join('\n'))
  })
  it('nothing when there are no steps', () => {
    expect(stepsShareText(null)).toBe('')
  })
})
