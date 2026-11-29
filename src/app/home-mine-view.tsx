'use client'

import Link from 'next/link'
import { recipeParts, recipeTitle } from '@/lib/brew-display'
import type { BrewMethod } from '@/lib/methods'
import { Chip } from '@/components/chip'
import { useState, useMemo, useEffect } from 'react'
import { sortBeanCards, type CardSort } from '@/lib/sort-cards'

export type BeanCardData = {
  beanId: string
  name: string
  slug: string
  roaster: string | null
  origin: string | null
  brewCount: number
  avgRating: number
  hasExplicitStar: boolean
  hasRatingVariance: boolean
  hasUserRating: boolean
  recipeLabel: 'Best' | 'Latest'
  /** Most recent brew of this bean (any method). */
  lastBrewAt: string
  /** Best single brew rating (Top rated tie-break). */
  maxRating: number
  /** "also xBloom, V60" when the bean was brewed other ways too. */
  otherMethods?: string | null
  method: BrewMethod
  recipe: {
    yield_g?: number | null
    grind_setting?: string | null
    drink_style?: string | null
    milk_kind?: string | null
    dose_g: number
    water_ml: number | null
    grind_xbloom: number | null
    water_temp_c: number | null
    time_seconds: number | null
    created_at: string
  }
  isBookmarked: boolean
}

export type UnbrewedBookmark = {
  id: string
  name: string
  slug: string
  roaster: string | null
  origin: string | null
}

type Filter = 'all' | 'starred' | 'bookmarked'

function formatTime(seconds: number | null) {
  if (seconds == null) return null
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

function formatStars(r: number) {
  const rounded = Math.round(r)
  return '★'.repeat(rounded) + '☆'.repeat(5 - rounded)
}

function formatRelative(iso: string): string {
  const d = new Date(iso)
  const now = new Date()
  const diffH = (now.getTime() - d.getTime()) / 36e5
  if (diffH < 24) return 'today'
  if (diffH < 48) return 'yesterday'
  if (diffH < 24 * 7) return `${Math.floor(diffH / 24)} days ago`
  if (diffH < 24 * 30) return `${Math.floor(diffH / (24 * 7))} weeks ago`
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

function matchesQuery(card: BeanCardData, q: string) {
  // Method names are searchable too: "espresso" or "v60" finds beans you've brewed that way.
  const haystack = `${card.name} ${card.roaster ?? ''} ${card.origin ?? ''} ${card.method} ${card.otherMethods ?? ''}`.toLowerCase()
  return haystack.includes(q)
}

function matchesQueryUnbrewed(b: UnbrewedBookmark, q: string) {
  const haystack = `${b.name} ${b.roaster ?? ''} ${b.origin ?? ''}`.toLowerCase()
  return haystack.includes(q)
}

export default function HomeMineView({
  beanCards,
  unbrewedBookmarks,
}: {
  beanCards: BeanCardData[]
  unbrewedBookmarks: UnbrewedBookmark[]
}) {
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<CardSort>('rated')
  const q = query.trim().toLowerCase()

  // Remember the sort on this device (a convenience; falls back to Top rated).
  useEffect(() => {
    try {
      if (localStorage.getItem('pour.homeSort') === 'recent') setSort('recent')
    } catch {}
  }, [])
  function chooseSort(s: CardSort) {
    setSort(s)
    try {
      localStorage.setItem('pour.homeSort', s)
    } catch {}
  }

  const visibleCards = useMemo(() => {
    let cards = beanCards
    if (filter === 'starred') cards = cards.filter((c) => c.hasExplicitStar)
    if (filter === 'bookmarked') cards = cards.filter((c) => c.isBookmarked)
    if (q) cards = cards.filter((c) => matchesQuery(c, q))
    return sortBeanCards(cards, sort)
  }, [beanCards, filter, q, sort])

  const visibleUnbrewed = useMemo(() => {
    if (filter !== 'all' && filter !== 'bookmarked') return []
    if (q) return unbrewedBookmarks.filter((b) => matchesQueryUnbrewed(b, q))
    return unbrewedBookmarks
  }, [unbrewedBookmarks, filter, q])

  const hasResults = visibleCards.length > 0 || visibleUnbrewed.length > 0

  return (
    <>
      {/* Search */}
      <div className="mb-3">
        <div className="relative">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search beans, roaster, origin, method…"
            className="w-full bg-white rounded-xl py-2.5 pl-9 pr-9 text-sm border border-stone-200 focus:outline-none focus:border-stone-400"
          />
          <span className="absolute left-3 top-2.5 text-stone-400">⌕</span>
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-3 top-2.5 text-stone-400 hover:text-stone-700"
              aria-label="Clear search"
            >
              ×
            </button>
          )}
        </div>
      </div>

      {/* Filter chips */}
      <div className="flex gap-2 mb-4">
        <Chip label="All" active={filter === 'all'} onClick={() => setFilter('all')} />
        <Chip label="★ Starred" active={filter === 'starred'} onClick={() => setFilter('starred')} />
        <Chip
          label="Want to try"
          active={filter === 'bookmarked'}
          onClick={() => setFilter('bookmarked')}
        />
      </div>

      {/* Want to try (unbrewed bookmarks) */}
      {visibleUnbrewed.length > 0 && (
        <div className="mb-5">
          <div className="text-[11px] uppercase tracking-wider text-stone-500 mb-2">
            Want to try · {visibleUnbrewed.length}
          </div>
          <div className="space-y-2">
            {visibleUnbrewed.map((b) => (
              <Link
                key={b.id}
                href={`/beans/${b.slug}`}
                className="block bg-amber-50 rounded-2xl p-3 border border-amber-200 hover:border-amber-300"
              >
                <div className="flex items-center justify-between">
                  <div className="min-w-0">
                    <div className="font-medium text-stone-900 truncate">{b.name}</div>
                    <div className="text-xs text-stone-600 mt-0.5">
                      {[b.origin, b.roaster].filter(Boolean).join(' · ') || 'No details yet'}
                    </div>
                  </div>
                  <span className="text-amber-600 text-sm shrink-0 ml-2">★</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Bean cards */}
      {visibleCards.length > 0 && (
        <>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-medium text-stone-800">
              {filter === 'starred'
                ? `Starred · ${visibleCards.length}`
                : filter === 'bookmarked'
                ? `Bookmarked · ${visibleCards.length}`
                : `Your beans · ${visibleCards.length}`}
            </h2>
            <div role="radiogroup" aria-label="Sort beans" className="flex items-center gap-1 text-xs">
              {(['rated', 'recent'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={sort === s}
                  onClick={() => chooseSort(s)}
                  className={`rounded-full px-2.5 py-1 ${
                    sort === s ? 'bg-stone-900 text-white' : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  {s === 'rated' ? 'Top rated' : 'Recent'}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-3">
            {visibleCards.map((card) => {
              const showStars = card.hasUserRating || card.hasExplicitStar
              const r = card.recipe
              return (
                <Link
                  key={card.beanId}
                  href={`/beans/${card.slug}`}
                  className="block bg-white rounded-2xl p-4 border border-stone-200 hover:border-stone-300 active:bg-stone-50"
                >
                  <div className="flex items-start justify-between">
                    <div className="min-w-0">
                      <div className="font-medium text-stone-900 truncate flex items-center gap-1.5">
                        {card.name}
                        {card.isBookmarked && <span className="text-amber-500 text-xs">★</span>}
                      </div>
                      <div className="text-xs text-stone-500 mt-0.5">
                        {[card.origin, card.roaster].filter(Boolean).join(' · ')}
                        {card.origin || card.roaster ? ' · ' : ''}
                        {card.brewCount} brew{card.brewCount === 1 ? '' : 's'} · last{' '}
                        {formatRelative(card.lastBrewAt)}
                      </div>
                    </div>
                    {showStars && (
                      <div className="text-sm text-amber-500 shrink-0 ml-2">
                        {formatStars(card.avgRating)}
                      </div>
                    )}
                  </div>
                  <div className="mt-3 text-[10px] uppercase tracking-wider text-stone-500">
                    {recipeTitle(card.recipeLabel, card.method)}
                  </div>
                  <div className="mt-1 flex gap-2 text-sm text-stone-800 flex-wrap">
                    {recipeParts(r).map((part, k) => (
                      <span key={k} className="contents">
                        {k > 0 && <span className="text-stone-300">·</span>}
                        <span className={part.strong ? 'font-medium' : undefined}>{part.text}</span>
                      </span>
                    ))}
                  </div>
                  {card.otherMethods && (
                    <div className="mt-1 text-xs text-stone-400">{card.otherMethods}</div>
                  )}
                </Link>
              )
            })}
          </div>
        </>
      )}

      {!hasResults && (
        <div className="rounded-2xl bg-white border border-stone-200 p-6 text-center text-sm text-stone-600">
          {q
            ? `No matches for "${query}"`
            : filter === 'starred'
            ? 'No starred brews yet. Open any brew and tick "Mark as best brew".'
            : filter === 'bookmarked'
            ? 'No bookmarks yet. Open any bean and tap ☆ Want to try.'
            : 'No beans yet. Log your first brew or import from Obsidian in Settings.'}
        </div>
      )}
    </>
  )
}
