import type { FastifyInstance } from 'fastify'
import { TYPES_LIEN, type TypeLien } from '@3datr/core'
import { z } from 'zod'
import { apercu } from '../catalogue.js'
import { chemin, conceptDuJour, voisinage } from '../graphe.js'
import { similarite } from '../vecteurs.js'
import type { Contexte } from '../app.js'

export interface Vecteurs {
  modele: string | null
  parSlug: Map<string, number[]>
}

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80)

/** Routes en lecture seule calculées sur le catalogue en mémoire : pas besoin de MongoDB. */
export const routesConcepts = (ctx: Contexte) => async (app: FastifyInstance) => {
  app.addHook('onRequest', async (_req, reply) => {
    if (!ctx.index) return reply.code(503).send({ error: 'catalogue indisponible' })
  })

  app.get('/api/concepts/:slug/graph', async (req, reply) => {
    const p = z.object({ slug }).parse(req.params)
    const q = z
      .object({
        depth: z.coerce.number().int().min(1).max(3).default(2),
        types: z
          .string()
          .optional()
          .transform((s) => (s ? s.split(',').filter((t): t is TypeLien => (TYPES_LIEN as readonly string[]).includes(t)) : undefined)),
      })
      .parse(req.query)
    const r = voisinage(ctx.index!, p.slug, q.depth, q.types)
    if (!r) return reply.code(404).send({ error: 'concept inconnu' })
    reply.header('cache-control', 'public, max-age=300')
    return r
  })

  app.get('/api/path', async (req, reply) => {
    const q = z
      .object({
        to: slug,
        from: slug.optional(),
        connus: z
          .string()
          .optional()
          .transform((s) => new Set(s ? s.split(',').slice(0, 300) : [])),
      })
      .parse(req.query)
    const etapes = chemin(ctx.index!, q.to, q.from, q.connus)
    if (etapes === undefined) return reply.code(404).send({ error: 'concept inconnu' })
    if (etapes === null) return reply.code(404).send({ error: `${q.to} ne dépend pas de ${q.from}` })
    return { from: q.from ?? null, to: q.to, etapes: etapes.map((s) => apercu(ctx.index!, s)) }
  })

  app.get('/api/concept-of-the-day', async (_req, reply) => {
    const r = conceptDuJour(ctx.index!)
    if (!r) return reply.code(404).send({ error: 'catalogue vide' })
    reply.header('cache-control', 'public, max-age=600')
    return r
  })

  /** Concepts les plus proches par le sens (vecteurs e5). */
  app.get('/api/concepts/:slug/similaires', async (req, reply) => {
    const p = z.object({ slug }).parse(req.params)
    const q = z.object({ n: z.coerce.number().int().min(1).max(20).default(6) }).parse(req.query)
    if (!ctx.index!.parSlug.has(p.slug)) return reply.code(404).send({ error: 'concept inconnu' })
    const v = ctx.vecteurs.parSlug.get(p.slug)
    if (!v) return reply.code(503).send({ error: 'vecteurs pas encore calculés' })
    const proches = [...ctx.vecteurs.parSlug]
      .filter(([s]) => s !== p.slug)
      .map(([s, w]) => ({ s, score: similarite(v, w) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, q.n)
      .map(({ s, score }) => ({ ...apercu(ctx.index!, s)!, score: Math.round(score * 1000) / 1000 }))
    reply.header('cache-control', 'public, max-age=300')
    return { slug: p.slug, modele: ctx.vecteurs.modele, proches }
  })
}
