import { FormuleLive } from '../briques/FormuleLive'
import { formater } from '../briques/math'
import { Coin, defineModule } from '../briques/module'
import { ApercuShader } from '../briques/shader/ApercuShader'
import { GLSL_HASH, GLSL_VALUE_NOISE } from '../briques/shader/bruits'

const INTERPOLATIONS = [
  { valeur: 'proche', libelle: 'Proche' },
  { valeur: 'lineaire', libelle: 'Linéaire' },
  { valeur: 'smoothstep', libelle: 'Smooth' },
  { valeur: 'quintique', libelle: 'Quintique' },
] as const
type Interp = (typeof INTERPOLATIONS)[number]['valeur']
const CODE_INTERP: Record<Interp, number> = { proche: 0, lineaire: 1, smoothstep: 2, quintique: 3 }

const FRAGMENT = `${GLSL_HASH}
${GLSL_VALUE_NOISE}
void main() {
  vec2 p = vUv * uEchelle;
  float n = valueNoise(p, uGraine, uInterp);
  vec3 c = vec3(n);
  if (uRelief) {
    // Fausse lumière : la pente du bruit éclaire ou assombrit, pour lire les cassures.
    float e = 0.01;
    float nx = valueNoise(p + vec2(e, 0.0), uGraine, uInterp);
    float ny = valueNoise(p + vec2(0.0, e), uGraine, uInterp);
    vec3 N = normalize(vec3((n - nx) / e, (n - ny) / e, 2.5));
    float l = clamp(dot(N, normalize(vec3(-0.6, 0.5, 0.7))), 0.0, 1.0);
    c = mix(vec3(0.16, 0.22, 0.32), vec3(0.95, 0.85, 0.6), n) * (0.35 + 0.75 * l);
  }
  if (uGrille) {
    // Lignes de la grille et valeur de chaque coin, en pastille.
    vec2 f = fract(p);
    vec2 w = fwidth(p) * 1.2;
    float ligne = 1.0 - min(smoothstep(0.0, w.x, min(f.x, 1.0 - f.x)), smoothstep(0.0, w.y, min(f.y, 1.0 - f.y)));
    c = mix(c, vec3(0.3, 0.6, 1.0), ligne * 0.7);
    vec2 coin = floor(p + 0.5);
    float d = length(p - coin) / 0.11;
    if (d < 1.0) {
      float v = valeurCoin(coin, uGraine);
      c = mix(vec3(1.0, 0.62, 0.26), vec3(v), smoothstep(0.75, 0.68, d));
    }
  }
  gl_FragColor = vec4(c, 1.0);
}`

/** Brique « Aperçu de shader » : une grille de valeurs aléatoires, puis l'interpolation qui en fait un bruit. */
export default defineModule({
  id: 'ValueNoisePlayground',
  titre: 'Value noise : une grille de hasard, lissée',
  description: 'Change la façon de mélanger les quatre coins de chaque case et regarde la grille disparaître.',
  brique: 'apercu-shader',
  variables: {
    interp: { type: 'choix', defaut: 'proche', options: INTERPOLATIONS, libelle: 'Interpolation entre les coins' },
    uEchelle: { type: 'nombre', defaut: 5, min: 2, max: 24, pas: 1, couleur: 'orange', libelle: 'Échelle (cases par côté)', symbole: 'Scale' },
    uGraine: { type: 'nombre', defaut: 0, min: 0, max: 30, pas: 1, couleur: 'violet', libelle: 'Graine (seed)', symbole: 'W' },
    uGrille: { type: 'booleen', defaut: true, libelle: 'Montrer la grille et les valeurs des coins' },
    uRelief: { type: 'booleen', defaut: false, libelle: 'Éclairer comme un relief' },
  },
  presets: [
    { nom: 'Les coins seuls', valeurs: { interp: 'proche', uGrille: true, uRelief: false, uEchelle: 5 } },
    { nom: 'Linéaire, en relief', valeurs: { interp: 'lineaire', uGrille: false, uRelief: true, uEchelle: 5 } },
    { nom: 'Lisse', valeurs: { interp: 'quintique', uGrille: false, uRelief: true, uEchelle: 6 } },
    { nom: 'Fin', valeurs: { interp: 'smoothstep', uGrille: false, uRelief: false, uEchelle: 20 } },
  ],
  defi: {
    texte: "éclaire le bruit comme un relief, sans grille, et choisis l'interpolation qui ne laisse plus aucune arête vive le long des lignes de la grille, même dans la lumière rasante.",
    reussi: (v) => v.uRelief && !v.uGrille && v.interp === 'quintique',
  },
  Vue: ({ v }) => (
    <>
      <ApercuShader
        code={FRAGMENT}
        uniforms={{ uEchelle: v.uEchelle, uGraine: v.uGraine, uInterp: CODE_INTERP[v.interp], uGrille: v.uGrille, uRelief: v.uRelief }}
      />
      <Coin position="bas-gauche">
        <span className="rounded bg-fond/80 px-2 py-1 text-xs text-doux backdrop-blur">
          {v.uEchelle} × {v.uEchelle} cases · interpolation {INTERPOLATIONS.find((i) => i.valeur === v.interp)!.libelle.toLowerCase()}
        </span>
      </Coin>
    </>
  ),
  Lecture: ({ v }) => {
    const u =
      v.interp === 'proche'
        ? '\\operatorname{round}(f)'
        : v.interp === 'lineaire'
          ? 'f'
          : v.interp === 'smoothstep'
            ? '3f^2 - 2f^3'
            : '6f^5 - 15f^4 + 10f^3'
    return (
      <div className="space-y-2 border-t border-bord pt-3">
        <div className="overflow-x-auto text-[0.9rem]">
          <FormuleLive tex={`u = ${u}`} />
        </div>
        <div className="overflow-x-auto text-[0.8rem]">
          <FormuleLive tex={`n = \\operatorname{lerp}(\\operatorname{lerp}(a, b, u_x),\\ \\operatorname{lerp}(c, d, u_x),\\ u_y)`} />
        </div>
        <p className="text-xs text-doux">
          {v.interp === 'proche'
            ? 'Chaque pixel prend la valeur du coin le plus proche : des carreaux, pas encore un bruit.'
            : v.interp === 'lineaire'
              ? 'Les valeurs se fondent, mais la pente casse à chaque ligne de la grille : éclaire en relief pour voir les arêtes.'
              : v.interp === 'smoothstep'
                ? 'La pente est nulle sur les lignes : plus d’arêtes, mais la courbure saute encore, visible en lumière rasante.'
                : 'Pente et courbure nulles sur les lignes : la grille devient invisible.'}{' '}
          Graine {formater(v.uGraine, 0)} : un autre tirage des coins, même forme générale.
        </p>
      </div>
    )
  },
})
