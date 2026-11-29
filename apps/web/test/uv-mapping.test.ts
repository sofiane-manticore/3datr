import { describe, expect, it } from 'vitest'
import { ARETES, chevauchements, coutures, dansLeCarre, densite, ecrasee, ilotsDe, retournee, uvFinaux } from '../src/modules/UvMappingPlayground/uv'

describe('UV du cube', () => {
  it('compte 12 arêtes, chacune partagée par deux faces', () => {
    expect(ARETES).toHaveLength(12)
  })
  it('la croix a 7 coutures, aucun chevauchement, aucune face retournée', () => {
    const uv = uvFinaux(ilotsDe('croix'), {})
    expect(coutures(uv)).toHaveLength(7)
    expect(chevauchements(uv)).toHaveLength(0)
    expect(dansLeCarre(uv)).toBe(true)
    expect(uv.some(retournee)).toBe(false)
    expect(new Set(uv.map((f) => Math.round(densite(f)))).size).toBe(1)
  })
  it('déplacer l’îlot entier ne crée pas de couture', () => {
    expect(coutures(uvFinaux(ilotsDe('croix'), { croix: { x: 0.1, r: 1, m: true } }))).toHaveLength(7)
  })
  it('face par face : 12 coutures ; empilées : tout se chevauche', () => {
    expect(coutures(uvFinaux(ilotsDe('separe'), {}))).toHaveLength(12)
    expect(chevauchements(uvFinaux(ilotsDe('empile'), {}))).toHaveLength(15)
  })
  it('retourner un îlot inverse son aire', () => {
    const uv = uvFinaux(ilotsDe('separe'), { f0: { m: true } })
    expect(retournee(uv[0])).toBe(true)
    expect(retournee(uv[1])).toBe(false)
  })
  it('la projection du dessus écrase les quatre côtés sans couture', () => {
    const uv = uvFinaux(ilotsDe('projection'), {})
    expect(uv.filter(ecrasee)).toHaveLength(4)
    expect(coutures(uv)).toHaveLength(0)
    expect(retournee(uv[5])).toBe(true) // le dessous, vu d'en haut, est en miroir
  })
  it('le défi : six faces rangées à l’échelle 1/3', () => {
    const t = Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [`e${i}`, { s: 1 / 3, x: ((i % 3) - 1) / 3, y: (Math.floor(i / 3) - 1) / 3 }]))
    const uv = uvFinaux(ilotsDe('empile'), t)
    expect(chevauchements(uv)).toHaveLength(0)
    expect(dansLeCarre(uv)).toBe(true)
  })
})
