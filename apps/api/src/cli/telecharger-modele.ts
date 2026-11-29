#!/usr/bin/env node
/**
 * Télécharge le modèle de vecteurs dans MODELES_DIR (utilisé par le Dockerfile, pour que
 * le conteneur n'ait rien à télécharger au démarrage) et vérifie qu'il produit 384 dimensions.
 */
import { DIMENSIONS, MODELE, vectoriseurLocal } from '../vecteurs.js'

const v = await vectoriseurLocal()
const [x] = await v.vectoriser(['produit scalaire de deux vecteurs'], 'query')
if (x?.length !== DIMENSIONS) {
  console.error(`${MODELE} : ${x?.length} dimensions au lieu de ${DIMENSIONS}`)
  process.exit(1)
}
console.log(`${MODELE} prêt (${DIMENSIONS} dimensions) dans ${process.env.MODELES_DIR ?? 'le cache par défaut'}`)
