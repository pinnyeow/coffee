export type CardSort = 'rated' | 'recent'

export type SortableCard = {
  /** The stars shown on the card (average of your ratings). */
  avgRating: number
  /** The bean's best single brew. */
  maxRating: number
  /** When the bean was last brewed (any method). */
  lastBrewAt: string
}

const ts = (iso: string) => new Date(iso).getTime()

/** Top rated: the stars shown, then the best single brew, then most recent. */
export function compareTopRated(a: SortableCard, b: SortableCard): number {
  if (b.avgRating !== a.avgRating) return b.avgRating - a.avgRating
  if (b.maxRating !== a.maxRating) return b.maxRating - a.maxRating
  return ts(b.lastBrewAt) - ts(a.lastBrewAt)
}

/** Home card order. 'recent' puts the most recently brewed bean first. */
export function sortBeanCards<T extends SortableCard>(cards: T[], mode: CardSort): T[] {
  const copy = [...cards]
  if (mode === 'rated') return copy.sort(compareTopRated)
  return copy.sort((a, b) => ts(b.lastBrewAt) - ts(a.lastBrewAt))
}
