import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { NIVEAUX, type NoeudGraphe } from '@3datr/core'
import { LIBELLES_NIVEAUX } from '@3datr/core/sections'
import { type Filtres, filtresActifs } from './objectif'
import { Anneaux, PastilleDomaine } from '../concept/Pastilles'
import type { Focus } from './dessin'
import { useRecherche } from '../recherche/useRecherche'
import type { GrapheCarte } from './graphe'

interface Props {
  g: GrapheCarte
  vus: Set<string> | null
  zoom: number
  noeud: NoeudGraphe | null
  focus: Focus | null
  /** Vrai quand le concept affiché vient d'une recherche ou d'un appui, pas d'un survol. */
  selectionne: boolean
  domaineSurvole: string | null
  onRecherche: (slug: string) => void
  onDomaine: (slug: string) => void
  onSurvolDomaine: (slug: string | null) => void
  onZoom: (f: number) => void
  onRecentrer: () => void
  onFermer: () => void
  filtres: Filtres
  /** Concepts retenus par les filtres (null : tous). */
  filtre: Set<string> | null
  onFiltres: (f: Filtres) => void
  objectif: string | null
  /** Parcours visé quand l'objectif en est un. */
  parcours: { slug: string; titre: string } | null
  /** Étapes vers l'objectif, prérequis d'abord, objectif en dernier. */
  etapes: string[] | null
  onObjectif: (slug: string | null) => void
  onEtape: (slug: string) => void
}

const bouton =
  'grid size-9 place-items-center rounded-lg border border-bord bg-surface/85 text-texte backdrop-blur hover:bg-surface-2 active:scale-95'

/** Tout ce qui flotte au-dessus de la carte : recherche, légende des domaines, zoom, fiche du concept visé. */
export function Interface(p: Props) {
  const total = p.g.noeuds.length
  const nbVus = p.vus ? p.g.noeuds.filter((n) => p.vus!.has(n.slug)).length : 0

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col p-3 sm:p-4">
      <div className="flex flex-col items-start gap-2 sm:flex-row">
        <div className="flex w-full max-w-xs flex-col gap-2 sm:max-w-sm">
          <Recherche g={p.g} onChoix={p.onRecherche} />
          <BarreFiltres {...p} />
        </div>
        <div className="flex w-full flex-col items-stretch gap-2 sm:absolute sm:top-4 sm:right-4 sm:w-auto sm:items-end">
          <div className="pointer-events-auto hidden rounded-lg border border-bord bg-surface/85 px-3 py-2 text-xs text-doux backdrop-blur sm:block">
            <span className="font-semibold text-texte tabular-nums">{nbVus}</span> / {total} concepts vus
          </div>
          {p.objectif && p.etapes && <PanneauObjectif {...p} objectif={p.objectif} etapes={p.etapes} />}
        </div>
      </div>

      <div className="mt-auto flex items-end gap-3">
        <Legende {...p} />
        <div className="ml-auto flex flex-col items-end gap-3">
          {p.noeud && <Fiche {...p} noeud={p.noeud} />}
          <div className="pointer-events-auto flex flex-col gap-1.5">
            <button type="button" className={bouton} onClick={() => p.onZoom(1.6)} aria-label="Zoomer">
              <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            </button>
            <button type="button" className={bouton} onClick={() => p.onZoom(1 / 1.6)} aria-label="Dézoomer">
              <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true"><path d="M3 8h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            </button>
            <button type="button" className={bouton} onClick={p.onRecentrer} aria-label="Voir toute la carte" title="Voir toute la carte (0)">
              <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                <path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Recherche({ g, onChoix }: { g: GrapheCarte; onChoix: (slug: string) => void }) {
  const [q, setQ] = useState('')
  const [actif, setActif] = useState(0)
  // Même moteur que la barre Ctrl+K : mots tolérants tout de suite, puis le sens via l'API.
  const { resultats: trouves, choisir: noterClic } = useRecherche(q, 8)
  const parSlug = useMemo(() => new Map(g.noeuds.map((n) => [n.slug, n])), [g])
  const resultats = trouves.flatMap((r) => (parSlug.has(r.slug) ? [parSlug.get(r.slug)!] : []))
  const couleur = new Map(g.domaines.map((d) => [d.slug, d.couleur]))
  const choisir = (n: NoeudGraphe) => {
    noterClic(n.slug)
    onChoix(n.slug)
    setQ('')
  }
  return (
    <div className="pointer-events-auto relative w-full">
      <label className="flex items-center gap-2 rounded-lg border border-bord bg-surface/85 px-3 backdrop-blur focus-within:border-accent">
        <svg viewBox="0 0 16 16" className="size-4 shrink-0 text-doux" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
          <circle cx="7" cy="7" r="4.5" />
          <path d="m10.5 10.5 3 3" strokeLinecap="round" />
        </svg>
        <span className="sr-only">Chercher un concept sur la carte</span>
        <input
          type="search"
          value={q}
          placeholder="Chercher un concept…"
          className="h-9 w-full bg-transparent text-sm placeholder:text-doux"
          style={{ outline: 'none' }}
          onChange={(e) => {
            setQ(e.target.value)
            setActif(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') setActif((a) => Math.min(resultats.length - 1, a + 1))
            else if (e.key === 'ArrowUp') setActif((a) => Math.max(0, a - 1))
            else if (e.key === 'Enter' && resultats[actif]) choisir(resultats[actif])
            else if (e.key === 'Escape') setQ('')
            else return
            e.preventDefault()
          }}
          aria-controls="resultats-carte"
          aria-activedescendant={resultats[actif] ? `res-${resultats[actif].slug}` : undefined}
        />
      </label>
      {resultats.length > 0 && (
        <ul id="resultats-carte" role="listbox" className="absolute inset-x-0 top-11 z-10 overflow-hidden rounded-lg border border-bord bg-surface shadow-xl">
          {resultats.map((n, i) => (
            <li key={n.slug} id={`res-${n.slug}`} role="option" aria-selected={i === actif}>
              <button
                type="button"
                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm ${i === actif ? 'bg-surface-2' : ''}`}
                onMouseEnter={() => setActif(i)}
                onClick={() => choisir(n)}
              >
                <PastilleDomaine couleur={couleur.get(n.domaine) ?? '#888'} />
                <span className="truncate">{n.titre}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Legende({ g, onDomaine, onSurvolDomaine, domaineSurvole }: Props) {
  const [ouverte, setOuverte] = useState(false)
  const compte = useMemo(() => {
    const m = new Map<string, number>()
    for (const n of g.noeuds) m.set(n.domaine, (m.get(n.domaine) ?? 0) + 1)
    return m
  }, [g])
  return (
    <div className="pointer-events-auto max-w-[15rem] rounded-xl border border-bord bg-surface/85 p-2 text-sm backdrop-blur">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 px-1.5 py-1 text-xs font-semibold tracking-wider text-doux uppercase sm:pointer-events-none"
        onClick={() => setOuverte((o) => !o)}
        aria-expanded={ouverte}
      >
        {g.domaines.length} domaines
        <span className="sm:hidden" aria-hidden="true">{ouverte ? '▾' : '▸'}</span>
      </button>
      <ul className={`${ouverte ? 'block' : 'hidden'} mt-1 max-h-[45vh] overflow-y-auto sm:block`}>
        {g.domaines.map((d) => (
          <li key={d.slug}>
            <button
              type="button"
              className={`flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left hover:bg-surface-2 ${domaineSurvole === d.slug ? 'bg-surface-2' : ''}`}
              onClick={() => {
                onDomaine(d.slug)
                setOuverte(false)
              }}
              onMouseEnter={() => onSurvolDomaine(d.slug)}
              onMouseLeave={() => onSurvolDomaine(null)}
              onFocus={() => onSurvolDomaine(d.slug)}
              onBlur={() => onSurvolDomaine(null)}
            >
              <PastilleDomaine couleur={d.couleur} />
              <span className="min-w-0 flex-1 truncate">{d.titre}</span>
              <span className="text-xs text-doux tabular-nums">{compte.get(d.slug) ?? 0}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-2 hidden space-y-1.5 border-t border-bord px-1.5 pt-2 text-xs text-doux sm:block">
        <div className="flex items-center gap-2">
          <svg width="22" height="8" aria-hidden="true"><path d="M1 4h20" stroke="currentColor" strokeWidth="1.3" strokeDasharray="3 3" /></svg>
          se construit sur
        </div>
        <div className="flex items-center gap-2">
          <svg width="22" height="8" aria-hidden="true"><path d="M1 4h15" stroke="var(--accent)" strokeWidth="1.6" /><path d="M21 4l-6-3v6z" fill="var(--accent)" /></svg>
          prérequis (au survol)
        </div>
        <div className="flex items-center gap-2">
          <svg width="22" height="14" aria-hidden="true"><circle cx="11" cy="7" r="6" fill="currentColor" /><path d="m8.4 7.1 1.8 1.8 3.4-3.5" fill="none" stroke="var(--fond)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          concept déjà vu
        </div>
      </div>
      <Link to="/concepts" className="mt-1 block px-1.5 py-1 text-xs text-doux underline-offset-4 hover:text-texte hover:underline">
        Voir la liste complète
      </Link>
    </div>
  )
}

function Fiche({ g, noeud, focus, vus, selectionne, onFermer, objectif, onObjectif }: Props & { noeud: NoeudGraphe }) {
  const d = g.domaines.find((x) => x.slug === noeud.domaine)
  const chemin = focus?.chemin.size ?? 0
  const cheminVus = focus && vus ? [...focus.chemin].filter((s) => vus.has(s)).length : 0
  const suites = focus?.suites.size ?? 0
  const vu = vus?.has(noeud.slug)
  return (
    <div className="pointer-events-auto w-72 max-w-[calc(100vw-5.5rem)] rounded-xl border border-bord bg-surface/90 p-4 shadow-2xl backdrop-blur" aria-live="polite">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-xs text-doux">
            <PastilleDomaine couleur={d?.couleur ?? '#888'} className="size-2" />
            <span className="truncate">{d?.titre}</span>
          </div>
          <h2 className="mt-1 leading-snug font-semibold text-balance">{noeud.titre}</h2>
        </div>
        {selectionne && (
          <button type="button" onClick={onFermer} className="-mt-1 -mr-1 rounded p-1 text-doux hover:bg-surface-2 hover:text-texte" aria-label="Fermer">
            <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
          </button>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-doux">
        <span className="inline-flex items-center gap-1.5">
          <Anneaux niveau={noeud.niveau} /> {LIBELLES_NIVEAUX[noeud.niveau]}
        </span>
        {vu && <span className="text-texte">✓ Déjà vu</span>}
        {noeud.statut === 'brouillon' && <span>En rédaction</span>}
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg bg-surface-2 px-2.5 py-2">
          <dt className="text-doux">Pour y arriver</dt>
          <dd className="mt-0.5 font-semibold" style={{ color: 'var(--accent)' }}>
            {chemin === 0 ? 'Point de départ' : `${chemin} concept${chemin > 1 ? 's' : ''}`}
            {chemin > 0 && cheminVus > 0 && <span className="font-normal text-doux"> · {cheminVus} vus</span>}
          </dd>
        </div>
        <div className="rounded-lg bg-surface-2 px-2.5 py-2">
          <dt className="text-doux">Ouvre la voie à</dt>
          <dd className="mt-0.5 font-semibold" style={{ color: 'var(--v-vert)' }}>
            {suites === 0 ? 'Aboutissement' : `${suites} concept${suites > 1 ? 's' : ''}`}
          </dd>
        </div>
      </dl>
      {selectionne ? (
        <div className="mt-3 flex gap-2">
          <Link
            to={`/concepts/${noeud.slug}`}
            prefetch="intent"
            className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-fond hover:opacity-90"
          >
            Ouvrir le concept →
          </Link>
          {chemin > 0 && (
            <button
              type="button"
              onClick={() => onObjectif(objectif === noeud.slug ? null : noeud.slug)}
              aria-pressed={objectif === noeud.slug}
              title={objectif === noeud.slug ? 'Ne plus viser ce concept' : 'En faire mon objectif : la carte garde son chemin allumé'}
              className={`grid size-9 shrink-0 place-items-center rounded-lg border ${objectif === noeud.slug ? 'border-accent bg-accent/15 text-accent' : 'border-bord text-doux hover:text-texte'}`}
            >
              <IconeCible />
              <span className="sr-only">{objectif === noeud.slug ? 'Ne plus viser ce concept' : 'En faire mon objectif'}</span>
            </button>
          )}
        </div>
      ) : (
        <p className="mt-3 text-xs text-doux">Clique pour ouvrir le concept.</p>
      )}
    </div>
  )
}

function IconeCible({ className = 'size-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="8" cy="8" r="6" />
      <circle cx="8" cy="8" r="3" />
      <circle cx="8" cy="8" r="0.6" fill="currentColor" />
    </svg>
  )
}

const puce = (actif: boolean) =>
  `rounded-full border px-2.5 py-1 text-xs backdrop-blur transition ${
    actif ? 'border-accent bg-accent/15 font-semibold text-texte' : 'border-bord bg-surface/85 text-doux hover:text-texte'
  }`

/** Filtres de niveau et « à découvrir » : les concepts écartés s'estompent sans disparaître, la carte garde sa forme. */
function BarreFiltres({ filtres, filtre, onFiltres, g }: Props) {
  const basculer = (n: (typeof NIVEAUX)[number]) =>
    onFiltres({ ...filtres, niveaux: filtres.niveaux.includes(n) ? filtres.niveaux.filter((x) => x !== n) : [...filtres.niveaux, n] })
  return (
    <div className="pointer-events-auto flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrer la carte">
      {NIVEAUX.map((n) => (
        <button key={n} type="button" aria-pressed={filtres.niveaux.includes(n)} onClick={() => basculer(n)} className={`${puce(filtres.niveaux.includes(n))} inline-flex items-center gap-1.5`}>
          <Anneaux niveau={n} />
          {LIBELLES_NIVEAUX[n]}
        </button>
      ))}
      <button type="button" aria-pressed={filtres.aDecouvrir} onClick={() => onFiltres({ ...filtres, aDecouvrir: !filtres.aDecouvrir })} className={puce(filtres.aDecouvrir)}>
        À découvrir
      </button>
      {filtresActifs(filtres) && filtre && (
        <span className="px-1 text-xs text-doux" aria-live="polite">
          {filtre.size} / {g.noeuds.length}
        </span>
      )}
    </div>
  )
}

/** Mon objectif : la liste ordonnée des étapes, la prochaine mise en avant. */
function PanneauObjectif({ g, objectif, parcours, etapes, vus, onObjectif, onEtape }: Props & { objectif: string; etapes: string[] }) {
  const [ouvert, setOuvert] = useState(false)
  const cible = parcours ?? g.parSlug.get(objectif)
  if (!cible) return null
  const faits = etapes.filter((s) => vus?.has(s)).length
  const prochaine = etapes.find((s) => !vus?.has(s))
  const p = g.parSlug.get(prochaine ?? '')
  return (
    <div className="pointer-events-auto w-full rounded-xl border border-accent/50 bg-surface/90 p-3 text-sm shadow-xl backdrop-blur sm:w-72">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 text-accent">
          <IconeCible />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-doux">{parcours ? 'Mon parcours' : 'Mon objectif'}</p>
          {parcours ? (
            <Link to={`/parcours/${parcours.slug}`} className="font-semibold leading-snug hover:underline">
              {cible.titre}
            </Link>
          ) : (
            <p className="font-semibold leading-snug">{cible.titre}</p>
          )}
        </div>
        <button type="button" onClick={() => onObjectif(null)} className="-mt-1 -mr-1 rounded p-1 text-doux hover:bg-surface-2 hover:text-texte" aria-label={parcours ? 'Éteindre le parcours' : "Abandonner l'objectif"}>
          <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </button>
      </div>
      <div className="mt-2.5 flex items-center gap-2 text-xs text-doux">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={etapes.length} aria-valuenow={faits} aria-label="Étapes vues">
          <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${(faits / etapes.length) * 100}%` }} />
        </div>
        <span className="tabular-nums">
          {faits} / {etapes.length}
        </span>
      </div>
      {p ? (
        <button type="button" onClick={() => onEtape(p.slug)} className="mt-2.5 flex w-full items-center gap-2 rounded-lg bg-surface-2 px-2.5 py-2 text-left hover:bg-bord/60">
          <span className="text-xs text-doux">Prochaine étape</span>
          <span className="min-w-0 flex-1 truncate font-medium">{p.titre}</span>
          <span aria-hidden="true">→</span>
        </button>
      ) : (
        <p className="mt-2.5 rounded-lg bg-surface-2 px-2.5 py-2 text-xs">{parcours ? 'Parcours terminé' : 'Objectif atteint'} : toutes les étapes sont vues.</p>
      )}
      <button type="button" onClick={() => setOuvert((o) => !o)} aria-expanded={ouvert} className="mt-2 text-xs text-doux hover:text-texte">
        {ouvert ? 'Masquer' : 'Voir'} les {etapes.length} étapes {ouvert ? '▾' : '▸'}
      </button>
      {ouvert && (
        <ol className="mt-1.5 max-h-[30vh] space-y-0.5 overflow-y-auto">
          {etapes.map((s, i) => {
            const n = g.parSlug.get(s)
            if (!n) return null
            const vu = vus?.has(s)
            return (
              <li key={s}>
                <button
                  type="button"
                  onClick={() => onEtape(s)}
                  className={`flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-xs hover:bg-surface-2 ${s === prochaine ? 'bg-accent/10 font-semibold' : ''}`}
                >
                  <span className="w-5 shrink-0 text-right text-doux tabular-nums">{i + 1}.</span>
                  <span className={`min-w-0 flex-1 truncate ${vu ? 'text-doux line-through decoration-doux/50' : ''}`}>{n.titre}</span>
                  {vu && <span className="text-[var(--v-vert)]">✓</span>}
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
