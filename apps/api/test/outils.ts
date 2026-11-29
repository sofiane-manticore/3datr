import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { MongoClient, type Db } from 'mongodb'
import { chargerCatalogue, indexer } from '../src/catalogue.js'
import type { Catalogue } from '@3datr/core'
import type { Vectoriseur } from '../src/vecteurs.js'

const chemin = join(import.meta.dirname, '../../web/public/data/catalog.json')
if (!existsSync(chemin)) throw new Error('catalog.json absent : lancer pnpm contenu:compiler')
export const index = chargerCatalogue(chemin)

/** Copie modifiable du catalogue, pour simuler une évolution du contenu. */
export const copieCatalogue = (): Catalogue => structuredClone(index.catalogue)
export { indexer }

/** MongoDB de test : MONGO_URL_TEST (en CI, un service mongo:8). Sans lui, les tests base sont ignorés. */
export const URL_TEST = process.env.MONGO_URL_TEST

export async function baseDeTest(): Promise<{ db: Db; fermer: () => Promise<void> }> {
  const client = await new MongoClient(URL_TEST!).connect()
  const db = client.db(`3datr-test-${process.pid}-${Math.random().toString(36).slice(2, 8)}`)
  return {
    db,
    fermer: async () => {
      await db.dropDatabase()
      await client.close()
    },
  }
}

/** Faux modèle : vecteur déterministe de 384 dimensions à partir des mots du texte. */
export function fauxVectoriseur(): Vectoriseur & { appels: number; textes: number } {
  const v = {
    modele: 'faux-modele',
    appels: 0,
    textes: 0,
    async vectoriser(textes: string[]) {
      v.appels++
      v.textes += textes.length
      return textes.map((t) => {
        const x = new Array(384).fill(0)
        for (const mot of t.toLowerCase().split(/\W+/).filter(Boolean)) {
          let h = 0
          for (const ch of mot) h = (h * 31 + ch.charCodeAt(0)) >>> 0
          x[h % 384] += 1
        }
        const n = Math.hypot(...x) || 1
        return x.map((y) => y / n)
      })
    },
  }
  return v
}
