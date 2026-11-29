import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useVus } from '../lib/progression'
import type { Apercu, DonneesCarteLocale } from '../lib/types'
import { useConcept } from './contexte'
import { Anneaux, PastilleDomaine } from './Pastilles'

const TITRES_COLONNES: Record<number, string> = {
  [-2]: 'Bien avant',
  [-1]: 'À savoir avant',
  0: 'Ce concept',
  1: 'Ensuite',
  2: 'Plus loin',
}

/** Colonnes de la carte locale, chacune triée pour croiser le moins de flèches possible. */
export function ordonnerColonnes(d: DonneesCarteLocale, apercus: Record<string, Pick<Apercu, 'domaine' | 'titre'>>) {
  const parColonne = new Map<number, string[]>()
  for (const [s, c] of d.colonnes) parColonne.set(c, [...(parColonne.get(c) ?? []), s])
  const voisins = (s: string) => d.liens.flatMap(([a, b]) => (a === s ? [b] : b === s ? [a] : []))
  const rang = new Map<string, number>()
  const ranger = (c: number) => {
    const l = parColonne.get(c)
    if (!l) return
    const moyenne = (s: string) => {
      const r = voisins(s).flatMap((v) => (rang.has(v) ? [rang.get(v)!] : []))
      return r.length ? r.reduce((a, b) => a + b, 0) / r.length : Infinity
    }
    const cle = (s: string) => `${apercus[s]?.domaine ?? ''}|${apercus[s]?.titre ?? s}`
    l.sort((a, b) => moyenne(a) - moyenne(b) || cle(a).localeCompare(cle(b), 'fr'))
    l.forEach((s, i) => rang.set(s, i - (l.length - 1) / 2))
  }
  // Du centre vers l'extérieur : chaque colonne se range d'après la précédente.
  for (const c of [0, -1, 1, -2, 2]) ranger(c)
  return [...parColonne.keys()].sort((a, b) => a - b).map((c) => ({ colonne: c, slugs: parColonne.get(c)! }))
}

interface Trait {
  de: string
  vers: string
  d: string
}

/**
 * Carte locale d'un concept : ce qu'il faut savoir avant, à gauche, et ce qu'il ouvre, à droite.
 * Les concepts sont de vrais liens (pré-rendus, lisibles au clavier) ; les flèches se dessinent par-dessus une fois la page chargée.
 */
export function CarteLocale() {
  const { concept, apercus, carteLocale } = useConcept()
  const [profondeur, setProfondeur] = useState<1 | 2>(1)
  const [vise, setVise] = useState<string | null>(null)
  const vus = useVus()
  const zone = useRef<HTMLDivElement>(null)
  const grille = useRef<HTMLDivElement>(null)
  const blocs = useRef(new Map<string, HTMLElement>())
  const [traits, setTraits] = useState<Trait[]>([])
  const [taille, setTaille] = useState({ l: 0, h: 0 })

  const d = carteLocale?.[profondeur]
  const ici: Pick<Apercu, 'domaine' | 'titre'> = { domaine: concept.domaine, titre: concept.titre }
  const colonnes = useMemo(() => (d ? ordonnerColonnes(d, { ...apercus, [concept.slug]: ici }) : []), [d, apercus, concept.slug]) // eslint-disable-line react-hooks/exhaustive-deps
  const colonneDe = useMemo(() => new Map(d?.colonnes ?? []), [d])

  // Au survol d'un concept : seuls les chemins qui le relient au concept de la page restent allumés.
  const allumes = useMemo(() => {
    if (!d || !vise) return null
    const c = colonneDe.get(vise) ?? 0
    if (c === 0) return null
    const atteints = (depuis: string, sens: 1 | -1) => {
      const r = new Set([depuis])
      const pile = [depuis]
      while (pile.length) {
        const s = pile.pop()!
        for (const [a, b] of d.liens) {
          const [x, y] = sens === 1 ? [a, b] : [b, a]
          if (x === s && !r.has(y)) {
            r.add(y)
            pile.push(y)
          }
        }
      }
      return r
    }
    // Avant : ce qui part du concept survolé et mène au centre. Après : ce qui part du centre et mène au concept survolé.
    const [de, vers] = c < 0 ? [vise, concept.slug] : [concept.slug, vise]
    const aval = atteints(de, 1)
    const amont = atteints(vers, -1)
    return new Set([...aval].filter((s) => amont.has(s)))
  }, [d, vise, concept.slug, colonneDe])

  const mesurer = useCallback(() => {
    const z = zone.current
    if (!z || !d) return
    const r0 = z.getBoundingClientRect()
    const rect = (s: string) => {
      const e = blocs.current.get(s)
      if (!e) return null
      const r = e.getBoundingClientRect()
      return { x0: r.left - r0.left + z.scrollLeft, x1: r.right - r0.left + z.scrollLeft, y: r.top - r0.top + r.height / 2 }
    }
    const t: Trait[] = []
    for (const [a, b] of d.liens) {
      const ra = rect(a)
      const rb = rect(b)
      if (!ra || !rb) continue
      if (colonneDe.get(a) === colonneDe.get(b)) {
        // Deux concepts de la même colonne : petite boucle par la gauche.
        const x = Math.min(ra.x0, rb.x0)
        t.push({ de: a, vers: b, d: `M${x} ${ra.y} C${x - 18} ${ra.y} ${x - 18} ${rb.y} ${x - 3} ${rb.y}` })
        continue
      }
      const x0 = ra.x1
      const x1 = rb.x0 - 3
      const m = Math.max(16, (x1 - x0) / 2)
      t.push({ de: a, vers: b, d: `M${x0} ${ra.y} C${x0 + m} ${ra.y} ${x1 - m} ${rb.y} ${x1} ${rb.y}` })
    }
    setTraits(t)
    // Taille prise sur la grille, jamais sur la zone : le calque des flèches ne doit pas agrandir ce qu'il mesure,
    // sinon il garderait la taille de l'affichage à 2 pas après retour à 1 pas (barres de défilement fantômes).
    const gr = grille.current
    setTaille({ l: gr?.offsetWidth ?? 0, h: gr?.offsetHeight ?? 0 })
  }, [d, colonneDe])

  useLayoutEffect(() => {
    mesurer()
    const z = zone.current
    if (!z) return
    const ro = new ResizeObserver(mesurer)
    ro.observe(z)
    if (grille.current) ro.observe(grille.current)
    return () => ro.disconnect()
  }, [mesurer])

  if (!d) return null
  const nb = d.colonnes.length - 1
  const vide = nb === 0 && d.alternatives.length === 0
  const avant = d.colonnes.filter(([, c]) => c < 0).length
  const apres = d.colonnes.filter(([, c]) => c > 0).length

  const bloc = (s: string, centre = false) => {
    const a: Pick<Apercu, 'titre' | 'couleur' | 'niveau' | 'statut'> | undefined = centre
      ? { titre: concept.titre, couleur: 'var(--domaine)', niveau: concept.niveau, statut: concept.statut }
      : apercus[s]
    if (!a) return null
    const eteint = allumes ? !allumes.has(s) : false
    const vu = vus?.has(s)
    const contenu = (
      <>
        <span aria-hidden="true" className="absolute inset-y-2 left-1.5 w-[3px] rounded-full" style={{ background: a.couleur }} />
        <span className="block leading-snug">{a.titre}</span>
        <span className="mt-1 flex items-center gap-2 text-doux">
          <Anneaux niveau={a.niveau} />
          {vu && !centre && (
            <span className="inline-flex items-center gap-0.5 text-[var(--v-vert)]">
              <svg viewBox="0 0 16 16" className="size-3" aria-hidden="true">
                <path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
              vu
            </span>
          )}
        </span>
      </>
    )
    const classes = `relative block rounded-lg border py-2 pr-2.5 pl-4 text-left text-xs transition-opacity duration-150 sm:text-[0.8rem] ${
      eteint ? 'opacity-30' : ''
    }`
    if (centre)
      return (
        <div
          key={s}
          ref={(e) => void (e ? blocs.current.set(s, e) : blocs.current.delete(s))}
          className={`${classes} border-2 bg-surface-2 font-semibold`}
          style={{ borderColor: 'var(--domaine)' }}
          aria-current="page"
        >
          {contenu}
        </div>
      )
    return (
      <Link
        key={s}
        to={`/concepts/${s}`}
        prefetch="intent"
        ref={(e) => void (e ? blocs.current.set(s, e) : blocs.current.delete(s))}
        className={`${classes} border-bord bg-surface font-medium hover:border-[var(--accent)] focus-visible:border-[var(--accent)]`}
        onMouseEnter={() => setVise(s)}
        onMouseLeave={() => setVise(null)}
        onFocus={() => setVise(s)}
        onBlur={() => setVise(null)}
      >
        {contenu}
      </Link>
    )
  }

  return (
    <div className="rounded-2xl border border-bord p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h3 className="text-xs font-semibold tracking-wider text-doux uppercase">Carte locale</h3>
        <p className="text-xs text-doux">
          {avant} avant · {apres} après
        </p>
        <div role="radiogroup" aria-label="Profondeur de la carte locale" className="ml-auto inline-flex rounded-lg border border-bord p-0.5 text-xs">
          {([1, 2] as const).map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={profondeur === p}
              onClick={() => setProfondeur(p)}
              className={`rounded-md px-2.5 py-1 ${profondeur === p ? 'bg-surface-2 font-semibold text-texte' : 'text-doux hover:text-texte'}`}
            >
              {p === 1 ? '1 pas' : '2 pas'}
            </button>
          ))}
        </div>
        <Link to={`/?concept=${concept.slug}`} className="text-xs text-doux underline-offset-4 hover:text-texte hover:underline">
          Voir sur la grande carte →
        </Link>
      </div>

      {vide ? (
        <p className="mt-3 text-sm text-doux">Ce concept ne demande aucun prérequis et n'en ouvre pas encore d'autre : c'est un point de départ.</p>
      ) : (
        <div ref={zone} className="relative mt-4 overflow-x-auto pb-1">
          <svg className="pointer-events-none absolute top-0 left-0 overflow-visible" width={taille.l} height={taille.h} aria-hidden="true">
            <defs>
              <marker id="fleche-locale" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
                <path d="M0 0 8 4 0 8z" fill="context-stroke" />
              </marker>
            </defs>
            {traits.map((t) => {
              const actif = !allumes || (allumes.has(t.de) && allumes.has(t.vers))
              const versDroite = (colonneDe.get(t.vers) ?? 0) > 0
              return (
                <path
                  key={`${t.de}>${t.vers}`}
                  d={t.d}
                  fill="none"
                  stroke={versDroite ? 'var(--v-vert)' : 'var(--accent)'}
                  strokeWidth={actif && allumes ? 2 : 1.4}
                  strokeOpacity={actif ? 0.85 : 0.12}
                  markerEnd="url(#fleche-locale)"
                  className="transition-[stroke-opacity] duration-150"
                />
              )
            })}
          </svg>
          <div
            ref={grille}
            className="relative grid gap-x-4 sm:gap-x-8"
            style={{ gridTemplateColumns: `repeat(${colonnes.length}, minmax(6rem, 1fr))` }}
          >
            {colonnes.map(({ colonne, slugs }) => (
              <div key={colonne} className="flex min-w-0 flex-col">
                <p className={`mb-2 text-[0.7rem] font-medium tracking-wide uppercase ${colonne === 0 ? 'text-texte' : 'text-doux'}`}>
                  {TITRES_COLONNES[colonne]}
                </p>
                <ul className="flex flex-1 flex-col justify-center gap-2">
                  {slugs.map((s) => (
                    <li key={s}>{bloc(s, s === concept.slug)}</li>
                  ))}
                  {colonne === 0 && d.alternatives.length > 0 && (
                    <li className="mt-2">
                      <p className="mb-1.5 text-[0.7rem] text-doux">Autre chemin vers le même résultat</p>
                      <ul className="space-y-2">
                        {d.alternatives.map((s) => (
                          <li key={s} className="rounded-[0.6rem] border-2 border-double border-bord">
                            {bloc(s)}
                          </li>
                        ))}
                      </ul>
                    </li>
                  )}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {!vide && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.7rem] text-doux">
          <span className="inline-flex items-center gap-1.5">
            <svg width="22" height="8" aria-hidden="true">
              <path d="M1 4h15" stroke="var(--accent)" strokeWidth="1.6" />
              <path d="M21 4l-6-3v6z" fill="var(--accent)" />
            </svg>
            à connaître avant
          </span>
          <span className="inline-flex items-center gap-1.5">
            <svg width="22" height="8" aria-hidden="true">
              <path d="M1 4h15" stroke="var(--v-vert)" strokeWidth="1.6" />
              <path d="M21 4l-6-3v6z" fill="var(--v-vert)" />
            </svg>
            s'appuie sur ce concept
          </span>
          <span className="inline-flex items-center gap-1.5">
            <PastilleDomaine couleur="var(--doux)" className="size-2" /> survole un concept pour suivre son chemin
          </span>
        </div>
      )}
    </div>
  )
}
