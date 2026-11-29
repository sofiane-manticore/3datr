import { FormuleLive } from '../briques/FormuleLive'
import { Coin, defineModule } from '../briques/module'
import { ApercuShader, type Forme } from '../briques/shader/ApercuShader'
import { GLSL_BRUIT_3D, GLSL_HASH } from '../briques/shader/bruits'

const OPERATIONS = [
  { valeur: 'a', libelle: 'A' },
  { valeur: 'b', libelle: 'B' },
  { valeur: 'mul', libelle: 'A × B' },
  { valeur: 'max', libelle: 'max(A, B)' },
  { valeur: 'add', libelle: 'A + B' },
  { valeur: 'sub', libelle: 'A − B' },
  { valeur: 'inv', libelle: '1 − A' },
] as const
type Op = (typeof OPERATIONS)[number]['valeur']
const CODE: Record<Op, number> = { a: 0, b: 1, mul: 2, max: 3, add: 4, sub: 5, inv: 6 }

const TEX: Record<Op, string> = {
  a: '\\col{bleu}{A}',
  b: '\\col{orange}{B}',
  mul: '\\col{bleu}{A} \\times \\col{orange}{B}',
  max: '\\max(\\col{bleu}{A}, \\col{orange}{B})',
  add: '\\operatorname{clamp}(\\col{bleu}{A} + \\col{orange}{B})',
  sub: '\\operatorname{clamp}(\\col{bleu}{A} - \\col{orange}{B})',
  inv: '1 - \\col{bleu}{A}',
}

const FORMES = [
  { valeur: 'sphere', libelle: 'Sphère' },
  { valeur: 'tore', libelle: 'Tore' },
  { valeur: 'cube', libelle: 'Cube' },
] as const

const FRAGMENT = `${GLSL_HASH}
${GLSL_BRUIT_3D}
void main() {
  vec3 N = normalize(vNormal);
  // A : « le dessus », d'après la normale (produit scalaire avec le haut, Z-up).
  float A = smoothstep(uHaut - uDouceur, uHaut + uDouceur, N.z);
  // B : des taches de bruit 3D, coupées par un seuil.
  float n = bruit3fbm(vPosition * uTaille + 3.0);
  float B = smoothstep(uSeuil - uDouceur * 0.5, uSeuil + uDouceur * 0.5, n);
  float M;
  if (uOp < 0.5) M = A;
  else if (uOp < 1.5) M = B;
  else if (uOp < 2.5) M = A * B;
  else if (uOp < 3.5) M = max(A, B);
  else if (uOp < 4.5) M = clamp(A + B, 0.0, 1.0);
  else if (uOp < 5.5) M = clamp(A - B, 0.0, 1.0);
  else M = 1.0 - A;
  vec3 c;
  if (uMateriau) {
    // Le masque est le facteur d'un Mix : roche là où il vaut 0, mousse là où il vaut 1.
    float grain = bruit3(vPosition * 18.0);
    vec3 roche = mix(vec3(0.36, 0.34, 0.32), vec3(0.5, 0.47, 0.43), grain);
    vec3 mousse = mix(vec3(0.2, 0.36, 0.12), vec3(0.36, 0.52, 0.18), grain);
    float l = clamp(dot(N, normalize(vec3(0.4, -0.5, 0.75))), 0.0, 1.0);
    c = mix(roche, mousse, M) * (0.3 + 0.85 * l);
  } else {
    c = vec3(M);
  }
  gl_FragColor = vec4(c, 1.0);
}`

/** Brique « Aperçu de shader » : deux masques simples, combinés par une opération, puis utilisés comme facteur de mélange. */
export default defineModule({
  id: 'MasquesPlayground',
  titre: 'Combiner deux masques',
  description: 'Choisis comment combiner « le dessus » (A) et « des taches » (B), puis vois le résultat sur un matériau.',
  brique: 'apercu-shader',
  variables: {
    op: { type: 'choix', defaut: 'a', options: OPERATIONS, libelle: 'Combinaison' },
    uMateriau: { type: 'booleen', defaut: false, libelle: 'Appliquer au matériau (roche / mousse)' },
    uHaut: { type: 'nombre', defaut: 0.5, min: -1, max: 1, pas: 0.01, couleur: 'bleu', libelle: 'A : seuil de « dessus » (normale · haut)', symbole: 'h' },
    uTaille: { type: 'nombre', defaut: 2.5, min: 0.5, max: 8, pas: 0.1, couleur: 'orange', libelle: 'B : taille des taches', symbole: 's' },
    uSeuil: { type: 'nombre', defaut: 0.5, min: 0.2, max: 0.8, pas: 0.01, couleur: 'orange', libelle: 'B : quantité (seuil du bruit)', symbole: 't' },
    uDouceur: { type: 'nombre', defaut: 0.08, min: 0.005, max: 0.4, pas: 0.005, couleur: 'violet', libelle: 'Douceur des bords', symbole: 'w' },
    forme: { type: 'choix', defaut: 'sphere', options: FORMES, libelle: 'Objet' },
  },
  presets: [
    { nom: 'Le dessus', valeurs: { op: 'a', uMateriau: false } },
    { nom: 'Les taches', valeurs: { op: 'b', uMateriau: false } },
    { nom: 'Mousse sur le dessus', valeurs: { op: 'mul', uMateriau: true, forme: 'tore' } },
    { nom: 'Dessous propre', valeurs: { op: 'inv', uMateriau: true } },
  ],
  defi: {
    texte: 'la mousse ne doit pousser que sur le dessus de l’objet ET seulement en taches : choisis la bonne combinaison, active le matériau, et garde des bords assez nets (douceur sous 0,1).',
    reussi: (v) => v.op === 'mul' && v.uMateriau && v.uDouceur < 0.1,
  },
  Vue: ({ v }) => (
    <>
      <ApercuShader
        code={FRAGMENT}
        forme={v.forme as Forme}
        uniforms={{ uOp: CODE[v.op], uMateriau: v.uMateriau, uHaut: v.uHaut, uTaille: v.uTaille, uSeuil: v.uSeuil, uDouceur: v.uDouceur }}
      />
      <Coin position="bas-gauche">
        <span className="rounded bg-fond/80 px-2 py-1 text-xs text-doux backdrop-blur">
          {v.uMateriau ? 'Masque → facteur du Mix' : 'Masque : noir 0, blanc 1'}
        </span>
      </Coin>
    </>
  ),
  Lecture: ({ v }) => (
    <div className="space-y-2 border-t border-bord pt-3">
      <FormuleLive tex={`M = ${TEX[v.op]}`} />
      <p className="text-xs text-doux">
        {
          {
            a: 'A vaut 1 là où la normale pointe vers le haut, 0 sur les flancs et dessous.',
            b: 'B vaut 1 dans les taches du bruit, 0 ailleurs, sans tenir compte de l’orientation.',
            mul: 'Multiplier, c’est le « et » des masques : il faut A et B à la fois pour obtenir du blanc.',
            max: 'Le maximum, c’est le « ou » : l’un ou l’autre suffit, sans jamais dépasser 1.',
            add: 'Additionner ressemble au « ou », mais les zones de recouvrement montent au-dessus de 1 : sans écrêtage, elles brûleraient.',
            sub: 'Soustraire, c’est « A sauf B » : les taches creusent des trous dans le dessus.',
            inv: 'Inverser échange les deux matériaux : le dessous et les flancs deviennent blancs.',
          }[v.op]
        }
      </p>
    </div>
  ),
})
