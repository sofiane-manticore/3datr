import { randomUUID } from 'node:crypto'
import type { FastifyReply, FastifyRequest } from 'fastify'

/** Cookie de l'identifiant anonyme du visiteur : aucune donnée personnelle, juste un tirage aléatoire. */
export const COOKIE_VISITEUR = '3datr_v'
const DUREE_S = 60 * 60 * 24 * 400 // ~13 mois, la limite recommandée par la CNIL
const FORMAT = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

export function lireVisiteur(req: FastifyRequest): string | null {
  const v = req.cookies[COOKIE_VISITEUR]
  return v && FORMAT.test(v) ? v : null
}

/** Renvoie l'identifiant du visiteur, en le créant (et en posant le cookie) au besoin. */
export function assurerVisiteur(req: FastifyRequest, reply: FastifyReply): { id: string; nouveau: boolean } {
  const existant = lireVisiteur(req)
  const id = existant ?? randomUUID()
  // Le cookie est reposé à chaque écriture pour prolonger sa durée.
  reply.setCookie(COOKIE_VISITEUR, id, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: DUREE_S,
  })
  return { id, nouveau: !existant }
}
