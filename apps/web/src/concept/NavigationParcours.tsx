import { Link } from 'react-router'
import { lienEtape, useParcoursDeLAdresse } from '../lib/parcours'
import { useConcept } from './contexte'

/** Le parcours suivi, si la page a été ouverte depuis un parcours (?parcours=<slug>) et que le concept en fait partie. */
function useParcoursSuivi() {
  const { parcours } = useConcept()
  const slug = useParcoursDeLAdresse()
  return slug ? (parcours.find((p) => p.slug === slug) ?? null) : null
}

/** Bandeau discret en haut de page : où l'on est dans le parcours. */
export function BandeauParcours() {
  const p = useParcoursSuivi()
  if (!p) return null
  return (
    <Link
      to={`/parcours/${p.slug}`}
      className="flex items-center gap-3 rounded-xl border border-accent/40 bg-accent/5 px-3 py-2 text-sm hover:bg-accent/10"
    >
      <span className="shrink-0 text-doux">Parcours</span>
      <span className="min-w-0 flex-1 truncate font-medium">{p.titre}</span>
      <span className="shrink-0 text-doux tabular-nums">
        étape {p.position} / {p.total}
      </span>
      <span className="hidden h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-surface-2 sm:block" aria-hidden="true">
        <span className="block h-full rounded-full bg-accent" style={{ width: `${(p.position / p.total) * 100}%` }} />
      </span>
    </Link>
  )
}

/** Étape précédente et suivante du parcours suivi, en bas de page. Null hors parcours. */
export function NavigationParcours() {
  const p = useParcoursSuivi()
  const { apercus } = useConcept()
  if (!p) return null
  const prec = p.precedent ? apercus[p.precedent] : null
  const suiv = p.suivant ? apercus[p.suivant] : null
  return (
    <nav aria-label={`Parcours ${p.titre}`} className="grid gap-3 sm:grid-cols-2">
      {prec ? (
        <Link to={lienEtape(p.slug, prec.slug)} prefetch="intent" className="rounded-xl border border-bord p-4 hover:bg-surface">
          <span className="text-xs text-doux">← Étape {p.position - 1}</span>
          <span className="mt-1 block font-medium">{prec.titre}</span>
        </Link>
      ) : (
        <Link to={`/parcours/${p.slug}`} className="rounded-xl border border-bord p-4 hover:bg-surface">
          <span className="text-xs text-doux">← Parcours</span>
          <span className="mt-1 block font-medium">{p.titre}</span>
        </Link>
      )}
      {suiv ? (
        <Link to={lienEtape(p.slug, suiv.slug)} prefetch="intent" className="rounded-xl border border-accent/50 bg-accent/5 p-4 text-right hover:bg-accent/10">
          <span className="text-xs text-doux">Étape {p.position + 1} sur {p.total} →</span>
          <span className="mt-1 block font-medium">{suiv.titre}</span>
        </Link>
      ) : (
        <Link to={`/parcours/${p.slug}`} className="rounded-xl border border-accent/50 bg-accent/5 p-4 text-right hover:bg-accent/10">
          <span className="text-xs text-doux">Dernière étape : retour au parcours →</span>
          <span className="mt-1 block font-medium">{p.titre}</span>
        </Link>
      )}
    </nav>
  )
}

/** Vrai quand la page est suivie dans un parcours : la navigation du chapitre s'efface alors. */
export const useDansUnParcours = () => useParcoursSuivi() !== null
