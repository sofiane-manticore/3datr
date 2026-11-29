import { defineModule } from '../briques/module'
import { FormuleLive } from '../briques/FormuleLive'
import { clamp, formater, smoothstep, step } from '../briques/math'
import { TraceurCourbes } from '../briques/traceur/TraceurCourbes'

const MODES = [
  { valeur: 'smoothstep', libelle: 'Smoothstep' },
  { valeur: 'step', libelle: 'Step' },
  { valeur: 'lineaire', libelle: 'Linéaire' },
] as const
type Mode = (typeof MODES)[number]['valeur']

const X: [number, number] = [-0.2, 1.2]

/** Position de x entre les deux bornes, ramenée entre 0 et 1 (inverse lerp écrêté). */
const position = (e0: number, e1: number, x: number) => (e1 === e0 ? (x < e0 ? 0 : 1) : clamp((x - e0) / (e1 - e0), 0, 1))

/** En mode step, seule e₀ compte : c'est le seuil, comme step(edge, x) en GLSL et HLSL. */
const fonction = (mode: Mode, e0: number, e1: number) => (x: number) =>
  mode === 'step'
    ? step(e0, x)
    : mode === 'lineaire'
      ? position(e0, e1, x)
      : smoothstep(e0, e1, x)

/** Dégradé CSS qui échantillonne f(x) sur l'intervalle du graphique. */
function arrets(f: (x: number) => number, x: (u: number) => number) {
  return Array.from({ length: 49 }, (_, i) => {
    const u = i / 48
    const g = Math.round(clamp(f(x(u)), 0, 1) * 100)
    return `color-mix(in srgb, var(--texte) ${g}%, var(--fond)) ${(u * 100).toFixed(1)}%`
  }).join(', ')
}

const TEX: Record<Mode, string> = {
  smoothstep: 'smoothstep',
  lineaire: 'linéaire',
  step: 'step',
}

/** Brique « Traceur de courbes 2D » : seuil net ou transition douce, et son effet sur deux masques. */
export default defineModule({
  id: 'StepSmoothstepPlayground',
  titre: 'Step et smoothstep',
  description: 'Fais glisser les deux bornes sur le graphique ou avec les curseurs, et regarde le masque changer.',
  brique: 'traceur-courbes',
  variables: {
    e0: { type: 'nombre', defaut: 0.3, min: -0.2, max: 1.2, pas: 0.01, couleur: 'orange', libelle: 'Début', symbole: 'e₀' },
    e1: { type: 'nombre', defaut: 0.7, min: -0.2, max: 1.2, pas: 0.01, couleur: 'violet', libelle: 'Fin', symbole: 'e₁' },
    mode: { type: 'choix', defaut: 'smoothstep', options: MODES, libelle: 'Fonction' },
    comparer: { type: 'booleen', defaut: true, libelle: 'Comparer à la droite linéaire' },
  },
  presets: [
    { nom: 'Doux', valeurs: { e0: 0.1, e1: 0.9, mode: 'smoothstep' } },
    { nom: 'Net', valeurs: { e0: 0.48, e1: 0.52, mode: 'smoothstep' } },
    { nom: 'Seuil', valeurs: { e0: 0.5, e1: 0.7, mode: 'step' } },
    { nom: 'Inversé', valeurs: { e0: 0.8, e1: 0.2, mode: 'smoothstep' } },
  ],
  defi: {
    texte: 'avec smoothstep, obtiens un masque inversé (blanc à gauche, noir à droite) dont toute la transition tient entre 0,2 et 0,5.',
    reussi: ({ e0, e1, mode }) => mode === 'smoothstep' && e0 > e1 && e0 <= 0.5 && e1 >= 0.2,
  },
  Vue: ({ v, set }) => {
    const libelle = MODES.find((m) => m.valeur === v.mode)!.libelle
    const fantome = v.comparer && v.mode === 'smoothstep'
    return (
      <TraceurCourbes
        x={X}
        y={[-0.15, 1.15]}
        libelleY="masque"
        courbes={[
          { f: fonction(v.mode, v.e0, v.e1), couleur: 'bleu', libelle },
          ...(fantome ? [{ f: fonction('lineaire', v.e0, v.e1), couleur: 'var(--doux)', pointille: true, epaisseur: 1.25, libelle: 'linéaire' }] : []),
        ]}
        poignees={[
          { x: v.e0, onChange: (x) => set('e0', x), couleur: 'orange', libelle: v.mode === 'step' ? 'seuil' : 'e₀', min: X[0], max: X[1] },
          ...(v.mode !== 'step' ? [{ x: v.e1, onChange: (x: number) => set('e1', x), couleur: 'violet', libelle: 'e₁', min: X[0], max: X[1] }] : []),
        ]}
      />
    )
  },
  Lecture: ({ v }) => {
    const f = fonction(v.mode, v.e0, v.e1)
    const largeur = Math.abs(v.e1 - v.e0)
    const tex =
      v.mode === 'step'
        ? `\\operatorname{step}(\\col{orange}{${formater(v.e0)}}, x)`
        : `\\operatorname{${TEX[v.mode]}}(\\col{orange}{${formater(v.e0)}}, \\col{violet}{${formater(v.e1)}}, x)`
    return (
      <div className="space-y-3 border-t border-bord pt-3">
        <div className="text-[0.95rem]">
          <FormuleLive tex={tex} />
        </div>
        <p className="text-xs text-doux">
          {v.mode === 'step'
            ? 'Step ne lit que le seuil e₀ : la borne e₁ est ignorée.'
            : v.e0 === v.e1
              ? 'Bornes confondues : la transition devient un seuil net.'
              : `Transition large de ${formater(largeur)}${v.e0 > v.e1 ? ', masque inversé (e₀ > e₁)' : ''}.`}
        </p>
        <div>
          <div className="mb-1 text-xs text-doux">Sur un dégradé de −0,2 à 1,2</div>
          <div className="h-5 rounded border border-bord" style={{ background: `linear-gradient(90deg, ${arrets(f, (u) => X[0] + u * (X[1] - X[0]))})` }} />
        </div>
        <div className="flex items-center gap-3">
          <div
            className="size-20 shrink-0 rounded border border-bord"
            style={{ background: `radial-gradient(circle closest-side, ${arrets(f, (u) => 1 - u)})` }}
            role="img"
            aria-label="Disque obtenu en appliquant la fonction à 1 moins la distance au centre"
          />
          <p className="text-xs text-doux">Sur 1 − distance au centre : la largeur de la transition devient le flou du bord.</p>
        </div>
      </div>
    )
  },
})
