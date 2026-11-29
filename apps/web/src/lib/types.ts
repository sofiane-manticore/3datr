import type { ConceptCompile, Niveau, Statut } from '@3datr/core'

/** Ce qu'il faut savoir d'un concept lié pour afficher sa pastille et sa bulle. */
export interface Apercu {
  slug: string
  titre: string
  resume?: string
  niveau: Niveau
  statut: Statut
  domaine: string
  couleur: string
}

export interface DonneesConcept {
  concept: ConceptCompile
  domaine: { slug: string; titre: string; couleur: string }
  chapitre: { slug: string; titre: string } | null
  /** Aperçus de tous les concepts que la page peut citer ou lister, par slug. */
  apercus: Record<string, Apercu>
  /** Parcours qui contiennent ce concept, avec sa position. */
  parcours: { slug: string; titre: string; position: number; total: number; precedent: string | null; suivant: string | null }[]
  /** Concepts voisins dans l'ordre du chapitre. */
  precedent: string | null
  suivant: string | null
  /** Voisinage d'apprentissage à un et deux pas (colonne négative : avant, positive : après). */
  carteLocale?: Record<1 | 2, DonneesCarteLocale>
  /** Page d'exemple du gabarit : pas une vraie fiche. */
  exemple?: boolean
}

export interface DonneesCarteLocale {
  colonnes: [slug: string, colonne: number][]
  alternatives: string[]
  /** Liens de prérequis entre concepts affichés : [avant, après]. */
  liens: [string, string][]
}

/** Une étape de parcours : l'aperçu du concept, plus ce qu'il faut pour la liste des étapes. */
export interface EtapeParcours extends Apercu {
  temps?: number
  /** Le concept a un module interactif (il en faut un pour être publié). */
  module: boolean
}

export interface DonneesParcours {
  slug: string
  titre: string
  description?: string
  etapes: EtapeParcours[]
  /** Prérequis directs des étapes qui ne sont pas dans le parcours : à connaître avant de commencer. */
  avant: Apercu[]
  /** Les autres parcours, pour continuer. */
  autres: ResumeParcours[]
}

export interface ResumeParcours {
  slug: string
  titre: string
  description?: string
  concepts: string[]
  publies: number
  /** Couleurs des domaines traversés, dans l'ordre de première apparition. */
  couleurs: string[]
}
