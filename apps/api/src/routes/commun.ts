import type { FastifyReply } from 'fastify'
import { z } from 'zod'

export const slugSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80)
export const moduleSchema = z.string().regex(/^[A-Z][A-Za-z0-9]*$/).max(80)

export function sansBase(reply: FastifyReply) {
  return reply.code(503).send({ error: 'base de données indisponible' })
}

/** Limite par IP pour les routes qui écrivent. */
export const limite = (max: number) => ({ config: { rateLimit: { max, timeWindow: '1 minute' } } })
