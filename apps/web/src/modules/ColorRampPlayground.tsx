import { clamp, formater, smoothstep } from '../briques/math'
import { Coin, defineModule } from '../briques/module'
import { ApercuShader } from '../briques/shader/ApercuShader'
import { GLSL_FBM, GLSL_GRADIENT_NOISE, GLSL_HASH } from '../briques/shader/bruits'

const SOURCES = [
  { valeur: 'bruit', libelle: 'Bruit' },
  { valeur: 'degrade', libelle: 'Dégradé' },
  { valeur: 'relief', libelle: 'Relief' },
] as const

const INTERPS = [
  { valeur: 'lineaire', libelle: 'Linear' },
  { valeur: 'ease', libelle: 'Ease' },
  { valeur: 'constant', libelle: 'Constant' },
] as const
type Interp = (typeof INTERPS)[number]['valeur']

const FRAGMENT = `${GLSL_HASH}
${GLSL_GRADIENT_NOISE}
${GLSL_FBM}
float source(vec2 uv) {
  if (uSource > 0.5 && uSource < 1.5) return uv.x;
  return fbm(uv * 3.0, 5.0, 2.0, 0.5, 2.0);
}
// Float Curve : la courbe passe par (0, 0), le point (uCx, uCy) et (1, 1).
float courbe(float x) {
  x = clamp(x, 0.0, 1.0);
  if (!uCourbe) return x;
  return x < uCx ? x / max(uCx, 1e-4) * uCy : uCy + (x - uCx) / max(1.0 - uCx, 1e-4) * (1.0 - uCy);
}
// Color Ramp à trois arrêts, comme le node de Blender.
float fondu(float a, float b, float x) {
  float t = clamp((x - a) / max(b - a, 1e-4), 0.0, 1.0);
  if (uInterp > 1.5) return step(1.0, t);
  if (uInterp > 0.5) return t * t * (3.0 - 2.0 * t);
  return t;
}
vec3 rampe(float x) {
  if (x <= uP1) return uC1;
  if (x <= uP2) return mix(uC1, uC2, fondu(uP1, uP2, x));
  if (x <= uP3) return mix(uC2, uC3, fondu(uP2, uP3, x));
  return uC3;
}
void main() {
  float v = courbe(source(vUv));
  vec3 c = rampe(v);
  if (uSource > 1.5) {
    // La valeur sert aussi de hauteur : la rampe colorie un terrain.
    float e = 0.004;
    float hx = courbe(source(vUv + vec2(e, 0.0)));
    float hy = courbe(source(vUv + vec2(0.0, e)));
    vec3 N = normalize(vec3((v - hx) / e, (v - hy) / e, 6.0));
    c *= 0.35 + 0.8 * clamp(dot(N, normalize(vec3(-0.5, 0.5, 0.7))), 0.0, 1.0);
  }
  gl_FragColor = vec4(c, 1.0);
}`

const variables = {
  source: { type: 'choix', defaut: 'bruit', options: SOURCES, libelle: 'Valeur d’entrée (Fac)' },
  uInterp: { type: 'choix', defaut: 'lineaire', options: INTERPS, libelle: 'Interpolation de la rampe' },
  uP1: { type: 'nombre', defaut: 0.35, min: 0, max: 1, pas: 0.01, couleur: 'bleu', libelle: 'Arrêt 1', symbole: 'p₁' },
  uC1: { type: 'couleur', defaut: '#1b3a5c', libelle: 'Couleur 1' },
  uP2: { type: 'nombre', defaut: 0.5, min: 0, max: 1, pas: 0.01, couleur: 'vert', libelle: 'Arrêt 2', symbole: 'p₂' },
  uC2: { type: 'couleur', defaut: '#5d8a3a', libelle: 'Couleur 2' },
  uP3: { type: 'nombre', defaut: 0.7, min: 0, max: 1, pas: 0.01, couleur: 'jaune', libelle: 'Arrêt 3', symbole: 'p₃' },
  uC3: { type: 'couleur', defaut: '#f2efe6', libelle: 'Couleur 3' },
  uCourbe: { type: 'booleen', defaut: false, libelle: 'Passer d’abord par une Float Curve' },
  uCx: { type: 'nombre', defaut: 0.5, min: 0.05, max: 0.95, pas: 0.01, couleur: 'orange', libelle: 'Point de la courbe : entrée', symbole: 'x' },
  uCy: { type: 'nombre', defaut: 0.5, min: 0, max: 1, pas: 0.01, couleur: 'rose', libelle: 'Point de la courbe : sortie', symbole: 'y' },
} as const

/** Interpolation de la rampe, en JavaScript, pour la barre de la lecture. */
function fondu(interp: Interp, a: number, b: number, x: number) {
  const t = clamp((x - a) / Math.max(b - a, 1e-4), 0, 1)
  return interp === 'constant' ? (t >= 1 ? 1 : 0) : interp === 'ease' ? smoothstep(0, 1, t) : t
}

/** Brique « Aperçu de shader » : une Color Ramp à trois arrêts, précédée si on veut d'une Float Curve. */
export default defineModule({
  id: 'ColorRampPlayground',
  titre: 'Color Ramp et Float Curve',
  description: 'Déplace les arrêts, change leurs couleurs et l’interpolation, puis plie la valeur avec une courbe.',
  brique: 'apercu-shader',
  variables,
  presets: [
    { nom: 'Terrain', valeurs: { source: 'relief', uInterp: 'lineaire', uP1: 0.42, uC1: '#1b3a5c', uP2: 0.5, uC2: '#5d8a3a', uP3: 0.66, uC3: '#f2efe6', uCourbe: false } },
    { nom: 'Contraste (masque)', valeurs: { source: 'bruit', uInterp: 'lineaire', uP1: 0.45, uC1: '#000000', uP2: 0.5, uC2: '#808080', uP3: 0.55, uC3: '#ffffff', uCourbe: false } },
    { nom: 'Toon (paliers)', valeurs: { source: 'degrade', uInterp: 'constant', uP1: 0.3, uC1: '#2b1d4e', uP2: 0.6, uC2: '#b2507a', uP3: 0.85, uC3: '#ffd6a5', uCourbe: false } },
    { nom: 'Feu', valeurs: { source: 'bruit', uInterp: 'ease', uP1: 0.4, uC1: '#140400', uP2: 0.55, uC2: '#d9480f', uP3: 0.7, uC3: '#ffe066', uCourbe: true, uCx: 0.6, uCy: 0.35 } },
  ],
  defi: {
    texte: 'sur le bruit, obtiens trois zones de couleur à bord franc (interpolation Constant), puis active la Float Curve et tire son point vers le bas pour que la couleur 3 devienne rare, présente seulement sur les sommets (sortie sous 0,3 pour une entrée au-dessus de 0,5).',
    reussi: (v) => v.source === 'bruit' && v.uInterp === 'constant' && v.uCourbe && v.uCx >= 0.5 && v.uCy <= 0.3,
  },
  Vue: ({ v }) => (
    <>
      <ApercuShader
        code={FRAGMENT}
        uniforms={{
          uSource: v.source === 'bruit' ? 0 : v.source === 'degrade' ? 1 : 2,
          uInterp: v.uInterp === 'lineaire' ? 0 : v.uInterp === 'ease' ? 1 : 2,
          uP1: Math.min(v.uP1, v.uP2, v.uP3),
          uP2: [v.uP1, v.uP2, v.uP3].sort((a, b) => a - b)[1]!,
          uP3: Math.max(v.uP1, v.uP2, v.uP3),
          uC1: v.uC1,
          uC2: v.uC2,
          uC3: v.uC3,
          uCourbe: v.uCourbe,
          uCx: v.uCx,
          uCy: v.uCy,
        }}
      />
      <Coin position="bas-gauche">
        <span className="rounded bg-fond/80 px-2 py-1 text-xs text-doux backdrop-blur">{SOURCES.find((s) => s.valeur === v.source)!.libelle}</span>
      </Coin>
    </>
  ),
  Lecture: ({ v }) => {
    const arrets = [
      { p: v.uP1, c: v.uC1 },
      { p: v.uP2, c: v.uC2 },
      { p: v.uP3, c: v.uC3 },
    ].sort((a, b) => a.p - b.p)
    const couleurEn = (x: number) => {
      if (x <= arrets[0]!.p) return arrets[0]!.c
      for (let i = 0; i < 2; i++) {
        const a = arrets[i]!
        const b = arrets[i + 1]!
        if (x <= b.p) return `color-mix(in srgb, ${b.c} ${Math.round(fondu(v.uInterp, a.p, b.p, x) * 100)}%, ${a.c})`
      }
      return arrets[2]!.c
    }
    const barre = Array.from({ length: 61 }, (_, i) => `${couleurEn(i / 60)} ${((i / 60) * 100).toFixed(1)}%`).join(', ')
    const y = (x: number) => (x < v.uCx ? (x / v.uCx) * v.uCy : v.uCy + ((x - v.uCx) / (1 - v.uCx)) * (1 - v.uCy))
    return (
      <div className="space-y-3 border-t border-bord pt-3">
        <div>
          <div className="mb-1 text-xs text-doux">La rampe, de 0 à 1</div>
          <div className="relative h-6 rounded border border-bord" style={{ background: `linear-gradient(90deg, ${barre})` }}>
            {arrets.map((a, i) => (
              <span key={i} className="absolute -bottom-1.5 size-3 -translate-x-1/2 rotate-45 border border-texte" style={{ left: `${a.p * 100}%`, background: a.c }} />
            ))}
          </div>
        </div>
        {v.uCourbe && (
          <div className="flex items-center gap-3">
            <svg viewBox="-0.05 -0.05 1.1 1.1" className="size-20 shrink-0 rounded border border-bord bg-fond" style={{ transform: 'scaleY(-1)' }} aria-label="Float Curve">
              <path d="M0 0 L1 1" stroke="var(--doux)" strokeWidth="0.01" strokeDasharray="0.03 0.03" fill="none" />
              <path d={`M0 0 L${v.uCx} ${v.uCy} L1 1`} stroke="var(--v-orange)" strokeWidth="0.025" fill="none" />
              <circle cx={v.uCx} cy={v.uCy} r="0.04" fill="var(--v-rose)" />
            </svg>
            <p className="text-xs text-doux">
              Une entrée de {formater(v.uCx)} ressort à {formater(y(v.uCx))}. Sous la diagonale, la courbe assombrit et raréfie le haut de la rampe ; au-dessus,
              elle éclaircit.
            </p>
          </div>
        )}
      </div>
    )
  },
})
