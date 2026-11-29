import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { NIVEAUX } from '@3datr/core'
import { LIBELLES_NIVEAUX } from '@3datr/core/sections'
import { type Filtres, FILTRES_VIDES, filtresActifs, retenir } from '../carte/objectif'
import { useVus } from '../lib/progression'
import type { Route } from './+types/liste'
import { metaPage } from '../lib/meta'
import { apercu, lireCatalogue } from '../lib/catalogue.server'
import { Anneaux, PastilleDomaine } from '../concept/Pastilles'

/** Le sommaire des concepts par domaine et chapitre : la version texte de la carte, lisible au clavier et par les moteurs. */
export function loader() {
  const cat = lireCatalogue()
  const parSlug = new Map(cat.concepts.map((c) => [c.slug, c]))
  return {
    total: cat.concepts.length,
    publies: cat.concepts.filter((c) => c.statut === 'publie').length,
    parcours: cat.parcours.length,
    domaines: cat.domaines.map((d) => ({
      slug: d.slug,
      titre: d.titre,
      couleur: d.couleur,
      chapitres: d.chapitres.map((ch) => ({
        slug: ch.slug,
        titre: ch.titre,
        concepts: ch.concepts.map((s) => apercu(parSlug.get(s)!, cat)),
      })),
    })),
  }
}

export function meta() {
  return metaPage({ titre: 'Tous les concepts', description: 'Les concepts de 3DATR par domaine et chapitre.', chemin: '/concepts', indexer: true })
}

export default function Liste({ loaderData }: Route.ComponentProps) {
  const { total, publies, domaines, parcours } = loaderData
  const vus = useVus()
  const [filtres, setFiltres] = useState<Filtres>(FILTRES_VIDES)
  const tous = useMemo(() => domaines.flatMap((d) => d.chapitres.flatMap((ch) => ch.concepts)), [domaines])
  const retenus = useMemo(() => retenir(tous, filtres, vus), [tous, filtres, vus])
  const garde = (slug: string) => !retenus || retenus.has(slug)
  const nbVus = vus ? tous.filter((c) => vus.has(c.slug)).length : 0
  const puce = (actif: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition ${actif ? 'border-accent bg-accent/15 font-semibold' : 'border-bord text-doux hover:text-texte'}`
  return (
    <main className="mx-auto max-w-6xl px-4 pt-12 sm:pt-16">
      <section className="max-w-3xl">
        <h1 className="text-4xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl">Tous les concepts</h1>
        <p className="mt-5 text-lg text-doux text-pretty">
          Vecteurs, shaders, Geometry Nodes, bruits, UV, programmation : chaque concept est expliqué simplement, relié aux
          nodes de Blender et d'Unreal, et accompagné d'un module interactif pour se l'approprier.
        </p>
        <p className="mt-4 text-sm text-doux">
          {total} concepts en préparation dans {domaines.length} domaines et {parcours} parcours
          {publies > 0 ? `, dont ${publies} déjà rédigés` : ''}. <EtatApi />
        </p>
        <p className="mt-2 text-sm text-doux">
          C'est la version texte de la <Link to="/" className="underline underline-offset-4 hover:text-texte">carte</Link> : mêmes concepts, même ordre,
          lisible au clavier.{nbVus > 0 && <> Tu en as déjà vu <span className="font-semibold text-texte">{nbVus}</span>.</>}
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-2" role="group" aria-label="Filtrer la liste">
          {NIVEAUX.map((n) => {
            const actif = filtres.niveaux.includes(n)
            return (
              <button
                key={n}
                type="button"
                aria-pressed={actif}
                className={puce(actif)}
                onClick={() => setFiltres({ ...filtres, niveaux: actif ? filtres.niveaux.filter((x) => x !== n) : [...filtres.niveaux, n] })}
              >
                <Anneaux niveau={n} /> {LIBELLES_NIVEAUX[n]}
              </button>
            )
          })}
          <button type="button" aria-pressed={filtres.aDecouvrir} className={puce(filtres.aDecouvrir)} onClick={() => setFiltres({ ...filtres, aDecouvrir: !filtres.aDecouvrir })}>
            À découvrir
          </button>
          {filtresActifs(filtres) && retenus && (
            <span className="text-sm text-doux" aria-live="polite">
              {retenus.size} concept{retenus.size > 1 ? 's' : ''} sur {total}
            </span>
          )}
        </div>
      </section>

      <div className="mt-14 space-y-14">
        {domaines.map((d) => {
          const concepts = d.chapitres.flatMap((ch) => ch.concepts)
          if (!concepts.some((c) => garde(c.slug))) return null
          const vusDomaine = vus ? concepts.filter((c) => vus.has(c.slug)).length : 0
          return (
          <section key={d.slug} aria-labelledby={`domaine-${d.slug}`}>
            <h2 id={`domaine-${d.slug}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xl font-semibold tracking-tight sm:text-2xl">
              <PastilleDomaine couleur={d.couleur} className="size-3" />
              {d.titre}
              {vusDomaine > 0 && (
                <span className="text-sm font-normal text-doux tabular-nums">
                  {vusDomaine} / {concepts.length} vus
                </span>
              )}
            </h2>
            <div className="mt-5 grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
              {d.chapitres.map((ch) => ch.concepts.some((c) => garde(c.slug)) && (
                <div key={ch.slug}>
                  <h3 className="text-xs font-semibold tracking-wider text-doux uppercase">{ch.titre}</h3>
                  <ul className="mt-2 space-y-0.5">
                    {ch.concepts.filter((c) => garde(c.slug)).map((c) => (
                      <li key={c.slug}>
                        <Link
                          to={`/concepts/${c.slug}`}
                          prefetch="intent"
                          className="-mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-1 hover:bg-surface"
                        >
                          <span className={c.statut === 'brouillon' ? 'text-texte/80' : 'font-medium'}>{c.titre}</span>
                          <span className="flex shrink-0 items-center gap-2">
                            {vus?.has(c.slug) && (
                              <svg viewBox="0 0 16 16" className="size-3.5 text-[var(--v-vert)]" role="img" aria-label="déjà vu">
                                <path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                              </svg>
                            )}
                            <Anneaux niveau={c.niveau} className="text-doux" />
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
          )
        })}
      </div>
    </main>
  )
}

/** Petit témoin de l'API et de la base, utile tant que le site se construit. */
function EtatApi() {
  const [etat, setEtat] = useState<string | null>(null)
  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((h: { status: string; mongo: string }) => setEtat(h.status === 'ok' && h.mongo === 'ok' ? 'API et base en ligne.' : `API : ${h.status}, base : ${h.mongo}.`))
      .catch(() => setEtat(null))
  }, [])
  return etat ? <span>{etat}</span> : null
}
