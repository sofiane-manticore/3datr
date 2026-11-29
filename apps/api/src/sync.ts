import type { AnyBulkWriteOperation } from 'mongodb'
import type { Index } from './catalogue.js'
import { creerIndex, type Collections, type DocConcept, type DocEmbedding, type DocLien } from './db.js'
import { DIMENSIONS, empreinteTexte, texteConcept, type Vectoriseur } from './vecteurs.js'

export interface Journal {
  info(o: object | string, m?: string): void
  warn(o: object | string, m?: string): void
  error(o: object | string, m?: string): void
}

export interface BilanSync {
  hash: string
  concepts: { ajoutes: number; modifies: number; supprimes: number; total: number }
  liens: number
  vecteurs: { calcules: number; gardes: number; supprimes: number; erreur?: string }
  dureeMs: number
}

const TAILLE_LOT = 16

/** Modèle de vecteurs : son nom suffit pour savoir ce qui est à jour, il n'est chargé que s'il y a du travail. */
export interface SourceVecteurs {
  modele: string
  charger: () => Promise<Vectoriseur>
}

/**
 * sync-content : recopie le catalogue compilé dans MongoDB (collections concepts et links)
 * et calcule les vecteurs des concepts dont le texte a changé.
 * Idempotent : un second appel avec le même catalogue n'écrit rien et ne recalcule rien.
 */
export async function synchroniserContenu(
  c: Collections,
  index: Index,
  options: { vectoriseur?: SourceVecteurs; journal?: Journal } = {},
): Promise<BilanSync> {
  const debut = Date.now()
  const { catalogue } = index
  await creerIndex(c)

  // 1. Concepts : on compare les empreintes pour n'écrire que ce qui change.
  const existants = new Map((await c.concepts.find({}, { projection: { hash: 1 } }).toArray()).map((d) => [d._id, d.hash]))
  const maintenant = new Date()
  const ops: AnyBulkWriteOperation<DocConcept>[] = []
  let ajoutes = 0
  let modifies = 0
  for (const k of catalogue.concepts) {
    const avant = existants.get(k.slug)
    if (avant === k.hash) continue
    if (avant === undefined) ajoutes++
    else modifies++
    const doc: DocConcept = {
      _id: k.slug,
      slug: k.slug,
      titre: k.titre,
      domaine: k.domaine,
      chapitre: k.chapitre,
      niveau: k.niveau,
      statut: k.statut,
      logiciels: k.logiciels,
      usages: k.usages,
      nodes: k.nodes,
      ...(k.resume ? { resume: k.resume } : {}),
      ...(k.description ? { description: k.description } : {}),
      synonymes: k.synonymes,
      questions: k.questions,
      effets: k.effets,
      module: k.module,
      hash: k.hash,
      majLe: maintenant,
    }
    ops.push({ replaceOne: { filter: { _id: k.slug }, replacement: doc, upsert: true } })
  }
  const slugs = new Set(catalogue.concepts.map((k) => k.slug))
  const disparus = [...existants.keys()].filter((s) => !slugs.has(s))
  if (disparus.length) ops.push({ deleteMany: { filter: { _id: { $in: disparus } } } })
  if (ops.length) await c.concepts.bulkWrite(ops, { ordered: false })

  // 2. Liens : petite collection, remplacée seulement si le catalogue a changé.
  const meta = await c.meta.findOne({ _id: 'catalogue' })
  if (meta?.hash !== catalogue.hash || (await c.liens.estimatedDocumentCount()) !== index.liens.length) {
    const docs: DocLien[] = index.liens.map((l) => ({ _id: `${l.from}>${l.to}`, ...l }))
    await c.liens.deleteMany({})
    if (docs.length) await c.liens.insertMany(docs, { ordered: false })
  }
  await c.meta.updateOne(
    { _id: 'catalogue' },
    { $set: { hash: catalogue.hash, syncLe: new Date(), concepts: catalogue.concepts.length, liens: index.liens.length } },
    { upsert: true },
  )

  // 3. Vecteurs : seulement pour les textes nouveaux ou modifiés.
  const vecteurs: BilanSync['vecteurs'] = { calcules: 0, gardes: 0, supprimes: 0 }
  const suppr = await c.embeddings.deleteMany({ _id: { $nin: [...slugs] } })
  vecteurs.supprimes = suppr.deletedCount
  if (options.vectoriseur) {
    try {
      const { modele } = options.vectoriseur
      const deja = new Map(
        (await c.embeddings.find({}, { projection: { hash: 1 } }).toArray()).map((d) => [d._id, d.hash]),
      )
      const aFaire = catalogue.concepts
        .map((k) => {
          const texte = texteConcept(k, catalogue)
          return { slug: k.slug, texte, hash: empreinteTexte(texte, modele) }
        })
        .filter((x) => deja.get(x.slug) !== x.hash)
      vecteurs.gardes = catalogue.concepts.length - aFaire.length
      const v = aFaire.length ? await options.vectoriseur.charger() : null
      for (let i = 0; i < aFaire.length; i += TAILLE_LOT) {
        const lot = aFaire.slice(i, i + TAILLE_LOT)
        const sortie = await v!.vectoriser(lot.map((x) => x.texte), 'passage')
        const ops: AnyBulkWriteOperation<DocEmbedding>[] = lot.map((x, j) => {
          if (sortie[j]?.length !== DIMENSIONS) throw new Error(`vecteur de ${sortie[j]?.length} dimensions pour ${x.slug}`)
          return {
            replaceOne: {
              filter: { _id: x.slug },
              replacement: {
                _id: x.slug,
                slug: x.slug,
                hash: x.hash,
                modele,
                dimensions: DIMENSIONS,
                vecteur: sortie[j],
                majLe: new Date(),
              },
              upsert: true,
            },
          }
        })
        await c.embeddings.bulkWrite(ops, { ordered: false })
        vecteurs.calcules += lot.length
      }
    } catch (err) {
      vecteurs.erreur = err instanceof Error ? err.message : String(err)
      options.journal?.error({ err }, 'sync-content : calcul des vecteurs impossible')
    }
  }

  const bilan: BilanSync = {
    hash: catalogue.hash,
    concepts: { ajoutes, modifies, supprimes: disparus.length, total: catalogue.concepts.length },
    liens: index.liens.length,
    vecteurs,
    dureeMs: Date.now() - debut,
  }
  options.journal?.info({ bilan }, 'sync-content terminé')
  return bilan
}
