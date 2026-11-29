import { describe, expect, it } from 'vitest'
import { mapRangeBlender, type ReglagesMapRange } from '../src/modules/MapRangePlayground'

const r = (p: Partial<ReglagesMapRange> = {}): ReglagesMapRange => ({ deMin: 0, deMax: 1, versMin: 0, versMax: 1, mode: 'lineaire', paliers: 4, ecreter: true, ...p })

describe('Map Range comme le node de Blender', () => {
  it('linéaire, avec et sans Clamp', () => {
    expect(mapRangeBlender(6, r({ deMin: 2, deMax: 10 }))).toBe(0.5)
    expect(mapRangeBlender(0, r({ deMin: -1, deMax: 1 }))).toBe(0.5)
    expect(mapRangeBlender(2, r())).toBe(1)
    expect(mapRangeBlender(2, r({ ecreter: false }))).toBe(2)
    // Plage de sortie inversée : Clamp garde les bonnes bornes.
    expect(mapRangeBlender(0.25, r({ versMin: 1, versMax: 0 }))).toBe(0.75)
    expect(mapRangeBlender(-3, r({ versMin: 1, versMax: 0 }))).toBe(1)
  })
  it('plage d’entrée vide : To Min', () => {
    expect(mapRangeBlender(5, r({ deMin: 0.5, deMax: 0.5, versMin: 0.2 }))).toBe(0.2)
  })
  it('paliers : floor(t × (steps + 1)) / steps', () => {
    expect(mapRangeBlender(0.1, r({ mode: 'paliers' }))).toBe(0)
    expect(mapRangeBlender(0.3, r({ mode: 'paliers' }))).toBe(0.25)
    expect(mapRangeBlender(0.99, r({ mode: 'paliers' }))).toBe(1)
  })
  it('smooth step et smoother step bornés, retournés si From Min > From Max', () => {
    expect(mapRangeBlender(0.5, r({ mode: 'smoothstep' }))).toBe(0.5)
    expect(mapRangeBlender(0.25, r({ mode: 'smoothstep' }))).toBeCloseTo(0.15625)
    expect(mapRangeBlender(0.25, r({ mode: 'smootherstep' }))).toBeCloseTo(0.103516, 5)
    expect(mapRangeBlender(3, r({ mode: 'smoothstep', ecreter: false }))).toBe(1)
    expect(mapRangeBlender(0.25, r({ mode: 'smoothstep', deMin: 1, deMax: 0 }))).toBeCloseTo(1 - 0.15625)
  })
})
