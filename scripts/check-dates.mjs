// Standalone check of the date helpers used by the by-date search. Run: node scripts/check-dates.mjs
import { buildSync } from 'esbuild'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { pathToFileURL } from 'url'
import assert from 'assert'

const dir = mkdtempSync(join(tmpdir(), 'check-dates-'))
try {
  const outfile = join(dir, 'dateWindow.mjs')
  buildSync({ entryPoints: ['src/dateWindow.ts'], outfile, format: 'esm', bundle: true })
  const { parseDay, searchWindow, yearsWithMonth, isAfterToday } = await import(pathToFileURL(outfile).href)

  assert.deepStrictEqual(parseDay('2024-03-10'), { month: 3, day: 10 })
  assert.strictEqual(parseDay('nope'), null)

  // Window is the day plus one day on each side, in UTC
  assert.deepStrictEqual(searchWindow(2024, 3, 10), {
    takenAfter: '2024-03-09T00:00:00.000Z',
    takenBefore: '2024-03-11T23:59:59.999Z'
  })
  // Month and year boundaries
  assert.strictEqual(searchWindow(2024, 1, 1).takenAfter, '2023-12-31T00:00:00.000Z')
  assert.strictEqual(searchWindow(2024, 12, 31).takenBefore, '2025-01-01T23:59:59.999Z')
  // 29 February exists only in leap years
  assert.notStrictEqual(searchWindow(2024, 2, 29), null)
  assert.strictEqual(searchWindow(2025, 2, 29), null)
  assert.strictEqual(searchWindow(2100, 2, 29), null)
  assert.strictEqual(searchWindow(2024, 4, 31), null)

  // Years come newest first, only those with a bucket in the month, never after maxYear
  const buckets = [
    { timeBucket: '2026-11-01', count: 5 }, { timeBucket: '2025-06-01', count: 3 },
    { timeBucket: '2025-11-01', count: 9 }, { timeBucket: '2023-11-01T00:00:00.000Z', count: 2 },
    { timeBucket: '2022-11-01', count: 0 }, { timeBucket: '2027-11-01', count: 1 },
    { timeBucket: '79092-01-01', count: 1 }, { timeBucket: '0079-11-01', count: 1 }
  ]
  assert.deepStrictEqual(yearsWithMonth(buckets, 11, 2026), [2026, 2025, 2023])
  assert.deepStrictEqual(yearsWithMonth(buckets, 6, 2026), [2025])
  assert.deepStrictEqual(yearsWithMonth([], 6, 2026), [])
  // Bogus years are dropped: five-digit year and years before 1900
  assert.deepStrictEqual(yearsWithMonth(buckets, 1, 2100), [])
  assert.deepStrictEqual(yearsWithMonth([{ timeBucket: '0079-11-01', count: 1 }], 11, 2026), [])
  assert.deepStrictEqual(yearsWithMonth([{ timeBucket: '79092-01-01', count: 1 }], 1, 99999), [])
  assert.deepStrictEqual(yearsWithMonth([{ timeBucket: '1900-11-01', count: 1 }], 11, 2026), [1900])

  // Dates later than today are skipped
  const now = new Date(2026, 10, 2) // 2026-11-02 local
  assert.strictEqual(isAfterToday(2026, 11, 3, now), true)
  assert.strictEqual(isAfterToday(2026, 11, 2, now), false)
  assert.strictEqual(isAfterToday(2026, 6, 15, now), false)
  assert.strictEqual(isAfterToday(2025, 12, 31, now), false)

  console.log('check-dates: OK')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
