import { describe, expect, it } from 'vitest'
import { chemin, conceptDuJour, jourParis, voisinage } from '../src/graphe.js'
import { index } from './outils.js'

describe('voisinage', () => {
  it('renvoie le concept, ses voisins directs et les liens entre eux', () => {
    const r = voisinage(index, 'produit-scalaire', 1)!
    expect(r.noeuds.find((n) => n.slug === 'produit-scalaire')?.distance).toBe(0)
    expect(r.noeuds.some((n) => n.slug === 'point-vecteur' && n.distance === 1)).toBe(true)
    for (const l of r.liens) {
      expect(r.noeuds.some((n) => n.slug === l.from)).toBe(true)
      expect(r.noeuds.some((n) => n.slug === l.to)).toBe(true)
    }
  })
  it('grandit avec la profondeur', () => {
    expect(voisinage(index, 'produit-scalaire', 2)!.noeuds.length).toBeGreaterThan(voisinage(index, 'produit-scalaire', 1)!.noeuds.length)
  })
  it('filtre par type de lien', () => {
    const r = voisinage(index, 'produit-scalaire', 2, ['prerequis'])!
    expect(r.liens.every((l) => l.type === 'prerequis')).toBe(true)
  })
  it('renvoie null pour un concept inconnu', () => {
    expect(voisinage(index, 'nexiste-pas', 1)).toBeNull()
  })
})

describe('chemin', () => {
  it('ordonne tous les prérequis avant la cible', () => {
    const etapes = chemin(index, 'produit-scalaire')!
    expect(etapes.at(-1)).toBe('produit-scalaire')
    for (const [i, s] of etapes.entries()) {
      for (const p of index.parSlug.get(s)!.prerequis) expect(etapes.indexOf(p)).toBeLessThan(i)
    }
  })
  it('saute les concepts déjà connus', () => {
    expect(chemin(index, 'produit-scalaire', undefined, new Set(['point-vecteur']))).not.toContain('point-vecteur')
  })
  it('trouve le plus court chemin de prérequis', () => {
    const etapes = chemin(index, 'produit-scalaire', 'point-vecteur')!
    expect(etapes[0]).toBe('point-vecteur')
    expect(etapes.at(-1)).toBe('produit-scalaire')
    for (let i = 1; i < etapes.length; i++) expect(index.parSlug.get(etapes[i])!.prerequis).toContain(etapes[i - 1])
  })
  it('renvoie null sans dépendance, undefined pour un inconnu', () => {
    expect(chemin(index, 'point-vecteur', 'produit-scalaire')).toBeNull()
    expect(chemin(index, 'nexiste-pas')).toBeUndefined()
  })
})

describe('concept du jour', () => {
  it('est stable sur une journée et change selon les jours', () => {
    expect(conceptDuJour(index, '2026-11-29')).toEqual(conceptDuJour(index, '2026-11-29'))
    const jours = Array.from({ length: 30 }, (_, i) => conceptDuJour(index, `2026-12-${String(i + 1).padStart(2, '0')}`)!.concept.slug)
    // Le tirage se fait parmi les concepts publiés (tous, tant qu'aucun ne l'est) : on attend
    // de la variété à proportion de ce vivier, qui grandit au fil des publications.
    const publies = index.catalogue.concepts.filter((c) => c.statut === 'publie').length
    const vivier = publies || index.catalogue.concepts.length
    expect(new Set(jours).size).toBeGreaterThan(Math.min(10, Math.floor(vivier / 2)))
  })
  it('suit le jour à Paris', () => {
    expect(jourParis(new Date('2026-11-29T23:30:00Z'))).toBe('2026-11-30')
  })
})
