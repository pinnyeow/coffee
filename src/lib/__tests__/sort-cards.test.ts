import { describe, it, expect } from 'vitest'
import { sortBeanCards } from '../sort-cards'

type C = { beanId: string; avgRating: number; maxRating: number; lastBrewAt: string }
const c = (beanId: string, avgRating: number, maxRating: number, lastBrewAt: string): C => ({ beanId, avgRating, maxRating, lastBrewAt })

describe('sortBeanCards: Top rated follows the stars shown', () => {
  it('a 5★ bean sits above a 4★ bean even if the 4★ one has a 5★ brew and is newer (screenshot case)', () => {
    const nestor = c('nestor', 4, 5, '2026-11-29T08:00:00Z')
    const riviera = c('riviera', 5, 5, '2026-11-28T08:00:00Z')
    expect(sortBeanCards([nestor, riviera], 'rated').map((x) => x.beanId)).toEqual(['riviera', 'nestor'])
  })

  it('same average → best single brew wins', () => {
    const a = c('a', 4, 4, '2026-11-29T08:00:00Z')
    const b = c('b', 4, 5, '2026-11-01T08:00:00Z')
    expect(sortBeanCards([a, b], 'rated').map((x) => x.beanId)).toEqual(['b', 'a'])
  })

  it('same average and best → most recent first', () => {
    const a = c('a', 4, 5, '2026-11-01T08:00:00Z')
    const b = c('b', 4, 5, '2026-11-29T08:00:00Z')
    expect(sortBeanCards([a, b], 'rated').map((x) => x.beanId)).toEqual(['b', 'a'])
  })
})

describe('sortBeanCards: Recent', () => {
  it('puts the bean you brewed most recently first, regardless of rating', () => {
    const cards = [c('top', 5, 5, '2026-11-01T08:00:00Z'), c('new', 3, 3, '2026-11-29T07:00:00Z'), c('mid', 4, 4, '2026-11-28T08:00:00Z')]
    expect(sortBeanCards(cards, 'recent').map((x) => x.beanId)).toEqual(['new', 'mid', 'top'])
  })

  it('does not mutate the input', () => {
    const cards = [c('a', 3, 3, '2026-11-01T08:00:00Z'), c('b', 5, 5, '2026-11-29T08:00:00Z')]
    const copy = [...cards]
    sortBeanCards(cards, 'rated')
    sortBeanCards(cards, 'recent')
    expect(cards).toEqual(copy)
  })
})
