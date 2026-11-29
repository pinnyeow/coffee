import { describe, it, expect } from 'vitest'
import { sortBeanCards } from '../sort-cards'

const cards = [
  { beanId: 'top', lastBrewAt: '2026-11-01T08:00:00Z' },
  { beanId: 'mid', lastBrewAt: '2026-11-28T08:00:00Z' },
  { beanId: 'new', lastBrewAt: '2026-11-29T07:00:00Z' },
]

describe('sortBeanCards', () => {
  it('Top rated keeps the server order (highest rated first)', () => {
    expect(sortBeanCards(cards, 'rated').map((c) => c.beanId)).toEqual(['top', 'mid', 'new'])
  })
  it('Recent puts the bean you brewed most recently first', () => {
    expect(sortBeanCards(cards, 'recent').map((c) => c.beanId)).toEqual(['new', 'mid', 'top'])
  })
  it('does not mutate the input', () => {
    const copy = [...cards]
    sortBeanCards(cards, 'recent')
    expect(cards).toEqual(copy)
  })
})
