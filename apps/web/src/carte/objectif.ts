import { useCallback, useEffect, useState } from 'react'
import type { Niveau, NoeudGraphe } from '@3datr/core'

/** Filtres de la carte et de la liste : niveaux retenus (vide = tous) et « à découvrir seulement ». */
export interface Filtres {
  niveaux: Niveau[]
  aDecouvrir: boolean
}

export const FILTRES_VIDES: Filtres = { niveaux: [], aDecouvrir: false }

export const filtresActifs = (f: Filtres) => f.niveaux.length > 0 || f.aDecouvrir

/** Slugs retenus par les filtres, ou null si aucun filtre n'est actif. */
export function retenir(noeuds: Pick<NoeudGraphe, 'slug' | 'niveau'>[], f: Filtres, vus: Set<string> | null): Set<string> | null {
  if (!filtresActifs(f)) return null
  return new Set(
    noeuds.filter((n) => (f.niveaux.length === 0 || f.niveaux.includes(n.niveau)) && (!f.aDecouvrir || !vus?.has(n.slug))).map((n) => n.slug),
  )
}

const CLE = '3datr-objectif'
const EVENEMENT = '3datr-objectif'

/**
 * Le concept que le visiteur s'est fixé comme objectif : la carte garde son chemin allumé
 * et propose la prochaine étape. Gardé dans le navigateur, lu après le montage.
 */
export function useObjectif(): [string | null, (slug: string | null) => void] {
  const [valeur, setValeur] = useState<string | null>(null)
  useEffect(() => {
    const lire = () => {
      try {
        setValeur(localStorage.getItem(CLE))
      } catch {
        /* rien */
      }
    }
    lire()
    window.addEventListener(EVENEMENT, lire)
    window.addEventListener('storage', lire)
    return () => {
      window.removeEventListener(EVENEMENT, lire)
      window.removeEventListener('storage', lire)
    }
  }, [])
  const changer = useCallback((slug: string | null) => {
    setValeur(slug)
    try {
      if (slug) localStorage.setItem(CLE, slug)
      else localStorage.removeItem(CLE)
      window.dispatchEvent(new Event(EVENEMENT))
    } catch {
      /* rien */
    }
  }, [])
  return [valeur, changer]
}
