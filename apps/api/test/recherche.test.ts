import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { fusionRRF } from '@3datr/core/recherche'
import type { FastifyInstance } from 'fastify'
import { construireApp, type Contexte } from '../src/app.js'
import { classerParSens, rechercher } from '../src/recherche.js'
import { texteConcept, vectoriseurLocal, type Vectoriseur } from '../src/vecteurs.js'
import { fauxVectoriseur, index } from './outils.js'

interface RequeteTest {
  q: string
  attendus: string[]
  sens?: boolean
}

const requetes = parse(readFileSync(join(import.meta.dirname, '../../../content/recherche/requetes-test.yaml'), 'utf8')) as RequeteTest[]

/** Rang (1 = premier) du meilleur concept attendu, ou null s'il n'est pas dans les résultats. */
const rang = (slugs: string[], attendus: string[]) => {
  const i = slugs.findIndex((s) => attendus.includes(s))
  return i < 0 ? null : i + 1
}

/** Échecs lisibles : « requête → obtenu a, b, c (attendu x) ». */
function verifier(resultats: { q: string; slugs: string[]; attendus: string[] }[]) {
  return resultats
    .filter((r) => (rang(r.slugs, r.attendus) ?? 99) > 3)
    .map((r) => `« ${r.q} » → ${r.slugs.slice(0, 5).join(', ') || 'rien'} (attendu ${r.attendus.join(' ou ')})`)
}

describe('jeu de requêtes test', () => {
  it('est cohérent avec le catalogue', () => {
    expect(requetes.length).toBeGreaterThanOrEqual(30)
    const inconnus = requetes.flatMap((r) => r.attendus.filter((s) => !index.parSlug.has(s)).map((s) => `${r.q} : ${s}`))
    expect(inconnus).toEqual([])
  })

  it('trouve le concept attendu dans les 3 premiers, recherche texte seule', async () => {
    const res = []
    for (const r of requetes.filter((x) => !x.sens)) {
      const rep = await rechercher(index, r.q, { n: 10 })
      res.push({ q: r.q, attendus: r.attendus, slugs: rep.resultats.map((x) => x.slug) })
    }
    expect(verifier(res)).toEqual([])
  })
})

describe('fusion et API', () => {
  it('fusionne deux classements par leurs rangs', () => {
    const f = fusionRRF([{ slugs: ['a', 'b', 'c'] }, { slugs: ['c', 'a', 'd'] }])
    expect(f.map((x) => x.slug)).toEqual(['a', 'c', 'b', 'd'])
  })

  it('garde seulement les concepts proches du meilleur par le sens', () => {
    const v = new Map([
      ['a', [1, 0]],
      ['b', [0.95, Math.sqrt(1 - 0.95 ** 2)]],
      ['c', [0.5, Math.sqrt(0.75)]],
    ])
    expect(classerParSens([1, 0], v).map((x) => x.slug)).toEqual(['a', 'b'])
  })

  let app: FastifyInstance
  const faux = fauxVectoriseur()
  const ctx: Contexte = { index, db: null, vecteurs: { modele: null, parSlug: new Map() }, sync: { etat: 'ok' } }
  beforeAll(async () => {
    const vecteurs = await faux.vectoriser(index.catalogue.concepts.map((c) => texteConcept(c, index.catalogue)))
    ctx.vecteurs = { modele: faux.modele, parSlug: new Map(index.catalogue.concepts.map((c, i) => [c.slug, vecteurs[i]])) }
    app = await construireApp(ctx)
  })
  afterAll(() => app.close())

  it('répond en texte seul sans modèle, avec extrait surligné et logiciels', async () => {
    const r = (await app.inject('/api/search?q=smothstep')).json()
    expect(r.mode).toBe('texte')
    expect(r.resultats[0]).toMatchObject({ slug: 'step-smoothstep', sources: ['texte'], niveau: expect.any(String) })
    expect(r.resultats[0].logiciels.length).toBeGreaterThan(0)
    const r2 = (await app.inject('/api/search?q=neige sur le dessus')).json()
    expect(r2.resultats[0].extrait.some((m: { surligne?: boolean }) => m.surligne)).toBe(true)
  })

  it('passe en hybride quand le modèle des vecteurs est là', async () => {
    ctx.vectoriseur = async () => faux as Vectoriseur
    const r = (await app.inject('/api/search?q=produit scalaire&n=5')).json()
    expect(r.mode).toBe('hybride')
    expect(r.resultats.length).toBeLessThanOrEqual(5)
    expect(r.resultats[0].slug).toBe('produit-scalaire')
    ctx.vectoriseur = undefined
  })

  it('valide la requête', async () => {
    expect((await app.inject('/api/search')).statusCode).toBe(400)
    expect((await app.inject(`/api/search?q=${'a'.repeat(201)}`)).statusCode).toBe(400)
  })
})

/**
 * Avec le vrai modèle multilingual-e5-small (en CI : RECHERCHE_SENS=1, modèle en cache).
 * Vérifie tout le jeu, y compris les requêtes qui n'ont aucun mot en commun avec leur fiche.
 */
describe.skipIf(process.env.RECHERCHE_SENS !== '1')('jeu de requêtes test, recherche hybride (vrai modèle)', () => {
  it('trouve le concept attendu dans les 3 premiers', { timeout: 300_000 }, async () => {
    const v = await vectoriseurLocal()
    const textes = index.catalogue.concepts.map((c) => texteConcept(c, index.catalogue))
    const vecteurs: number[][] = []
    for (let i = 0; i < textes.length; i += 16) vecteurs.push(...(await v.vectoriser(textes.slice(i, i + 16), 'passage')))
    const parSlug = new Map(index.catalogue.concepts.map((c, i) => [c.slug, vecteurs[i]]))

    const res = []
    const lignes = []
    const vidage: Record<string, [string, number][]> = {}
    for (const r of requetes) {
      const rep = await rechercher(index, r.q, { n: 10, vectoriseur: async () => v, vecteurs: { modele: v.modele, parSlug } })
      const slugs = rep.resultats.map((x) => x.slug)
      const [qv] = await v.vectoriser([r.q], 'query')
      const proches = [...parSlug]
        .map(([s, w]) => ({ s, c: w.reduce((a, x, k) => a + x * qv[k], 0) }))
        .sort((a, b) => b.c - a.c)
        .slice(0, 25)
      vidage[r.q] = proches.map((p) => [p.s, Math.round(p.c * 10000) / 10000])
      proches.splice(3)
      lignes.push(`${String(rang(slugs, r.attendus) ?? '-').padStart(2)}  ${r.q}  →  ${slugs.slice(0, 3).join(', ')}   [sens : ${proches.map((p) => `${p.s} ${p.c.toFixed(3)}`).join(', ')}]`)
      res.push({ q: r.q, attendus: r.attendus, slugs })
    }
    // Tableau des rangs et des similarités : sert à régler REGLAGES_SENS.
    console.log(lignes.join('\n'))
    // Similarités brutes, pour rejouer la fusion hors CI (sans le modèle) quand on règle REGLAGES_SENS.
    console.log(`VIDAGE-SENS ${JSON.stringify(vidage)}`)
    expect(verifier(res)).toEqual([])
  })
})

describe.skipIf(!process.env.MONGO_URL_TEST)('report-search-gaps', () => {
  it('liste les recherches sans résultat, sans clic et mal classées', async () => {
    const { baseDeTest } = await import('./outils.js')
    const { collections } = await import('../src/db.js')
    const { rapportLacunes, formaterRapport } = await import('../src/lacunes.js')
    const { db, fermer } = await baseDeTest()
    try {
      const c = collections(db)
      const date = new Date()
      await c.evenements.insertMany([
        { type: 'recherche', q: 'gel', resultats: 0, date },
        { type: 'recherche', q: 'gelatine', resultats: 0, date },
        { type: 'recherche', q: 'Gelatine', resultats: 0, date },
        { type: 'recherche', q: 'fresnel', resultats: 5, date },
        { type: 'clic-resultat', q: 'fresnel', slug: 'fresnel', rang: 1, date },
        { type: 'recherche', q: 'herbe vent', resultats: 4, date },
        { type: 'recherche', q: 'contour', resultats: 6, date },
        { type: 'clic-resultat', q: 'contour', slug: 'contours', rang: 5, date },
        { type: 'recherche', q: 'vieux', resultats: 0, date: new Date(Date.now() - 30 * 86_400_000) },
      ])
      const r = await rapportLacunes(c, 7)
      expect(r.recherches).toBe(6)
      expect(r.sansResultat).toEqual([{ q: 'gelatine', fois: 2 }])
      expect(r.sansClic).toEqual([{ q: 'herbe vent', fois: 1 }])
      expect(r.malClasses).toEqual([{ q: 'contour', slug: 'contours', rang: 5, fois: 1 }])
      expect(formaterRapport(r)).toContain('gelatine')
    } finally {
      await fermer()
    }
  })
})
