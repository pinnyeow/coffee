// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'

vi.mock('next/link', () => ({ default: ({ children, href, className }: { children: React.ReactNode; href: string; className?: string }) => <a href={href} className={className}>{children}</a> }))

import HomeMineView, { type BeanCardData } from '../home-mine-view'

// In-memory storage (Node's own experimental localStorage shadows jsdom's in tests).
const store = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
})

afterEach(() => {
  cleanup()
  store.clear()
})

const card = (name: string, lastBrewAt: string, avgRating = 4): BeanCardData => ({
  beanId: name, name, slug: name.toLowerCase(), roaster: null, origin: null, brewCount: 1, avgRating,
  hasExplicitStar: false, hasRatingVariance: false, hasUserRating: true, recipeLabel: 'Latest', lastBrewAt, maxRating: avgRating,
  method: 'xBloom', isBookmarked: false,
  recipe: { dose_g: 15, water_ml: 250, grind_xbloom: 55, water_temp_c: 92, time_seconds: 190, created_at: lastBrewAt },
})

// Top Kenya is rated higher; Fresh Guji was brewed more recently
const cards = [card('Fresh Guji', '2026-11-29T07:00:00Z', 4), card('Top Kenya', '2026-10-01T08:00:00Z', 5)]
const names = () => screen.getAllByRole('link').map((a) => a.querySelector('.font-medium')?.textContent?.trim())

describe('Home sort switch', () => {
  it('starts on Top rated: higher stars first', () => {
    render(<HomeMineView beanCards={cards} unbrewedBookmarks={[]} />)
    expect(screen.getByRole('radio', { name: 'Top rated' }).getAttribute('aria-checked')).toBe('true')
    expect(names()).toEqual(['Top Kenya', 'Fresh Guji'])
  })

  it('Recent puts what you just brewed first, and is remembered', () => {
    render(<HomeMineView beanCards={cards} unbrewedBookmarks={[]} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Recent' }))
    expect(names()).toEqual(['Fresh Guji', 'Top Kenya'])
    cleanup()
    render(<HomeMineView beanCards={cards} unbrewedBookmarks={[]} />)
    expect(screen.getByRole('radio', { name: 'Recent' }).getAttribute('aria-checked')).toBe('true')
  })
})
