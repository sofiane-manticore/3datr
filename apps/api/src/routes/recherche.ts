import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { Contexte } from '../app.js'
import { rechercher } from '../recherche.js'

const requete = z.object({
  q: z.string().trim().min(1).max(200),
  n: z.coerce.number().int().min(1).max(30).default(8),
})

/**
 * GET /api/search?q= : recherche hybride (texte tolérant + sens, fusion RRF).
 * Le navigateur affiche déjà ses propres résultats texte ; il appelle cette route après 250 ms sans frappe.
 */
export const routesRecherche = (ctx: Contexte) => async (app: FastifyInstance) => {
  app.get('/api/search', { config: { rateLimit: { max: 240, timeWindow: '1 minute' } } }, async (req, reply) => {
    if (!ctx.index) return reply.code(503).send({ error: 'catalogue indisponible' })
    const q = requete.parse(req.query)
    const r = await rechercher(ctx.index, q.q, { n: q.n, vectoriseur: ctx.vectoriseur, vecteurs: ctx.vecteurs })
    reply.header('cache-control', 'public, max-age=60')
    return r
  })
}
