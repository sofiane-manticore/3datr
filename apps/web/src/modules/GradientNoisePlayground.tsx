import { FormuleLive } from '../briques/FormuleLive'
import { Coin, defineModule } from '../briques/module'
import { ApercuShader } from '../briques/shader/ApercuShader'
import { GLSL_GRADIENT_NOISE, GLSL_HASH, GLSL_VALUE_NOISE } from '../briques/shader/bruits'

const TYPES = [
  { valeur: 'gradient', libelle: 'Perlin' },
  { valeur: 'value', libelle: 'Value' },
  { valeur: 'cote', libelle: 'Côte à côte' },
] as const
type TypeBruit = (typeof TYPES)[number]['valeur']

const FRAGMENT = `${GLSL_HASH}
${GLSL_VALUE_NOISE}
${GLSL_GRADIENT_NOISE}
float segment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h);
}
void main() {
  vec2 uv = vUv;
  float type = uType;
  if (uType > 1.5) {
    // Côte à côte : gradient à gauche, value à droite, même grille et même graine.
    type = uv.x < 0.5 ? 0.0 : 1.0;
  }
  vec2 p = uv * uEchelle;
  float g = gradientNoise(p, uGraine);
  float n = type < 0.5 ? g * uContraste + 0.5 : valueNoise(p, uGraine, 2.0);
  n = clamp(n, 0.0, 1.0);
  vec3 c = mix(vec3(0.07, 0.1, 0.16), vec3(0.96, 0.93, 0.85), n);
  if (uSeuil) c = mix(vec3(0.16, 0.28, 0.18), vec3(0.85, 0.78, 0.55), smoothstep(0.48, 0.52, n));
  vec2 w = fwidth(p);
  if (uGrille) {
    vec2 f = fract(p);
    float ligne = 1.0 - min(smoothstep(0.0, w.x, min(f.x, 1.0 - f.x)), smoothstep(0.0, w.y, min(f.y, 1.0 - f.y)));
    c = mix(c, vec3(0.3, 0.6, 1.0), ligne * 0.6);
    if (type < 0.5) {
      // Flèche du gradient de chaque coin : le bruit monte dans cette direction autour du coin.
      vec2 coin = floor(p + 0.5);
      vec2 dir = gradientCoin(coin, uGraine);
      vec2 bout = coin + dir * 0.38;
      float d = segment(p, coin, bout);
      float t1 = segment(p, bout, bout - dir * 0.12 + vec2(-dir.y, dir.x) * 0.08);
      float t2 = segment(p, bout, bout - dir * 0.12 - vec2(-dir.y, dir.x) * 0.08);
      float trait = min(d, min(t1, t2));
      c = mix(c, vec3(1.0, 0.62, 0.26), 1.0 - smoothstep(w.x * 0.8, w.x * 2.0, trait));
      c = mix(c, vec3(1.0), 1.0 - smoothstep(w.x * 2.5, w.x * 3.5, length(p - coin)));
    }
  }
  if (uType > 1.5) c = mix(c, vec3(1.0), 1.0 - smoothstep(0.0, 0.003, abs(uv.x - 0.5)));
  gl_FragColor = vec4(c, 1.0);
}`

/** Brique « Aperçu de shader » : le bruit de Perlin, ses gradients visibles, et la comparaison avec le value noise. */
export default defineModule({
  id: 'GradientNoisePlayground',
  titre: 'Gradient noise : des pentes au lieu de valeurs',
  description: 'Affiche les flèches des coins, compare avec le value noise et coupe les deux au même seuil.',
  brique: 'apercu-shader',
  variables: {
    type: { type: 'choix', defaut: 'gradient', options: TYPES, libelle: 'Bruit' },
    uEchelle: { type: 'nombre', defaut: 4, min: 2, max: 20, pas: 1, couleur: 'orange', libelle: 'Échelle (cases par côté)', symbole: 'Scale' },
    uGraine: { type: 'nombre', defaut: 3, min: 0, max: 30, pas: 1, couleur: 'violet', libelle: 'Graine (seed)', symbole: 'W' },
    uContraste: { type: 'nombre', defaut: 1, min: 0.5, max: 2, pas: 0.05, couleur: 'jaune', libelle: 'Contraste du Perlin', symbole: 'k' },
    uGrille: { type: 'booleen', defaut: true, libelle: 'Montrer la grille et les gradients' },
    uSeuil: { type: 'booleen', defaut: false, libelle: 'Couper à 0,5 (taches)' },
  },
  presets: [
    { nom: 'Les flèches', valeurs: { type: 'gradient', uGrille: true, uSeuil: false, uEchelle: 4 } },
    { nom: 'Comparer', valeurs: { type: 'cote', uGrille: true, uSeuil: false, uEchelle: 5 } },
    { nom: 'Taches', valeurs: { type: 'cote', uGrille: false, uSeuil: true, uEchelle: 6 } },
    { nom: 'Nuages', valeurs: { type: 'gradient', uGrille: false, uSeuil: false, uEchelle: 8, uContraste: 1.4 } },
  ],
  defi: {
    texte: 'compare les deux bruits côte à côte, coupés en taches et sans grille. Lequel dessine des taches alignées sur les cases ? Règle ensuite le contraste du Perlin pour que son gris moyen remplisse bien la plage, au-dessus de 1,3.',
    reussi: (v) => v.type === 'cote' && v.uSeuil && !v.uGrille && v.uContraste >= 1.3,
  },
  Vue: ({ v }) => (
    <>
      <ApercuShader
        code={FRAGMENT}
        uniforms={{
          uType: v.type === 'gradient' ? 0 : v.type === 'value' ? 1 : 2,
          uEchelle: v.uEchelle,
          uGraine: v.uGraine,
          uContraste: v.uContraste,
          uGrille: v.uGrille,
          uSeuil: v.uSeuil,
        }}
      />
      {v.type === 'cote' && (
        <>
          <Coin position="bas-gauche">
            <span className="rounded bg-fond/80 px-2 py-1 text-xs backdrop-blur">Gradient (Perlin)</span>
          </Coin>
          <Coin position="bas-droite">
            <span className="rounded bg-fond/80 px-2 py-1 text-xs backdrop-blur">Value noise</span>
          </Coin>
        </>
      )}
    </>
  ),
  Lecture: ({ v }) => (
    <div className="space-y-2 border-t border-bord pt-3">
      <div className="overflow-x-auto">
        <FormuleLive tex={`a = \\col{orange}{\\vec g_{00}} \\cdot (\\vec p - \\vec c_{00})`} />
      </div>
      <p className="text-xs text-doux">
        Chaque coin porte une flèche aléatoire. Près d'un coin, le bruit vaut le produit scalaire entre cette flèche et la position relative : 0 pile sur le
        coin, plus clair du côté où pointe la flèche, plus sombre derrière. Les quatre contributions sont ensuite fondues par une courbe quintique.
      </p>
      {v.type !== 'value' && (
        <p className="text-xs text-doux">
          Le Perlin passe par 0 (gris moyen) à chaque coin : ses bosses et ses creux tombent entre les coins, jamais dessus. C'est ce qui casse l'aspect de grille.
        </p>
      )}
    </div>
  ),
})
