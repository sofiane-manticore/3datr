import { aleatoire } from '../../briques/aleatoire'
import { cross, length, sub, type Vec3 } from '../../briques/math'

/**
 * Distribute Points on Faces sur un petit terrain : chaque triangle reçoit un nombre de points
 * proportionnel à son aire (Density × aire), posés au hasard dans le triangle. En Poisson Disk,
 * on tire d'abord des candidats à Density Max, puis on retire ceux qui sont trop près d'un voisin.
 */

export type Mode = 'random' | 'poisson'

const CELLULES = 12
const DEMI = 1.6

export const hauteur = (x: number, y: number, relief: number) => relief * (0.6 * Math.sin(1.3 * x + 0.4) * Math.cos(1.1 * y) + 0.4 * Math.sin(2.1 * y - x))

/** Le terrain : une grille de 12 × 12 carrés, chacun coupé en deux triangles. */
export function terrain(relief: number) {
  const n = CELLULES + 1
  const sommets: Vec3[] = []
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = -DEMI + (2 * DEMI * i) / CELLULES
      const y = -DEMI + (2 * DEMI * j) / CELLULES
      sommets.push([x, y, hauteur(x, y, relief)])
    }
  const triangles: [number, number, number][] = []
  for (let j = 0; j < CELLULES; j++)
    for (let i = 0; i < CELLULES; i++) {
      const a = j * n + i
      triangles.push([a, a + 1, a + n + 1], [a, a + n + 1, a + n])
    }
  return { sommets, triangles }
}

const aireTriangle = (a: Vec3, b: Vec3, c: Vec3) => length(cross(sub(b, a), sub(c, a))) / 2

/** Mode Random : Density × aire points par triangle, l'arrondi tiré au sort. */
export function distribuerAleatoire(relief: number, densite: number, graine: number): Vec3[] {
  const { sommets, triangles } = terrain(relief)
  const points: Vec3[] = []
  triangles.forEach(([ia, ib, ic], t) => {
    const [a, b, c] = [sommets[ia], sommets[ib], sommets[ic]]
    const attendu = aireTriangle(a, b, c) * densite
    const nombre = Math.floor(attendu + aleatoire(t, graine, 0))
    for (let k = 0; k < nombre; k++) {
      let u = aleatoire(t * 4096 + k, graine, 1)
      let v = aleatoire(t * 4096 + k, graine, 2)
      // Hors du triangle : on replie dans la moitié valide du parallélogramme.
      if (u + v > 1) [u, v] = [1 - u, 1 - v]
      points.push([a[0] + u * (b[0] - a[0]) + v * (c[0] - a[0]), a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]), a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2])])
    }
  })
  return points
}

const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** Mode Poisson Disk : candidats à Density Max, puis élimination de ceux qui ont un voisin à moins de Distance Min. */
export function distribuerPoisson(relief: number, densiteMax: number, distanceMin: number, graine: number): Vec3[] {
  const candidats = distribuerAleatoire(relief, densiteMax, graine)
  if (distanceMin <= 0) return candidats
  const ordre = candidats.map((_, i) => i).sort((i, j) => aleatoire(i, graine, 7) - aleatoire(j, graine, 7))
  // Grille de cases de la taille de la distance : on ne compare qu'aux cases voisines.
  const cases = new Map<string, Vec3[]>()
  const cle = (x: number, y: number) => `${x},${y}`
  const gardes: Vec3[] = []
  for (const i of ordre) {
    const p = candidats[i]
    const cx = Math.floor(p[0] / distanceMin)
    const cy = Math.floor(p[1] / distanceMin)
    let libre = true
    for (let dx = -1; dx <= 1 && libre; dx++)
      for (let dy = -1; dy <= 1 && libre; dy++) for (const q of cases.get(cle(cx + dx, cy + dy)) ?? []) if (distance(p, q) < distanceMin) libre = false
    if (!libre) continue
    gardes.push(p)
    const k = cle(cx, cy)
    cases.set(k, [...(cases.get(k) ?? []), p])
  }
  return gardes
}

export const distribuer = (mode: Mode, relief: number, densite: number, distanceMin: number, graine: number) =>
  mode === 'random' ? distribuerAleatoire(relief, densite, graine) : distribuerPoisson(relief, densite, distanceMin, graine)

/** La plus petite distance entre deux points (Infinity s'il y en a moins de deux). */
export function plusPetiteDistance(points: Vec3[]) {
  let d = Infinity
  for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) d = Math.min(d, distance(points[i], points[j]))
  return d
}

/** Aire totale du terrain, en m². */
export const aireTerrain = (relief: number) => {
  const { sommets, triangles } = terrain(relief)
  return triangles.reduce((s, [a, b, c]) => s + aireTriangle(sommets[a], sommets[b], sommets[c]), 0)
}
