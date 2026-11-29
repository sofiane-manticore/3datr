import type { Vec3 } from '../../briques/math'
import type { CouleurVariable } from '../../briques/types'

/**
 * Le cube et ses dépliages, sans React : positions 3D des faces, îlots d'UV,
 * transformations (déplacer, tourner d'un quart de tour, retourner, mettre à l'échelle),
 * coutures, chevauchements et densité de texels.
 *
 * Coordonnées en Z-up comme Blender ; le cube fait 1 m de côté, centré à l'origine.
 * Chaque face a 4 coins dans l'ordre (0,0) (1,0) (1,1) (0,1) de sa propre image,
 * tournés vers l'extérieur dans le sens trigonométrique.
 */

export type Vec2 = [number, number]

export interface Face {
  nom: string
  coins: [Vec3, Vec3, Vec3, Vec3]
}

const h = 0.5
export const FACES: Face[] = [
  { nom: 'Avant', coins: [[-h, -h, -h], [h, -h, -h], [h, -h, h], [-h, -h, h]] },
  { nom: 'Droite', coins: [[h, -h, -h], [h, h, -h], [h, h, h], [h, -h, h]] },
  { nom: 'Arrière', coins: [[h, h, -h], [-h, h, -h], [-h, h, h], [h, h, h]] },
  { nom: 'Gauche', coins: [[-h, h, -h], [-h, -h, -h], [-h, -h, h], [-h, h, h]] },
  { nom: 'Dessus', coins: [[-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]] },
  { nom: 'Dessous', coins: [[-h, h, -h], [h, h, -h], [h, -h, -h], [-h, -h, -h]] },
]

export type Depliage = 'croix' | 'separe' | 'empile' | 'projection'

export interface Ilot {
  id: string
  nom: string
  couleur: CouleurVariable
  /** Les UV de départ de chaque face de l'îlot, avant transformation. */
  faces: { face: number; uv: [Vec2, Vec2, Vec2, Vec2] }[]
}

export interface Transfo {
  /** Décalage en UV. */
  x: number
  y: number
  /** Quarts de tour dans le sens trigonométrique, 0 à 3. */
  r: number
  /** Échelle uniforme. */
  s: number
  /** Retourné gauche-droite. */
  m: boolean
}

export const IDENTITE: Transfo = { x: 0, y: 0, r: 0, s: 1, m: false }

const COULEURS: CouleurVariable[] = ['rouge', 'orange', 'jaune', 'vert', 'bleu', 'violet']
const carre = (u: number, v: number, c: number): [Vec2, Vec2, Vec2, Vec2] => [
  [u, v],
  [u + c, v],
  [u + c, v + c],
  [u, v + c],
]

/** Les îlots de chaque dépliage. */
export function ilotsDe(d: Depliage): Ilot[] {
  switch (d) {
    case 'croix': {
      // Bande Gauche, Avant, Droite, Arrière ; Dessus au-dessus de l'Avant, Dessous en dessous.
      const c = 0.25
      const y0 = 0.125
      const cellules: Record<number, Vec2> = { 3: [0, 1], 0: [1, 1], 1: [2, 1], 2: [3, 1], 4: [1, 2], 5: [1, 0] }
      return [
        {
          id: 'croix',
          nom: 'Cube déplié',
          couleur: 'bleu',
          faces: FACES.map((_, f) => ({ face: f, uv: carre(cellules[f][0] * c, y0 + cellules[f][1] * c, c) })),
        },
      ]
    }
    case 'separe': {
      const c = 0.28
      const pos: Vec2[] = [
        [0.04, 0.54],
        [0.36, 0.54],
        [0.68, 0.54],
        [0.04, 0.18],
        [0.36, 0.18],
        [0.68, 0.18],
      ]
      return FACES.map((f, i) => ({ id: `f${i}`, nom: f.nom, couleur: COULEURS[i], faces: [{ face: i, uv: carre(pos[i][0], pos[i][1], c) }] }))
    }
    case 'empile':
      return FACES.map((f, i) => ({ id: `e${i}`, nom: f.nom, couleur: COULEURS[i], faces: [{ face: i, uv: carre(0, 0, 1) }] }))
    case 'projection':
      return [
        {
          id: 'proj',
          nom: 'Projection du dessus',
          couleur: 'vert',
          // Chaque coin prend sa position X, Y : les côtés s'écrasent en un trait.
          faces: FACES.map((f, i) => ({ face: i, uv: f.coins.map((p) => [p[0] + 0.5, p[1] + 0.5]) as [Vec2, Vec2, Vec2, Vec2] })),
        },
      ]
  }
}

export function boite(points: Vec2[]) {
  let u0 = Infinity
  let v0 = Infinity
  let u1 = -Infinity
  let v1 = -Infinity
  for (const [u, v] of points) {
    u0 = Math.min(u0, u)
    v0 = Math.min(v0, v)
    u1 = Math.max(u1, u)
    v1 = Math.max(v1, v)
  }
  return { u0, v0, u1, v1 }
}

const centreIlot = (ilot: Ilot): Vec2 => {
  const b = boite(ilot.faces.flatMap((f) => f.uv))
  return [(b.u0 + b.u1) / 2, (b.v0 + b.v1) / 2]
}

/** Applique la transformation autour du centre de l'îlot : retourner, tourner, échelle, puis décaler. */
export function transformer(ilot: Ilot, t: Transfo) {
  const [cu, cv] = centreIlot(ilot)
  const r = ((t.r % 4) + 4) % 4
  const point = ([u, v]: Vec2): Vec2 => {
    let a = u - cu
    let b = v - cv
    if (t.m) a = -a
    for (let i = 0; i < r; i++) [a, b] = [-b, a]
    return [cu + a * t.s + t.x, cv + b * t.s + t.y]
  }
  return ilot.faces.map((f) => ({ face: f.face, uv: f.uv.map(point) as [Vec2, Vec2, Vec2, Vec2] }))
}

export type FacesUV = { face: number; ilot: string; uv: [Vec2, Vec2, Vec2, Vec2] }[]

/** Les UV finaux des 6 faces, rangés par numéro de face. */
export function uvFinaux(ilots: Ilot[], transfos: Record<string, Partial<Transfo>>): FacesUV {
  const res: FacesUV = []
  for (const ilot of ilots) for (const f of transformer(ilot, { ...IDENTITE, ...transfos[ilot.id] })) res[f.face] = { ...f, ilot: ilot.id }
  return res
}

/** Aire signée d'un polygone : négative si la face est retournée dans les UV. */
export function aire(p: Vec2[]) {
  let s = 0
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i]
    const [x1, y1] = p[(i + 1) % p.length]
    s += x0 * y1 - x1 * y0
  }
  return s / 2
}

const proche = (a: Vec2, b: Vec2) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6
const memePoint = (a: Vec3, b: Vec3) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9)

/** Les 12 arêtes du cube : deux faces, et l'index des coins dans chacune. */
export const ARETES = (() => {
  const res: { a: Vec3; b: Vec3; faces: [number, number]; coins: [[number, number], [number, number]] }[] = []
  FACES.forEach((f, i) => {
    for (let k = 0; k < 4; k++) {
      const a = f.coins[k]
      const b = f.coins[(k + 1) % 4]
      if (res.some((e) => (memePoint(e.a, a) && memePoint(e.b, b)) || (memePoint(e.a, b) && memePoint(e.b, a)))) continue
      for (let j = i + 1; j < FACES.length; j++) {
        const g = FACES[j]
        const ia = g.coins.findIndex((p) => memePoint(p, a))
        const ib = g.coins.findIndex((p) => memePoint(p, b))
        if (ia >= 0 && ib >= 0) res.push({ a, b, faces: [i, j], coins: [[k, (k + 1) % 4], [ia, ib]] })
      }
    }
  })
  return res
})()

/** Une arête est une couture quand ses deux faces ne la posent pas au même endroit des UV. */
export function coutures(uv: FacesUV) {
  return ARETES.filter((e) => {
    const [f, g] = e.faces
    const [[fa, fb], [ga, gb]] = e.coins
    return !(proche(uv[f].uv[fa], uv[g].uv[ga]) && proche(uv[f].uv[fb], uv[g].uv[gb]))
  })
}

/** Chevauchements entre faces d'îlots différents (les faces restent des rectangles alignés). */
export function chevauchements(uv: FacesUV) {
  const res: [number, number][] = []
  for (let i = 0; i < uv.length; i++)
    for (let j = i + 1; j < uv.length; j++) {
      if (uv[i].ilot === uv[j].ilot) continue
      const a = boite(uv[i].uv)
      const b = boite(uv[j].uv)
      const lu = Math.min(a.u1, b.u1) - Math.max(a.u0, b.u0)
      const lv = Math.min(a.v1, b.v1) - Math.max(a.v0, b.v0)
      if (lu > 1e-3 && lv > 1e-3) res.push([i, j])
    }
  return res
}

/** Toutes les faces dans le carré 0–1 ? */
export const dansLeCarre = (uv: FacesUV) => uv.every((f) => f.uv.every(([u, v]) => u >= -1e-3 && u <= 1 + 1e-3 && v >= -1e-3 && v <= 1 + 1e-3))

/**
 * Pixels de texture par mètre sur chaque face, pour une texture de `resolution` pixels de côté.
 * Une face de 1 m² qui occupe une aire A des UV reçoit √A × résolution pixels par mètre.
 */
export const densite = (f: FacesUV[number], resolution = 1024) => Math.sqrt(Math.abs(aire(f.uv))) * resolution

/** Face écrasée en un trait (projection) : la texture s'y étire. */
export const ecrasee = (f: FacesUV[number]) => Math.abs(aire(f.uv)) < 1e-4
export const retournee = (f: FacesUV[number]) => aire(f.uv) < -1e-4
