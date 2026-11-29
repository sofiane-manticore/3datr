import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { construireLiens, type Catalogue, type ConceptCompile, type Lien } from '@3datr/core'

/**
 * Catalogue compilé (catalog.json) chargé en mémoire, avec les index dont l'API a besoin.
 * C'est la source de vérité de l'API : MongoDB n'en garde qu'une copie indexée.
 */
export interface Index {
  catalogue: Catalogue
  parSlug: Map<string, ConceptCompile>
  /** Modules interactifs → slugs des concepts qui l'utilisent. */
  parModule: Map<string, string[]>
  /** Liens typés : tous, sortants et entrants par slug. */
  liens: Lien[]
  sortants: Map<string, Lien[]>
  entrants: Map<string, Lien[]>
  couleurs: Map<string, string>
}

export function indexer(catalogue: Catalogue): Index {
  const parSlug = new Map(catalogue.concepts.map((c) => [c.slug, c]))
  const parModule = new Map<string, string[]>()
  for (const c of catalogue.concepts) if (c.module) parModule.set(c.module, [...(parModule.get(c.module) ?? []), c.slug])
  const liens: Lien[] = construireLiens(catalogue.concepts)
  const sortants = new Map<string, Lien[]>()
  const entrants = new Map<string, Lien[]>()
  for (const l of liens) {
    sortants.set(l.from, [...(sortants.get(l.from) ?? []), l])
    entrants.set(l.to, [...(entrants.get(l.to) ?? []), l])
  }
  const couleurs = new Map(catalogue.domaines.map((d) => [d.slug, d.couleur]))
  return { catalogue, parSlug, parModule, liens, sortants, entrants, couleurs }
}

/** Cherche catalog.json : dans le site construit (production), sinon dans apps/web/public (développement). */
export function trouverCatalogue(webDist: string): string | null {
  const candidats = [
    process.env.CATALOGUE,
    join(webDist, 'data/catalog.json'),
    join(process.cwd(), 'apps/web/public/data/catalog.json'),
    join(process.cwd(), '../web/public/data/catalog.json'),
  ].filter((x): x is string => Boolean(x))
  return candidats.find((c) => existsSync(c)) ?? null
}

export function chargerCatalogue(chemin: string): Index {
  return indexer(JSON.parse(readFileSync(chemin, 'utf8')) as Catalogue)
}

/** Fiche courte d'un concept, pour les réponses de l'API. */
export function apercu(index: Index, slug: string) {
  const c = index.parSlug.get(slug)
  if (!c) return null
  return {
    slug: c.slug,
    titre: c.titre,
    ...(c.resume ? { resume: c.resume } : {}),
    domaine: c.domaine,
    chapitre: c.chapitre,
    niveau: c.niveau,
    statut: c.statut,
    couleur: index.couleurs.get(c.domaine) ?? '#888888',
  }
}
