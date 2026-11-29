'use client'

/** Pill toggle used for filters and one-tap choices (Home filters, Drink, Milk, Tasted). */
export function Chip({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`text-xs font-medium rounded-full px-3 py-1.5 border ${
        active
          ? 'bg-stone-900 text-white border-stone-900'
          : 'bg-white text-stone-700 border-stone-200 hover:border-stone-300'
      }`}
    >
      {label}
    </button>
  )
}
