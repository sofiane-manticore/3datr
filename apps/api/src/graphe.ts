import type { Lien, TypeLien } from '@3datr/core'
import { apercu, type Index } from './catalogue.js'

/** Voisinage d'un concept jusqu'à `profondeur` liens, dans les deux sens. */
export function voisinage(index: Index, slug: string, profondeur: number, types?: TypeLien[]) {
  if (!index.parSlug.has(slug)) return null
  const garde = (l: Lien) => !types || types.includes(l.type)
  const distance = new Map([[slug, 0]])
  let front = [slug]
  for (let d = 1; d <= profondeur && front.length; d++) {
    const suivant: string[] = []
    for (const s of front) {
      for (const l of [...(index.sortants.get(s) ?? []), ...(index.entrants.get(s) ?? [])]) {
        if (!garde(l)) continue
        const autre = l.from === s ? l.to : l.from
        if (!distance.has(autre)) {
          distance.set(autre, d)
          suivant.push(autre)
        }
      }
    }
    front = suivant
  }
  const noeuds = [...distance].map(([s, d]) => ({ ...apercu(index, s)!, distance: d }))
  const liens = index.liens.filter((l) => garde(l) && distance.has(l.from) && distance.has(l.to))
  return { centre: slug, profondeur, noeuds, liens }
}

/** Prérequis directs d'un concept. */
const prerequisDe = (index: Index, slug: string) =>
  (index.entrants.get(slug) ?? []).filter((l) => l.type === 'prerequis').map((l) => l.from)

/**
 * Chemin d'apprentissage vers `vers`.
 * - Sans `depuis` : tous les prérequis (directs et indirects) dans un ordre où chacun vient après les siens,
 *   en sautant ceux déjà `connus`.
 * - Avec `depuis` : plus court chemin de prérequis de `depuis` à `vers` (null s'il n'y en a pas).
 */
export function chemin(index: Index, vers: string, depuis?: string, connus: Set<string> = new Set()) {
  if (!index.parSlug.has(vers) || (depuis && !index.parSlug.has(depuis))) return undefined
  if (depuis) {
    // Parcours en largeur en remontant les prérequis depuis la cible.
    const parent = new Map<string, string | null>([[vers, null]])
    const file = [vers]
    while (file.length) {
      const s = file.shift()!
      if (s === depuis) break
      for (const p of prerequisDe(index, s)) {
        if (parent.has(p)) continue
        parent.set(p, s)
        file.push(p)
      }
    }
    if (!parent.has(depuis)) return null
    const etapes: string[] = []
    for (let s: string | null = depuis; s; s = parent.get(s) ?? null) etapes.push(s)
    return etapes
  }
  // Tri topologique des ancêtres (parcours en profondeur, prérequis d'abord).
  const ordre: string[] = []
  const vus = new Set<string>()
  const visiter = (s: string) => {
    if (vus.has(s)) return
    vus.add(s)
    for (const p of [...prerequisDe(index, s)].sort()) visiter(p)
    if (!connus.has(s) || s === vers) ordre.push(s)
  }
  visiter(vers)
  return ordre
}

/** Jour calendaire à Paris (AAAA-MM-JJ) : le concept du jour change à minuit heure française. */
export function jourParis(date = new Date()): string {
  return new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

/** Concept du jour : stable sur la journée, tiré parmi les concepts publiés (ou tous s'il n'y en a aucun). */
export function conceptDuJour(index: Index, jour = jourParis()) {
  const publies = index.catalogue.concepts.filter((c) => c.statut === 'publie')
  const pool = (publies.length ? publies : index.catalogue.concepts).map((c) => c.slug).sort()
  if (!pool.length) return null
  // FNV-1a sur la date : même résultat pour tout le monde, sans état.
  let h = 0x811c9dc5
  for (const ch of jour) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0
  return { jour, concept: apercu(index, pool[h % pool.length])! }
}
