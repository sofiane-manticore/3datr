import { timingSafeEqual } from 'node:crypto'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { Contexte } from '../app.js'
import type { Collections } from '../db.js'
import { lireVisiteur } from '../visiteur.js'
import { limite, sansBase, slugSchema } from './commun.js'

const corps = z
  .object({
    slug: slugSchema,
    utile: z.boolean().optional(),
    message: z.string().trim().max(2000).optional(),
    /** Adresse exacte de la page (avec l'état du module dans l'URL), pour reproduire un signalement. */
    page: z.string().max(1000).optional(),
  })
  .refine((r) => r.utile !== undefined || r.message, { message: 'indiquer utile ou un message' })

function estAdmin(req: FastifyRequest): boolean {
  const jeton = process.env.ADMIN_TOKEN
  if (!jeton) return false
  const recu = Buffer.from(req.headers.authorization?.replace(/^Bearer\s+/i, '') ?? '')
  const attendu = Buffer.from(jeton)
  return recu.length === attendu.length && timingSafeEqual(recu, attendu)
}

/**
 * POST /api/feedback  « Cette page m'a aidé » (utile oui ou non) et signalement d'erreur (message)
 * GET  /api/feedback  liste des retours, réservée à l'administrateur (en-tête Authorization: Bearer $ADMIN_TOKEN)
 */
export const routesRetours = (ctx: Contexte, c: Collections | null) => async (app: FastifyInstance) => {
  app.post('/api/feedback', limite(10), async (req, reply) => {
    if (!c) return sansBase(reply)
    const r = corps.parse(req.body)
    if (ctx.index && !ctx.index.parSlug.has(r.slug)) return reply.code(404).send({ error: 'concept inconnu' })
    const visiteur = lireVisiteur(req)
    await c.retours.insertOne({
      slug: r.slug,
      ...(r.utile !== undefined ? { utile: r.utile } : {}),
      ...(r.message ? { message: r.message } : {}),
      ...(r.page ? { page: r.page } : {}),
      ...(visiteur ? { visiteur } : {}),
      date: new Date(),
      traite: false,
    })
    return reply.code(201).send({ ok: true })
  })

  app.get('/api/feedback', async (req, reply) => {
    if (!estAdmin(req)) return reply.code(404).send({ error: 'not found' })
    if (!c) return sansBase(reply)
    const q = z
      .object({ slug: slugSchema.optional(), limit: z.coerce.number().int().min(1).max(500).default(100) })
      .parse(req.query)
    const filtre = q.slug ? { slug: q.slug } : {}
    const [retours, bilan] = await Promise.all([
      c.retours.find(filtre, { projection: { visiteur: 0 } }).sort({ date: -1 }).limit(q.limit).toArray(),
      c.retours
        .aggregate<{ _id: string; utile: number; inutile: number; messages: number }>([
          { $match: filtre },
          {
            $group: {
              _id: '$slug',
              utile: { $sum: { $cond: [{ $eq: ['$utile', true] }, 1, 0] } },
              inutile: { $sum: { $cond: [{ $eq: ['$utile', false] }, 1, 0] } },
              messages: { $sum: { $cond: [{ $gt: ['$message', null] }, 1, 0] } },
            },
          },
          { $sort: { inutile: -1, messages: -1 } },
        ])
        .toArray(),
    ])
    return { bilan, retours }
  })
}
