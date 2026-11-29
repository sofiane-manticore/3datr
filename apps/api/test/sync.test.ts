import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Db } from 'mongodb'
import { collections } from '../src/db.js'
import { synchroniserContenu } from '../src/sync.js'
import { baseDeTest, copieCatalogue, fauxVectoriseur, index, indexer, URL_TEST } from './outils.js'

describe.skipIf(!URL_TEST)('sync-content', () => {
  let db: Db
  let fermer: () => Promise<void>
  beforeAll(async () => ({ db, fermer } = await baseDeTest()))
  afterAll(() => fermer?.())

  it('recopie concepts, liens et vecteurs au premier passage', async () => {
    const v = fauxVectoriseur()
    const bilan = await synchroniserContenu(collections(db), index, { vectoriseur: { modele: v.modele, charger: async () => v } })
    const c = collections(db)
    expect(bilan.concepts.ajoutes).toBe(index.catalogue.concepts.length)
    expect(await c.concepts.countDocuments()).toBe(index.catalogue.concepts.length)
    expect(await c.liens.countDocuments()).toBe(index.liens.length)
    expect(await c.embeddings.countDocuments()).toBe(index.catalogue.concepts.length)
    expect(bilan.vecteurs.calcules).toBe(index.catalogue.concepts.length)
    const e = await c.embeddings.findOne({ _id: 'produit-scalaire' })
    expect(e?.vecteur).toHaveLength(384)
    expect(e?.modele).toBe('faux-modele')
    expect((await c.meta.findOne({ _id: 'catalogue' }))?.hash).toBe(index.catalogue.hash)
  })

  it('ne réécrit rien et ne charge même pas le modèle au second passage', async () => {
    let charge = false
    const bilan = await synchroniserContenu(collections(db), index, {
      vectoriseur: {
        modele: 'faux-modele',
        charger: async () => {
          charge = true
          return fauxVectoriseur()
        },
      },
    })
    expect(bilan.concepts).toMatchObject({ ajoutes: 0, modifies: 0, supprimes: 0 })
    expect(bilan.vecteurs).toMatchObject({ calcules: 0, gardes: index.catalogue.concepts.length })
    expect(bilan.vecteurs.erreur).toBeUndefined()
    expect(charge).toBe(false)
  })

  it('ne recalcule que le concept modifié et retire le concept supprimé', async () => {
    const cat = copieCatalogue()
    const ps = cat.concepts.find((k) => k.slug === 'produit-scalaire')!
    ps.resume = 'Mesure à quel point deux directions vont dans le même sens.'
    ps.hash = 'modifie'
    const retire = cat.concepts.find((k) => k.slug !== 'produit-scalaire')!
    cat.concepts = cat.concepts.filter((k) => k !== retire)
    cat.hash = 'nouveau'
    const v = fauxVectoriseur()
    const bilan = await synchroniserContenu(collections(db), indexer(cat), { vectoriseur: { modele: v.modele, charger: async () => v } })
    expect(bilan.concepts).toMatchObject({ ajoutes: 0, modifies: 1, supprimes: 1 })
    expect(bilan.vecteurs).toMatchObject({ calcules: 1, supprimes: 1 })
    expect(v.textes).toBe(1)
    const c = collections(db)
    expect((await c.concepts.findOne({ _id: 'produit-scalaire' }))?.resume).toMatch(/même sens/)
    expect(await c.concepts.findOne({ _id: retire.slug })).toBeNull()
    expect(await c.embeddings.findOne({ _id: retire.slug })).toBeNull()
  })

  it('continue sans vecteurs si le modèle ne se charge pas', async () => {
    const bilan = await synchroniserContenu(collections(db), index, {
      vectoriseur: {
        modele: 'autre-modele',
        charger: async () => {
          throw new Error('pas de réseau')
        },
      },
    })
    expect(bilan.vecteurs.erreur).toBe('pas de réseau')
    expect(await collections(db).concepts.countDocuments()).toBe(index.catalogue.concepts.length)
  })
})
