import type { Db } from 'mongodb'
import type { Contexte } from './app.js'
import { collections } from './db.js'
import { synchroniserContenu, type Journal, type SourceVecteurs } from './sync.js'
import { MODELE, vectoriseurLocal } from './vecteurs.js'

/** Les vecteurs sont activés par défaut ; EMBEDDINGS=off les coupe (ex. machine sans assez de mémoire). */
export const vecteursActives = () => !['off', '0', 'false'].includes((process.env.EMBEDDINGS ?? '').toLowerCase())

export const sourceLocale = (): SourceVecteurs | undefined => (vecteursActives() ? { modele: MODELE, charger: vectoriseurLocal } : undefined)

/** Recharge en mémoire les vecteurs du modèle courant. */
export async function chargerVecteurs(db: Db, ctx: Contexte, modele = MODELE) {
  const docs = await collections(db).embeddings.find({ modele }, { projection: { vecteur: 1 } }).toArray()
  ctx.vecteurs.modele = modele
  ctx.vecteurs.parSlug = new Map(docs.map((d) => [d._id, d.vecteur]))
}

/** sync-content au démarrage, en tâche de fond : le site répond pendant ce temps. */
export async function synchroniserAuDemarrage(
  ctx: Contexte,
  journal: Journal,
  vectoriseur: SourceVecteurs | undefined = sourceLocale(),
) {
  if (!ctx.db || !ctx.index) return
  ctx.sync.etat = 'en-cours'
  try {
    const bilan = await synchroniserContenu(collections(ctx.db), ctx.index, { vectoriseur, journal })
    await chargerVecteurs(ctx.db, ctx, vectoriseur?.modele)
    ctx.sync = { etat: bilan.vecteurs.erreur ? 'erreur' : 'ok', bilan, ...(bilan.vecteurs.erreur ? { erreur: bilan.vecteurs.erreur } : {}) }
  } catch (err) {
    ctx.sync = { etat: 'erreur', erreur: err instanceof Error ? err.message : String(err) }
    journal.error({ err }, 'sync-content a échoué')
  }
}
