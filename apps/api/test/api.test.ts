import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import type { Db } from 'mongodb'
import { construireApp, type Contexte } from '../src/app.js'
import { collections } from '../src/db.js'
import { synchroniserAuDemarrage } from '../src/demarrage.js'
import { baseDeTest, fauxVectoriseur, index, indexer, URL_TEST } from './outils.js'

const contexte = (db: Db | null, idx = index): Contexte => ({ index: idx, db, vecteurs: { modele: null, parSlug: new Map() }, sync: { etat: 'attente' } })
const cookieDe = (r: { cookies: { name: string; value: string }[] }) => {
  const c = r.cookies.find((x) => x.name === '3datr_v')
  return c ? `3datr_v=${c.value}` : ''
}

describe('API sans base de données', () => {
  let app: FastifyInstance
  beforeAll(async () => (app = await construireApp(contexte(null))))
  afterAll(() => app.close())

  it('répond à la santé', async () => {
    const r = await app.inject('/api/health')
    expect(r.json()).toMatchObject({ status: 'ok', mongo: 'not-configured', catalogue: { concepts: index.catalogue.concepts.length } })
  })
  it('sert le graphe, le chemin et le concept du jour depuis la mémoire', async () => {
    expect((await app.inject('/api/concepts/produit-scalaire/graph?depth=1')).json().centre).toBe('produit-scalaire')
    expect((await app.inject('/api/concepts/inconnu/graph')).statusCode).toBe(404)
    expect((await app.inject('/api/concepts/Pas_Un_Slug/graph')).statusCode).toBe(400)
    const p = (await app.inject('/api/path?to=produit-scalaire&from=point-vecteur')).json()
    expect(p.etapes[0].slug).toBe('point-vecteur')
    expect((await app.inject('/api/concept-of-the-day')).json().concept.slug).toBeTruthy()
  })
  it('renvoie une progression vide et refuse les écritures', async () => {
    expect((await app.inject('/api/progress')).json()).toEqual({ enLigne: false, concepts: [] })
    expect((await app.inject({ method: 'PUT', url: '/api/progress', payload: { concepts: [] } })).statusCode).toBe(503)
  })
})

describe.skipIf(!URL_TEST)('API avec MongoDB', () => {
  let app: FastifyInstance
  let db: Db
  let fermer: () => Promise<void>
  let ctx: Contexte
  beforeAll(async () => {
    ;({ db, fermer } = await baseDeTest())
    ctx = contexte(db)
    app = await construireApp(ctx)
  })
  afterAll(async () => {
    await app.close()
    await fermer?.()
  })

  it('crée un visiteur anonyme et fusionne sa progression', async () => {
    const r1 = await app.inject({
      method: 'PUT',
      url: '/api/progress',
      payload: { concepts: [{ slug: 'point-vecteur', vu: true }, { slug: 'nexiste-pas', vu: true }, { slug: 'normalisation', favori: true }] },
    })
    expect(r1.statusCode).toBe(200)
    const cookie = cookieDe(r1)
    expect(cookie).toMatch(/^3datr_v=[0-9a-f-]{36}$/)
    expect(r1.cookies[0]).toMatchObject({ httpOnly: true, sameSite: 'Lax' })
    expect(r1.json().concepts).toEqual([
      { slug: 'normalisation', vu: false, defi: false, favori: true },
      { slug: 'point-vecteur', vu: true, defi: false, favori: false },
    ])
    const r2 = await app.inject({ url: '/api/progress', headers: { cookie } })
    expect(r2.json().concepts).toHaveLength(2)
    expect(await collections(db).visiteurs.countDocuments()).toBe(1)
  })

  it('garde la première date de visite', async () => {
    const r = await app.inject({ method: 'PUT', url: '/api/progress', payload: { concepts: [{ slug: 'lerp', vu: true }] } })
    const cookie = cookieDe(r)
    const avant = await collections(db).progression.findOne({ slug: 'lerp' })
    await app.inject({ method: 'PUT', url: '/api/progress', headers: { cookie }, payload: { concepts: [{ slug: 'lerp', vu: true }] } })
    expect((await collections(db).progression.findOne({ slug: 'lerp' }))?.vuLe).toEqual(avant?.vuLe)
  })

  it('refuse un corps invalide', async () => {
    const r = await app.inject({ method: 'PUT', url: '/api/progress', payload: { concepts: [{ slug: 'Mauvais Slug' }] } })
    expect(r.statusCode).toBe(400)
    expect(r.json().error).toBe('requête invalide')
  })

  it('journalise une recherche sans poser de cookie', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/events', payload: { type: 'recherche', q: 'normale', resultats: 4 } })
    expect(r.statusCode).toBe(202)
    expect(cookieDe(r)).toBe('')
    expect(await collections(db).evenements.countDocuments({ type: 'recherche', q: 'normale' })).toBe(1)
  })

  it('une vue et un défi mettent la progression à jour', async () => {
    const r = await app.inject({
      method: 'POST',
      url: '/api/events',
      payload: { evenements: [{ type: 'vue', slug: 'produit-scalaire' }, { type: 'defi', module: 'DotProductPlayground', slug: 'produit-scalaire' }] },
    })
    expect(r.json()).toEqual({ enregistres: 2 })
    const cookie = cookieDe(r)
    const p = (await app.inject({ url: '/api/progress', headers: { cookie } })).json()
    expect(p.concepts).toEqual([{ slug: 'produit-scalaire', vu: true, defi: true, favori: false }])
  })

  it('retrouve le concept d’un défi par son module', async () => {
    const cat = structuredClone(index.catalogue)
    cat.concepts.find((k) => k.slug === 'produit-scalaire')!.module = 'DotProductPlayground'
    const app2 = await construireApp(contexte(db, indexer(cat)))
    const r = await app2.inject({ method: 'POST', url: '/api/events', payload: { type: 'defi', module: 'DotProductPlayground' } })
    const p = (await app2.inject({ url: '/api/progress', headers: { cookie: cookieDe(r) } })).json()
    expect(p.concepts[0]).toMatchObject({ slug: 'produit-scalaire', defi: true })
    await app2.close()
  })

  it('oublie un visiteur', async () => {
    const r = await app.inject({ method: 'PUT', url: '/api/progress', payload: { concepts: [{ slug: 'uv-mapping', vu: true }] } })
    const cookie = cookieDe(r)
    expect((await app.inject({ method: 'DELETE', url: '/api/progress', headers: { cookie } })).statusCode).toBe(204)
    expect((await app.inject({ url: '/api/progress', headers: { cookie } })).json().concepts).toEqual([])
  })

  it('enregistre les retours et les réserve à l’administrateur', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/feedback', payload: { slug: 'lerp' } })).statusCode).toBe(400)
    expect((await app.inject({ method: 'POST', url: '/api/feedback', payload: { slug: 'nexiste-pas', utile: true } })).statusCode).toBe(404)
    expect((await app.inject({ method: 'POST', url: '/api/feedback', payload: { slug: 'lerp', utile: true } })).statusCode).toBe(201)
    expect(
      (await app.inject({ method: 'POST', url: '/api/feedback', payload: { slug: 'lerp', utile: false, message: 'La formule est fausse.' } })).statusCode,
    ).toBe(201)

    expect((await app.inject('/api/feedback')).statusCode).toBe(404)
    process.env.ADMIN_TOKEN = 'secret-de-test'
    try {
      expect((await app.inject({ url: '/api/feedback', headers: { authorization: 'Bearer mauvais' } })).statusCode).toBe(404)
      const r = (await app.inject({ url: '/api/feedback', headers: { authorization: 'Bearer secret-de-test' } })).json()
      expect(r.bilan).toEqual([{ _id: 'lerp', utile: 1, inutile: 1, messages: 1 }])
      expect(r.retours[0].message).toBe('La formule est fausse.')
    } finally {
      delete process.env.ADMIN_TOKEN
    }
  })

  it('limite le débit des retours', async () => {
    const codes = []
    for (let i = 0; i < 12; i++) codes.push((await app.inject({ method: 'POST', url: '/api/feedback', payload: { slug: 'lerp', utile: true } })).statusCode)
    expect(codes).toContain(429)
  })

  it('synchronise au démarrage puis sert les concepts proches', async () => {
    expect((await app.inject('/api/concepts/produit-scalaire/similaires')).statusCode).toBe(503)
    const v = fauxVectoriseur()
    const journal = { info() {}, warn() {}, error() {} }
    await synchroniserAuDemarrage(ctx, journal, { modele: v.modele, charger: async () => v })
    expect(ctx.sync.etat).toBe('ok')
    const r = (await app.inject('/api/concepts/produit-scalaire/similaires?n=3')).json()
    expect(r.proches).toHaveLength(3)
    expect(r.proches[0].score).toBeGreaterThanOrEqual(r.proches[2].score)
    expect((await app.inject('/api/health')).json()).toMatchObject({ mongo: 'not-configured', sync: 'ok', vecteurs: { concepts: index.catalogue.concepts.length } })
  })
})
