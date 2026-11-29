import type MiniSearch from 'minisearch'
import {
  creerIndexRecherche,
  extraitSurligne,
  fusionRRF,
  phrasesConcept,
  rechercherTexte,
  type DocRecherche,
  type MorceauExtrait,
} from '@3datr/core/recherche'
import { apercu, type Index } from './catalogue.js'
import { similarite, type Vectoriseur } from './vecteurs.js'

/**
 * Recherche hybride côté serveur : le même classement texte que le navigateur (MiniSearch),
 * plus la recherche par le sens (requête vectorisée par multilingual-e5-small, comparée aux
 * 192 vecteurs en mémoire), fusionnés par Reciprocal Rank Fusion.
 * Réglages choisis sur le jeu de requêtes test avec le vrai modèle (sortie VIDAGE-SENS de la CI).
 */

/** Réglages du classement par le sens, ajustés sur le jeu de requêtes test (content/recherche/requetes-test.yaml). */
export const REGLAGES_SENS = {
  /** Nombre de concepts proches gardés avant fusion. */
  candidats: 8,
  /** Similarité cosinus minimale : en dessous, e5 rapproche des textes sans rapport. */
  seuil: 0.8,
  /** On garde les concepts à moins de cet écart du meilleur : e5-small tasse ses scores entre 0,78 et 0,91. */
  ecartMax: 0.05,
  /** Poids du sens dans la fusion (le texte vaut 1) : un mot trouvé est plus sûr qu'un sens approché. */
  poids: 0.4,
} as const

/** Réglages du classement texte avant fusion. */
export const REGLAGES_TEXTE = {
  /** On écarte les résultats texte sous cette fraction du meilleur score (un seul mot commun trouvé au loin). */
  coupe: 0.1,
  max: 20,
} as const

/**
 * k de la fusion RRF. La valeur d'usage (60) écrase l'écart entre les premiers rangs ; avec 5,
 * le premier résultat texte garde l'avantage sur un concept qui sort moyennement dans les deux listes.
 */
export const K_FUSION = 5

export type Source = 'texte' | 'sens'

export interface ResultatRecherche {
  slug: string
  titre: string
  resume?: string
  domaine: string
  chapitre: string
  niveau: string
  statut: string
  couleur: string
  logiciels: string[]
  score: number
  /** Ce qui a fait sortir le résultat : les mots, le sens, ou les deux. */
  sources: Source[]
  /** Phrase de la fiche qui correspond, mots trouvés surlignés. */
  extrait?: MorceauExtrait[]
}

export interface ReponseRecherche {
  q: string
  /** hybride : texte + sens ; texte : vecteurs indisponibles (modèle pas prêt, EMBEDDINGS=off). */
  mode: 'hybride' | 'texte'
  resultats: ResultatRecherche[]
  dureeMs: number
}

interface Moteur {
  hash: string
  ms: MiniSearch<DocRecherche>
  phrases: Map<string, string[]>
}

let moteur: Moteur | null = null

function moteurPour(index: Index): Moteur {
  if (moteur?.hash !== index.catalogue.hash) {
    moteur = {
      hash: index.catalogue.hash,
      ms: creerIndexRecherche(index.catalogue.concepts, index.catalogue),
      phrases: new Map(index.catalogue.concepts.map((c) => [c.slug, phrasesConcept(c)])),
    }
  }
  return moteur
}

/** Petites requêtes répétées (frappe, retour arrière) : on garde les derniers vecteurs calculés. */
const cacheRequetes = new Map<string, number[]>()
const TAILLE_CACHE = 500

async function vecteurRequete(v: Vectoriseur, q: string): Promise<number[] | null> {
  const cle = `${v.modele}\0${q.toLowerCase()}`
  const deja = cacheRequetes.get(cle)
  if (deja) {
    cacheRequetes.delete(cle)
    cacheRequetes.set(cle, deja)
    return deja
  }
  const [x] = await v.vectoriser([q], 'query')
  if (!x) return null
  cacheRequetes.set(cle, x)
  if (cacheRequetes.size > TAILLE_CACHE) cacheRequetes.delete(cacheRequetes.keys().next().value!)
  return x
}

/** Classement par le sens : les concepts les plus proches de la requête, au-dessus du seuil. */
export function classerParSens(requete: number[], vecteurs: Map<string, number[]>, r = REGLAGES_SENS) {
  const tous = [...vecteurs].map(([slug, v]) => ({ slug, score: similarite(requete, v) })).sort((a, b) => b.score - a.score)
  const meilleur = tous[0]?.score ?? 0
  return tous.slice(0, r.candidats).filter((x) => x.score >= r.seuil && x.score >= meilleur - r.ecartMax)
}

export interface OptionsRecherche {
  n?: number
  /** Modèle pour vectoriser la requête ; absent = recherche texte seule. */
  vectoriseur?: () => Promise<Vectoriseur>
  /** Vecteurs des concepts (calculés par sync-content). */
  vecteurs?: { modele: string | null; parSlug: Map<string, number[]> }
}

export async function rechercher(index: Index, q: string, o: OptionsRecherche = {}): Promise<ReponseRecherche> {
  const debut = performance.now()
  const n = o.n ?? 8
  const m = moteurPour(index)
  const brut = rechercherTexte(m.ms, q, 30)
  const texte = brut.filter((t) => t.score >= REGLAGES_TEXTE.coupe * (brut[0]?.score ?? 0)).slice(0, REGLAGES_TEXTE.max)
  const termes = new Map(texte.map((t) => [t.slug, t.termes]))

  let sens: { slug: string; score: number }[] | null = null
  if (o.vectoriseur && o.vecteurs?.parSlug.size) {
    try {
      const v = await o.vectoriseur()
      // Vecteurs d'un autre modèle que celui de la requête : incomparables.
      if (v.modele === o.vecteurs.modele) {
        const x = await vecteurRequete(v, q)
        if (x) sens = classerParSens(x, o.vecteurs.parSlug)
      }
    } catch {
      sens = null
    }
  }

  const fusion = fusionRRF([
    { slugs: texte.map((t) => t.slug) },
    ...(sens ? [{ slugs: sens.map((s) => s.slug), poids: REGLAGES_SENS.poids }] : []),
  ], K_FUSION)
  const parSens = new Set(sens?.map((s) => s.slug) ?? [])
  const resultats = fusion.slice(0, n).flatMap(({ slug, score }): ResultatRecherche[] => {
    const a = apercu(index, slug)
    const c = index.parSlug.get(slug)
    if (!a || !c) return []
    const sources: Source[] = [...(termes.has(slug) ? (['texte'] as const) : []), ...(parSens.has(slug) ? (['sens'] as const) : [])]
    const extrait = extraitSurligne(m.phrases.get(slug) ?? [], q, termes.get(slug))
    return [{ ...a, logiciels: c.logiciels, score: Math.round(score * 10000) / 10000, sources, ...(extrait ? { extrait } : {}) }]
  })
  return { q, mode: sens ? 'hybride' : 'texte', resultats, dureeMs: Math.round(performance.now() - debut) }
}
