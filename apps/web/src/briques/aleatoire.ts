/**
 * Aléatoire déterministe des modules Geometry Nodes : comme Random Value, une valeur
 * ne dépend que de l'identifiant de l'élément, de la graine et du canal (rien de caché,
 * pas de Math.random). Même entrée, même sortie, d'un rendu à l'autre et d'un visiteur à l'autre.
 */

/** Hachage d'un entier 32 bits (lowbias32 de Chris Wellons) : petit écart en entrée, grand écart en sortie. */
export function hash32(x: number) {
  x >>>= 0
  x ^= x >>> 16
  x = Math.imul(x, 0x7feb352d)
  x ^= x >>> 15
  x = Math.imul(x, 0x846ca68b)
  x ^= x >>> 16
  return x >>> 0
}

/** Valeur dans [0, 1[ pour un élément, une graine et un canal (0 : X, 1 : Y…). */
export function aleatoire(id: number, graine: number, canal = 0) {
  return hash32(hash32(hash32(id) ^ Math.imul(graine + 1, 0x9e3779b9)) ^ Math.imul(canal + 1, 0x85ebca6b)) / 4294967296
}

/** Random Value en Float : entre min et max. */
export const aleatoireEntre = (id: number, graine: number, min: number, max: number, canal = 0) => min + (max - min) * aleatoire(id, graine, canal)

/** Random Value en Integer : entier de min à max inclus, comme dans Blender. */
export const aleatoireEntier = (id: number, graine: number, min: number, max: number, canal = 0) =>
  Math.min(max, min + Math.floor((max - min + 1) * aleatoire(id, graine, canal)))
