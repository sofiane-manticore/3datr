import { createHash } from 'node:crypto'
import type { ConceptCompile, Catalogue } from '@3datr/core'

/**
 * Vecteurs sémantiques des concepts (recherche par le sens, étape 6).
 * Modèle multilingual-e5-small exécuté en local par Transformers.js : pas de service externe ni de clé API.
 * Le modèle e5 attend un préfixe « passage: » pour les textes indexés et « query: » pour les requêtes.
 */
export const MODELE = process.env.EMBEDDINGS_MODELE ?? 'Xenova/multilingual-e5-small'
export const DIMENSIONS = 384

export interface Vectoriseur {
  modele: string
  vectoriser(textes: string[], genre: 'passage' | 'query'): Promise<number[][]>
}

let promesse: Promise<Vectoriseur> | null = null

/** Charge le modèle une seule fois (téléchargé au premier appel puis gardé dans MODELES_DIR). */
export function vectoriseurLocal(): Promise<Vectoriseur> {
  promesse ??= (async () => {
    const { pipeline, env } = await import('@huggingface/transformers')
    if (process.env.MODELES_DIR) env.cacheDir = process.env.MODELES_DIR
    const extraire = await pipeline('feature-extraction', MODELE, { dtype: 'q8' })
    return {
      modele: MODELE,
      async vectoriser(textes, genre) {
        if (!textes.length) return []
        const sortie = await extraire(
          textes.map((t) => `${genre}: ${t}`),
          { pooling: 'mean', normalize: true },
        )
        return sortie.tolist() as number[][]
      },
    }
  })()
  promesse.catch(() => {
    promesse = null
  })
  return promesse
}

/** Texte vectorisé pour un concept : ce qui décrit son sens, du plus fort au plus faible. */
export function texteConcept(c: ConceptCompile, cat?: Catalogue): string {
  const domaine = cat?.domaines.find((d) => d.slug === c.domaine)
  const chapitre = domaine?.chapitres.find((ch) => ch.slug === c.chapitre)
  return [
    c.titre,
    c.synonymes.length ? `Aussi appelé : ${c.synonymes.join(', ')}.` : '',
    c.resume ?? '',
    c.description ?? '',
    c.questions.join(' '),
    c.effets.length ? `Effets : ${c.effets.join(', ')}.` : '',
    c.nodes.length ? `Nodes : ${c.nodes.join(', ')}.` : '',
    [domaine?.titre, chapitre?.titre].filter(Boolean).join(' · '),
  ]
    .map((s) => s.trim())
    .filter(Boolean)
    .join('\n')
}

export const empreinteTexte = (texte: string, modele: string) =>
  createHash('sha1').update(modele).update('\0').update(texte).digest('hex').slice(0, 16)

/** Produit scalaire de deux vecteurs normalisés = similarité cosinus. */
export function similarite(a: number[], b: number[]): number {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i] * b[i]
  return s
}
