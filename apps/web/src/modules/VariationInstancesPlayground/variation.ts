import { aleatoire, aleatoireEntier } from '../../briques/aleatoire'

/**
 * Un champ de rochers : Instance on Points sur une grille bousculée, puis un Random Value
 * par canal (échelle, étirement, rotation, inclinaison) et Pick Instance pour le modèle.
 * Chaque canal a son propre numéro, sinon tous les réglages tireraient la même valeur.
 */

export type Choix = 'premier' | 'index' | 'aleatoire'

export interface Reglages {
  n: number
  graine: number
  echelleMin: number
  echelleMax: number
  etirement: number
  rotation: number
  inclinaison: number
  modele: Choix
}

export interface Instance {
  id: number
  position: [number, number, number]
  /** Échelle par axe (X, Y, Z). */
  echelle: [number, number, number]
  /** Rotation XYZ en radians (Euler, comme Rotate Instances). */
  rotation: [number, number, number]
  modele: number
}

export const MODELES = 3

export function instances({ n, graine, echelleMin, echelleMax, etirement, rotation, inclinaison, modele }: Reglages): Instance[] {
  const pas = 3.2 / n
  return Array.from({ length: n * n }, (_, id) => {
    const i = id % n
    const j = Math.floor(id / n)
    // La grille est bousculée pour ne pas voir de rangées (toujours la graine 0 : on règle les rochers, pas le sol).
    const x = -1.6 + pas * (i + 0.5) + (aleatoire(id, 0, 10) - 0.5) * pas * 0.7
    const y = -1.6 + pas * (j + 0.5) + (aleatoire(id, 0, 11) - 0.5) * pas * 0.7
    const k = echelleMin + (echelleMax - echelleMin) * aleatoire(id, graine, 0)
    const etire = (canal: number) => 1 + etirement * (aleatoire(id, graine, canal) * 2 - 1)
    const deg = Math.PI / 180
    return {
      id,
      position: [x, y, 0],
      echelle: [k * etire(1), k * etire(2), k * etire(3)],
      rotation: [(aleatoire(id, graine, 4) * 2 - 1) * inclinaison * deg, (aleatoire(id, graine, 5) * 2 - 1) * inclinaison * deg, aleatoire(id, graine, 6) * rotation * deg],
      modele: modele === 'premier' ? 0 : modele === 'index' ? id % MODELES : aleatoireEntier(id, graine, 0, MODELES - 1, 7),
    }
  })
}

/** Combien d'instances ont exactement le même aspect que leur voisine de droite (même modèle, même taille, même angle). */
export function jumeaux(r: Reglages) {
  const xs = instances(r)
  const cle = (a: Instance) => `${a.modele}|${a.echelle.map((e) => e.toFixed(2)).join(',')}|${a.rotation.map((e) => e.toFixed(2)).join(',')}`
  return xs.filter((a, k) => k % r.n < r.n - 1 && cle(a) === cle(xs[k + 1])).length
}
