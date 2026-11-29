import { defineModule } from '../briques/module'
import { FormuleLive } from '../briques/FormuleLive'
import { Jauge } from '../briques/Jauge'
import { angle, dot, formater, length, normalize, scale, type Vec3 } from '../briques/math'
import { Arc, Etiquette, Fleche, PointDeplacable, Scene3D, Trait } from '../briques/scene/Scene3D'

/** Ce que veut dire le résultat, en mots. */
function lecture(cos: number) {
  if (cos > 0.98) return 'a et b pointent dans le même sens.'
  if (cos > 0.05) return 'b va plutôt dans le sens de a : le résultat est positif.'
  if (cos >= -0.05) return 'a et b sont à angle droit : le résultat est nul.'
  if (cos >= -0.98) return 'b va plutôt à l’opposé de a : le résultat est négatif.'
  return 'a et b sont opposés.'
}

const n = (x: number) => formater(x, 2)

/** Démo de la brique « Scène vecteurs 3D » : produit scalaire de deux flèches. */
export default defineModule({
  id: 'DotProductPlayground',
  titre: 'Produit scalaire de deux directions',
  description: 'Deux flèches partent de l’origine. Déplace leur bout (les boules) et regarde le nombre a · b changer.',
  brique: 'scene-vecteurs-3d',
  variables: {
    a: { type: 'vec3', defaut: [1, 0, 0], couleur: 'rouge', libelle: 'Flèche a', symbole: 'a', min: -2, max: 2 },
    b: { type: 'vec3', defaut: [0.7, 0.7, 0], couleur: 'bleu', libelle: 'Flèche b', symbole: 'b', min: -2, max: 2 },
    projection: { type: 'booleen', defaut: true, libelle: 'Montrer l’ombre de b sur a' },
  },
  presets: [
    { nom: 'Même sens', valeurs: { a: [1, 0, 0], b: [1.5, 0, 0] } },
    { nom: 'Perpendiculaires', valeurs: { a: [1, 0, 0], b: [0, 1, 0] } },
    { nom: 'Opposés', valeurs: { a: [1, 0, 0], b: [-1, 0, 0] } },
    { nom: 'Normale et haut', valeurs: { a: [0, 0, 1], b: [0.6, 0, 0.8] } },
  ],
  defi: {
    texte: 'déplace les flèches pour obtenir un produit scalaire nul (a · b = 0).',
    reussi: ({ a, b }) => length(a) > 0.3 && length(b) > 0.3 && Math.abs(dot(a, b)) < 0.02,
  },
  Vue: ({ v, set }) => {
    const d = dot(v.a, v.b)
    const la = length(v.a)
    // « Ombre » de b sur la droite de a : la longueur signée de cette ombre vaut a·b / |a|.
    const proj: Vec3 = la > 1e-6 ? scale(normalize(v.a), d / la) : [0, 0, 0]
    return (
      <Scene3D
        taille={2}
        surimpression={
          <div className="max-w-[15rem] rounded-md border border-bord bg-fond/85 px-2.5 py-1.5 text-[11px] leading-snug text-doux backdrop-blur">
            Les boules sont le <span className="text-texte">bout des flèches</span>. Glisser : déplacer à l’horizontale.
            <br />
            <kbd className="font-mono text-texte">Maj</kbd> + glisser : monter ou descendre.
          </div>
        }
      >
        <Fleche vers={v.a} couleur="rouge" etiquette="a" />
        <Fleche vers={v.b} couleur="bleu" etiquette="b" />
        <PointDeplacable position={v.a} onChange={(p) => set('a', p)} couleur="rouge" nom="a" />
        <PointDeplacable position={v.b} onChange={(p) => set('b', p)} couleur="bleu" nom="b" />
        <Arc a={v.a} b={v.b} couleur="vert" etiquette={`θ = ${formater((angle(v.a, v.b) * 180) / Math.PI, 0)}°`} />
        {v.projection && la > 1e-6 && length(proj) > 1e-3 && (
          <>
            <Trait points={[v.b, proj]} pointille couleur="bleu" opacite={0.6} />
            <Trait points={[[0, 0, 0], proj]} couleur="vert" epaisseur={6} opacite={0.85} />
            <Etiquette position={scale(proj, 0.5).map((x, i) => (i === 2 ? x - 0.18 : x)) as Vec3} couleur="vert">
              ombre de b
            </Etiquette>
          </>
        )}
      </Scene3D>
    )
  },
  Lecture: ({ v }) => {
    const d = dot(v.a, v.b)
    const la = length(v.a)
    const lb = length(v.b)
    const cos = la * lb > 1e-9 ? d / (la * lb) : 0
    const [ax, ay, az] = v.a
    const [bx, by, bz] = v.b
    const r = (x: string) => `\\col{rouge}{${x}}`
    const b = (x: string) => `\\col{bleu}{${x}}`
    return (
      <div className="space-y-3 border-t border-bord pt-3 text-sm">
        <div>
          <div className="mb-1 text-xs text-doux">On multiplie les composantes deux à deux, puis on additionne :</div>
          <div className="overflow-x-auto text-[0.9rem] leading-loose">
            <FormuleLive tex={`${r(n(ax))}\\times${b(n(bx))} + ${r(n(ay))}\\times${b(n(by))} + ${r(n(az))}\\times${b(n(bz))}`} />
            <br />
            <FormuleLive tex={`\\col{rouge}{\\vec a}\\cdot\\col{bleu}{\\vec b} = \\mathbf{${n(d)}}`} />
          </div>
        </div>
        <p className="text-texte">{lecture(cos)}</p>
        <Jauge valeur={cos} libelle="Même direction ? (cos θ)" couleur="vert" />
        <p className="text-xs text-doux">
          La longueur des flèches compte aussi : a · b = |a| × |b| × cos θ = {n(la)} × {n(lb)} × {n(cos)}. Avec deux flèches de longueur 1, il ne reste que cos θ.
        </p>
      </div>
    )
  },
})
