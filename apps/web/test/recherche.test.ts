import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { chargerIndexRecherche, type IndexRechercheJson } from '@3datr/core/recherche'
import { rechercheLocale } from '../src/recherche/moteur'

const j = JSON.parse(readFileSync(join(import.meta.dirname, '../public/data/search-index.json'), 'utf8')) as IndexRechercheJson
const moteur = {
  ms: chargerIndexRecherche(j),
  fiches: new Map(j.fiches.map((f) => [f.slug, f])),
  couleurs: new Map(j.domaines.map((d) => [d.slug, d.couleur])),
  phrases: j.phrases,
}

describe('recherche dans le navigateur', () => {
  it("recharge l'index précalculé et répond dès la première lettre", () => {
    expect(j.fiches).toHaveLength(192)
    expect(rechercheLocale(moteur, 'f').length).toBeGreaterThan(0)
  })
  it('ignore accents et casse, tolère les fautes', () => {
    expect(rechercheLocale(moteur, 'PRÔDUIT SCALAIRE')[0]?.slug).toBe('produit-scalaire')
    expect(rechercheLocale(moteur, 'smothstep')[0]?.slug).toBe('step-smoothstep')
  })
  it('surligne la phrase qui correspond', () => {
    const r = rechercheLocale(moteur, 'neige sur le dessus')[0]!
    expect(r.slug).toBe('produit-scalaire')
    expect(r.extrait?.filter((m) => m.surligne).map((m) => m.t)).toEqual(expect.arrayContaining(['neige', 'dessus']))
    expect(r.couleur).toMatch(/^#/)
  })
})
