import type MiniSearch from 'minisearch'
import {
  chargerIndexRecherche,
  extraitSurligne,
  rechercherTexte,
  type DocRecherche,
  type FicheRecherche,
  type IndexRechercheJson,
  type MorceauExtrait,
} from '@3datr/core/recherche'

/**
 * Moteur de recherche du navigateur : l'index MiniSearch précalculé au build répond dès la
 * première lettre, même sans serveur ; /api/search ajoute ensuite le classement par le sens.
 */

export interface Resultat {
  slug: string
  titre: string
  resume?: string
  domaine: string
  couleur: string
  niveau: FicheRecherche['niveau']
  logiciels: FicheRecherche['logiciels']
  extrait?: MorceauExtrait[]
  /** Trouvé par les mots, par le sens, ou les deux (le sens n'existe que côté serveur). */
  sources: ('texte' | 'sens')[]
}

export interface Moteur {
  ms: MiniSearch<DocRecherche>
  fiches: Map<string, FicheRecherche>
  couleurs: Map<string, string>
  phrases: Record<string, string[]>
}

let promesse: Promise<Moteur> | null = null

/** Charge l'index une seule fois (environ 70 Ko compressés), au premier besoin. */
export function chargerMoteur(): Promise<Moteur> {
  promesse ??= fetch('/data/search-index.json')
    .then((r) => {
      if (!r.ok) throw new Error(`search-index.json : ${r.status}`)
      return r.json() as Promise<IndexRechercheJson>
    })
    .then((j) => ({
      ms: chargerIndexRecherche(j),
      fiches: new Map(j.fiches.map((f) => [f.slug, f])),
      couleurs: new Map(j.domaines.map((d) => [d.slug, d.couleur])),
      phrases: j.phrases,
    }))
  promesse.catch(() => {
    promesse = null
  })
  return promesse
}

export function rechercheLocale(m: Moteur, q: string, n = 8): Resultat[] {
  return rechercherTexte(m.ms, q, n).flatMap((r) => {
    const f = m.fiches.get(r.slug)
    if (!f) return []
    const extrait = extraitSurligne(m.phrases[r.slug] ?? [], q, r.termes) ?? undefined
    return [{ ...f, couleur: m.couleurs.get(f.domaine) ?? '#888888', sources: ['texte' as const], ...(extrait ? { extrait } : {}) }]
  })
}

export interface ReponseServeur {
  q: string
  mode: 'hybride' | 'texte'
  resultats: Resultat[]
}

/** Recherche hybride du serveur ; null si l'API ne répond pas (le site reste utilisable sans elle). */
export async function rechercheServeur(q: string, signal: AbortSignal, n = 8): Promise<ReponseServeur | null> {
  try {
    const r = await fetch(`/api/search?q=${encodeURIComponent(q)}&n=${n}`, { signal })
    if (!r.ok) return null
    return (await r.json()) as ReponseServeur
  } catch {
    return null
  }
}
