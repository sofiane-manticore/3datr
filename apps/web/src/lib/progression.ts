import { useCallback, useEffect, useState } from 'react'
import { envoyerEvenement, fusionnerProgression } from './api'

/**
 * Progression du visiteur : concepts vus et défis réussis.
 * Gardée dans le navigateur (lecture immédiate, fonctionne sans réseau) et synchronisée avec l'API,
 * qui la rattache à un identifiant anonyme en cookie. Lecture après le montage seulement,
 * pour que le HTML pré-rendu et l'hydratation concordent.
 */
const CLES = { vus: '3datr-vus', defis: '3datr-defis' } as const
type Liste = keyof typeof CLES
const EVENEMENT = '3datr-vus'

function lire(liste: Liste = 'vus'): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLES[liste]) ?? '[]')
    return Array.isArray(v) ? v.filter((s) => typeof s === 'string') : []
  } catch {
    return []
  }
}

function ajouter(liste: Liste, slugs: string[]): boolean {
  const avant = lire(liste)
  const nouveaux = slugs.filter((s) => !avant.includes(s))
  if (!nouveaux.length) return false
  try {
    localStorage.setItem(CLES[liste], JSON.stringify([...avant, ...nouveaux]))
    window.dispatchEvent(new Event(EVENEMENT))
  } catch {
    /* stockage indisponible : tant pis */
  }
  return true
}

/** Une seule vue envoyée par concept et par chargement de page. */
const vuesEnvoyees = new Set<string>()

export function marquerVu(slug: string) {
  ajouter('vus', [slug])
  if (vuesEnvoyees.has(slug)) return
  vuesEnvoyees.add(slug)
  void apresSynchro(() => envoyerEvenement({ type: 'vue', slug }))
}

/** Slug du concept affiché, d'après l'adresse /concepts/<slug>. */
function conceptCourant(): string | undefined {
  return /^\/concepts\/([a-z0-9-]+)\/?$/.exec(window.location.pathname)?.[1]
}

let synchro: Promise<unknown> | null = null

/**
 * Les envois attendent la première synchronisation : c'est elle qui pose le cookie du visiteur.
 * Sans cela, deux requêtes parties en même temps sans cookie créeraient deux visiteurs.
 */
function apresSynchro<T>(f: () => Promise<T>): Promise<T> {
  demarrerProgression()
  return (synchro ?? Promise.resolve()).then(f, f)
}

/**
 * À appeler une fois au chargement : fusionne la progression locale avec celle du serveur
 * (utile au premier passage, ou après un changement de navigateur), puis écoute les défis réussis.
 */
export function demarrerProgression() {
  if (synchro || typeof window === 'undefined') return

  const vus = lire('vus')
  const defis = lire('defis')
  const tous = [...new Set([...vus, ...defis])]
  synchro = fusionnerProgression(tous.map((slug) => ({ slug, vu: true, ...(defis.includes(slug) ? { defi: true } : {}) }))).then((r) => {
    if (!r) return
    ajouter('vus', r.concepts.filter((c) => c.vu).map((c) => c.slug))
    ajouter('defis', r.concepts.filter((c) => c.defi).map((c) => c.slug))
  })

  window.addEventListener('3datr:defi-reussi', (e) => {
    const module = (e as CustomEvent<{ module?: string }>).detail?.module
    if (!module) return
    const slug = conceptCourant()
    if (slug) ajouter('defis', [slug])
    void apresSynchro(() => envoyerEvenement({ type: 'defi', module, ...(slug ? { slug } : {}) }))
  })
}

function useListe(liste: Liste): Set<string> | null {
  const [valeur, setValeur] = useState<Set<string> | null>(null)
  const maj = useCallback(() => setValeur(new Set(lire(liste))), [liste])
  useEffect(() => {
    maj()
    window.addEventListener(EVENEMENT, maj)
    window.addEventListener('storage', maj)
    return () => {
      window.removeEventListener(EVENEMENT, maj)
      window.removeEventListener('storage', maj)
    }
  }, [maj])
  return valeur
}

export const useVus = () => useListe('vus')
export const useDefis = () => useListe('defis')

/** Petite préférence partagée entre les pages (ex. logiciel préféré pour les onglets). */
export function usePreference<T extends string>(cle: string, defaut: T): [T, (v: T) => void] {
  const [valeur, setValeur] = useState<T>(defaut)
  useEffect(() => {
    try {
      const v = localStorage.getItem(cle)
      if (v) setValeur(v as T)
    } catch {
      /* rien */
    }
    const ecouter = (e: Event) => setValeur((e as CustomEvent<T>).detail)
    window.addEventListener(`pref:${cle}`, ecouter)
    return () => window.removeEventListener(`pref:${cle}`, ecouter)
  }, [cle])
  const changer = useCallback(
    (v: T) => {
      setValeur(v)
      try {
        localStorage.setItem(cle, v)
      } catch {
        /* rien */
      }
      window.dispatchEvent(new CustomEvent(`pref:${cle}`, { detail: v }))
    },
    [cle],
  )
  return [valeur, changer]
}
