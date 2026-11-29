import type { Avancement } from '../lib/parcours'

/** Barre de progression d'un parcours : étapes vues sur le total. */
export function BarreAvancement({ a, className = '' }: { a: Avancement; className?: string }) {
  return (
    <div className={`flex items-center gap-3 text-sm text-doux ${className}`}>
      <div
        className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={a.total}
        aria-valuenow={a.vus}
        aria-label="Étapes vues"
      >
        <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${(a.vus / a.total) * 100}%` }} />
      </div>
      <span className="shrink-0 tabular-nums">
        {a.vus} / {a.total} vues
        {a.defis > 0 && <> · {a.defis} défi{a.defis > 1 ? 's' : ''}</>}
      </span>
    </div>
  )
}

/** Bandeau des couleurs des domaines traversés par un parcours. */
export function BandeDomaines({ couleurs }: { couleurs: string[] }) {
  return (
    <span aria-hidden="true" className="flex h-1 overflow-hidden rounded-full">
      {couleurs.map((c) => (
        <span key={c} className="flex-1" style={{ background: c }} />
      ))}
    </span>
  )
}
