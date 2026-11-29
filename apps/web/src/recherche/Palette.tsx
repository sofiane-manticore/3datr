import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { LIBELLES_NIVEAUX, ONGLETS_LOGICIELS } from '@3datr/core/sections'
import type { MorceauExtrait } from '@3datr/core/recherche'
import { PastilleDomaine } from '../concept/Pastilles'
import type { Resultat } from './moteur'
import { useRecherche } from './useRecherche'

const EVENEMENT_OUVRIR = '3datr:ouvrir-recherche'

/** Ouvre la barre de recherche depuis n'importe où (bouton, raccourci, lien). */
export const ouvrirRecherche = (q = '') => window.dispatchEvent(new CustomEvent(EVENEMENT_OUVRIR, { detail: q }))

/** Exemples proposés quand la barre est vide : des demandes vagues, comme on les taperait. */
const EXEMPLES = ['neige seulement sur le dessus', 'bord brillant autour du personnage', 'rendre plus organique', 'smoothstep', 'texture étirée sur les côtés']

const estMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

/** Bouton de l'en-tête : ouvre la recherche et rappelle le raccourci. */
export function BoutonRecherche() {
  const [mac, setMac] = useState(false)
  useEffect(() => setMac(estMac()), [])
  return (
    <button
      type="button"
      onClick={() => ouvrirRecherche()}
      className="flex h-8 items-center gap-2 rounded-lg border border-bord bg-surface px-2.5 text-sm text-doux hover:text-texte sm:w-56"
      aria-label="Rechercher un concept"
      aria-keyshortcuts="Control+K Meta+K"
    >
      <Loupe />
      <span className="hidden sm:inline">Rechercher…</span>
      <kbd className="ml-auto hidden rounded border border-bord px-1.5 font-sans text-[11px] sm:inline">{mac ? '⌘' : 'Ctrl'} K</kbd>
    </button>
  )
}

/** Barre de recherche plein écran, ouverte partout avec Ctrl+K (⌘K sur Mac) ou « / ». */
export function PaletteRecherche() {
  const [ouverte, setOuverte] = useState(false)
  const [q, setQ] = useState('')
  const retour = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const ouvrir = (e: Event) => {
      retour.current = document.activeElement as HTMLElement | null
      setQ((e as CustomEvent<string>).detail ?? '')
      setOuverte(true)
    }
    const clavier = (e: KeyboardEvent) => {
      const cible = e.target as HTMLElement
      const saisie = cible.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(cible.tagName)
      if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        if (ouverte) setOuverte(false)
        else ouvrirRecherche()
      } else if (e.key === '/' && !saisie && !ouverte) {
        e.preventDefault()
        ouvrirRecherche()
      }
    }
    window.addEventListener(EVENEMENT_OUVRIR, ouvrir)
    window.addEventListener('keydown', clavier)
    return () => {
      window.removeEventListener(EVENEMENT_OUVRIR, ouvrir)
      window.removeEventListener('keydown', clavier)
    }
  }, [ouverte])

  const fermer = () => {
    setOuverte(false)
    retour.current?.focus?.()
  }

  if (!ouverte) return null
  return <Dialogue q={q} setQ={setQ} fermer={fermer} />
}

function Dialogue({ q, setQ, fermer }: { q: string; setQ: (q: string) => void; fermer: () => void }) {
  const navigate = useNavigate()
  const { resultats, etat, mode, pret, choisir } = useRecherche(q, 8)
  const [actif, setActif] = useState(0)
  const champ = useRef<HTMLInputElement>(null)
  const id = useId()

  useEffect(() => {
    champ.current?.focus()
    const avant = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = avant
    }
  }, [])
  useEffect(() => setActif(0), [q])
  useEffect(() => {
    if (actif >= resultats.length) setActif(Math.max(0, resultats.length - 1))
  }, [actif, resultats.length])

  const aller = (r: Resultat) => {
    choisir(r.slug)
    fermer()
    navigate(`/concepts/${r.slug}`)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-3 pt-[10vh] backdrop-blur-sm sm:pt-[12vh]" onMouseDown={fermer}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Rechercher un concept"
        className="flex max-h-[78vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-bord bg-surface shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <label className="flex items-center gap-3 border-b border-bord px-4">
          <Loupe />
          <span className="sr-only">Décris ce que tu cherches</span>
          <input
            ref={champ}
            type="search"
            value={q}
            placeholder="Décris ce que tu cherches, ex. « neige seulement sur le dessus »"
            className="h-14 w-full bg-transparent text-base placeholder:text-doux"
            style={{ outline: 'none' }}
            role="combobox"
            aria-expanded={resultats.length > 0}
            aria-controls={`${id}-liste`}
            aria-autocomplete="list"
            aria-activedescendant={resultats[actif] ? `${id}-${resultats[actif].slug}` : undefined}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') setActif((a) => Math.min(resultats.length - 1, a + 1))
              else if (e.key === 'ArrowUp') setActif((a) => Math.max(0, a - 1))
              else if (e.key === 'Enter' && resultats[actif]) aller(resultats[actif])
              else if (e.key === 'Escape') fermer()
              else return
              e.preventDefault()
            }}
          />
          <kbd className="hidden shrink-0 rounded border border-bord px-1.5 text-[11px] text-doux sm:inline">Échap</kbd>
        </label>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {etat === 'vide' ? (
            <div className="p-4 text-sm text-doux">
              <p className="mb-3">Tape un nom de concept, un node, ou décris simplement l'effet que tu veux obtenir.</p>
              <ul className="flex flex-wrap gap-2">
                {EXEMPLES.map((ex) => (
                  <li key={ex}>
                    <button type="button" className="rounded-full border border-bord px-3 py-1 text-texte hover:border-accent" onClick={() => setQ(ex)}>
                      {ex}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : resultats.length === 0 ? (
            <p className="p-4 text-sm text-doux" role="status">
              {!pret || etat === 'local' ? 'Recherche…' : `Aucun concept ne correspond à « ${q.trim()} » pour l'instant. Ta recherche est notée pour enrichir les fiches.`}
            </p>
          ) : (
            <ul id={`${id}-liste`} role="listbox" aria-label="Résultats" className="py-1.5">
              {resultats.map((r, i) => (
                <li key={r.slug} id={`${id}-${r.slug}`} role="option" aria-selected={i === actif}>
                  <a
                    href={`/concepts/${r.slug}`}
                    className={`block px-4 py-2.5 ${i === actif ? 'bg-surface-2' : ''}`}
                    onMouseMove={() => setActif(i)}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return choisir(r.slug)
                      e.preventDefault()
                      aller(r)
                    }}
                  >
                    <LigneResultat r={r} />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-center gap-3 border-t border-bord px-4 py-2 text-[11px] text-doux">
          <span className="hidden sm:inline">↑ ↓ pour choisir · Entrée pour ouvrir</span>
          <span className="ml-auto" aria-live="polite">
            {etat === 'serveur' && mode === 'hybride' ? 'Mots et sens' : etat === 'vide' ? '' : 'Mots'}
          </span>
        </div>
      </div>
    </div>
  )
}

function LigneResultat({ r }: { r: Resultat }) {
  const parSensSeul = r.sources.length === 1 && r.sources[0] === 'sens'
  return (
    <>
      <div className="flex items-center gap-2">
        <PastilleDomaine couleur={r.couleur} />
        <span className="truncate font-medium">{r.titre}</span>
        {parSensSeul && (
          <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] text-accent" title="Trouvé par le sens de ta phrase, sans mot en commun">
            par le sens
          </span>
        )}
        <span className="ml-auto hidden shrink-0 gap-1.5 text-[11px] text-doux sm:flex">
          <span>{LIBELLES_NIVEAUX[r.niveau]}</span>
          <span aria-hidden="true">·</span>
          <span>
            {ONGLETS_LOGICIELS.filter((o) => r.logiciels.includes(o.id))
              .map((o) => o.court)
              .join(', ')}
          </span>
        </span>
      </div>
      <p className="mt-0.5 line-clamp-2 pl-[18px] text-sm text-doux">{r.extrait ? <Extrait morceaux={r.extrait} /> : r.resume}</p>
    </>
  )
}

function Extrait({ morceaux }: { morceaux: MorceauExtrait[] }) {
  return (
    <>
      {morceaux.map((m, i) =>
        m.surligne ? (
          <mark key={i} className="rounded-sm bg-accent/20 px-0.5 text-texte">
            {m.t}
          </mark>
        ) : (
          <span key={i}>{m.t}</span>
        ),
      )}
    </>
  )
}

function Loupe() {
  return (
    <svg viewBox="0 0 16 16" className="size-4 shrink-0 text-doux" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="7" cy="7" r="4.5" />
      <path d="m10.5 10.5 3 3" strokeLinecap="round" />
    </svg>
  )
}
