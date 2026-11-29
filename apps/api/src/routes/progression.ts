import type { FastifyInstance } from 'fastify'
import type { AnyBulkWriteOperation } from 'mongodb'
import { z } from 'zod'
import type { Contexte } from '../app.js'
import type { Collections, DocProgression } from '../db.js'
import { assurerVisiteur, COOKIE_VISITEUR, lireVisiteur } from '../visiteur.js'
import { limite, sansBase, slugSchema } from './commun.js'

export interface EtatConcept {
  slug: string
  vu: boolean
  defi: boolean
  favori: boolean
}

export async function lireProgression(c: Collections, visiteur: string): Promise<EtatConcept[]> {
  const docs = await c.progression.find({ visiteur }).sort({ slug: 1 }).toArray()
  return docs.map((d) => ({ slug: d.slug, vu: Boolean(d.vuLe), defi: Boolean(d.defiLe), favori: Boolean(d.favori) }))
}

/** Marque un concept vu ou son défi réussi ; garde la première date. */
export function opMarquer(visiteur: string, slug: string, champs: { vu?: boolean; defi?: boolean; favori?: boolean }, quand = new Date()) {
  const min: Partial<Record<'vuLe' | 'defiLe', Date>> = {}
  if (champs.vu || champs.defi) min.vuLe = quand // un défi réussi implique la page vue
  if (champs.defi) min.defiLe = quand
  const set: Partial<DocProgression> = { majLe: quand }
  if (champs.favori !== undefined) set.favori = champs.favori
  return {
    updateOne: {
      filter: { visiteur, slug },
      // MongoDB refuse un opérateur vide : $min seulement s'il y a une date à poser.
      update: { ...(Object.keys(min).length ? { $min: min } : {}), $set: set, $setOnInsert: { visiteur, slug } },
      upsert: true,
    },
  } satisfies AnyBulkWriteOperation<DocProgression>
}

export async function toucherVisiteur(c: Collections, id: string) {
  const maintenant = new Date()
  await c.visiteurs.updateOne({ _id: id }, { $set: { derniereVisite: maintenant }, $setOnInsert: { creeLe: maintenant } }, { upsert: true })
}

const corpsPut = z.object({
  concepts: z
    .array(
      z.object({
        slug: slugSchema,
        vu: z.boolean().optional(),
        defi: z.boolean().optional(),
        favori: z.boolean().optional(),
      }),
    )
    .max(500),
})

/**
 * GET /api/progress    progression du visiteur (cookie anonyme), vide s'il n'en a pas
 * PUT /api/progress    fusionne une progression (ex. celle gardée dans le navigateur) et renvoie le total
 * DELETE /api/progress oublie le visiteur et sa progression
 */
export const routesProgression = (ctx: Contexte, c: Collections | null) => async (app: FastifyInstance) => {
  app.get('/api/progress', async (req, reply) => {
    reply.header('cache-control', 'private, no-store')
    const id = lireVisiteur(req)
    if (!c) return { enLigne: false, concepts: [] }
    if (!id) return { enLigne: true, concepts: [] }
    return { enLigne: true, concepts: await lireProgression(c, id) }
  })

  app.put('/api/progress', limite(30), async (req, reply) => {
    if (!c) return sansBase(reply)
    const corps = corpsPut.parse(req.body)
    const { id } = assurerVisiteur(req, reply)
    const connus = corps.concepts.filter((x) => ctx.index?.parSlug.has(x.slug) ?? true)
    const ops = connus
      .filter((x) => x.vu || x.defi || x.favori !== undefined)
      .map((x) => opMarquer(id, x.slug, x))
    await toucherVisiteur(c, id)
    if (ops.length) await c.progression.bulkWrite(ops, { ordered: false })
    reply.header('cache-control', 'private, no-store')
    return { enLigne: true, concepts: await lireProgression(c, id) }
  })

  app.delete('/api/progress', limite(10), async (req, reply) => {
    if (!c) return sansBase(reply)
    const id = lireVisiteur(req)
    if (id) {
      await c.progression.deleteMany({ visiteur: id })
      await c.visiteurs.deleteOne({ _id: id })
      await c.evenements.updateMany({ visiteur: id }, { $unset: { visiteur: '' } })
      await c.retours.updateMany({ visiteur: id }, { $unset: { visiteur: '' } })
    }
    reply.clearCookie(COOKIE_VISITEUR, { path: '/' })
    return reply.code(204).send()
  })
}
