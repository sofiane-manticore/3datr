import { lerp3, scale, type Vec3 } from '../../briques/math'

/**
 * Le cube par défaut de Blender vu par Geometry Nodes : 8 points, 12 arêtes, 6 faces, 24 coins.
 * Chaque domaine a ses éléments, et passer une valeur d'un domaine à l'autre suit les règles
 * d'interpolation de Blender (moyenne des éléments voisins, ou copie quand il n'y en a qu'un).
 */

export type Domaine = 'point' | 'edge' | 'face' | 'corner'

export const NOMS_DOMAINES: Record<Domaine, string> = { point: 'Point', edge: 'Edge', face: 'Face', corner: 'Face Corner' }

const C = 0.9
const POINTS: Vec3[] = Array.from({ length: 8 }, (_, i) => [i & 1 ? C : -C, i & 2 ? C : -C, i & 4 ? C : -C])

/** Chaque face : ses points dans l'ordre du tour. Dessous, dessus, puis les quatre côtés. */
const FACES: number[][] = [
  [0, 2, 3, 1],
  [4, 5, 7, 6],
  [0, 1, 5, 4],
  [1, 3, 7, 5],
  [3, 2, 6, 7],
  [2, 0, 4, 6],
]

const ARETES: [number, number][] = (() => {
  const vues = new Map<string, [number, number]>()
  for (const f of FACES)
    f.forEach((a, k) => {
      const b = f[(k + 1) % f.length]
      const cle = a < b ? `${a}-${b}` : `${b}-${a}`
      if (!vues.has(cle)) vues.set(cle, a < b ? [a, b] : [b, a])
    })
  return [...vues.values()]
})()

/** Un coin : une face et l'un de ses points (rang k dans le tour de la face). */
const COINS = FACES.flatMap((f, face) => f.map((point, k) => ({ face, point, k })))

const centre = (ids: number[]): Vec3 => scale(ids.reduce<Vec3>((s, i) => [s[0] + POINTS[i][0], s[1] + POINTS[i][1], s[2] + POINTS[i][2]], [0, 0, 0]), 1 / ids.length)

/** Où dessiner chaque élément : le point, le milieu de l'arête, le centre de la face, ou le coin rentré vers sa face. */
export const POSITIONS: Record<Domaine, Vec3[]> = {
  point: POINTS,
  edge: ARETES.map((a) => centre(a)),
  face: FACES.map((f) => centre(f)),
  corner: COINS.map((c) => lerp3(POINTS[c.point], centre(FACES[c.face]), 0.28)),
}

export const TAILLES: Record<Domaine, number> = { point: 8, edge: 12, face: 6, corner: 24 }

/** Les segments du fil de fer (paires de positions). */
export const FIL: Vec3[] = ARETES.flatMap(([a, b]) => [POINTS[a], POINTS[b]])

const contient = (ids: number[], p: number) => ids.includes(p)
const areteDansFace = (e: [number, number], f: number[]) => contient(f, e[0]) && contient(f, e[1])
const tous = (n: number) => Array.from({ length: n }, (_, i) => i)

/**
 * Les éléments du domaine `de` dont un élément `i` du domaine `vers` fait la moyenne.
 * Ce sont les règles de Blender pour un attribut Float lu sur un autre domaine que le sien.
 */
export function sources(vers: Domaine, i: number, de: Domaine): number[] {
  if (vers === de) return [i]
  const t = tous(TAILLES[de])
  switch (vers) {
    case 'point':
      // Un point fait la moyenne de tout ce qui le touche.
      if (de === 'edge') return t.filter((e) => contient(ARETES[e], i))
      if (de === 'face') return t.filter((f) => contient(FACES[f], i))
      return t.filter((c) => COINS[c].point === i)
    case 'edge': {
      const e = ARETES[i]
      if (de === 'point') return [...e]
      if (de === 'face') return t.filter((f) => areteDansFace(e, FACES[f]))
      // Les coins des faces voisines posés sur un bout de l'arête.
      return t.filter((c) => areteDansFace(e, FACES[COINS[c].face]) && contient(e, COINS[c].point))
    }
    case 'face':
      if (de === 'point') return [...FACES[i]]
      if (de === 'edge') return t.filter((e) => areteDansFace(ARETES[e], FACES[i]))
      return t.filter((c) => COINS[c].face === i)
    case 'corner': {
      const { face, point, k } = COINS[i]
      if (de === 'point') return [point]
      if (de === 'face') return [face]
      // Les deux arêtes de la face qui partent de ce coin.
      const f = FACES[face]
      const voisins = [f[(k + 1) % f.length], f[(k + f.length - 1) % f.length]]
      return t.filter((e) => contient(ARETES[e], point) && voisins.some((p) => contient(ARETES[e], p)))
    }
  }
}

export type Valeur = 'z' | 'index'

/** Ce que Store Named Attribute écrit sur chaque élément du domaine d'écriture. */
export const ecrire = (domaine: Domaine, valeur: Valeur) => POSITIONS[domaine].map((p, i) => (valeur === 'z' ? p[2] : i))

/** L'attribut écrit sur `ecrit`, relu par Named Attribute sur `lu`. */
export function lire(ecrit: Domaine, lu: Domaine, valeur: Valeur) {
  const stockees = ecrire(ecrit, valeur)
  return POSITIONS[lu].map((_, i) => {
    const s = sources(lu, i, ecrit)
    return s.reduce((somme, j) => somme + stockees[j], 0) / s.length
  })
}

/** Les indices de coins posés sur la face du dessus (pour le défi). */
export const COINS_DESSUS = tous(24).filter((c) => COINS[c].face === 1)
