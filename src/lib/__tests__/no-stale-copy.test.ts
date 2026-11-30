import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

// Every method can be logged now, so the app must not promise any as "coming".
const STALE = [
  /coming soon/i, /espresso coming/i, /\(coming\)/i, /not built yet/i,
  // Grind is only translated in Universal share text, never inside the app.
  /translates the grind dial automatically/i, /auto-translated for friends/i,
]

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return name === '__tests__' ? [] : files(p)
    return /\.(tsx?|md)$/.test(name) ? [p] : []
  })
}

describe('no "coming soon" copy left in the app', () => {
  it('src/ has no stale roadmap promises', () => {
    const hits = files(join(__dirname, '..', '..'))
      .filter((f) => STALE.some((re) => re.test(readFileSync(f, 'utf8'))))
    expect(hits).toEqual([])
  })
})
