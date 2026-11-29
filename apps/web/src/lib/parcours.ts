import { useEffect, useState } from 'react'

/**
 * Parcours guidés : une liste ordonnée de concepts (content/parcours/<slug>.yaml).
 * Ce fichier sert à la page du parcours, à la carte et aux pages concept.
 */

/** Un objectif de carte peut être un concept (son slug) ou un parcours entier (« parcours:<slug> »). */
const PREFIXE = 'parcours:'

export const objectifParcours = (slug: string) => `${PREFIXE}${slug}`

/** Slug du parcours visé, ou null si l'objectif est un simple concept. */
export function parcoursDeLObjectif(objectif: string | null): string | null {
  return objectif?.startsWith(PREFIXE) ? objectif.slice(PREFIXE.length) : null
}

export interface Avancement {
  total: number
  vus: number
  defis: number
  /** Première étape pas encore vue, ou null si tout est vu. */
  prochaine: string | null
  /** Vrai si au moins une étape a été vue : on « reprend » plutôt qu'on « commence ». */
  commence: boolean
}

export function avancement(etapes: string[], vus: Set<string> | null, defis: Set<string> | null): Avancement {
  const nbVus = vus ? etapes.filter((s) => vus.has(s)).length : 0
  return {
    total: etapes.length,
    vus: nbVus,
    defis: defis ? etapes.filter((s) => defis.has(s)).length : 0,
    prochaine: etapes.find((s) => !vus?.has(s)) ?? null,
    commence: nbVus > 0,
  }
}

/** Étapes voisines d'un concept dans un parcours. */
export function voisins(etapes: string[], slug: string): { position: number; precedent: string | null; suivant: string | null } {
  const i = etapes.indexOf(slug)
  return {
    position: i + 1,
    precedent: i > 0 ? etapes[i - 1]! : null,
    suivant: i >= 0 && i < etapes.length - 1 ? etapes[i + 1]! : null,
  }
}

/** Lien vers un concept vu depuis un parcours : la page concept affiche alors la navigation du parcours. */
export const lienEtape = (parcours: string, concept: string) => `/concepts/${concept}?parcours=${parcours}`

/**
 * Parcours suivi depuis l'adresse (?parcours=<slug>), lu après le montage seulement :
 * les pages sont pré-rendues sans paramètre, l'hydratation doit concorder.
 */
export function useParcoursDeLAdresse(): string | null {
  const [slug, setSlug] = useState<string | null>(null)
  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get('parcours')
    setSlug(s && /^[a-z0-9-]+$/.test(s) ? s : null)
  }, [])
  return slug
}
