import { useEffect, useMemo, useState } from 'react'
import { envoyerEvenement } from '../lib/api'
import { chargerMoteur, rechercheLocale, rechercheServeur, type Moteur, type Resultat } from './moteur'

/** Délai sans frappe avant d'interroger le serveur (recherche par le sens). */
export const DELAI_SERVEUR_MS = 250
/** Délai sans frappe avant d'enregistrer la recherche : on ne garde pas chaque lettre. */
const DELAI_JOURNAL_MS = 1200

export type EtatRecherche = 'vide' | 'local' | 'serveur'

/**
 * Résultats d'une requête : ceux du navigateur tout de suite, puis ceux du serveur (texte + sens)
 * quand il répond. `choisir` enregistre le clic et son rang pour mesurer la qualité de la recherche.
 */
export function useRecherche(q: string, n = 8) {
  const [moteur, setMoteur] = useState<Moteur | null>(null)
  const [serveur, setServeur] = useState<{ q: string; resultats: Resultat[]; mode: string } | null>(null)

  useEffect(() => {
    let actif = true
    chargerMoteur().then(
      (m) => actif && setMoteur(m),
      () => {},
    )
    return () => {
      actif = false
    }
  }, [])

  const requete = q.trim()
  const locaux = useMemo(() => (moteur && requete ? rechercheLocale(moteur, requete, n) : []), [moteur, requete, n])
  const aJour = serveur && serveur.q === requete
  const resultats = aJour ? serveur.resultats : locaux

  useEffect(() => {
    if (!requete) return
    const ctrl = new AbortController()
    const t = setTimeout(async () => {
      const r = await rechercheServeur(requete, ctrl.signal, n)
      if (r && !ctrl.signal.aborted) setServeur({ q: requete, resultats: r.resultats, mode: r.mode })
    }, DELAI_SERVEUR_MS)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [requete, n])

  // Journal des recherches (anonyme) : une entrée par requête stable, avec son nombre de résultats.
  useEffect(() => {
    if (!requete || requete.length < 2) return
    const t = setTimeout(() => {
      void envoyerEvenement({ type: 'recherche', q: requete, resultats: resultats.length })
    }, DELAI_JOURNAL_MS)
    return () => clearTimeout(t)
    // Le nombre de résultats peut changer quand le serveur répond : on attend qu'il soit stable.
  }, [requete, resultats.length])

  const choisir = (slug: string) => {
    const rang = resultats.findIndex((r) => r.slug === slug) + 1
    if (requete && rang > 0) void envoyerEvenement({ type: 'clic-resultat', q: requete, slug, rang })
  }

  const etat: EtatRecherche = !requete ? 'vide' : aJour ? 'serveur' : 'local'
  return { resultats, etat, mode: aJour ? serveur.mode : null, pret: moteur !== null, choisir }
}
