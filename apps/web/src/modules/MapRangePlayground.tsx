import { useEffect, useRef, useState } from 'react'
import { cssVariable } from '../briques/couleurs'
import { FormuleLive } from '../briques/FormuleLive'
import { clamp, formater, lerp } from '../briques/math'
import { defineModule } from '../briques/module'
import { graduations, TraceurCourbes } from '../briques/traceur/TraceurCourbes'

/* ------------------------------------------------------------------ calcul */

export type ModeMapRange = 'lineaire' | 'paliers' | 'smoothstep' | 'smootherstep'

export interface ReglagesMapRange {
  deMin: number
  deMax: number
  versMin: number
  versMax: number
  mode: ModeMapRange
  paliers: number
  ecreter: boolean
}

const diviser = (a: number, b: number) => (b === 0 ? 0 : a / b)
const lisse = (t: number) => t * t * (3 - 2 * t)
const tresLisse = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/** Le facteur t de la formule, avant le lerp vers la plage de sortie. */
export function facteurMapRange(x: number, r: Pick<ReglagesMapRange, 'deMin' | 'deMax' | 'mode' | 'paliers'>) {
  const { deMin, deMax, mode, paliers } = r
  const t = diviser(x - deMin, deMax - deMin)
  if (mode === 'lineaire') return t
  if (mode === 'paliers') return paliers > 0 ? Math.floor(t * (paliers + 1)) / paliers : 0
  // Smooth Step et Smoother Step sont toujours bornés, et Blender les retourne si From Min > From Max.
  const f = mode === 'smoothstep' ? lisse : tresLisse
  if (deMin === deMax) return x < deMin ? 0 : 1
  return deMin > deMax ? 1 - f(clamp((x - deMax) / (deMin - deMax), 0, 1)) : f(clamp(t, 0, 1))
}

/** Map Range du node Blender (mode Float), mêmes quatre interpolations et même Clamp. */
export function mapRangeBlender(x: number, r: ReglagesMapRange) {
  const y = lerp(r.versMin, r.versMax, facteurMapRange(x, r))
  if (!r.ecreter || r.mode === 'smoothstep' || r.mode === 'smootherstep') return y
  return clamp(y, Math.min(r.versMin, r.versMax), Math.max(r.versMin, r.versMax))
}

/* ------------------------------------------------------------- module */

const DOMAINE: [number, number] = [-1.5, 2]

const MODES = [
  { valeur: 'lineaire', libelle: 'Linear' },
  { valeur: 'paliers', libelle: 'Stepped' },
  { valeur: 'smoothstep', libelle: 'Smooth' },
  { valeur: 'smootherstep', libelle: 'Smoother' },
] as const

const borne = { type: 'nombre', min: DOMAINE[0], max: DOMAINE[1], pas: 0.01 } as const

/** Map Range : deux règles reliées par des fils, et la courbe de transfert en dessous. */
export default defineModule({
  id: 'MapRangePlayground',
  titre: 'Map Range : d’une plage à une autre',
  description: 'Fais glisser les bornes sur les deux règles et le point rose : les fils montrent où chaque valeur atterrit.',
  brique: 'traceur-courbes',
  hauteurVue: 'aspect-[4/5] sm:aspect-[4/3]',
  variables: {
    valeur: { ...borne, defaut: 0.25, couleur: 'rose', libelle: 'Value', symbole: 'x' },
    deMin: { ...borne, defaut: -1, couleur: 'orange', libelle: 'From Min', symbole: 'a' },
    deMax: { ...borne, defaut: 1, couleur: 'rouge', libelle: 'From Max', symbole: 'b' },
    versMin: { ...borne, defaut: 0, couleur: 'bleu', libelle: 'To Min', symbole: 'c' },
    versMax: { ...borne, defaut: 1, couleur: 'violet', libelle: 'To Max', symbole: 'd' },
    mode: { type: 'choix', defaut: 'lineaire', options: MODES, libelle: 'Interpolation' },
    paliers: { type: 'nombre', defaut: 4, min: 1, max: 10, pas: 1, libelle: 'Steps (mode Stepped)' },
    ecreter: { type: 'booleen', defaut: true, libelle: 'Clamp' },
  },
  presets: [
    { nom: 'Bruit −1…1 → 0…1', valeurs: { deMin: -1, deMax: 1, versMin: 0, versMax: 1, valeur: 0.25 } },
    { nom: 'Inverser', valeurs: { deMin: 0, deMax: 1, versMin: 1, versMax: 0, valeur: 0.3 } },
    { nom: 'Contraste', valeurs: { deMin: 0.35, deMax: 0.65, versMin: 0, versMax: 1, valeur: 0.5, mode: 'smoothstep' } },
    { nom: 'Paliers', valeurs: { deMin: 0, deMax: 1, versMin: 0, versMax: 1, valeur: 0.6, mode: 'paliers', paliers: 4 } },
  ],
  defi: {
    texte: 'sans toucher à To Min (0) ni à To Max (1), fais que l’entrée 0,4 donne 0 et que 0,6 donne 1.',
    reussi: (v) =>
      v.versMin === 0 && v.versMax === 1 && Math.abs(mapRangeBlender(0.4, v) - 0) < 0.02 && Math.abs(mapRangeBlender(0.6, v) - 1) < 0.02 && Math.abs(mapRangeBlender(0.5, v) - 0.5) < 0.05,
  },
  Vue: ({ v, set }) => {
    const f = (x: number) => mapRangeBlender(x, v)
    return (
      <div className="absolute inset-0 flex flex-col">
        <div className="relative h-[46%] shrink-0 border-b border-bord">
          <Regles v={v} set={set} />
        </div>
        <div className="relative min-h-0 flex-1">
          <TraceurCourbes
            x={DOMAINE}
            y={DOMAINE}
            libelleX="entrée (Value)"
            libelleY="sortie (Result)"
            courbes={[
              { f, couleur: 'vert', libelle: 'Result' },
              { f: () => v.versMin, couleur: 'bleu', pointille: true, epaisseur: 1.25 },
              { f: () => v.versMax, couleur: 'violet', pointille: true, epaisseur: 1.25 },
            ]}
            poignees={[
              { x: v.deMin, onChange: (x) => set('deMin', x), couleur: 'orange', libelle: 'a', min: DOMAINE[0], max: DOMAINE[1] },
              { x: v.deMax, onChange: (x) => set('deMax', x), couleur: 'rouge', libelle: 'b', min: DOMAINE[0], max: DOMAINE[1] },
            ]}
            points={[{ x: v.valeur, y: f(v.valeur), couleur: 'rose' }]}
          />
        </div>
      </div>
    )
  },
  Lecture: ({ v }) => {
    const t = facteurMapRange(v.valeur, v)
    const y = mapRangeBlender(v.valeur, v)
    const n = (x: number) => formater(x, 2)
    // Dans une soustraction, un nombre négatif prend des parenthèses : 0,25 − (−1).
    const p = (x: number) => (x < 0 ? `(${n(x)})` : n(x))
    const nomT =
      v.mode === 'lineaire'
        ? ''
        : v.mode === 'paliers'
          ? `\\text{paliers}_{${v.paliers}}`
          : v.mode === 'smoothstep'
            ? '\\text{smoothstep}'
            : '\\text{smootherstep}'
    const brut = `\\dfrac{\\col{rose}{${n(v.valeur)}} - \\col{orange}{${p(v.deMin)}}}{\\col{rouge}{${n(v.deMax)}} - \\col{orange}{${p(v.deMin)}}}`
    const ecrete = v.ecreter && (v.mode === 'lineaire' || v.mode === 'paliers') && y !== lerp(v.versMin, v.versMax, t)
    const stops = Array.from({ length: 41 }, (_, i) => {
      const x = DOMAINE[0] + ((DOMAINE[1] - DOMAINE[0]) * i) / 40
      const g = Math.round(clamp(mapRangeBlender(x, v), 0, 1) * 100)
      return `color-mix(in srgb, var(--texte) ${g}%, var(--fond)) ${((i / 40) * 100).toFixed(1)}%`
    })
    return (
      <div className="space-y-3 border-t border-bord pt-3 text-sm">
        <div className="overflow-x-auto text-[0.9rem] leading-loose">
          <FormuleLive tex={`\\col{vert}{t} = ${nomT ? `${nomT}\\left(${brut}\\right)` : brut} = \\col{vert}{${n(t)}}`} />
          <br />
          <FormuleLive tex={`\\text{Result} = \\col{bleu}{${n(v.versMin)}} + \\col{vert}{${n(t)}}\\,(\\col{violet}{${n(v.versMax)}} - \\col{bleu}{${p(v.versMin)}}) = \\mathbf{${n(y)}}`} />
        </div>
        {v.deMin === v.deMax && <p className="text-xs text-doux">From Min = From Max : la plage d’entrée est vide, Blender renvoie To Min.</p>}
        {ecrete && <p className="text-xs text-doux">La valeur sort de la plage d’entrée : Clamp la ramène au bord de la plage de sortie.</p>}
        <div>
          <div className="mb-1 text-xs text-doux">Masque obtenu sur toute la règle d’entrée (sortie lue entre 0 et 1)</div>
          <div className="h-5 rounded border border-bord" style={{ background: `linear-gradient(90deg, ${stops.join(', ')})` }} />
        </div>
      </div>
    )
  },
})

/* ------------------------------------------------------- vue « règles » */

type Prise = 'valeur' | 'deMin' | 'deMax' | 'versMin' | 'versMax'
const M = { g: 22, d: 22 }

function Regles({ v, set }: { v: ReglagesMapRange & { valeur: number }; set: (nom: Prise, x: number) => void }) {
  const boite = useRef<HTMLDivElement>(null)
  const [t, setT] = useState({ l: 600, h: 220 })
  const prise = useRef<Prise | null>(null)

  useEffect(() => {
    const el = boite.current!
    const obs = new ResizeObserver(([e]) => setT({ l: Math.max(160, e.contentRect.width), h: Math.max(120, e.contentRect.height) }))
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  const [x0, x1] = DOMAINE
  const L = t.l - M.g - M.d
  const px = (x: number) => M.g + ((x - x0) / (x1 - x0)) * L
  const versX = (p: number) => clamp(Math.round((x0 + ((p - M.g) / L) * (x1 - x0)) * 100) / 100, x0, x1)
  const yHaut = Math.round(t.h * 0.3)
  const yBas = Math.round(t.h * 0.76)
  const ticks = graduations(x0, x1, Math.max(3, Math.round(L / 60)))

  // Fils : un toutes les 0,1 de la plage d'entrée, plus deux de chaque côté pour montrer Clamp.
  const fils = Array.from({ length: 15 }, (_, i) => (i - 2) / 10)
    .map((k) => lerp(v.deMin, v.deMax, k))
    .filter((x) => x >= x0 - 1e-9 && x <= x1 + 1e-9)
  const resultat = mapRangeBlender(v.valeur, v)

  const pointeurX = (e: React.PointerEvent) => versX(e.clientX - (e.currentTarget as Element).getBoundingClientRect().left)
  const prendre = (nom: Prise) => (e: React.PointerEvent) => {
    e.stopPropagation()
    ;((e.currentTarget as SVGElement).ownerSVGElement as SVGSVGElement).setPointerCapture(e.pointerId)
    prise.current = nom
  }

  const regle = (y: number, nomMin: Prise, nomMax: Prise, cMin: string, cMax: string, titre: string, bas: boolean) => {
    const a = v[nomMin as 'deMin']
    const b = v[nomMax as 'deMax']
    const dir = bas ? 1 : -1
    return (
      <g>
        <text x={M.g} y={y + dir * (bas ? 34 : 30)} className="fill-doux text-[11px]">
          {titre}
        </text>
        <line x1={M.g} x2={M.g + L} y1={y} y2={y} stroke="var(--bord)" strokeWidth={2} />
        {ticks.map((k) => (
          <g key={k}>
            <line x1={px(k)} x2={px(k)} y1={y} y2={y + dir * 5} stroke="var(--doux)" strokeWidth={1} />
            <text x={px(k)} y={y + dir * 15 + (bas ? 3 : 0)} textAnchor="middle" className="fill-doux font-mono text-[10px]">
              {formater(k, k % 1 ? 1 : 0)}
            </text>
          </g>
        ))}
        <line x1={px(a)} x2={px(b)} y1={y} y2={y} stroke="var(--texte)" strokeWidth={4} strokeLinecap="round" opacity={0.55} />
        {(
          [
            [nomMin, a, cMin],
            [nomMax, b, cMax],
          ] as const
        ).map(([nom, x, c]) => (
          <g key={nom} className="cursor-ew-resize" onPointerDown={prendre(nom)}>
            <rect x={px(x) - 13} y={y - 18} width={26} height={36} fill="transparent" />
            <path
              d={bas ? `M${px(x)},${y} l-7,-12 h14 z` : `M${px(x)},${y} l-7,12 h14 z`}
              fill={cssVariable(c)}
              stroke="var(--surface)"
              strokeWidth={1.5}
              transform={bas ? 'translate(0,-1)' : 'translate(0,1)'}
            />
          </g>
        ))}
      </g>
    )
  }

  return (
    <div ref={boite} className="absolute inset-0 select-none">
      <svg
        width={t.l}
        height={t.h}
        className="block touch-none"
        role="img"
        aria-label="Règle d’entrée et règle de sortie reliées par des fils"
        onPointerDown={(e) => {
          // Toucher la règle du haut y amène la valeur.
          const y = e.clientY - e.currentTarget.getBoundingClientRect().top
          if (Math.abs(y - yHaut) < 22) {
            e.currentTarget.setPointerCapture(e.pointerId)
            prise.current = 'valeur'
            set('valeur', pointeurX(e))
          }
        }}
        onPointerMove={(e) => prise.current && set(prise.current, pointeurX(e))}
        onPointerUp={() => (prise.current = null)}
        onPointerCancel={() => (prise.current = null)}
      >
        {fils.map((x, i) => (
          <line
            key={i}
            x1={px(x)}
            y1={yHaut + 2}
            x2={px(clamp(mapRangeBlender(x, v), x0 - 0.2, x1 + 0.2))}
            y2={yBas - 2}
            stroke="var(--doux)"
            strokeWidth={1}
            opacity={i < 2 || i > 12 ? 0.25 : 0.5}
          />
        ))}
        {regle(yHaut, 'deMin', 'deMax', 'orange', 'rouge', 'Entrée : From Min → From Max', false)}
        {regle(yBas, 'versMin', 'versMax', 'bleu', 'violet', 'Sortie : To Min → To Max', true)}

        <line
          x1={px(v.valeur)}
          y1={yHaut}
          x2={px(clamp(resultat, x0 - 0.2, x1 + 0.2))}
          y2={yBas}
          stroke={cssVariable('rose')}
          strokeWidth={2.25}
          pointerEvents="none"
        />
        <circle cx={px(clamp(resultat, x0, x1))} cy={yBas} r={5} fill={cssVariable('vert')} stroke="var(--surface)" strokeWidth={2} pointerEvents="none" />
        <g className="cursor-ew-resize" onPointerDown={prendre('valeur')}>
          <circle cx={px(v.valeur)} cy={yHaut} r={14} fill="transparent" />
          <circle cx={px(v.valeur)} cy={yHaut} r={7} fill={cssVariable('rose')} stroke="var(--surface)" strokeWidth={2} />
        </g>
        <text
          x={clamp(px(v.valeur), M.g + 20, M.g + L - 20)}
          y={yHaut + (yBas - yHaut) * 0.5 - 4}
          textAnchor="middle"
          className="fill-texte font-mono text-[11px]"
          paintOrder="stroke"
          stroke="var(--surface)"
          strokeWidth={3}
          pointerEvents="none"
        >
          {formater(v.valeur)} → {formater(resultat)}
        </text>
      </svg>
    </div>
  )
}
