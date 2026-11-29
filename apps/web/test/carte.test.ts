import { describe, expect, it } from 'vitest'
import { cadrer, versCarte, versEcran, zoomerAutour } from '../src/carte/camera'
import { ancetres, indexerGraphe } from '../src/carte/graphe'

const n = (slug: string, x = 0, y = 0) => ({ slug, titre: slug, domaine: 'd', chapitre: 'c', niveau: 'facile' as const, statut: 'brouillon' as const, poids: 0, x, y })

describe('caméra de la carte', () => {
  it('écran et carte sont inverses', () => {
    const c = { x: 10, y: -5, k: 1.7 }
    const e = versEcran(c, 800, 600, 42, 13)
    const p = versCarte(c, 800, 600, e.x, e.y)
    expect(p.x).toBeCloseTo(42)
    expect(p.y).toBeCloseTo(13)
  })
  it('le point sous le curseur reste fixe pendant le zoom', () => {
    const c = { x: 0, y: 0, k: 1 }
    const avant = versCarte(c, 800, 600, 100, 50)
    const z = zoomerAutour(c, 800, 600, 100, 50, 2)
    const apres = versCarte(z, 800, 600, 100, 50)
    expect(z.k).toBe(2)
    expect(apres.x).toBeCloseTo(avant.x)
    expect(apres.y).toBeCloseTo(avant.y)
  })
  it('cadre une boîte au centre', () => {
    const c = cadrer({ minX: -100, minY: -50, maxX: 100, maxY: 50 }, 440, 400, 20)
    expect(c).toMatchObject({ x: 0, y: 0, k: 2 })
  })
})

describe('graphe de la carte', () => {
  const g = indexerGraphe({
    domaines: [{ slug: 'd', titre: 'D', couleur: '#ffffff', x: 0, y: 0 }],
    noeuds: [n('a'), n('b'), n('c'), n('produit-scalaire')],
    liens: [
      { from: 'a', to: 'b', type: 'prerequis' },
      { from: 'b', to: 'c', type: 'prerequis' },
      { from: 'a', to: 'c', type: 'alternative' },
    ],
  })
  it('remonte tous les prérequis, directs et indirects', () => {
    expect([...ancetres(g, 'c')].sort()).toEqual(['a', 'b'])
    expect(ancetres(g, 'a').size).toBe(0)
  })
})

describe('disposition en carte mentale', () => {
  it('coupe un titre en lignes qui tiennent dans la largeur', async () => {
    const { couper } = await import('../src/carte/disposition')
    const mesure = (t: string) => t.length * 7
    const lignes = couper('Produit scalaire et projection sur un axe', 120, mesure)
    expect(lignes.every((l) => mesure(l) <= 120)).toBe(true)
    expect(lignes.join(' ')).toBe('Produit scalaire et projection sur un axe')
  })

  it('ne superpose aucune carte et rattache chaque concept à un seul parent', async () => {
    const { disposerCarte } = await import('../src/carte/disposition')
    const noeuds = Array.from({ length: 12 }, (_, i) => ({ ...n(`c${i}`), titre: `Concept numéro ${i} au titre assez long` }))
    const liens = noeuds.slice(1).map((x, i) => ({ from: `c${Math.floor(i / 2)}`, to: x.slug, type: 'prerequis' as const }))
    const d = disposerCarte(
      { domaines: [{ slug: 'd', titre: 'Domaine', couleur: '#ffffff', x: 0, y: 0 }], noeuds, liens },
      (t) => t.length * 7,
      'sans-serif',
    )
    expect(d.aretes).toHaveLength(12)
    const blocs = [...d.cartes.values(), ...d.titres.values()]
    for (let i = 0; i < blocs.length; i++)
      for (let j = i + 1; j < blocs.length; j++) {
        const a = blocs[i]!
        const b = blocs[j]!
        const recouvre = Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2
        expect(recouvre).toBe(false)
      }
  })
})

describe('carte locale et objectif', async () => {
  const { carteLocale, etapesVers, relations } = await import('@3datr/core')
  const { ordonnerColonnes } = await import('../src/concept/CarteLocale')
  const { retenir } = await import('../src/carte/objectif')
  // a → b → c → d → e, et a → c (raccourci), x alternative de c
  const liens = [
    { from: 'a', to: 'b', type: 'prerequis' as const },
    { from: 'b', to: 'c', type: 'prerequis' as const },
    { from: 'a', to: 'c', type: 'prerequis' as const },
    { from: 'c', to: 'd', type: 'prerequis' as const },
    { from: 'd', to: 'e', type: 'suite' as const },
    { from: 'c', to: 'x', type: 'alternative' as const },
  ]

  it('place les prérequis par plus long chemin, pour que les flèches aillent vers la droite', () => {
    const l = carteLocale(liens, 'c', 2)
    expect(Object.fromEntries(l.colonnes)).toEqual({ a: -2, b: -1, c: 0, d: 1, e: 2 })
    expect(l.alternatives).toEqual(['x'])
    expect(l.liens).toHaveLength(5)
  })

  it('à un pas, ne garde que les voisins directs', () => {
    const l = carteLocale(liens, 'c', 1)
    expect(Object.fromEntries(l.colonnes)).toEqual({ a: -1, b: -1, c: 0, d: 1 })
  })

  it('ordonne les étapes vers un objectif, chaque prérequis avant ce qui en dépend', () => {
    const e = etapesVers(relations(liens), 'e')
    expect(e).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('range chaque colonne près de ses voisins', () => {
    const d = { colonnes: [['c', 0], ['p', -1], ['q', -1], ['r', -2], ['s', -2]] as [string, number][], alternatives: [], liens: [['p', 'c'], ['q', 'c'], ['s', 'p'], ['r', 'q']] as [string, string][] }
    const a = { c: { domaine: 'z', titre: 'c' }, p: { domaine: 'z', titre: 'p' }, q: { domaine: 'z', titre: 'q' }, r: { domaine: 'z', titre: 'r' }, s: { domaine: 'z', titre: 's' } }
    const cols = ordonnerColonnes(d, a)
    expect(cols.map((c) => c.colonne)).toEqual([-2, -1, 0])
    expect(cols[0]!.slugs).toEqual(['s', 'r'])
  })

  it('filtre par niveau et par concepts à découvrir', () => {
    const ns = [n('a'), { ...n('b'), niveau: 'moyen' as const }, n('c')]
    expect(retenir(ns, { niveaux: [], aDecouvrir: false }, null)).toBeNull()
    expect([...retenir(ns, { niveaux: ['facile'], aDecouvrir: true }, new Set(['a']))!]).toEqual(['c'])
  })
})
