/**
 * Ce que coûte une scène en mémoire, instances contre géométrie réalisée.
 * Estimation volontairement simple, sur le modèle des tableaux de Blender :
 * 12 octets par sommet (position), 8 par arête, 8 par coin, 4 par face ;
 * une instance, c'est une matrice 4 × 4 de floats (64 octets) et une référence (4 octets).
 */

export type Objet = 'cube' | 'ico'

export interface Maillage {
  sommets: number
  aretes: number
  faces: number
  coins: number
}

/** Cube par défaut, ou Ico Sphere avec ses subdivisions (1 = icosaèdre). */
export function maillage(objet: Objet, subdivisions: number): Maillage {
  if (objet === 'cube') return { sommets: 8, aretes: 12, faces: 6, coins: 24 }
  const k = 4 ** (subdivisions - 1)
  return { sommets: 10 * k + 2, aretes: 30 * k, faces: 20 * k, coins: 60 * k }
}

export const octetsMaillage = (m: Maillage) => m.sommets * 12 + m.aretes * 8 + m.coins * 8 + m.faces * 4
export const OCTETS_INSTANCE = 68

export function bilan(objet: Objet, subdivisions: number, copies: number, realiser: boolean) {
  const m = maillage(objet, subdivisions)
  const instances = octetsMaillage(m) + copies * OCTETS_INSTANCE
  const realisee = copies * octetsMaillage(m)
  return {
    maillage: m,
    sommets: realiser ? copies * m.sommets : m.sommets,
    faces: realiser ? copies * m.faces : m.faces,
    instances,
    realisee,
    octets: realiser ? realisee : instances,
  }
}

export function lisible(octets: number) {
  if (octets < 1024) return `${octets} o`
  if (octets < 1024 * 1024) return `${(octets / 1024).toFixed(1).replace('.', ',')} Ko`
  return `${(octets / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`
}

/** Three.js : détail d'IcosahedronGeometry qui donne autant de faces que l'Ico Sphere de Blender. */
export const detailThree = (subdivisions: number) => 2 ** (subdivisions - 1) - 1
