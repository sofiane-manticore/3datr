import { describe, expect, it } from 'vitest'
import { aleatoire, aleatoireEntier } from '../src/briques/aleatoire'
import { lire, sources, TAILLES } from '../src/modules/DomainesPlayground/domaines'
import { distinctes, evaluer } from '../src/modules/ChampsPlayground/champ'
import { tirer } from '../src/modules/AleatoireGrainePlayground/tirage'
import { distribuer, plusPetiteDistance } from '../src/modules/DistributionPointsPlayground/distribution'
import { bilan, maillage } from '../src/modules/InstancesPlayground/memoire'
import { instances, jumeaux } from '../src/modules/VariationInstancesPlayground/variation'

describe('aléatoire déterministe', () => {
  it('redonne la même valeur pour le même ID et la même graine', () => {
    expect(aleatoire(5, 3)).toBe(aleatoire(5, 3))
    expect(aleatoire(5, 3)).not.toBe(aleatoire(5, 4))
    expect(aleatoire(5, 3, 0)).not.toBe(aleatoire(5, 3, 1))
  })
  it('reste dans [0, 1[ et à peu près uniforme', () => {
    const xs = Array.from({ length: 5000 }, (_, i) => aleatoire(i, 0))
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...xs)).toBeLessThan(1)
    expect(xs.reduce((s, x) => s + x, 0) / xs.length).toBeCloseTo(0.5, 1)
    const ent = Array.from({ length: 3000 }, (_, i) => aleatoireEntier(i, 1, 0, 2))
    expect(new Set(ent)).toEqual(new Set([0, 1, 2]))
  })
})

describe('domaines du cube', () => {
  it('compte 8 points, 12 arêtes, 6 faces et 24 coins', () => {
    expect(TAILLES).toEqual({ point: 8, edge: 12, face: 6, corner: 24 })
  })
  it('un point fait la moyenne de ses 3 faces, un coin recopie la sienne', () => {
    expect(sources('point', 0, 'face')).toHaveLength(3)
    expect(sources('point', 0, 'edge')).toHaveLength(3)
    expect(sources('corner', 5, 'face')).toHaveLength(1)
    expect(sources('corner', 5, 'edge')).toHaveLength(2)
    expect(sources('face', 0, 'point')).toHaveLength(4)
    expect(sources('edge', 0, 'face')).toHaveLength(2)
  })
  it('Position Z des faces lue sur les points donne ±0,3, sur les coins ±0,9', () => {
    expect(new Set(lire('face', 'point', 'z').map((x) => Math.round(x * 100) / 100))).toEqual(new Set([-0.3, 0.3]))
    expect(new Set(lire('face', 'corner', 'z').map((x) => Math.round(x * 100) / 100))).toEqual(new Set([-0.9, 0, 0.9]))
  })
})

describe('champ évalué par point', () => {
  it('une valeur unique donne la même valeur partout, un champ en donne plusieurs', () => {
    expect(distinctes(evaluer('grille', 'valeur', 2, 0.3, 1).offset)).toBe(1)
    expect(distinctes(evaluer('grille', 'x', 2, 0.3, 1).offset)).toBeGreaterThan(1)
  })
  it('le même champ Index dépend de la géométrie', () => {
    expect(evaluer('grille', 'index', 1, 1, 0).offset).toHaveLength(64)
    expect(evaluer('ligne', 'index', 1, 1, 0).offset).toHaveLength(16)
  })
})

describe('graine et ID', () => {
  const base = { n: 12, graine: 3, mode: 'float' as const, min: 0, max: 1, probabilite: 0.5, cle: 'id' as const, supprimer: false }
  it('supprimer des points ne change pas les autres avec l’ID, les change avec l’Index', () => {
    const avant = tirer(base)
    const apres = tirer({ ...base, supprimer: true })
    apres.ids.forEach((id, i) => expect(apres.valeurs[i]).toBe(avant.valeurs[id]))
    const parIndex = tirer({ ...base, cle: 'index', supprimer: true })
    expect(parIndex.ids.some((id, i) => parIndex.valeurs[i] !== avant.valeurs[id])).toBe(true)
  })
})

describe('distribution de points', () => {
  it('Poisson Disk respecte la distance minimale, Random non', () => {
    const p = distribuer('poisson', 0.35, 50, 0.3, 0)
    expect(plusPetiteDistance(p)).toBeGreaterThanOrEqual(0.3)
    expect(p.length).toBeGreaterThanOrEqual(60)
    expect(plusPetiteDistance(distribuer('random', 0.35, 50, 0.3, 0))).toBeLessThan(0.3)
  })
  it('le nombre de points suit la densité', () => {
    const n10 = distribuer('random', 0, 10, 0, 0).length
    expect(n10).toBeGreaterThan(80)
    expect(n10).toBeLessThan(125) // 10,24 m² × 10
  })
})

describe('instances et mémoire', () => {
  it('compte les sommets de l’Ico Sphere comme Blender', () => {
    expect(maillage('ico', 1).sommets).toBe(12)
    expect(maillage('ico', 4).sommets).toBe(642)
  })
  it('le défi est faisable en instances, pas en réalisé', () => {
    expect(bilan('ico', 4, 400, false).octets).toBeLessThan(100 * 1024)
    expect(bilan('ico', 4, 400, true).octets).toBeGreaterThan(20 * 1024 * 1024)
  })
})

describe('variation d’instances', () => {
  const base = { n: 8, graine: 0, echelleMin: 1, echelleMax: 1, etirement: 0, rotation: 0, inclinaison: 0, modele: 'premier' as const }
  it('sans variation, tous les rochers sont des jumeaux', () => {
    expect(jumeaux(base)).toBe(8 * 7)
  })
  it('Pick Instance par défaut suit l’ID, en Random Value il pioche', () => {
    expect(instances({ ...base, modele: 'index' }).map((x) => x.modele).slice(0, 4)).toEqual([0, 1, 2, 0])
    const r = instances({ ...base, modele: 'aleatoire', echelleMin: 0.6, echelleMax: 1.4, rotation: 360 })
    expect(new Set(r.map((x) => x.modele)).size).toBe(3)
    expect(jumeaux({ ...base, modele: 'aleatoire', echelleMin: 0.6, echelleMax: 1.4, rotation: 360 })).toBe(0)
  })
})
