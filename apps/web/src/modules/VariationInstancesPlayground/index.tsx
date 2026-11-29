import { useLayoutEffect, useMemo, useRef } from 'react'
import { Euler, IcosahedronGeometry, Matrix4, Quaternion, Vector3, type InstancedMesh } from 'three'
import { aleatoire } from '../../briques/aleatoire'
import { Coin, defineModule } from '../../briques/module'
import { formater } from '../../briques/math'
import { Scene3D } from '../../briques/scene/Scene3D'
import { instances, jumeaux, MODELES, type Instance } from './variation'

const TEINTES = ['#8d939c', '#a39582', '#7f918a']
const NOMS = ['rocher_A', 'rocher_B', 'rocher_C']

/** Trois rochers : une Ico Sphere cabossée, chacune avec sa graine. Le bas est aplati pour poser au sol. */
function rocher(variante: number) {
  const g = new IcosahedronGeometry(0.1, 1)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const v = new Vector3(p.getX(i), p.getY(i), p.getZ(i))
    // Même position, même bosse : les sommets partagés par plusieurs triangles restent soudés.
    const cle = Math.round(v.x * 1000) * 73856093 ^ Math.round(v.y * 1000) * 19349663 ^ Math.round(v.z * 1000) * 83492791
    v.multiplyScalar(0.75 + 0.5 * aleatoire(cle, variante + 3))
    if (variante === 1) v.z *= 1.5
    if (variante === 2) v.x *= 1.4
    v.z = Math.max(v.z, -0.03) + 0.03
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

const m4 = new Matrix4()
const q = new Quaternion()
const e = new Euler()
const pos = new Vector3()
const ech = new Vector3()

function Rochers({ liste, variante }: { liste: Instance[]; variante: number }) {
  const ref = useRef<InstancedMesh>(null)
  const geo = useMemo(() => rocher(variante), [variante])
  const miennes = liste.filter((x) => x.modele === variante)
  const capacite = Math.max(1, liste.length)
  useLayoutEffect(() => {
    const m = ref.current!
    miennes.forEach((x, i) => {
      m.setMatrixAt(i, m4.compose(pos.set(...x.position), q.setFromEuler(e.set(...x.rotation, 'XYZ')), ech.set(...x.echelle)))
    })
    m.count = miennes.length
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [miennes])
  return (
    <instancedMesh ref={ref} args={[geo, undefined, capacite]} key={capacite} raycast={() => null}>
      <meshStandardMaterial color={TEINTES[variante]} roughness={0.85} flatShading />
    </instancedMesh>
  )
}

/**
 * Casser la répétition d'un scatter : un Random Value par canal (échelle, étirement, rotation,
 * inclinaison) et Pick Instance pour choisir un rocher dans la collection.
 */
export default defineModule({
  id: 'VariationInstancesPlayground',
  titre: 'Un champ de rochers qui ne se répète pas',
  description: 'Ajoute de l’aléatoire canal par canal : échelle, étirement, rotation, inclinaison, puis le choix du modèle dans la collection.',
  brique: 'scene-vecteurs-3d',
  variables: {
    n: { type: 'nombre', defaut: 8, min: 3, max: 14, pas: 1, couleur: 'bleu', libelle: 'Points par côté', symbole: 'n' },
    graine: { type: 'nombre', defaut: 0, min: 0, max: 50, pas: 1, couleur: 'rose', libelle: 'Seed', symbole: 's' },
    echelleMin: { type: 'nombre', defaut: 1, min: 0.2, max: 2, pas: 0.05, couleur: 'jaune', libelle: 'Scale min', symbole: 'min' },
    echelleMax: { type: 'nombre', defaut: 1, min: 0.2, max: 2, pas: 0.05, couleur: 'jaune', libelle: 'Scale max', symbole: 'max' },
    etirement: { type: 'nombre', defaut: 0, min: 0, max: 0.5, pas: 0.05, couleur: 'orange', libelle: 'Étirement', symbole: 'e' },
    rotation: { type: 'nombre', defaut: 0, min: 0, max: 360, pas: 5, couleur: 'vert', libelle: 'Rotation Z', symbole: 'θ', unite: '°' },
    inclinaison: { type: 'nombre', defaut: 0, min: 0, max: 30, pas: 1, couleur: 'violet', libelle: 'Inclinaison', symbole: 'φ', unite: '°' },
    modele: {
      type: 'choix',
      defaut: 'premier',
      options: [
        { valeur: 'premier', libelle: 'Toujours A' },
        { valeur: 'index', libelle: 'Index' },
        { valeur: 'aleatoire', libelle: 'Aléatoire' },
      ],
      libelle: 'Pick Instance : modèle choisi par',
    },
  },
  presets: [
    { nom: 'Copier-coller', valeurs: { echelleMin: 1, echelleMax: 1, etirement: 0, rotation: 0, inclinaison: 0, modele: 'premier' } },
    { nom: 'Rayures', valeurs: { modele: 'index' } },
    { nom: 'Naturel', valeurs: { echelleMin: 0.55, echelleMax: 1.5, etirement: 0.2, rotation: 360, inclinaison: 10, modele: 'aleatoire' } },
  ],
  defi: {
    texte: 'casse la répétition : des rochers de 0,6 à 1,4 au moins, une rotation Z complète et un modèle tiré au hasard pour chaque point.',
    reussi: ({ echelleMin, echelleMax, rotation, modele }) => echelleMin <= 0.6 && echelleMax >= 1.4 && rotation >= 359 && modele === 'aleatoire',
  },
  Vue: ({ v }) => {
    const liste = useMemo(() => instances(v), [v])
    return (
      <div className="absolute inset-0">
        <Scene3D taille={1.8}>
          {Array.from({ length: MODELES }, (_, k) => (
            <Rochers key={k} liste={liste} variante={k} />
          ))}
        </Scene3D>
        <Coin position="bas-gauche">
          <span className="flex gap-2 rounded-md border border-bord bg-fond/85 px-2 py-0.5 font-mono text-xs backdrop-blur">
            {NOMS.map((nom, k) => (
              <span key={nom} style={{ color: TEINTES[k] }}>
                {nom} × {liste.filter((x) => x.modele === k).length}
              </span>
            ))}
          </span>
        </Coin>
      </div>
    )
  },
  Lecture: ({ v }) => {
    const j = jumeaux(v)
    const min = Math.min(v.echelleMin, v.echelleMax)
    const max = Math.max(v.echelleMin, v.echelleMax)
    return (
      <div className="space-y-1.5 text-xs text-doux">
        <p>
          {v.n * v.n} rochers, échelle de <span className="font-mono text-[var(--v-jaune)]">{formater(min)}</span> à{' '}
          <span className="font-mono text-[var(--v-jaune)]">{formater(max)}</span>, rotation Z tirée entre 0 et{' '}
          <span className="font-mono text-[var(--v-vert)]">{v.rotation}°</span>.{' '}
          {v.echelleMin > v.echelleMax && 'Min plus grand que Max : Random Value tire quand même entre les deux, à l’envers. '}
        </p>
        <p className="text-texte">
          {j > 0
            ? `${j} rochers sont la copie exacte de leur voisin de droite : l’œil repère ces doublons tout de suite.`
            : v.modele === 'index'
              ? 'Plus aucun doublon, mais les modèles se suivent A, B, C, A, B, C… : regarde de près, des diagonales apparaissent.'
              : 'Aucun rocher n’est la copie de son voisin. Change la graine pour un autre tirage, tout aussi reproductible.'}
        </p>
      </div>
    )
  },
})
