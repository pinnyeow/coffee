// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'

vi.mock('@/lib/actions/brews', () => ({ saveBrew: vi.fn(async () => ({})) }))
vi.mock('next/link', () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }))

import LogBrewForm, { type LogBrewDefaults } from '../log-brew-form'

afterEach(cleanup)

const defaults: LogBrewDefaults = {
  bean: '', roaster: '', origin: '', purchased_country: '', purchased_city: '', purchased_at: '',
  dose_g: '15', grind_xbloom: '55', rpm_xbloom: '80', water_ml: '251', water_temp_c: '92', time_str: '',
  profile_id: 'p-light', derived_from_brew_id: '', brew_method: '', yield_g: '', grind_setting: '', drink_style: '', milk_kind: '', pour_steps: '',
}
const profiles = [
  { id: 'p-light', name: 'Light roast', method: 'xBloom', dose_g: 15, grind: 55, ratio: 16.7, rpm: 80, temp_c: 92, is_default: true },
  { id: 'p-geisha', name: 'Geisha', method: 'xBloom', dose_g: 16, grind: 58, ratio: 16, rpm: 90, temp_c: 94, is_default: false },
  { id: 'p-v60', name: 'V60 house', method: 'V60', dose_g: 15, grind: null, grind_setting: 'Comandante 22', ratio: 16, rpm: null, temp_c: 93, is_default: true },
]
const knownBeans = [{ name: 'Ethiopia Guji', roast_level: 'medium', process: 'washed', purchased_city: 'Tokyo', purchased_country: 'Japan', purchased_at: null }]

function renderForm() {
  return render(
    <LogBrewForm
      defaults={defaults}
      hint="Prefilled from your profile: Light roast. Change profile or tweak fields below."
      profiles={profiles}
      recentBrews={[]}
      knownBeans={knownBeans}
      initialMethod="xBloom"
      nowIso="2026-11-29T08:00:00Z"
      saved={false}
    />
  )
}

describe('Log form: xBloom stays as today', () => {
  it('opens on xBloom with the starred profile, its hint, and only xBloom profiles in the picker', () => {
    const { container } = renderForm()
    expect(screen.getByRole('radio', { name: 'xBloom' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText(/Prefilled from your profile: Light roast/)).toBeTruthy()
    const options = [...container.querySelectorAll('select')][1].querySelectorAll('option')
    expect([...options].map((o) => o.textContent?.trim())).toEqual(['(no profile)', 'Light roast ★', 'Geisha'])
    expect((container.querySelector('input[name=grind_xbloom]') as HTMLInputElement).value).toBe('55')
  })
})

describe('Log form: Bean details', () => {
  it('is collapsed with a helpful summary until a bean is chosen', () => {
    const { container } = renderForm()
    expect((container.querySelector('details') as HTMLDetailsElement).open).toBe(false)
    expect(screen.getByText(/Roast, process, where bought \(optional\)/)).toBeTruthy()
  })

  it('a bean you have logged fills its saved roast, process and place, and stays collapsed', () => {
    const { container } = renderForm()
    const bean = container.querySelector('input[name=bean_name]') as HTMLInputElement
    fireEvent.change(bean, { target: { value: 'ethiopia guji' } })
    fireEvent.blur(bean)
    expect(screen.getByText(/Medium · Washed · Tokyo/)).toBeTruthy()
    expect((container.querySelector('input[name=roast_level]') as HTMLInputElement).value).toBe('medium')
    expect((container.querySelector('input[name=process]') as HTMLInputElement).value).toBe('washed')
    expect((container.querySelector('details') as HTMLDetailsElement).open).toBe(false)
  })

  it('a brand-new bean opens Bean details', () => {
    const { container } = renderForm()
    const bean = container.querySelector('input[name=bean_name]') as HTMLInputElement
    fireEvent.change(bean, { target: { value: 'Kenya Nyeri' } })
    fireEvent.blur(bean)
    expect((container.querySelector('details') as HTMLDetailsElement).open).toBe(true)
  })

  it('roast and process chips set and clear', () => {
    const { container } = renderForm()
    fireEvent.click(screen.getByRole('button', { name: 'Natural' }))
    expect((container.querySelector('input[name=process]') as HTMLInputElement).value).toBe('natural')
    fireEvent.click(screen.getByRole('button', { name: 'Natural' }))
    expect((container.querySelector('input[name=process]') as HTMLInputElement).value).toBe('')
  })
})

describe('Log form: switching method', () => {
  it('V60 fills from the starred V60 profile and shows only V60 profiles', () => {
    const { container } = renderForm()
    fireEvent.click(screen.getByRole('radio', { name: 'V60' }))
    expect((container.querySelector('input[name=grind_setting]') as HTMLInputElement).value).toBe('Comandante 22')
    expect((container.querySelector('input[name=water_ml]') as HTMLInputElement).value).toBe('240')
    expect(screen.getByText(/Prefilled from your profile: V60 house/)).toBeTruthy()
    const options = [...container.querySelectorAll('select')][1].querySelectorAll('option')
    expect([...options].map((o) => o.textContent?.trim())).toEqual(['(no profile)', 'V60 house ★'])
  })

  it('switching back to xBloom restores today’s xBloom values', () => {
    const { container } = renderForm()
    fireEvent.click(screen.getByRole('radio', { name: 'Espresso' }))
    fireEvent.click(screen.getByRole('radio', { name: 'xBloom' }))
    expect((container.querySelector('input[name=grind_xbloom]') as HTMLInputElement).value).toBe('55')
    expect((container.querySelector('input[name=rpm_xbloom]') as HTMLInputElement).value).toBe('80')
  })
})

describe('Log form: custom process', () => {
  it('"Other" opens a text box; what you type is the process', () => {
    const { container } = renderForm()
    expect(screen.queryByLabelText('Other process')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Other' }))
    const box = screen.getByLabelText('Other process') as HTMLInputElement
    fireEvent.change(box, { target: { value: 'Carbonic maceration' } })
    expect((container.querySelector('input[name=process]') as HTMLInputElement).value).toBe('Carbonic maceration')
    expect(screen.getByText(/Carbonic maceration/, { selector: 'summary span span' })).toBeTruthy()
  })

  it('picking a preset closes Other; tapping Other again clears it', () => {
    const { container } = renderForm()
    fireEvent.click(screen.getByRole('button', { name: 'Other' }))
    fireEvent.change(screen.getByLabelText('Other process'), { target: { value: 'Wet-hulled' } })
    fireEvent.click(screen.getByRole('button', { name: 'Honey' }))
    expect(screen.queryByLabelText('Other process')).toBeNull()
    expect((container.querySelector('input[name=process]') as HTMLInputElement).value).toBe('honey')
    fireEvent.click(screen.getByRole('button', { name: 'Other' }))
    fireEvent.click(screen.getByRole('button', { name: 'Other' }))
    expect((container.querySelector('input[name=process]') as HTMLInputElement).value).toBe('')
  })

  it('a known bean with a custom process shows it in the Other box', () => {
    const r = render(
      <LogBrewForm defaults={defaults} hint="" profiles={profiles} recentBrews={[]}
        knownBeans={[{ name: 'Sumatra', process: 'Wet-hulled', roast_level: 'dark' }]}
        initialMethod="xBloom" nowIso="2026-11-29T08:00:00Z" saved={false} />
    )
    const bean = r.container.querySelector('input[name=bean_name]') as HTMLInputElement
    fireEvent.change(bean, { target: { value: 'Sumatra' } })
    fireEvent.blur(bean)
    expect((screen.getByLabelText('Other process') as HTMLInputElement).value).toBe('Wet-hulled')
  })
})
