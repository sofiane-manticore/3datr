import { describe, expect, it } from 'vitest'
import { avancement, lienEtape, objectifParcours, parcoursDeLObjectif, voisins } from '../src/lib/parcours'

describe('parcours', () => {
  const etapes = ['a', 'b', 'c']
  it("distingue un objectif parcours d'un objectif concept", () => {
    expect(parcoursDeLObjectif(objectifParcours('premier-shader'))).toBe('premier-shader')
    expect(parcoursDeLObjectif('produit-scalaire')).toBeNull()
    expect(parcoursDeLObjectif(null)).toBeNull()
  })
  it('compte les étapes vues et trouve la prochaine', () => {
    expect(avancement(etapes, null, null)).toEqual({ total: 3, vus: 0, defis: 0, prochaine: 'a', commence: false })
    expect(avancement(etapes, new Set(['a', 'x']), new Set(['a']))).toEqual({ total: 3, vus: 1, defis: 1, prochaine: 'b', commence: true })
    expect(avancement(etapes, new Set(['b', 'a', 'c']), null).prochaine).toBeNull()
  })
  it('donne les voisins d’une étape', () => {
    expect(voisins(etapes, 'a')).toEqual({ position: 1, precedent: null, suivant: 'b' })
    expect(voisins(etapes, 'c')).toEqual({ position: 3, precedent: 'b', suivant: null })
  })
  it('garde le parcours dans le lien', () => {
    expect(lienEtape('p', 'lerp')).toBe('/concepts/lerp?parcours=p')
  })
})
