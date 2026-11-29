import { useMemo } from 'react'
import { BufferAttribute, BufferGeometry, DoubleSide } from 'three'
import { teinte } from '../briques/couleurs'
import { defineModule } from '../briques/module'
import { FormuleLive } from '../briques/FormuleLive'
import { Jauge } from '../briques/Jauge'
import { add, angle, arrondi, cross, formater, length, scale, type Vec3 } from '../briques/math'
import { Arc, Etiquette, Fleche, PointDeplacable, Scene3D, Trait, useScene } from '../briques/scene/Scene3D'

const n = (x: number) => formater(x, 2)
/** Écriture courte pour les produits détaillés : 1.2 plutôt que 1.20, 0 plutôt que 0.00. */
const k = (x: number) => String(arrondi(x, 2)).replace('-', '−')

/** Parallélogramme 0, a, a + b, b : son aire est la longueur de a × b. */
function Parallelogramme({ a, b, couleur }: { a: Vec3; b: Vec3; couleur: string }) {
  const { jetons } = useScene()
  const geometrie = useMemo(() => {
    const s = add(a, b)
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, ...a, ...s, 0, 0, 0, ...s, ...b]), 3))
    return g
  }, [a, b])
  const c = teinte(jetons, couleur)
  return (
    <>
      <mesh geometry={geometrie} raycast={() => null}>
        <meshBasicMaterial color={c} transparent opacity={0.18} side={DoubleSide} depthWrite={false} />
      </mesh>
      <Trait points={[a, add(a, b), b]} couleur={couleur} pointille opacite={0.7} />
    </>
  )
}

/** Ce que dit le résultat, en mots. */
function lecture(sin: number, lc: number) {
  if (lc < 0.02) return 'a et b sont alignés (même sens ou sens opposé) : aucune perpendiculaire unique, le résultat est nul.'
  if (sin > 0.98) return 'a et b sont à angle droit : le parallélogramme est un rectangle, l’aire est maximale pour ces longueurs.'
  return 'Le résultat sort perpendiculairement au plan formé par a et b. Plus ils s’écartent, plus il est long.'
}

/** Produit vectoriel de deux flèches : la perpendiculaire, l'aire et l'effet de l'ordre. */
export default defineModule({
  id: 'CrossProductPlayground',
  titre: 'Produit vectoriel de deux flèches',
  description: 'Déplace le bout des flèches a et b : la flèche verte, perpendiculaire aux deux, est leur produit vectoriel. Sa longueur est l’aire du parallélogramme.',
  brique: 'scene-vecteurs-3d',
  variables: {
    a: { type: 'vec3', defaut: [1.2, 0, 0], couleur: 'rouge', libelle: 'Flèche a', symbole: 'a', min: -2, max: 2 },
    b: { type: 'vec3', defaut: [0.4, 1, 0], couleur: 'bleu', libelle: 'Flèche b', symbole: 'b', min: -2, max: 2 },
    inverser: { type: 'booleen', defaut: false, libelle: 'Inverser l’ordre (b × a)' },
    parallelogramme: { type: 'booleen', defaut: true, libelle: 'Montrer le parallélogramme (aire)' },
  },
  presets: [
    { nom: 'X × Y', valeurs: { a: [1, 0, 0], b: [0, 1, 0], inverser: false } },
    { nom: 'Y × X', valeurs: { a: [1, 0, 0], b: [0, 1, 0], inverser: true } },
    { nom: 'Alignés', valeurs: { a: [1, 0, 0], b: [-1.5, 0, 0], inverser: false } },
    { nom: 'Triangle penché', valeurs: { a: [1, 0, 0.5], b: [0, 1, 0.5], inverser: false } },
  ],
  defi: {
    texte: 'sans inverser l’ordre, garde a sur l’axe X et place les flèches pour que a × b pointe vers le bas (−Z) avec une aire d’au moins 1.',
    reussi: ({ a, b, inverser }) => {
      const c = cross(a, b)
      const l = length(c)
      return !inverser && Math.abs(a[1]) < 0.01 && Math.abs(a[2]) < 0.01 && l >= 0.99 && c[2] / l < -0.98
    },
  },
  Vue: ({ v, set }) => {
    const c = v.inverser ? cross(v.b, v.a) : cross(v.a, v.b)
    const lc = length(c)
    // Étiquette d'aire vers le coin opposé, loin de l'arc de l'angle.
    const milieu = scale(add(v.a, v.b), 0.68)
    return (
      <Scene3D
        taille={2}
        surimpression={
          <div className="max-w-[15rem] rounded-md border border-bord bg-fond/85 px-2.5 py-1.5 text-[11px] leading-snug text-doux backdrop-blur">
            Les boules sont le <span className="text-texte">bout des flèches</span>. Glisser : déplacer à l’horizontale.
            <br />
            <kbd className="font-mono text-texte">Maj</kbd> + glisser : monter ou descendre. Tourne la vue pour voir la flèche verte sortir du plan.
          </div>
        }
      >
        {v.parallelogramme && lc > 1e-3 && <Parallelogramme a={v.a} b={v.b} couleur="jaune" />}
        <Fleche vers={v.a} couleur="rouge" etiquette="a" />
        <Fleche vers={v.b} couleur="bleu" etiquette="b" />
        <Fleche vers={c} couleur="vert" etiquette={v.inverser ? 'b × a' : 'a × b'} epaisseur={0.03} />
        <PointDeplacable position={v.a} onChange={(p) => set('a', p)} couleur="rouge" nom="a" />
        <PointDeplacable position={v.b} onChange={(p) => set('b', p)} couleur="bleu" nom="b" />
        <Arc a={v.a} b={v.b} rayon={0.3} couleur="violet" etiquette={`θ = ${formater((angle(v.a, v.b) * 180) / Math.PI, 0)}°`} />
        {v.parallelogramme && lc > 1e-3 && (
          <Etiquette position={milieu} couleur="jaune">
            aire = {n(lc)}
          </Etiquette>
        )}
      </Scene3D>
    )
  },
  Lecture: ({ v }) => {
    const [p, q] = v.inverser ? [v.b, v.a] : [v.a, v.b]
    const c = cross(p, q)
    const la = length(v.a)
    const lb = length(v.b)
    const lc = length(c)
    const sin = la * lb > 1e-9 ? lc / (la * lb) : 0
    const cp = v.inverser ? 'bleu' : 'rouge'
    const cq = v.inverser ? 'rouge' : 'bleu'
    const P = (x: string) => `\\col{${cp}}{${x}}`
    const Q = (x: string) => `\\col{${cq}}{${x}}`
    // Les négatifs entre parenthèses : « 1 × (−1) » se lit mieux que « 1 × −1 ».
    const f = (x: number) => (arrondi(x, 2) < 0 ? `(${k(x)})` : k(x))
    const comp = (i: number, j: number) => `${P(f(p[i]))}\\times${Q(f(q[j]))} - ${P(f(p[j]))}\\times${Q(f(q[i]))}`
    const nomP = v.inverser ? '\\vec b' : '\\vec a'
    const nomQ = v.inverser ? '\\vec a' : '\\vec b'
    return (
      <div className="space-y-3 border-t border-bord pt-3 text-sm">
        <div>
          <div className="mb-1 text-xs text-doux">Chaque composante croise les deux autres axes (produit en croix) :</div>
          <div className="overflow-x-auto text-[0.85rem] leading-loose whitespace-nowrap">
            <FormuleLive tex={`x = ${comp(1, 2)} = ${n(c[0])}`} />
            <br />
            <FormuleLive tex={`y = ${comp(2, 0)} = ${n(c[1])}`} />
            <br />
            <FormuleLive tex={`z = ${comp(0, 1)} = ${n(c[2])}`} />
            <br />
            <FormuleLive tex={`${P(nomP)}\\times${Q(nomQ)} = \\col{vert}{(${n(c[0])},\\ ${n(c[1])},\\ ${n(c[2])})}`} />
          </div>
        </div>
        <p className="text-texte">{lecture(sin, lc)}</p>
        <Jauge valeur={sin} min={0} max={1} libelle="Écartement (sin θ)" couleur="violet" />
        <p className="text-xs text-doux">
          Longueur du résultat = aire du parallélogramme = |a| × |b| × sin θ = {n(la)} × {n(lb)} × {n(sin)} = {n(lc)}.
          {v.inverser ? ' L’ordre est inversé : même longueur, sens opposé.' : ' Coche « Inverser l’ordre » : la flèche verte se retourne.'}
        </p>
      </div>
    )
  },
})
