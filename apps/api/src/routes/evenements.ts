import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { Contexte } from '../app.js'
import type { Collections, DocEvenement } from '../db.js'
import { assurerVisiteur, lireVisiteur } from '../visiteur.js'
import { limite, moduleSchema, sansBase, slugSchema } from './commun.js'
import { opMarquer, toucherVisiteur } from './progression.js'

const requete = z.string().trim().min(1).max(200)

const evenement = z.discriminatedUnion('type', [
  /** Une recherche tapée (envoyée une fois la frappe arrêtée). */
  z.object({ type: z.literal('recherche'), q: requete, resultats: z.number().int().min(0).max(1000) }),
  /** Un résultat de recherche cliqué, avec son rang (1 = premier). */
  z.object({ type: z.literal('clic-resultat'), q: requete, slug: slugSchema, rang: z.number().int().min(1).max(1000) }),
  /** Une page concept ouverte. */
  z.object({ type: z.literal('vue'), slug: slugSchema }),
  /** Un défi de module réussi (événement navigateur 3datr:defi-reussi). */
  z.object({ type: z.literal('defi'), module: moduleSchema, slug: slugSchema.optional() }),
])

const corps = z.union([evenement, z.object({ evenements: z.array(evenement).min(1).max(20) })])

/**
 * POST /api/events : journal anonyme (recherches, clics, vues, défis), effacé au bout de 180 jours.
 * Une vue ou un défi met aussi à jour la progression du visiteur.
 */
export const routesEvenements = (ctx: Contexte, c: Collections | null) => async (app: FastifyInstance) => {
  app.post('/api/events', limite(120), async (req, reply) => {
    if (!c) return sansBase(reply)
    const b = corps.parse(req.body)
    const liste = 'evenements' in b ? b.evenements : [b]
    const marque = liste.some((e) => e.type === 'vue' || e.type === 'defi')
    // Le cookie n'est posé que si l'événement touche la progression.
    const visiteur = marque ? assurerVisiteur(req, reply).id : lireVisiteur(req)
    const date = new Date()
    const docs: DocEvenement[] = []
    const ops = []
    for (const e of liste) {
      const connu = (s?: string) => !s || !ctx.index || ctx.index.parSlug.has(s)
      if ('slug' in e && !connu(e.slug)) continue
      if (e.type === 'defi') {
        // Le défi vient d'un module : on retrouve son concept par la page ou par le catalogue.
        const slugs = e.slug ? [e.slug] : (ctx.index?.parModule.get(e.module) ?? [])
        for (const s of slugs) if (visiteur) ops.push(opMarquer(visiteur, s, { defi: true }, date))
        docs.push({ type: e.type, module: e.module, ...(slugs[0] ? { slug: slugs[0] } : {}), ...(visiteur ? { visiteur } : {}), date })
        continue
      }
      if (e.type === 'vue' && visiteur) ops.push(opMarquer(visiteur, e.slug, { vu: true }, date))
      docs.push({ ...e, ...(visiteur ? { visiteur } : {}), date })
    }
    if (docs.length) await c.evenements.insertMany(docs, { ordered: false })
    if (ops.length && visiteur) {
      await toucherVisiteur(c, visiteur)
      await c.progression.bulkWrite(ops, { ordered: false })
    }
    return reply.code(202).send({ enregistres: docs.length })
  })
}
