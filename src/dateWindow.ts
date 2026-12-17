// Pure date helpers for the by-date search. No Obsidian imports, so scripts/check-dates.mjs can run them in plain Node.

// Earliest year accepted from timeline buckets; guards against bogus dates in the library
const MIN_YEAR = 1900

const DAY_MS = 24 * 60 * 60 * 1000

export type DateWindow = { takenAfter: string, takenBefore: string }

/**
 * Split a YYYY-MM-DD string into numbers (month is 1-based), or null when it does not start with one
 */
export function parseDay (date: string): { month: number, day: number } | null {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(date)
  if (!m) return null
  return { month: Number(m[1]), day: Number(m[2]) }
}

/**
 * UTC window for the given calendar day, widened by one day on both sides.
 * Immich compares takenAfter/takenBefore as UTC, while localDateTime is wall-clock time at the place of the photo,
 * so the exact day has to be picked afterwards from localDateTime.
 * Returns null when the day does not exist in that year (29 February in a non-leap year).
 */
export function searchWindow (year: number, month: number, day: number): DateWindow | null {
  const start = new Date(Date.UTC(year, month - 1, day))
  if (start.getUTCMonth() !== month - 1 || start.getUTCDate() !== day) return null
  return {
    takenAfter: new Date(start.getTime() - DAY_MS).toISOString(),
    // End of the following day
    takenBefore: new Date(start.getTime() + 2 * DAY_MS - 1).toISOString()
  }
}

/**
 * Years (newest first, from 1900 to maxYear) that have a timeline bucket in the given month.
 * Buckets look like { timeBucket: 'YYYY-MM-01', count }.
 */
export function yearsWithMonth (buckets: { timeBucket: string, count?: number }[], month: number, maxYear: number): number[] {
  const years = new Set<number>()
  for (const bucket of buckets) {
    const m = /^(\d{4})-(\d{2})/.exec(bucket.timeBucket)
    if (!m || Number(m[2]) !== month) continue
    const year = Number(m[1])
    if (year >= MIN_YEAR && year <= maxYear && (bucket.count === undefined || bucket.count > 0)) years.add(year)
  }
  return Array.from(years).sort((a, b) => b - a)
}

/**
 * True when the given day lies after today (local calendar)
 */
export function isAfterToday (year: number, month: number, day: number, now: Date = new Date()): boolean {
  const today = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate()
  return year * 10000 + month * 100 + day > today
}
