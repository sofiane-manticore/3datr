import { useLayoutEffect, useMemo, useRef } from 'react'
import { BufferAttribute, BufferGeometry, DoubleSide, Object3D, type InstancedMesh } from 'three'
import { teinte } from '../../briques/couleurs'
import { Coin, defineModule } from '../../briques/module'
import { formater, type Vec3 } from '../../briques/math'
import { Scene3D, useScene } from '../../briques/scene/Scene3D'
import { aireTerrain, distribuer, plusPetiteDistance, terrain } from './distribution'

function Terrain({ relief, fil }: { relief: number; fil: boolean }) {
  const { jetons } = useScene()
  const geometrie = useMemo(() => {
    const { sommets, triangles } = terrain(relief)
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(sommets.flat()), 3))
    g.setIndex(triangles.flat())
    g.computeVertexNormals()
    return g
  }, [relief])
  return (
    <>
      <mesh geometry={geometrie} raycast={() => null}>
        <meshStandardMaterial color={teinte(jetons, 'vert')} transparent opacity={0.35} side={DoubleSide} roughness={0.9} depthWrite={false} />
      </mesh>
      {fil && (
        <mesh geometry={geometrie} raycast={() => null}>
          <meshBasicMaterial color={jetons.doux} wireframe transparent opacity={0.35} />
        </mesh>
      )}
    </>
  )
}

const objet = new Object3D()

function Points({ points }: { points: Vec3[] }) {
  const { jetons } = useScene()
  const ref = useRef<InstancedMesh>(null)
  const capacite = Math.max(1, points.length)
  useLayoutEffect(() => {
    const m = ref.current!
    points.forEach((p, i) => {
      objet.position.set(p[0], p[1], p[2] + 0.02)
      objet.updateMatrix()
      m.setMatrixAt(i, objet.matrix)
    })
    m.count = points.length
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [points])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, capacite]} key={capacite} raycast={() => null}>
      <sphereGeometry args={[0.03, 10, 8]} />
      <meshStandardMaterial color={jetons.accent} roughness={0.4} />
    </instancedMesh>
  )
}

/**
 * Distribute Points on Faces sur un terrain : densité, graine, et les deux modes de Blender.
 * Random fait des amas et des trous, Poisson Disk impose un écart minimal entre voisins.
 */
export default defineModule({
  id: 'DistributionPointsPlayground',
  titre: 'Semer des points sur un terrain',
  description: 'Règle la densité et la graine, puis passe de Random à Poisson Disk : les amas disparaissent et la distance minimale entre deux points est respectée.',
  brique: 'scene-vecteurs-3d',
  variables: {
    mode: {
      type: 'choix',
      defaut: 'random',
      options: [
        { valeur: 'random', libelle: 'Random' },
        { valeur: 'poisson', libelle: 'Poisson Disk' },
      ],
      libelle: 'Distribute Method',
    },
    densite: { type: 'nombre', defaut: 10, min: 0, max: 60, pas: 1, couleur: 'bleu', libelle: 'Density', symbole: 'ρ', unite: 'pts/m²' },
    distanceMin: { type: 'nombre', defaut: 0.25, min: 0, max: 0.6, pas: 0.01, couleur: 'orange', libelle: 'Distance Min', symbole: 'd', unite: 'm' },
    graine: { type: 'nombre', defaut: 0, min: 0, max: 50, pas: 1, couleur: 'rose', libelle: 'Seed', symbole: 's' },
    relief: { type: 'nombre', defaut: 0.35, min: 0, max: 0.8, pas: 0.05, couleur: 'jaune', libelle: 'Relief du terrain', symbole: 'h' },
    fil: { type: 'booleen', defaut: true, libelle: 'Montrer les triangles' },
  },
  presets: [
    { nom: 'Random clairsemé', valeurs: { mode: 'random', densite: 10 } },
    { nom: 'Random dense', valeurs: { mode: 'random', densite: 45 } },
    { nom: 'Poisson régulier', valeurs: { mode: 'poisson', densite: 50, distanceMin: 0.25 } },
    { nom: 'Terrain plat', valeurs: { relief: 0 } },
  ],
  defi: {
    texte: 'pose au moins 60 points sans qu’aucune paire soit à moins de 0,3 m l’une de l’autre.',
    reussi: ({ mode, densite, distanceMin, graine, relief }) => {
      const pts = distribuer(mode, relief, densite, distanceMin, graine)
      return pts.length >= 60 && plusPetiteDistance(pts) >= 0.3
    },
  },
  Vue: ({ v }) => {
    const points = useMemo(() => distribuer(v.mode, v.relief, v.densite, v.distanceMin, v.graine), [v.mode, v.relief, v.densite, v.distanceMin, v.graine])
    return (
      <div className="absolute inset-0">
        <Scene3D taille={1.8}>
          <Terrain relief={v.relief} fil={v.fil} />
          <Points points={points} />
        </Scene3D>
        <Coin position="bas-gauche">
          <span className="rounded-md border border-bord bg-fond/85 px-2 py-0.5 font-mono text-xs text-texte backdrop-blur">{points.length} points</span>
        </Coin>
      </div>
    )
  },
  Lecture: ({ v }) => {
    const points = distribuer(v.mode, v.relief, v.densite, v.distanceMin, v.graine)
    const d = plusPetiteDistance(points)
    const aire = aireTerrain(v.relief)
    return (
      <div className="space-y-1.5 text-xs text-doux">
        <p>
          Terrain de <span className="font-mono text-texte">{formater(aire, 1)} m²</span> : {v.mode === 'random' ? 'on attend' : 'candidats tirés'} environ{' '}
          <span className="font-mono text-[var(--v-bleu)]">{Math.round(aire * v.densite)}</span> points (Density × aire),{' '}
          <span className="font-mono text-texte">{points.length}</span> gardés.
        </p>
        <p>
          Les deux points les plus proches sont à <span className="font-mono text-texte">{Number.isFinite(d) ? `${formater(d)} m` : '—'}</span>.{' '}
          <span className="text-texte">
            {v.mode === 'random'
              ? 'En Random, chaque point ignore ses voisins : des paires presque collées et des trous apparaissent. Distance Min ne sert qu’en Poisson Disk.'
              : v.distanceMin > 0
                ? `En Poisson Disk, aucun point n’a de voisin à moins de ${formater(v.distanceMin)} m : la couverture est régulière, comme une vraie pelouse.`
                : 'Distance Min à 0 : rien n’est éliminé, c’est le même résultat qu’en Random.'}
          </span>
        </p>
      </div>
    )
  },
})
