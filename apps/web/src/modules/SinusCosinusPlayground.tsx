import { useEffect, useRef, useState } from 'react'
import { defineModule } from '../briques/module'
import { FormuleLive } from '../briques/FormuleLive'
import { Jauge } from '../briques/Jauge'
import { formater } from '../briques/math'
import { TraceurCourbes } from '../briques/traceur/TraceurCourbes'

const TOUR = 2 * Math.PI
/** Même plage verticale pour le cercle et le graphique : à côte égale, le point et la courbe sont à la même hauteur. */
const Y: [number, number] = [-1.65, 1.65]
/** Marges haut et bas du traceur (TraceurCourbes) : on les reprend pour que les deux vues s'alignent. */
const MARGE = { h: 14, b: 26 }

const enTour = (a: number) => ((a % TOUR) + TOUR) % TOUR
const degres = (a: number) => (a * 180) / Math.PI

/** Où est le point, en mots. */
function lecture(theta: number) {
  const s = Math.sin(theta)
  const c = Math.cos(theta)
  if (Math.abs(s) < 0.02) return c > 0 ? 'Le point est tout à droite : cos vaut 1, sin vaut 0.' : 'Le point est tout à gauche : cos vaut −1, sin vaut 0.'
  if (Math.abs(c) < 0.02) return s > 0 ? 'Le point est tout en haut : sin vaut 1, cos vaut 0.' : 'Le point est tout en bas : sin vaut −1, cos vaut 0.'
  const h = s > 0 ? 'en haut' : 'en bas'
  const d = c > 0 ? 'à droite' : 'à gauche'
  return `Le point est ${h} ${d} : sin est ${s > 0 ? 'positif' : 'négatif'}, cos est ${c > 0 ? 'positif' : 'négatif'}.`
}

/** Le cercle trigonométrique : le point tourne, ses deux ombres sur les axes sont cos et sin. */
function Cercle({ theta, rayon, cos, onTheta }: { theta: number; rayon: number; cos: boolean; onTheta: (t: number) => void }) {
  const boite = useRef<HTMLDivElement>(null)
  const [t, setT] = useState({ l: 300, h: 300 })
  const prise = useRef(false)

  useEffect(() => {
    const el = boite.current!
    const obs = new ResizeObserver(([e]) => setT({ l: Math.max(80, e.contentRect.width), h: Math.max(80, e.contentRect.height) }))
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  const H = t.h - MARGE.h - MARGE.b
  const k = H / (Y[1] - Y[0]) // pixels par unité, identique en x et en y
  const cx = t.l / 2
  const cy = MARGE.h + Y[1] * k
  const px = cx + rayon * Math.cos(theta) * k
  const py = cy - rayon * Math.sin(theta) * k
  const R = rayon * k
  const a = Math.min(R * 0.32, 26) // rayon de l'arc d'angle

  const angleDepuis = (e: React.PointerEvent) => {
    const r = boite.current!.getBoundingClientRect()
    const dx = e.clientX - r.left - cx
    const dy = cy - (e.clientY - r.top)
    if (Math.hypot(dx, dy) < 4) return
    onTheta(Math.round(enTour(Math.atan2(dy, dx)) * 100) / 100)
  }

  const grand = theta > Math.PI ? 1 : 0
  const arc = `M${cx + a},${cy} A${a},${a} 0 ${grand} 0 ${cx + a * Math.cos(theta)},${cy - a * Math.sin(theta)}`

  return (
    <div ref={boite} className="absolute inset-0 select-none">
      <svg
        width={t.l}
        height={t.h}
        className="block cursor-pointer touch-none"
        role="img"
        aria-label={`Cercle trigonométrique, angle ${formater(degres(theta), 0)} degrés`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          prise.current = true
          angleDepuis(e)
        }}
        onPointerMove={(e) => prise.current && angleDepuis(e)}
        onPointerUp={() => (prise.current = false)}
        onPointerCancel={() => (prise.current = false)}
      >
        {/* Axes */}
        <line x1={8} x2={t.l - 8} y1={cy} y2={cy} stroke="var(--bord)" strokeWidth={1.5} />
        <line x1={cx} x2={cx} y1={MARGE.h} y2={MARGE.h + H} stroke="var(--bord)" strokeWidth={1.5} />
        {/* Cercle unité en repère, cercle de rayon r */}
        {Math.abs(rayon - 1) > 0.01 && <circle cx={cx} cy={cy} r={k} fill="none" stroke="var(--bord)" strokeDasharray="3 4" />}
        <circle cx={cx} cy={cy} r={R} fill="none" stroke="var(--v-orange)" strokeWidth={1.75} opacity={0.9} />

        {/* Angle */}
        <path d={arc} fill="none" stroke="var(--v-vert)" strokeWidth={2} />
        <text
          x={cx + (a + 12) * Math.cos(theta / 2)}
          y={cy - (a + 12) * Math.sin(theta / 2) + 4}
          textAnchor="middle"
          className="font-mono text-[11px] font-semibold"
          fill="var(--v-vert)"
          paintOrder="stroke"
          stroke="var(--surface)"
          strokeWidth={3}
        >
          θ
        </text>

        {/* Ombres du point sur les axes : cos sur l'horizontale, sin sur la verticale */}
        <line x1={px} x2={px} y1={py} y2={cy} stroke="var(--v-rouge)" strokeDasharray="4 3" opacity={0.7} />
        <line x1={px} x2={cx} y1={py} y2={py} stroke="var(--v-bleu)" strokeDasharray="4 3" opacity={0.7} />
        {cos && <line x1={cx} x2={px} y1={cy} y2={cy} stroke="var(--v-bleu)" strokeWidth={5} strokeLinecap="round" opacity={0.9} />}
        <line x1={px} x2={px} y1={cy} y2={py} stroke="var(--v-rouge)" strokeWidth={5} strokeLinecap="round" opacity={0.9} />
        {/* Le sinus part vers le graphique, à la même hauteur */}
        <line x1={px} x2={t.l} y1={py} y2={py} stroke="var(--v-rouge)" strokeWidth={1} strokeDasharray="2 4" opacity={0.6} />

        {/* Rayon et point */}
        <line x1={cx} x2={px} y1={cy} y2={py} stroke="var(--texte)" strokeWidth={1.5} />
        <circle cx={px} cy={py} r={9} fill="var(--v-vert)" stroke="var(--surface)" strokeWidth={2.5} />

        {cos && (
          <text x={(cx + px) / 2} y={cy + (Math.sin(theta) >= 0 ? 16 : -8)} textAnchor="middle" className="font-mono text-[11px] font-semibold" fill="var(--v-bleu)">
            cos
          </text>
        )}
        <text
          x={px + (Math.cos(theta) >= 0 ? 8 : -8)}
          y={(cy + py) / 2 + 4}
          textAnchor={Math.cos(theta) >= 0 ? 'start' : 'end'}
          className="font-mono text-[11px] font-semibold"
          fill="var(--v-rouge)"
          paintOrder="stroke"
          stroke="var(--surface)"
          strokeWidth={3}
        >
          sin
        </text>
      </svg>
      <div className="pointer-events-none absolute top-2 left-2 hidden max-w-[11rem] sm:block rounded-md border border-bord bg-fond/85 px-2 py-1 text-[11px] leading-snug text-doux backdrop-blur">
        Fais tourner le <span className="text-texte">point vert</span> sur le cercle, ou fais glisser θ sur le graphique.
      </div>
    </div>
  )
}

/** Brique « Traceur de courbes 2D » augmentée d'un cercle : le point qui tourne trace sin et cos. */
export default defineModule({
  id: 'SinusCosinusPlayground',
  titre: 'Le point qui tourne et ses deux ombres',
  description: 'Un point tourne sur un cercle. Sa hauteur est le sinus de l’angle, sa position gauche-droite est le cosinus.',
  brique: 'traceur-courbes',
  disposition: 'dessous',
  hauteurVue: 'h-[30rem] sm:h-[22rem] md:h-[24rem]',
  variables: {
    theta: { type: 'nombre', defaut: 0.6, min: 0, max: 6.28, pas: 0.01, couleur: 'vert', libelle: 'Angle', symbole: 'θ', unite: 'rad' },
    rayon: { type: 'nombre', defaut: 1, min: 0.25, max: 1.5, pas: 0.05, couleur: 'orange', libelle: 'Rayon', symbole: 'r' },
    cos: { type: 'booleen', defaut: true, libelle: 'Montrer le cosinus' },
    animer: { type: 'booleen', defaut: false, libelle: 'Faire tourner tout seul', dansUrl: false },
  },
  presets: [
    { nom: 'Départ', valeurs: { theta: 0 } },
    { nom: 'Quart de tour', valeurs: { theta: 1.57 } },
    { nom: 'Demi-tour', valeurs: { theta: 3.14 } },
    { nom: 'Trois quarts', valeurs: { theta: 4.71 } },
  ],
  defi: {
    texte: 'trouve un angle où le sinus et le cosinus ont exactement la même valeur.',
    reussi: ({ theta }) => Math.abs(Math.sin(theta) - Math.cos(theta)) < 0.015,
  },
  Vue: ({ v, set }) => {
    // Animation : un tour toutes les 6 secondes, en repartant de l'angle courant.
    const angle = useRef(v.theta)
    angle.current = v.theta
    useEffect(() => {
      if (!v.animer) return
      let id = 0
      let avant = performance.now()
      const pas = (maintenant: number) => {
        const dt = Math.min(0.1, (maintenant - avant) / 1000)
        avant = maintenant
        set('theta', Math.round(enTour(angle.current + (dt * TOUR) / 6) * 1000) / 1000)
        id = requestAnimationFrame(pas)
      }
      id = requestAnimationFrame(pas)
      return () => cancelAnimationFrame(id)
    }, [v.animer, set])

    const { theta, rayon } = v
    const sin = rayon * Math.sin(theta)
    const cos = rayon * Math.cos(theta)
    return (
      <div className="absolute inset-0 flex flex-col sm:flex-row">
        <div className="relative h-1/2 border-b border-bord sm:aspect-square sm:h-full sm:max-w-[48%] sm:border-r sm:border-b-0">
          <Cercle theta={theta} rayon={rayon} cos={v.cos} onTheta={(x) => set('theta', x)} />
        </div>
        <div className="relative min-w-0 flex-1">
          <TraceurCourbes
            x={[0, TOUR]}
            y={Y}
            libelleX="θ (radians)"
            courbes={[
              { f: (x) => rayon * Math.sin(x), couleur: 'rouge', libelle: 'r · sin θ' },
              ...(v.cos ? [{ f: (x: number) => rayon * Math.cos(x), couleur: 'bleu', libelle: 'r · cos θ' }] : []),
              { f: () => sin, couleur: 'rouge', pointille: true, epaisseur: 1 },
            ]}
            points={[{ x: theta, y: sin, couleur: 'rouge' }, ...(v.cos ? [{ x: theta, y: cos, couleur: 'bleu' }] : [])]}
            poignees={[{ x: theta, onChange: (x) => set('theta', x), couleur: 'vert', libelle: 'θ', min: 0, max: 6.28, pas: 0.01 }]}
          />
        </div>
      </div>
    )
  },
  Lecture: ({ v }) => {
    const { theta, rayon } = v
    const s = Math.sin(theta)
    const c = Math.cos(theta)
    const t = `\\col{vert}{${formater(theta)}}`
    const r = `\\col{orange}{${formater(rayon)}}`
    return (
      <div className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-2">
          <div className="text-xs text-doux">
            θ = {formater(theta)} rad = {formater(degres(theta), 0)}° = {formater(theta / TOUR)} tour
          </div>
          <div className="overflow-x-auto text-[0.9rem] leading-loose">
            <FormuleLive tex={`\\col{bleu}{x} = ${r} \\times \\cos(${t}) = \\col{bleu}{${formater(rayon * c)}}`} />
            <br />
            <FormuleLive tex={`\\col{rouge}{y} = ${r} \\times \\sin(${t}) = \\col{rouge}{${formater(rayon * s)}}`} />
          </div>
          <p className="text-texte">{lecture(theta)}</p>
        </div>
        <div className="space-y-3">
          <Jauge valeur={s} libelle="sin θ (hauteur)" couleur="rouge" />
          <Jauge valeur={c} libelle="cos θ (gauche-droite)" couleur="bleu" />
          <p className="text-xs text-doux">
            Les deux restent toujours entre −1 et 1. Le rayon ne fait que les agrandir : c’est la position du point, r × cos et r × sin.
          </p>
        </div>
      </div>
    )
  },
})
