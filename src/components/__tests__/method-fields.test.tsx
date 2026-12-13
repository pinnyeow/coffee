// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { useState } from 'react'
import { MethodRow, SettingsCard, EMPTY_METHOD_VALUES, type MethodValues } from '../method-fields'
import type { BrewMethod } from '@/lib/methods'

afterEach(cleanup)

function labels(container: HTMLElement) {
  return [...container.querySelectorAll('.uppercase')].map((el) => el.textContent?.trim())
}

function Harness({ start, init = {} }: { start: BrewMethod; init?: Partial<MethodValues> }) {
  const [method, setMethod] = useState<BrewMethod>(start)
  const [v, setV] = useState<MethodValues>({ ...EMPTY_METHOD_VALUES, ...init })
  return (
    <div>
      <MethodRow method={method} onChange={setMethod} />
      <SettingsCard method={method} v={v} set={(f, val) => setV((x) => ({ ...x, [f]: val }))} />
    </div>
  )
}

describe('SettingsCard', () => {
  it('xBloom shows exactly today’s fields, labels and placeholders', () => {
    const { container } = render(<Harness start="xBloom" init={{ dose_g: '15', water_ml: '250' }} />)
    expect(labels(container)).toEqual(['Dose (g)', 'Grind', 'Water (ml)', 'Temp (°C)', 'RPM', 'Time', 'Ratio'])
    expect(screen.getByText('1:16.7')).toBeTruthy()
    const names = [...container.querySelectorAll('input')].map((i) => i.name).filter(Boolean)
    expect(names).toEqual(['brew_method', 'dose_g', 'grind_xbloom', 'water_ml', 'water_temp_c', 'rpm_xbloom', 'time_str'])
    expect((container.querySelector('input[name=grind_xbloom]') as HTMLInputElement).placeholder).toBe('55')
    expect((container.querySelector('input[name=time_str]') as HTMLInputElement).placeholder).toBe('3:14')
  })

  it('switching to Espresso shows Yield, Drink and Tasted and hides Water, Temp and RPM', () => {
    const { container } = render(<Harness start="xBloom" init={{ dose_g: '18', yield_g: '36' }} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Espresso' }))
    const l = labels(container)
    expect(l).toContain('Yield (g)')
    expect(l).toContain('Drink')
    expect(l.some((x) => x?.startsWith('Tasted'))).toBe(true)
    expect(l).not.toContain('Water (ml)')
    expect(container.querySelector('input[name=water_temp_c]')).toBeNull()
    expect(container.querySelector('input[name=rpm_xbloom]')).toBeNull()
    expect(screen.getByText('1:2')).toBeTruthy()
    expect((container.querySelector('input[name=brew_method]') as HTMLInputElement).value).toBe('Espresso')
  })

  it('milk chips appear only for milk drinks', () => {
    const { container } = render(<Harness start="Espresso" />)
    expect(container.querySelector('input[name=milk_kind]')).toBeNull()
    fireEvent.change(container.querySelector('select[name=drink_style]')!, { target: { value: 'Cortado' } })
    expect(container.querySelector('input[name=milk_kind]')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Oat' }))
    expect((container.querySelector('input[name=milk_kind]') as HTMLInputElement).value).toBe('oat')
    fireEvent.change(container.querySelector('select[name=drink_style]')!, { target: { value: 'Americano' } })
    expect(container.querySelector('input[name=milk_kind]')).toBeNull()
  })

  it('V60: water in grams, grind text, rounded ratio, "310" becomes 3:10', () => {
    const { container } = render(<Harness start="V60" init={{ dose_g: '15', water_ml: '250' }} />)
    expect(labels(container)).toContain('Water (g)')
    expect(screen.getByText('1:17')).toBeTruthy()
    expect(container.querySelector('input[name=grind_setting]')).not.toBeNull()
    expect(container.querySelector('input[name=grind_xbloom]')).toBeNull()
    const time = container.querySelector('input[name=time_str]') as HTMLInputElement
    fireEvent.change(time, { target: { value: '310' } })
    fireEvent.blur(time)
    expect(time.value).toBe('3:10')
  })

  it('Tasted chips toggle and clear', () => {
    const { container } = render(<Harness start="V60" />)
    const hidden = () => (container.querySelector('input[name=taste_balance]') as HTMLInputElement).value
    fireEvent.click(screen.getByRole('button', { name: 'Sour' }))
    expect(hidden()).toBe('sour')
    fireEvent.click(screen.getByRole('button', { name: 'Sour' }))
    expect(hidden()).toBe('')
  })
})

describe('MethodRow', () => {
  it('shows xBloom, V60, Espresso and a More menu; picking Chemex selects it', () => {
    render(<Harness start="xBloom" />)
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['xBloom', 'V60', 'Espresso'])
    expect(screen.getByRole('radio', { name: 'xBloom' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.change(screen.getByLabelText('More methods', { selector: 'select' }), { target: { value: 'Chemex' } })
    expect((screen.getByLabelText('More methods', { selector: 'select' }) as HTMLSelectElement).value).toBe('Chemex')
    expect(screen.getByText('Chemex settings')).toBeTruthy()
  })
})

describe('Pour steps (V60, Chemex only)', () => {
  const hidden = (c: HTMLElement) => (c.querySelector('input[name=pour_steps]') as HTMLInputElement).value
  const steps = (c: HTMLElement) => (hidden(c) ? JSON.parse(hidden(c)) : [])

  it('starts with "Add bloom"; adding and editing a step writes the JSON list', () => {
    const { container } = render(<Harness start="V60" init={{ water_ml: '100' }} />)
    fireEvent.click(screen.getByRole('button', { name: /Add bloom/ }))
    fireEvent.change(screen.getByLabelText('Water'), { target: { value: '40' } })
    fireEvent.change(screen.getByLabelText('Temp'), { target: { value: '93' } })
    fireEvent.change(screen.getByLabelText('Time'), { target: { value: '30' } })
    fireEvent.click(screen.getByRole('button', { name: 'Spiral' }))
    fireEvent.click(screen.getByRole('button', { name: 'Swirl' }))
    expect(steps(container)).toEqual([{ water_g: 40, temp_c: 93, pattern: 'spiral', time_s: 30, agitation: 'swirl' }])
  })

  it('"Add pour" copies the last step; total check shows ✓ when it matches water', () => {
    const one = JSON.stringify([{ water_g: 40, temp_c: 93, pattern: 'spiral', time_s: 30, agitation: null }])
    const { container } = render(<Harness start="V60" init={{ water_ml: '80', pour_steps: one }} />)
    expect(screen.getByText(/40 g total · water is 80 g/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Add pour/ }))
    expect(steps(container)).toHaveLength(2)
    expect(steps(container)[1]).toEqual(steps(container)[0])
    expect(screen.getByText(/80 g total ✓/)).toBeTruthy()
    expect(screen.getByText('Pour 2')).toBeTruthy()
  })

  it('rows show a summary; tapping opens the step; Remove deletes it', () => {
    const two = JSON.stringify([
      { water_g: 40, temp_c: 93, pattern: 'spiral', time_s: 30, agitation: 'swirl' },
      { water_g: 60, temp_c: 92, pattern: 'spiral', time_s: 30, agitation: null },
    ])
    const { container } = render(<Harness start="Chemex" init={{ pour_steps: two }} />)
    expect(screen.getByText('40 g · 93° · Spiral · 30s · Swirl')).toBeTruthy()
    fireEvent.click(screen.getByText('60 g · 92° · Spiral · 30s'))
    fireEvent.click(screen.getByRole('button', { name: 'Remove pour 2' }))
    expect(steps(container)).toHaveLength(1)
  })

  it('removing the last step clears the field', () => {
    const one = JSON.stringify([{ water_g: 40, temp_c: null, pattern: null, time_s: null, agitation: null }])
    const { container } = render(<Harness start="V60" init={{ pour_steps: one }} />)
    fireEvent.click(screen.getByText('40 g'))
    fireEvent.click(screen.getByRole('button', { name: 'Remove bloom' }))
    expect(hidden(container)).toBe('')
  })

  it('xBloom, AeroPress, French press, cold brew and espresso have no pour steps', () => {
    for (const m of ['xBloom', 'AeroPress', 'French press', 'Cold brew', 'Espresso'] as const) {
      const { container, unmount } = render(<Harness start={m} />)
      expect(container.querySelector('input[name=pour_steps]')).toBeNull()
      unmount()
    }
  })
})
