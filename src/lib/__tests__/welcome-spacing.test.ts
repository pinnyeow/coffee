import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// The production build can drop a plain space after a bold phrase when the
// following text has entities like &ldquo; ("Universal</b>mode"). Bold text
// on /welcome must be followed by an explicit {' '} or punctuation.
describe('/welcome bold text keeps its trailing space', () => {
  it('no plain space after </b>', () => {
    const src = readFileSync(join(__dirname, '../../app/welcome/page.tsx'), 'utf8')
    const bad = src.split('\n').map((l, i) => [i + 1, l] as const).filter(([, l]) => /<\/b> [^{]/.test(l))
    expect(bad).toEqual([])
  })
})
