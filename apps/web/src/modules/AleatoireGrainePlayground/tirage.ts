import { aleatoire } from '../../briques/aleatoire'
import type { Vec3 } from '../../briques/math'

/**
 * Random Value branché dans Set Position Z sur une ligne de points.
 * La valeur ne dépend que de trois choses : l'identifiant du point (ID ou Index), la graine
 * (Seed) et le réglage du node. Supprimer des points renumérote les Index, pas les ID.
 */

export type Cle = 'id' | 'index'
export type Mode = 'float' | 'booleen'

export interface Reglages {
  n: number
  graine: number
  mode: Mode
  min: number
  max: number
  probabilite: number
  cle: Cle
  supprimer: boolean
}

/** Delete Geometry : un point sur trois disparaît (ceux dont l'ID vaut 1, 4, 7…). */
export const supprime = (id: number) => id % 3 === 1

export function tirer({ n, graine, mode, min, max, probabilite, cle, supprimer }: Reglages) {
  const ids = Array.from({ length: n }, (_, i) => i).filter((id) => !supprimer || !supprime(id))
  const index = ids.map((_, i) => i)
  const valeurs = ids.map((id, i) => {
    const u = aleatoire(cle === 'id' ? id : i, graine)
    return mode === 'float' ? min + (max - min) * u : u < probabilite ? 1 : 0
  })
  // La place sur la ligne suit l'ID : un point supprimé laisse un trou, les autres ne bougent pas.
  const positions = ids.map((id, i): Vec3 => [n === 1 ? 0 : -1.6 + (3.2 * id) / (n - 1), 0, valeurs[i]])
  const aretes = ids.slice(1).map((_, i): [number, number] => [i, i + 1])
  return { ids, index, valeurs, positions, aretes }
}

/** Le premier point (ID 0) est-il strictement le plus haut ? */
export function zeroLePlusHaut(r: Reglages) {
  const { valeurs } = tirer({ ...r, supprimer: false, mode: 'float' })
  return valeurs.slice(1).every((x) => x < valeurs[0])
}
