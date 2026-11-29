#!/usr/bin/env node
/**
 * sync-content à la main : recopie catalog.json dans MongoDB et calcule les vecteurs manquants.
 *   MONGO_URL=mongodb://… pnpm --filter @3datr/api sync-content [--sans-vecteurs]
 * Le serveur le lance aussi tout seul à chaque démarrage.
 */
import { resolve } from 'node:path'
import { chargerCatalogue, trouverCatalogue } from '../catalogue.js'
import { closeMongo, collections, connectMongo } from '../db.js'
import { synchroniserContenu } from '../sync.js'
import { sourceLocale } from '../demarrage.js'

const chemin = trouverCatalogue(resolve(process.env.WEB_DIST ?? 'apps/web/dist/client'))
if (!chemin) {
  console.error('catalog.json introuvable : lancer pnpm contenu:compiler')
  process.exit(1)
}
const db = await connectMongo(process.env.MONGO_URL)
if (!db) {
  console.error('MONGO_URL manquant')
  process.exit(1)
}
const journal = { info: () => {}, warn: console.warn, error: console.error }
const sansVecteurs = process.argv.includes('--sans-vecteurs')
const bilan = await synchroniserContenu(collections(db), chargerCatalogue(chemin), {
  vectoriseur: sansVecteurs ? undefined : sourceLocale(),
  journal,
})
console.log(JSON.stringify(bilan, null, 2))
await closeMongo()
process.exit(bilan.vecteurs.erreur ? 1 : 0)
