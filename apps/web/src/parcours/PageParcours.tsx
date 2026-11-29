import { Link, useNavigate } from 'react-router'
import { useObjectif } from '../carte/objectif'
import { Anneaux, PastilleDomaine } from '../concept/Pastilles'
import { PuceConcept } from '../concept/PuceConcept'
import { avancement, lienEtape, objectifParcours } from '../lib/parcours'
import { useDefis, useVus } from '../lib/progression'
import type { DonneesParcours, EtapeParcours } from '../lib/types'
import { BandeDomaines, BarreAvancement } from './Avancement'

/**
 * Page générique d'un parcours (content/parcours/<slug>.yaml) : les étapes dans l'ordre,
 * la progression du visiteur, la prochaine étape et le chemin allumé sur la carte.
 */
export function PageParcours({ d }: { d: DonneesParcours }) {
  const vus = useVus()
  const defis = useDefis()
  const slugs = d.etapes.map((e) => e.slug)
  const a = avancement(slugs, vus, defis)
  const prochaine = d.etapes.find((e) => e.slug === a.prochaine) ?? null
  const temps = d.etapes.reduce((t, e) => t + (e.temps ?? 0), 0)
  const publies = d.etapes.filter((e) => e.statut === 'publie').length
  const [objectif, setObjectif] = useObjectif()
  const navigate = useNavigate()
  const suivi = objectif === objectifParcours(d.slug)
  const couleurs = [...new Set(d.etapes.map((e) => e.couleur))]

  const allumer = () => {
    setObjectif(objectifParcours(d.slug))
    navigate(`/?parcours=${d.slug}`)
  }

  return (
    <main className="mx-auto max-w-4xl px-4 pt-10 sm:pt-14">
      <nav aria-label="Fil d'Ariane" className="text-sm text-doux">
        <Link to="/parcours" className="hover:text-texte hover:underline">
          Parcours
        </Link>
      </nav>
      <header className="mt-3">
        <h1 className="text-4xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl">{d.titre}</h1>
        {d.description && <p className="mt-4 max-w-2xl text-lg text-doux text-pretty">{d.description}</p>}
        <p className="mt-3 text-sm text-doux">
          {d.etapes.length} étapes{temps > 0 && <> · environ {temps} min</>}
          {publies < d.etapes.length && <> · {publies} rédigées, les autres arrivent</>}
        </p>
        <div className="mt-5 max-w-xl">
          <BandeDomaines couleurs={couleurs} />
        </div>

        <div className="mt-6 rounded-2xl border border-bord bg-surface p-4 sm:p-5">
          <BarreAvancement a={a} />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {prochaine ? (
              <Link
                to={lienEtape(d.slug, prochaine.slug)}
                prefetch="intent"
                className="inline-flex min-w-0 items-center gap-2 rounded-lg bg-accent px-4 py-2 font-semibold text-fond hover:opacity-90"
              >
                <span className="shrink-0">{a.commence ? 'Reprendre' : 'Commencer'} :</span>
                <span className="truncate">{prochaine.titre}</span>
                <span aria-hidden="true">→</span>
              </Link>
            ) : (
              <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm">Parcours terminé : toutes les étapes sont vues. Bravo !</p>
            )}
            <button
              type="button"
              onClick={suivi ? () => setObjectif(null) : allumer}
              aria-pressed={suivi}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${suivi ? 'border-accent bg-accent/15 text-texte' : 'border-bord text-doux hover:text-texte'}`}
            >
              <IconeChemin />
              {suivi ? 'Éteindre sur la carte' : 'Allumer sur la carte'}
            </button>
            {suivi && (
              <Link to={`/?parcours=${d.slug}`} className="text-sm text-doux underline underline-offset-4 hover:text-texte">
                Voir la carte
              </Link>
            )}
          </div>
        </div>
      </header>

      {d.avant.length > 0 && (
        <section className="mt-10" aria-labelledby="avant">
          <h2 id="avant" className="text-xs font-semibold tracking-wider text-doux uppercase">
            Utile à connaître avant
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {d.avant.map((x) => (
              <li key={x.slug}>
                <PuceConcept apercu={x} vu={vus?.has(x.slug)} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-10" aria-labelledby="etapes">
        <h2 id="etapes" className="text-2xl font-semibold tracking-tight">
          Les étapes
        </h2>
        <ol className="mt-6">
          {d.etapes.map((e, i) => (
            <Etape
              key={e.slug}
              e={e}
              n={i + 1}
              parcours={d.slug}
              vu={Boolean(vus?.has(e.slug))}
              defi={Boolean(defis?.has(e.slug))}
              prochaine={e.slug === a.prochaine}
              derniere={i === d.etapes.length - 1}
            />
          ))}
        </ol>
      </section>

      {d.autres.length > 0 && (
        <section className="mt-14" aria-labelledby="autres">
          <h2 id="autres" className="text-xs font-semibold tracking-wider text-doux uppercase">
            Autres parcours
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {d.autres.map((p) => (
              <li key={p.slug}>
                <Link to={`/parcours/${p.slug}`} prefetch="intent" className="inline-flex rounded-full border border-bord px-3 py-1 text-sm hover:bg-surface">
                  {p.titre}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}

function Etape({ e, n, parcours, vu, defi, prochaine, derniere }: { e: EtapeParcours; n: number; parcours: string; vu: boolean; defi: boolean; prochaine: boolean; derniere: boolean }) {
  const brouillon = e.statut === 'brouillon'
  return (
    <li className="relative flex gap-4 pb-6">
      {/* Le fil qui relie les étapes : plein jusqu'à la dernière vue. */}
      {!derniere && <span aria-hidden="true" className={`absolute top-9 bottom-0 left-[1.0625rem] w-0.5 ${vu ? 'bg-accent' : 'bg-bord'}`} />}
      <span
        className={`relative z-10 grid size-9 shrink-0 place-items-center rounded-full border-2 text-sm font-semibold tabular-nums ${
          vu ? 'border-accent bg-accent text-fond' : prochaine ? 'border-accent bg-fond text-accent' : 'border-bord bg-fond text-doux'
        }`}
      >
        {vu ? (
          <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
            <path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        ) : (
          n
        )}
        <span className="sr-only">{vu ? `Étape ${n}, vue` : `Étape ${n}`}</span>
      </span>
      <Link
        to={lienEtape(parcours, e.slug)}
        prefetch="intent"
        className={`-mt-1 min-w-0 flex-1 rounded-xl border p-3 transition hover:bg-surface ${prochaine ? 'border-accent/60 bg-accent/5' : 'border-transparent'}`}
      >
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <PastilleDomaine couleur={e.couleur} />
          <span className={`font-semibold ${brouillon ? 'text-texte/80' : ''}`}>{e.titre}</span>
          <Anneaux niveau={e.niveau} className="text-doux" />
          {prochaine && <span className="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-semibold text-accent">Prochaine étape</span>}
          {defi && <span className="rounded-full bg-[var(--v-vert)]/15 px-2 py-0.5 text-xs font-semibold text-[var(--v-vert)]">Défi réussi</span>}
          {brouillon && <span className="rounded-full border border-bord px-2 py-0.5 text-xs text-doux">En préparation</span>}
        </span>
        {e.resume && <span className="mt-1 block text-sm text-doux text-pretty">{e.resume}</span>}
        {(e.temps || e.module) && (
          <span className="mt-1.5 flex gap-3 text-xs text-doux">
            {e.module && <span>Module interactif</span>}
            {e.temps ? <span>{e.temps} min</span> : null}
          </span>
        )}
      </Link>
    </li>
  )
}

export function IconeChemin() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
      <circle cx="3" cy="12.5" r="1.8" fill="currentColor" />
      <circle cx="13" cy="3.5" r="1.8" fill="currentColor" />
      <path d="M4.5 11.5C8 10 5 6 8.5 5.5S11 4.5 11.6 4.2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="2 2" />
    </svg>
  )
}
