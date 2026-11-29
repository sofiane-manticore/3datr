import Fastify, { type FastifyInstance } from 'fastify'
import fastifyCookie from '@fastify/cookie'
import fastifyRateLimit from '@fastify/rate-limit'
import type { Db } from 'mongodb'
import { ZodError } from 'zod'
import type { Index } from './catalogue.js'
import { collections, pingMongo } from './db.js'
import { routesConcepts } from './routes/concepts.js'
import { routesEvenements } from './routes/evenements.js'
import { routesProgression } from './routes/progression.js'
import { routesRecherche } from './routes/recherche.js'
import { routesRetours } from './routes/retours.js'
import type { Vecteurs } from './routes/concepts.js'
import type { Vectoriseur } from './vecteurs.js'

export interface Contexte {
  /** Catalogue en mémoire ; null si catalog.json est introuvable. */
  index: Index | null
  db: Db | null
  /** Vecteurs des concepts en mémoire, remplis après sync-content. */
  vecteurs: Vecteurs
  /** État de la dernière synchronisation, pour /api/health. */
  sync: { etat: 'attente' | 'en-cours' | 'ok' | 'erreur'; bilan?: unknown; erreur?: string }
  /** Modèle qui vectorise les requêtes de /api/search ; absent = recherche texte seule. */
  vectoriseur?: () => Promise<Vectoriseur>
}

export async function construireApp(ctx: Contexte, options: { logger?: boolean } = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: options.logger ?? false, trustProxy: true, bodyLimit: 64 * 1024 })
  await app.register(fastifyCookie)
  await app.register(fastifyRateLimit, { global: false })

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ZodError) {
      return reply.code(400).send({ error: 'requête invalide', details: err.issues.map((i) => `${i.path.join('.')} : ${i.message}`) })
    }
    const statut = (err as { statusCode?: number }).statusCode ?? 500
    if (statut >= 500) req.log.error({ err }, 'erreur API')
    return reply.code(statut).send({ error: statut >= 500 ? 'erreur interne' : (err as Error).message })
  })

  app.get('/api/health', async () => ({
    status: 'ok',
    mongo: await pingMongo(),
    catalogue: ctx.index ? { hash: ctx.index.catalogue.hash, concepts: ctx.index.catalogue.concepts.length } : null,
    sync: ctx.sync.etat,
    vecteurs: { modele: ctx.vecteurs.modele, concepts: ctx.vecteurs.parSlug.size },
    recherche: ctx.vectoriseur && ctx.vecteurs.parSlug.size ? 'hybride' : 'texte',
  }))

  const c = ctx.db ? collections(ctx.db) : null
  await app.register(routesConcepts(ctx))
  await app.register(routesProgression(ctx, c))
  await app.register(routesEvenements(ctx, c))
  await app.register(routesRetours(ctx, c))
  await app.register(routesRecherche(ctx))
  return app
}
