import { useMemo } from 'react'
import { defineModule } from '../briques/module'
import { cross, formater, normalize, sub, type Vec3 } from '../briques/math'
import { useScene } from '../briques/scene/Scene3D'
import { teinte } from '../briques/couleurs'
import { TableurAttributs } from '../briques/tableur/TableurAttributs'

const FORMULES: Record<string, string> = { hauteur: 'Position Z', pente: '1 − Normal Z', distance: 'longueur de Position XY' }

const ATTRIBUTS = [
  { valeur: 'hauteur', libelle: 'hauteur' },
  { valeur: 'pente', libelle: 'pente' },
  { valeur: 'distance', libelle: 'distance' },
] as const

type NomAttribut = (typeof ATTRIBUTS)[number]['valeur']

/**
 * Grille de n × n points déformée par une onde (Grid + Set Position), ses normales calculées
 * depuis les voisins comme le ferait le maillage, et trois attributs candidats au Store Named Attribute.
 */
function grille(n: number, frequence: number, amplitude: number) {
  const positions: Vec3[] = []
  const aretes: [number, number][] = []
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = n === 1 ? 0 : -1.5 + (3 * i) / (n - 1)
      const y = n === 1 ? 0 : -1.5 + (3 * j) / (n - 1)
      positions.push([x, y, amplitude * Math.sin(frequence * x) * Math.cos(frequence * y)])
      const k = j * n + i
      if (i < n - 1) aretes.push([k, k + 1])
      if (j < n - 1) aretes.push([k, k + n])
    }
  const p = (i: number, j: number) => positions[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))]
  const normales: Vec3[] = positions.map((_, k) => {
    const i = k % n
    const j = Math.floor(k / n)
    return normalize(cross(sub(p(i + 1, j), p(i - 1, j)), sub(p(i, j + 1), p(i, j - 1))))
  })
  const attributs: Record<NomAttribut, number[]> = {
    hauteur: positions.map((q) => q[2]),
    pente: normales.map((m) => Math.max(0, 1 - m[2])),
    distance: positions.map(([x, y]) => Math.hypot(x, y)),
  }
  return { positions, normales, aretes, attributs }
}

/** Une flèche courte par point : la normale, en segments dans un seul objet. */
function Normales({ positions, normales }: { positions: Vec3[]; normales: Vec3[] }) {
  const { jetons } = useScene()
  const geo = useMemo(
    () => new Float32Array(positions.flatMap((q, i) => [...q, q[0] + normales[i][0] * 0.22, q[1] + normales[i][1] * 0.22, q[2] + normales[i][2] * 0.22])),
    [positions, normales],
  )
  return (
    <lineSegments key={positions.length}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[geo, 3]} />
      </bufferGeometry>
      <lineBasicMaterial color={teinte(jetons, 'violet')} />
    </lineSegments>
  )
}

/**
 * Le Spreadsheet de Geometry Nodes : une grille, ses attributs intégrés (position, normal)
 * et un attribut nommé écrit par Store Named Attribute, puis la grille déplacée après coup.
 */
export default defineModule({
  id: 'AttributsPlayground',
  titre: 'Les attributs d’une grille',
  description: 'Choisis ce que Store Named Attribute écrit, puis déplace la grille après coup : la position suit, l’attribut nommé garde sa valeur.',
  brique: 'tableur-attributs',
  disposition: 'dessous',
  hauteurVue: 'h-[34rem] md:h-[24rem]',
  variables: {
    n: { type: 'nombre', defaut: 8, min: 2, max: 24, pas: 1, couleur: 'bleu', libelle: 'Points par côté', symbole: 'n' },
    frequence: { type: 'nombre', defaut: 2, min: 0, max: 6, pas: 0.1, couleur: 'orange', libelle: 'Fréquence', symbole: 'f' },
    amplitude: { type: 'nombre', defaut: 0.4, min: 0, max: 1, pas: 0.05, couleur: 'jaune', libelle: 'Amplitude', symbole: 'A' },
    stocker: { type: 'choix', defaut: 'hauteur', options: ATTRIBUTS, libelle: 'Store Named Attribute écrit' },
    decalage: { type: 'nombre', defaut: 0, min: -1, max: 1, pas: 0.05, couleur: 'rose', libelle: 'Set Position Z', symbole: 'd' },
    normales: { type: 'booleen', defaut: true, libelle: 'Afficher les normales' },
  },
  presets: [
    { nom: 'Plat', valeurs: { frequence: 0, amplitude: 0 } },
    { nom: 'Vagues fines', valeurs: { n: 20, frequence: 4, amplitude: 0.25 } },
    { nom: 'Soulevée après le Store', valeurs: { decalage: 0.6 } },
    { nom: 'Pente', valeurs: { n: 14, frequence: 2.5, amplitude: 0.5, stocker: 'pente' } },
  ],
  defi: {
    texte: 'fais écrire la pente par Store Named Attribute, puis règle la grille pour que la colonne pente vaille 0 sur toutes les lignes.',
    reussi: ({ stocker, n, frequence, amplitude }) => stocker === 'pente' && grille(n, frequence, amplitude).attributs.pente.every((x) => x < 1e-4),
  },
  Vue: ({ v }) => {
    const g = useMemo(() => grille(v.n, v.frequence, v.amplitude), [v.n, v.frequence, v.amplitude])
    // Le Set Position vient après le Store : il change la position, pas l'attribut déjà écrit.
    const finales = useMemo<Vec3[]>(() => g.positions.map(([x, y, z]) => [x, y, z + v.decalage]), [g, v.decalage])
    return (
      <TableurAttributs
        taille={1.8}
        positions={finales}
        aretes={g.aretes}
        colorerPar={v.stocker}
        colonnes={[
          { nom: v.stocker, valeurs: g.attributs[v.stocker], couleur: 'vert' },
          { nom: 'position', valeurs: finales },
          { nom: 'normal', valeurs: g.normales, couleur: 'violet' },
        ]}
      >
        {v.normales && <Normales positions={finales} normales={g.normales} />}
      </TableurAttributs>
    )
  },
  Lecture: ({ v }) => {
    const valeurs = grille(v.n, v.frequence, v.amplitude).attributs[v.stocker]
    return (
      <p className="text-xs text-doux">
        Une ligne par point : {v.n} × {v.n} = <span className="font-mono text-texte">{v.n * v.n}</span>. <span className="text-texte">position</span> et{' '}
        <span className="text-[var(--v-violet)]">normal</span> sont intégrés, <span className="text-[var(--v-vert)]">{v.stocker}</span> est un attribut nommé ({FORMULES[v.stocker]}, de{' '}
        <span className="font-mono">{formater(Math.min(...valeurs))}</span> à <span className="font-mono">{formater(Math.max(...valeurs))}</span>), il colore les points.
        {v.decalage !== 0 && (
          <>
            {' '}
            Le Set Position de <span className="font-mono text-[var(--v-rose)]">{formater(v.decalage)}</span> arrive après : position.z bouge,{' '}
            <span className="text-[var(--v-vert)]">{v.stocker}</span> garde la valeur du moment où il a été écrit.
          </>
        )}
      </p>
    )
  },
})
