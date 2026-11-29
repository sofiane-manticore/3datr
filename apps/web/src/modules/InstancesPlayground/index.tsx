import { useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, IcosahedronGeometry, Object3D, type BufferGeometry, type InstancedMesh, type Mesh } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { teinte } from '../../briques/couleurs'
import { Coin, defineModule } from '../../briques/module'
import { Scene3D, useScene } from '../../briques/scene/Scene3D'
import { bilan, detailThree, lisible, type Objet } from './memoire'

const objet = new Object3D()

/** Au-delà, fusionner les copies figerait le navigateur : on dessine en instances, le bilan reste celui d'une géométrie réalisée. */
const SOMMETS_MAX_FUSION = 1_200_000

/** Barre proportionnelle, pour comparer deux poids en mémoire. */
function Barre({ libelle, octets, max, couleur }: { libelle: string; octets: number; max: number; couleur: string }) {
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-doux">{libelle}</span>
        <span className="font-mono tabular-nums" style={{ color: `var(--v-${couleur})` }}>
          {lisible(octets)}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full" style={{ width: `${Math.max(0.5, (octets / max) * 100)}%`, background: `var(--v-${couleur})` }} />
      </div>
    </div>
  )
}

/** Les points de la grille : Grid n × n, puis Mesh to Points. */
function points(n: number) {
  const pts: [number, number][] = []
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pts.push([n === 1 ? 0 : -1.5 + (3 * i) / (n - 1), n === 1 ? 0 : -1.5 + (3 * j) / (n - 1)])
  return pts
}

function source(type: Objet, subdivisions: number, rayon: number): BufferGeometry {
  return type === 'cube' ? new BoxGeometry(rayon * 1.6, rayon * 1.6, rayon * 1.6) : new IcosahedronGeometry(rayon, detailThree(subdivisions))
}

function placer(n: number, echelle: number, rotation: number, i: number) {
  const pts = points(n)
  const [x, y] = pts[i]
  objet.position.set(x, y, 0)
  objet.rotation.set(0, 0, (rotation * Math.PI) / 180)
  objet.scale.setScalar(echelle)
  objet.updateMatrix()
  return objet.matrix
}

/** Instances : un seul maillage dessiné n² fois, chacun avec sa matrice. */
function Instances({ n, type, subdivisions, echelle, rotation }: { n: number; type: Objet; subdivisions: number; echelle: number; rotation: number }) {
  const { jetons } = useScene()
  const ref = useRef<InstancedMesh>(null)
  const geo = useMemo(() => source(type, subdivisions, 0.09), [type, subdivisions])
  const total = n * n
  useLayoutEffect(() => {
    const m = ref.current!
    for (let i = 0; i < total; i++) m.setMatrixAt(i, placer(n, echelle, rotation, i))
    m.count = total
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [n, total, echelle, rotation])
  return (
    <instancedMesh ref={ref} args={[geo, undefined, total]} key={`${total}-${type}-${subdivisions}`} raycast={() => null}>
      <meshStandardMaterial color={jetons.accent} roughness={0.45} flatShading />
    </instancedMesh>
  )
}

/** Géométrie réalisée : toutes les copies fusionnées en un seul gros maillage. */
function Realisee({ n, type, subdivisions, echelle, rotation }: { n: number; type: Objet; subdivisions: number; echelle: number; rotation: number }) {
  const { jetons } = useScene()
  const ref = useRef<Mesh>(null)
  const geo = useMemo(() => {
    const base = source(type, subdivisions, 0.09)
    const copies = Array.from({ length: n * n }, (_, i) => base.clone().applyMatrix4(placer(n, echelle, rotation, i)))
    const g = mergeGeometries(copies)
    copies.forEach((c) => c.dispose())
    base.dispose()
    return g
  }, [n, type, subdivisions, echelle, rotation])
  return (
    <mesh ref={ref} geometry={geo} raycast={() => null}>
      <meshStandardMaterial color={teinte(jetons, 'orange')} roughness={0.45} flatShading />
    </mesh>
  )
}

/**
 * Instance on Points puis, au choix, Realize Instances : même image à l'écran,
 * mais un maillage partagé et des matrices d'un côté, des milliers de sommets copiés de l'autre.
 */
export default defineModule({
  id: 'InstancesPlayground',
  titre: 'Instancier ou réaliser',
  description: 'Pose un objet sur chaque point d’une grille, puis coche Realize Instances : l’image ne change pas, mais le nombre de sommets et la mémoire explosent.',
  brique: 'scene-vecteurs-3d',
  variables: {
    n: { type: 'nombre', defaut: 10, min: 1, max: 30, pas: 1, couleur: 'bleu', libelle: 'Points par côté', symbole: 'n' },
    objet: {
      type: 'choix',
      defaut: 'ico',
      options: [
        { valeur: 'ico', libelle: 'Ico Sphere' },
        { valeur: 'cube', libelle: 'Cube' },
      ],
      libelle: 'Instance',
    },
    subdivisions: { type: 'nombre', defaut: 3, min: 1, max: 4, pas: 1, couleur: 'violet', libelle: 'Subdivisions', symbole: 's' },
    echelle: { type: 'nombre', defaut: 1, min: 0.2, max: 1.6, pas: 0.05, couleur: 'jaune', libelle: 'Scale', symbole: 'k' },
    rotation: { type: 'nombre', defaut: 0, min: 0, max: 90, pas: 1, couleur: 'orange', libelle: 'Rotation Z', symbole: 'θ', unite: '°' },
    realiser: { type: 'booleen', defaut: false, libelle: 'Realize Instances' },
  },
  presets: [
    { nom: '100 sphères', valeurs: { n: 10, objet: 'ico', subdivisions: 3, realiser: false } },
    { nom: '900 sphères réalisées', valeurs: { n: 30, objet: 'ico', subdivisions: 4, realiser: true } },
    { nom: 'Cubes tournés', valeurs: { n: 12, objet: 'cube', rotation: 45, realiser: false } },
  ],
  defi: {
    texte: 'pose au moins 400 Ico Spheres de 4 subdivisions ou plus en gardant la scène sous 100 Ko.',
    reussi: ({ n, objet, subdivisions, realiser }) => objet === 'ico' && subdivisions >= 4 && n * n >= 400 && bilan(objet, subdivisions, n * n, realiser).octets < 100 * 1024,
  },
  Vue: ({ v }) => {
    const b = bilan(v.objet, v.subdivisions, v.n * v.n, v.realiser)
    // Three.js dessine chaque triangle avec ses trois sommets : c'est ce qu'il faudrait fusionner.
    const fusionnable = b.faces * (v.objet === 'cube' ? 6 : 3) <= SOMMETS_MAX_FUSION
    const Rendu = v.realiser && fusionnable ? Realisee : Instances
    return (
      <div className="absolute inset-0">
        <Scene3D taille={1.8}>
          <Rendu n={v.n} type={v.objet} subdivisions={v.subdivisions} echelle={v.echelle} rotation={v.rotation} />
        </Scene3D>
        <Coin position="bas-gauche">
          <span className="rounded-md border border-bord bg-fond/85 px-2 py-0.5 font-mono text-xs text-texte backdrop-blur">
            {v.realiser
              ? `1 maillage de ${b.sommets.toLocaleString('fr-FR')} sommets${fusionnable ? '' : ' (dessiné en instances pour ne pas figer ton navigateur)'}`
              : `1 maillage de ${b.maillage.sommets.toLocaleString('fr-FR')} sommets + ${(v.n * v.n).toLocaleString('fr-FR')} matrices`}
          </span>
        </Coin>
      </div>
    )
  },
  Lecture: ({ v }) => {
    const copies = v.n * v.n
    const b = bilan(v.objet, v.subdivisions, copies, v.realiser)
    const rapport = b.realisee / b.instances
    return (
      <div className="space-y-2 border-t border-bord pt-3 text-xs text-doux">
        <Barre libelle="En instances" octets={b.instances} max={Math.max(b.instances, b.realisee)} couleur="bleu" />
        <Barre libelle="Réalisée" octets={b.realisee} max={Math.max(b.instances, b.realisee)} couleur="orange" />
        <p>
          {copies.toLocaleString('fr-FR')} copies d’un maillage de {b.maillage.sommets.toLocaleString('fr-FR')} sommets et {b.maillage.faces.toLocaleString('fr-FR')} faces.{' '}
          <span className="text-texte">
            {copies === 1
              ? 'Une seule copie : instancier ou réaliser revient au même.'
              : rapport > 1.05
                ? `Réaliser coûte ${rapport.toFixed(rapport < 10 ? 1 : 0).replace('.', ',')} fois plus de mémoire que d’instancier.`
                : 'Pour un objet aussi petit, la matrice d’une instance pèse presque autant que l’objet lui-même : instancier ne gagne presque rien.'}
          </span>
        </p>
      </div>
    )
  },
})
