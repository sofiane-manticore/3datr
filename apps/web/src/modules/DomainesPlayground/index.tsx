import { useMemo } from 'react'
import { BoxGeometry, DoubleSide } from 'three'
import { defineModule } from '../../briques/module'
import { formater, type Vec3 } from '../../briques/math'
import { useScene } from '../../briques/scene/Scene3D'
import { TableurAttributs } from '../../briques/tableur/TableurAttributs'
import { FIL, lire, NOMS_DOMAINES, POSITIONS, sources, TAILLES, type Domaine } from './domaines'

const DOMAINES = (['point', 'edge', 'face', 'corner'] as const).map((d) => ({ valeur: d, libelle: NOMS_DOMAINES[d] }))

/** Les faces du cube en transparence et son fil de fer, pour situer les éléments. */
function Cube() {
  const { jetons } = useScene()
  const boite = useMemo(() => new BoxGeometry(1.8, 1.8, 1.8), [])
  const fil = useMemo(() => new Float32Array(FIL.flat()), [])
  return (
    <>
      <mesh geometry={boite} raycast={() => null}>
        <meshBasicMaterial color={jetons.doux} transparent opacity={0.08} side={DoubleSide} depthWrite={false} />
      </mesh>
      <lineSegments raycast={() => null}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[fil, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color={jetons.doux} />
      </lineSegments>
    </>
  )
}

/** Une phrase qui dit ce que fait Blender quand on lit l'attribut sur un autre domaine. */
function regle(ecrit: Domaine, lu: Domaine) {
  if (ecrit === lu) return 'Même domaine à l’écriture et à la lecture : chaque élément relit exactement sa valeur.'
  const n = sources(lu, 0, ecrit).length
  const e = NOMS_DOMAINES[ecrit]
  const l = NOMS_DOMAINES[lu]
  if (n === 1) return `Chaque ${l} n’a qu’un seul ${e} à qui demander : il recopie sa valeur, rien ne se perd.`
  return `Chaque ${l} touche ${n} éléments ${e} : Blender fait la moyenne de leurs ${n} valeurs. Les écarts nets entre voisins s’adoucissent.`
}

/**
 * Un attribut écrit sur un domaine du cube, puis relu sur un autre : le Spreadsheet change de
 * nombre de lignes, et les valeurs se mélangent quand on passe d'un domaine riche à un domaine pauvre.
 */
export default defineModule({
  id: 'DomainesPlayground',
  titre: 'Les quatre domaines d’un cube',
  description: 'Choisis sur quel domaine Store Named Attribute écrit, puis sur quel domaine Named Attribute relit : le tableur change de lignes, et les valeurs se mélangent ou non.',
  brique: 'tableur-attributs',
  disposition: 'dessous',
  hauteurVue: 'h-[34rem] md:h-[24rem]',
  variables: {
    ecrit: { type: 'choix', defaut: 'face', options: DOMAINES, libelle: 'Store Named Attribute écrit sur' },
    lu: { type: 'choix', defaut: 'point', options: DOMAINES, libelle: 'Named Attribute lit sur' },
    valeur: {
      type: 'choix',
      defaut: 'z',
      options: [
        { valeur: 'z', libelle: 'Position Z' },
        { valeur: 'index', libelle: 'Index' },
      ],
      libelle: 'Valeur écrite',
    },
  },
  presets: [
    { nom: 'Face lue sur les points', valeurs: { ecrit: 'face', lu: 'point', valeur: 'z' } },
    { nom: 'Face lue sur les coins', valeurs: { ecrit: 'face', lu: 'corner', valeur: 'z' } },
    { nom: 'Point lu sur les faces', valeurs: { ecrit: 'point', lu: 'face', valeur: 'z' } },
    { nom: 'Index des arêtes', valeurs: { ecrit: 'edge', lu: 'edge', valeur: 'index' } },
  ],
  defi: {
    texte: 'écris la Position Z sur les faces, puis trouve un domaine de lecture avec plusieurs valeurs par point où les quatre coins du dessus valent exactement 0,9, comme la face.',
    reussi: ({ ecrit, lu, valeur }) => ecrit === 'face' && valeur === 'z' && lu === 'corner',
  },
  Vue: ({ v }) => {
    const valeurs = useMemo(() => lire(v.ecrit, v.lu, v.valeur), [v.ecrit, v.lu, v.valeur])
    const positions: Vec3[] = POSITIONS[v.lu]
    return (
      <TableurAttributs
        taille={1.6}
        domaine={NOMS_DOMAINES[v.lu]}
        positions={positions}
        colorerPar="valeur"
        colonnes={[
          { nom: 'valeur', valeurs, couleur: 'vert', decimales: v.valeur === 'index' && v.ecrit === v.lu ? 0 : 3 },
          { nom: 'position', valeurs: positions },
        ]}
      >
        <Cube />
      </TableurAttributs>
    )
  },
  Lecture: ({ v }) => {
    const valeurs = lire(v.ecrit, v.lu, v.valeur)
    return (
      <div className="space-y-1.5 text-xs text-doux">
        <p>
          Écrit sur <span className="text-texte">{NOMS_DOMAINES[v.ecrit]}</span> ({TAILLES[v.ecrit]} valeurs), lu sur{' '}
          <span className="text-texte">{NOMS_DOMAINES[v.lu]}</span> ({TAILLES[v.lu]} lignes dans le tableur). Valeurs lues de{' '}
          <span className="font-mono text-[var(--v-vert)]">{formater(Math.min(...valeurs))}</span> à{' '}
          <span className="font-mono text-[var(--v-vert)]">{formater(Math.max(...valeurs))}</span>.
        </p>
        <p className="text-texte">{regle(v.ecrit, v.lu)}</p>
      </div>
    )
  },
})
