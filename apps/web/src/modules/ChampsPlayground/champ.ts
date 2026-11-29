import type { Vec3 } from '../../briques/math'

/**
 * Un champ de Geometry Nodes : une recette, pas une valeur. Set Position la reçoit,
 * puis l'évalue une fois pour chaque point de la géométrie qui passe chez lui.
 * Ici : Offset Z = A · sin(f · entrée), où l'entrée est Position X, Index, la distance
 * au centre ou une valeur unique (un Value node, socket rond).
 */

export type Geometrie = 'grille' | 'ligne'
export type Entree = 'x' | 'index' | 'distance' | 'valeur'

export const NOMS_ENTREES: Record<Entree, string> = { x: 'Position X', index: 'Index', distance: 'Distance', valeur: 'Value' }

/** Nom court de la colonne du tableur. */
export const COLONNES: Record<Entree, string> = { x: 'x', index: 'index', distance: 'distance', valeur: 'value' }

/** La géométrie de départ, avant Set Position : Grid 8 × 8 ou Mesh Line de 16 points. */
export function depart(g: Geometrie) {
  const positions: Vec3[] = []
  const aretes: [number, number][] = []
  if (g === 'grille') {
    const n = 8
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        positions.push([-1.4 + (2.8 * i) / (n - 1), -1.4 + (2.8 * j) / (n - 1), 0])
        const k = j * n + i
        if (i < n - 1) aretes.push([k, k + 1])
        if (j < n - 1) aretes.push([k, k + n])
      }
  } else {
    const n = 16
    for (let i = 0; i < n; i++) {
      positions.push([-1.5 + (3 * i) / (n - 1), 0, 0])
      if (i < n - 1) aretes.push([i, i + 1])
    }
  }
  return { positions, aretes }
}

/** Le champ, évalué point par point : chaque étape de la chaîne donne une colonne. */
export function evaluer(g: Geometrie, entree: Entree, f: number, A: number, c: number) {
  const { positions, aretes } = depart(g)
  const lu = positions.map(([x, y], i) => (entree === 'x' ? x : entree === 'index' ? i : entree === 'distance' ? Math.hypot(x, y) : c))
  const onde = lu.map((e) => Math.sin(f * e))
  const offset = onde.map((s) => A * s)
  const finales = positions.map(([x, y, z], i): Vec3 => [x, y, z + offset[i]])
  return { positions: finales, aretes, lu, onde, offset }
}

/** Nombre de valeurs différentes dans une colonne : 1 pour une valeur unique. */
export const distinctes = (xs: number[]) => new Set(xs.map((x) => Math.round(x * 1e4))).size
