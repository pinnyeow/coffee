export type CardSort = 'rated' | 'recent'

/**
 * Home card order. 'rated' keeps the server's order (highest-rated brew
 * first, newest breaks ties); 'recent' puts the most recently brewed bean first.
 */
export function sortBeanCards<T extends { lastBrewAt: string }>(cards: T[], mode: CardSort): T[] {
  if (mode === 'rated') return cards
  return [...cards].sort((a, b) => new Date(b.lastBrewAt).getTime() - new Date(a.lastBrewAt).getTime())
}
