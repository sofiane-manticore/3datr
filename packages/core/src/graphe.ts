import type { Lien } from './catalog.js'

/**
 * Outils de graphe partagés par la carte, la carte locale des pages concept et la vue liste.
 * Un lien « prerequis » ou « suite » va toujours de ce qu'il faut savoir avant (from) vers ce qui en découle (to).
 */
export interface Relations {
  /** Prérequis directs de chaque concept. */
  avant: Map<string, string[]>
  /** Concepts qui s'appuient directement sur chaque concept. */
  apres: Map<string, string[]>
}

export const estApprentissage = (l: Pick<Lien, 'type'>) => l.type === 'prerequis' || l.type === 'suite'

export function relations(liens: Lien[]): Relations {
  const avant = new Map<string, string[]>()
  const apres = new Map<string, string[]>()
  const ajouter = (m: Map<string, string[]>, k: string, v: string) => {
    const l = m.get(k)
    if (!l) m.set(k, [v])
    else if (!l.includes(v)) l.push(v)
  }
  for (const l of liens) {
    if (!estApprentissage(l) || l.from === l.to) continue
    ajouter(avant, l.to, l.from)
    ajouter(apres, l.from, l.to)
  }
  return { avant, apres }
}

/** Concepts atteignables en `profondeur` pas au plus, dans un sens, avec leur distance (plus court chemin). */
function aPortee(m: Map<string, string[]>, depart: string, profondeur: number): Map<string, number> {
  const d = new Map<string, number>()
  let front = [depart]
  for (let k = 1; k <= profondeur && front.length; k++) {
    const suivant: string[] = []
    for (const s of front)
      for (const v of m.get(s) ?? []) {
        if (v === depart || d.has(v)) continue
        d.set(v, k)
        suivant.push(v)
      }
    front = suivant
  }
  return d
}

/** Longueur du plus long chemin de chaque nœud vers `cible` en restant dans `dans` (graphe sans cycle). */
function plusLongVers(m: Map<string, string[]>, cible: string, dans: Set<string>): Map<string, number> {
  const memo = new Map<string, number>()
  const calc = (s: string, pile: Set<string>): number => {
    if (s === cible) return 0
    const deja = memo.get(s)
    if (deja !== undefined) return deja
    if (pile.has(s)) return 1 // garde-fou si un cycle passait la validation
    pile.add(s)
    let best = -Infinity
    for (const v of m.get(s) ?? []) if (v === cible || dans.has(v)) best = Math.max(best, 1 + calc(v, pile))
    pile.delete(s)
    const r = Number.isFinite(best) ? best : 1
    memo.set(s, r)
    return r
  }
  for (const s of dans) calc(s, new Set())
  return memo
}

export interface CarteLocale {
  centre: string
  /**
   * Colonne de chaque concept : négative avant le concept (ses prérequis), positive après (ce qu'il ouvre), 0 pour lui-même.
   * Un prérequis est placé selon le plus long chemin qui le relie au centre, pour que les flèches aillent toujours vers la droite.
   */
  colonnes: Map<string, number>
  /** Alternatives du concept : même résultat par un autre chemin, affichées sous lui. */
  alternatives: string[]
  /** Liens de prérequis entre les concepts affichés. */
  liens: Lien[]
}

/** Le voisinage d'apprentissage d'un concept, jusqu'à `profondeur` pas avant et après. */
export function carteLocale(liens: Lien[], slug: string, profondeur: number): CarteLocale {
  const r = relations(liens)
  const amont = new Set(aPortee(r.avant, slug, profondeur).keys())
  const aval = new Set(aPortee(r.apres, slug, profondeur).keys())
  // Un concept à la fois avant et après signalerait un cycle : on le garde côté prérequis.
  for (const s of amont) aval.delete(s)
  const colonnes = new Map<string, number>([[slug, 0]])
  for (const [s, k] of plusLongVers(r.apres, slug, amont)) colonnes.set(s, -Math.min(profondeur, k))
  for (const [s, k] of plusLongVers(r.avant, slug, aval)) colonnes.set(s, Math.min(profondeur, k))
  const alternatives = [
    ...new Set(liens.filter((l) => l.type === 'alternative' && (l.from === slug || l.to === slug)).map((l) => (l.from === slug ? l.to : l.from))),
  ].filter((s) => !colonnes.has(s))
  return {
    centre: slug,
    colonnes,
    alternatives,
    liens: liens.filter((l) => estApprentissage(l) && colonnes.has(l.from) && colonnes.has(l.to)),
  }
}

/** Tous les prérequis d'un concept, directs et indirects. */
export function tousLesPrerequis(r: Relations, slug: string): Set<string> {
  return new Set(aPortee(r.avant, slug, Infinity).keys())
}

/**
 * Étapes pour atteindre `cible` : tous ses prérequis, chacun après les siens, puis la cible.
 * À ordre libre, les concepts les plus proches du domaine de départ passent d'abord (tri par slug pour rester stable).
 */
export function etapesVers(r: Relations, cible: string): string[] {
  const ordre: string[] = []
  const vus = new Set<string>()
  const visiter = (s: string) => {
    if (vus.has(s)) return
    vus.add(s)
    for (const p of [...(r.avant.get(s) ?? [])].sort()) visiter(p)
    ordre.push(s)
  }
  visiter(cible)
  return ordre
}
