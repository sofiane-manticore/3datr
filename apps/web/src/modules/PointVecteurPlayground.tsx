import { defineModule } from '../briques/module'
import { FormuleLive } from '../briques/FormuleLive'
import { add, formater, length, normalize, sub, type Vec3 } from '../briques/math'
import { Etiquette, Fleche, PointDeplacable, Scene3D, Trait } from '../briques/scene/Scene3D'

const n = (x: number) => formater(x, 2)
const ORIGINE: Vec3 = [0, 0, 0]
/** Mêmes teintes que les axes du repère de la scène. */
const AXES = ['#d0575f', '#6aa13d', '#4f7fd0'] as const
const proche = (a: Vec3, b: Vec3, tol = 0.01) => a.every((x, i) => Math.abs(x - b[i]) < tol)

/**
 * Point et vecteur : deux points A et B que l'on déplace, et la flèche B − A qui les relie.
 * On peut décomposer la flèche en marches x, y, z, la ramener à l'origine
 * (un vecteur n'a pas d'adresse) et n'en garder que la direction (longueur 1).
 */
export default defineModule({
  id: 'PointVecteurPlayground',
  titre: 'Deux points et la flèche qui les relie',
  description: 'Déplace les points A et B : la flèche violette est le vecteur B − A, ses trois nombres disent de combien on avance sur x, y et z.',
  brique: 'scene-vecteurs-3d',
  // Six réglages et une lecture en trois lignes : à côté de la vue, ils l'écraseraient.
  disposition: 'dessous',
  variables: {
    A: { type: 'vec3', defaut: [-1, -0.5, 0], couleur: 'orange', libelle: 'Point A (départ)', symbole: 'A', min: -2, max: 2, pas: 0.05 },
    B: { type: 'vec3', defaut: [1, 0.5, 1], couleur: 'bleu', libelle: 'Point B (arrivée)', symbole: 'B', min: -2, max: 2, pas: 0.05 },
    marches: { type: 'booleen', defaut: true, libelle: 'Marches x, puis y, puis z' },
    positions: { type: 'booleen', defaut: false, libelle: 'Positions depuis l’origine' },
    copie: { type: 'booleen', defaut: false, libelle: 'Même flèche posée à l’origine' },
    direction: { type: 'booleen', defaut: false, libelle: 'Direction seule (longueur 1)' },
  },
  presets: [
    { nom: 'Monter de 1', valeurs: { A: [0.5, 0.5, 0], B: [0.5, 0.5, 1] } },
    { nom: 'Depuis l’origine', valeurs: { A: [0, 0, 0], B: [1.5, 1, 0.5], positions: true } },
    { nom: 'Même flèche, ailleurs', valeurs: { A: [-1.5, 0.5, 0.5], B: [0.5, 1.5, 1.5], copie: true } },
    { nom: 'Points confondus', valeurs: { A: [1, -1, 0.5], B: [1, -1, 0.5] } },
  ],
  defi: {
    texte: 'place A et B pour que la flèche B − A vaille exactement (1 ; 0 ; 1), avec A ailleurs qu’à l’origine.',
    reussi: ({ A, B }) => length(A) > 0.3 && proche(sub(B, A), [1, 0, 1]),
  },
  Vue: ({ v, set }) => {
    const d = sub(v.B, v.A)
    const l = length(d)
    const u = normalize(d)
    // Les marches : de A, on avance sur x, puis sur y, puis sur z, et on arrive en B.
    const p1: Vec3 = [v.B[0], v.A[1], v.A[2]]
    const p2: Vec3 = [v.B[0], v.B[1], v.A[2]]
    const marches: [Vec3, Vec3][] = [
      [v.A, p1],
      [p1, p2],
      [p2, v.B],
    ]
    return (
      <Scene3D
        taille={2}
        surimpression={
          <div className="max-w-[15rem] rounded-md border border-bord bg-fond/85 px-2.5 py-1.5 text-[11px] leading-snug text-doux backdrop-blur">
            Attrape les boules <span className="text-texte">A</span> et <span className="text-texte">B</span>. Glisser : déplacer à l’horizontale.
            <br />
            <kbd className="font-mono text-texte">Maj</kbd> + glisser : monter ou descendre.
          </div>
        }
      >
        {v.positions && (
          <>
            <Fleche vers={v.A} couleur="orange" opacite={0.45} epaisseur={0.015} />
            <Fleche vers={v.B} couleur="bleu" opacite={0.45} epaisseur={0.015} />
          </>
        )}
        {v.marches &&
          marches.map(([de, vers], i) =>
            Math.abs(d[i]) > 1e-3 ? (
              <group key={i}>
                <Trait points={[de, vers]} couleur={AXES[i]} epaisseur={3} opacite={0.9} />
                <Etiquette position={[0, 1, 2].map((k) => (de[k] + vers[k]) / 2 + (k === 2 ? 0.12 : 0)) as Vec3} couleur={AXES[i]}>
                  {`${'xyz'[i]} ${d[i] > 0 ? '+' : ''}${n(d[i])}`}
                </Etiquette>
              </group>
            ) : null,
          )}
        {v.copie && l > 1e-3 && (
          <>
            <Trait points={[v.A, ORIGINE]} pointille couleur="violet" opacite={0.5} epaisseur={1} />
            <Trait points={[v.B, d]} pointille couleur="violet" opacite={0.5} epaisseur={1} />
            <Fleche vers={d} couleur="violet" opacite={0.55} etiquette="même vecteur" />
          </>
        )}
        <Fleche de={v.A} vers={v.B} couleur="violet" epaisseur={0.03} />
        {l > 0.3 && (
          <Etiquette position={[(v.A[0] + v.B[0]) / 2, (v.A[1] + v.B[1]) / 2, (v.A[2] + v.B[2]) / 2 + 0.16]} couleur="violet">
            B − A
          </Etiquette>
        )}
        {v.direction && l > 1e-3 && <Fleche de={v.A} vers={add(v.A, u)} couleur="vert" epaisseur={0.04} etiquette="direction (longueur 1)" />}
        <PointDeplacable position={v.A} onChange={(p) => set('A', p)} couleur="orange" nom="A" />
        <PointDeplacable position={v.B} onChange={(p) => set('B', p)} couleur="bleu" nom="B" />
        <Etiquette position={[v.A[0], v.A[1], v.A[2] - 0.2]} couleur="orange">
          A
        </Etiquette>
        <Etiquette position={[v.B[0], v.B[1], v.B[2] + 0.22]} couleur="bleu">
          B
        </Etiquette>
      </Scene3D>
    )
  },
  Lecture: ({ v }) => {
    const d = sub(v.B, v.A)
    const l = length(d)
    const u = normalize(d)
    const o = (x: string) => `\\col{orange}{${x}}`
    const b = (x: string) => `\\col{bleu}{${x}}`
    const vi = (x: string) => `\\col{violet}{${x}}`
    const triplet = (p: Vec3, f: (x: string) => string = (x) => x) => `(${p.map((x) => f(n(x))).join(';\\ ')})`
    return (
      <div className="space-y-3 border-t border-bord pt-3 text-sm">
        <div>
          <div className="mb-1 text-xs text-doux">Arrivée moins départ, composante par composante :</div>
          <div className="overflow-x-auto text-[0.9rem] leading-loose">
            <FormuleLive tex={`${vi('\\vec{AB}')} = ${b('B')} - ${o('A')}`} />
            <br />
            <FormuleLive tex={`= ${triplet(v.B, b)} - ${triplet(v.A, o)}`} />
            <br />
            <FormuleLive tex={`= \\mathbf{${triplet(d, vi)}}`} />
          </div>
        </div>
        {l < 1e-3 ? (
          <p className="text-texte">A et B sont au même endroit : la flèche est le vecteur nul (0 ; 0 ; 0). Il n’a pas de direction.</p>
        ) : (
          <>
            <p className="text-texte">
              A et B disent <em>où</em> on est. La flèche dit <em>de combien</em> on bouge : {n(d[0])} sur x, {n(d[1])} sur y, {n(d[2])} sur z.
            </p>
            <div className="text-xs text-doux">
              Longueur du trajet : <FormuleLive tex={`\\lVert ${vi('\\vec{AB}')} \\rVert = ${n(l)}`} />
              <br />
              Direction seule : <FormuleLive tex={`\\col{vert}{${triplet(u)}}`} />
            </div>
          </>
        )}
        {v.copie && l > 1e-3 && (
          <p className="text-xs text-doux">
            Posée à l’origine, la même flèche pointe sur ({n(d[0])} ; {n(d[1])} ; {n(d[2])}) : un vecteur n’a pas d’adresse, seulement une longueur et un sens.
          </p>
        )}
      </div>
    )
  },
})
