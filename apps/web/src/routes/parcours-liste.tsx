import { Link } from 'react-router'
import type { Route } from './+types/parcours-liste'
import { lireCatalogue, resumeParcours } from '../lib/catalogue.server'
import { avancement } from '../lib/parcours'
import { useDefis, useVus } from '../lib/progression'
import { metaPage } from '../lib/meta'
import { BandeDomaines, BarreAvancement } from '../parcours/Avancement'

export function loader() {
  const cat = lireCatalogue()
  return { parcours: cat.parcours.map((p) => resumeParcours(p, cat)) }
}

export function meta() {
  return metaPage({
    titre: 'Parcours',
    description: 'Des suites de concepts dans le bon ordre pour apprendre un sujet de bout en bout : shaders procéduraux, Geometry Nodes, maths 3D…',
    chemin: '/parcours',
  })
}

/** Tous les parcours guidés, avec la progression du visiteur. */
export default function ListeParcours({ loaderData }: Route.ComponentProps) {
  const vus = useVus()
  const defis = useDefis()
  return (
    <main className="mx-auto max-w-6xl px-4 pt-12 sm:pt-16">
      <section className="max-w-3xl">
        <h1 className="text-4xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl">Parcours</h1>
        <p className="mt-5 text-lg text-doux text-pretty">
          Un parcours enchaîne les concepts dans le bon ordre pour aller d'un point de départ à un résultat concret. Chaque
          étape a son module interactif, et la carte peut garder le chemin allumé.
        </p>
      </section>
      <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {loaderData.parcours.map((p) => {
          const a = avancement(p.concepts, vus, defis)
          return (
            <li key={p.slug}>
              <Link to={`/parcours/${p.slug}`} prefetch="intent" className="flex h-full flex-col rounded-2xl border border-bord bg-surface p-5 transition hover:border-accent/60">
                <BandeDomaines couleurs={p.couleurs} />
                <h2 className="mt-4 text-lg font-semibold tracking-tight">{p.titre}</h2>
                {p.description && <p className="mt-1.5 flex-1 text-sm text-doux text-pretty">{p.description}</p>}
                <p className="mt-3 text-xs text-doux">
                  {p.concepts.length} étapes{p.publies < p.concepts.length && <> · {p.publies} rédigées</>}
                </p>
                {a.vus > 0 && <BarreAvancement a={a} className="mt-3 text-xs" />}
              </Link>
            </li>
          )
        })}
      </ul>
    </main>
  )
}
