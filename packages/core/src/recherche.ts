import MiniSearch, { type Options, type SearchOptions, type SearchResult } from 'minisearch'
import type { Catalogue, ConceptCompile } from './catalog.js'
import type { Logiciel, Niveau } from './schema.js'

/**
 * Recherche floue partagée par le build (index précalculé), le navigateur (réponse dès la
 * première lettre, même hors ligne) et l'API (même classement texte, fusionné avec le sens).
 * Un seul réglage ici : si on change un poids, les trois côtés changent ensemble.
 */

/** Version du format de search-index.json. À incrémenter si les champs ou le découpage changent. */
export const VERSION_INDEX_RECHERCHE = 1

/** Un concept tel que l'index de recherche le voit. */
export interface DocRecherche {
  id: string
  titre: string
  synonymes: string
  nodes: string
  questions: string
  effets: string
  resume: string
  description: string
  chapitre: string
}

/** Ce que l'index garde pour afficher un résultat sans recharger le catalogue. */
export interface FicheRecherche {
  slug: string
  titre: string
  domaine: string
  niveau: Niveau
  logiciels: Logiciel[]
  resume?: string
}

/** Poids décroissants titre > synonymes > questions types > description, comme prévu dans le catalogue. */
export const POIDS_CHAMPS: Record<Exclude<keyof DocRecherche, 'id'>, number> = {
  titre: 6,
  synonymes: 4,
  nodes: 3,
  questions: 2.5,
  effets: 2,
  resume: 1.5,
  chapitre: 1,
  description: 1,
}

const CHAMPS = Object.keys(POIDS_CHAMPS) as (keyof typeof POIDS_CHAMPS)[]

/** Mots trop fréquents pour aider à classer (« comment faire un effet sur le mesh »). */
const MOTS_VIDES = new Set(
  (
    'a au aux avec c ce ces cet d l n s cette comment dans de des du elle en est et il je la le les leur ma mais me mes mon ne ni nos notre ' +
    'on ou par pas plus pour qu que quel quelle qui sa se ses si son sur ta te tes ton tu un une vos votre y ' +
    'autour autre autres voit voir tout tous toute toutes tres bien alors dont sont ont suis sommes etes etait faire fait avoir etre quand ca cela chose truc mettre veux voudrais faut peut comme the of to and an in on for with is how'
  ).split(' '),
)

/** Minuscules, sans accents ni ligatures : « Éclairé » et « eclaire » sont le même mot. */
export const normaliserTexte = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .toLowerCase()

/** Racine grossière du français : pluriels et quelques terminaisons (« rochers » = « rocher »). */
function raciner(mot: string): string {
  if (mot.length <= 3) return mot
  let m = mot
  if (m.endsWith('aux') && m.length > 4) m = m.slice(0, -3) + 'al'
  else if (/[^s]s$/.test(m) || m.endsWith('x')) m = m.slice(0, -1)
  if (m.length > 5 && /(ement|ation)$/.test(m)) m = m.replace(/(ement|ation)$/, '')
  else if (m.length > 4 && /(ee|e)$/.test(m)) m = m.replace(/(ee|e)$/, '')
  return m
}

/** Découpe : lettres et chiffres, « N·L » et « smooth-min » en mots séparés. */
export const decouper = (texte: string): string[] => normaliserTexte(texte).split(/[^a-z0-9]+/).filter(Boolean)

/** Mot indexé ou cherché, ou null s'il est vide de sens. */
export function traiterTerme(terme: string): string | null {
  const t = normaliserTexte(terme)
  if (!t || MOTS_VIDES.has(t)) return null
  return raciner(t)
}

/** Réglages MiniSearch communs à l'index précalculé et à son rechargement. */
export const OPTIONS_INDEX: Options<DocRecherche> = {
  fields: CHAMPS,
  storeFields: [],
  tokenize: decouper,
  processTerm: traiterTerme,
}

/** Réglages de requête : préfixe pour la frappe en cours, tolérance aux fautes proportionnelle à la longueur. */
export const OPTIONS_REQUETE: SearchOptions = {
  boost: POIDS_CHAMPS,
  prefix: (terme, i, termes) => i === termes.length - 1 || terme.length >= 5,
  fuzzy: (terme) => (terme.length <= 3 ? false : terme.length <= 5 ? 1 : 0.25),
  maxFuzzy: 2,
  combineWith: 'OR',
  weights: { fuzzy: 0.45, prefix: 0.7 },
}

export function docRecherche(c: ConceptCompile, cat?: Pick<Catalogue, 'domaines'>): DocRecherche {
  const chapitre = cat?.domaines.find((d) => d.slug === c.domaine)?.chapitres.find((ch) => ch.slug === c.chapitre)
  return {
    id: c.slug,
    titre: c.titre,
    synonymes: c.synonymes.join(' · '),
    nodes: c.nodes.join(' · '),
    questions: c.questions.join(' · '),
    effets: c.effets.join(' · '),
    resume: c.resume ?? '',
    description: c.description ?? '',
    chapitre: chapitre?.titre ?? '',
  }
}

export const ficheRecherche = (c: ConceptCompile): FicheRecherche => ({
  slug: c.slug,
  titre: c.titre,
  domaine: c.domaine,
  niveau: c.niveau,
  logiciels: c.logiciels,
  ...(c.resume ? { resume: c.resume } : {}),
})

/** Ce qu'écrit le build dans public/data/search-index.json. */
export interface IndexRechercheJson {
  version: typeof VERSION_INDEX_RECHERCHE
  hash: string
  /** Index MiniSearch sérialisé (MiniSearch#toJSON). */
  index: unknown
  /** Fiche d'affichage de chaque concept. */
  fiches: FicheRecherche[]
  /** Couleur et nom des domaines, pour les pastilles des résultats. */
  domaines: { slug: string; titre: string; couleur: string }[]
  /** Phrases candidates pour l'extrait surligné, par slug. */
  phrases: Record<string, string[]>
}

/** Phrases qu'on peut montrer sous un résultat pour dire pourquoi il sort. */
export function phrasesConcept(c: ConceptCompile): string[] {
  const desc = (c.description ?? '').split(/(?<=[.!?])\s+/).filter((p) => p.length > 12)
  return [...(c.resume ? [c.resume] : []), ...c.questions, ...desc, ...c.effets.map((e) => `Effet : ${e}`)]
}

export function construireIndexRecherche(cat: Catalogue): IndexRechercheJson {
  const ms = new MiniSearch<DocRecherche>(OPTIONS_INDEX)
  ms.addAll(cat.concepts.map((c) => docRecherche(c, cat)))
  return {
    version: VERSION_INDEX_RECHERCHE,
    hash: cat.hash,
    index: ms.toJSON(),
    fiches: cat.concepts.map(ficheRecherche),
    domaines: cat.domaines.map((d) => ({ slug: d.slug, titre: d.titre, couleur: d.couleur })),
    phrases: Object.fromEntries(cat.concepts.map((c) => [c.slug, phrasesConcept(c)])),
  }
}

export const chargerIndexRecherche = (json: IndexRechercheJson) =>
  MiniSearch.loadJS<DocRecherche>(json.index as Parameters<typeof MiniSearch.loadJS>[0], OPTIONS_INDEX)

export const creerIndexRecherche = (concepts: ConceptCompile[], cat?: Pick<Catalogue, 'domaines'>) => {
  const ms = new MiniSearch<DocRecherche>(OPTIONS_INDEX)
  ms.addAll(concepts.map((c) => docRecherche(c, cat)))
  return ms
}

export interface ResultatTexte {
  slug: string
  score: number
  /** Mots de la requête retrouvés (après racine), pour surligner l'extrait. */
  termes: string[]
}

export function rechercherTexte(ms: MiniSearch<DocRecherche>, requete: string, max = 20): ResultatTexte[] {
  const q = requete.trim()
  if (!q) return []
  return ms
    .search(q, OPTIONS_REQUETE)
    .slice(0, max)
    .map((r: SearchResult) => ({ slug: String(r.id), score: r.score, termes: r.terms }))
}

/** Constante de Reciprocal Rank Fusion : 60 est la valeur d'usage, elle tasse l'écart entre les tout premiers rangs. */
export const K_RRF = 60

/**
 * Reciprocal Rank Fusion : chaque classement donne 1 / (k + rang) à ses résultats, on additionne.
 * Pas besoin que les scores soient comparables (BM25 d'un côté, cosinus de l'autre), seuls les rangs comptent.
 */
export function fusionRRF(classements: { slugs: string[]; poids?: number }[], k = K_RRF): { slug: string; score: number }[] {
  const scores = new Map<string, number>()
  for (const { slugs, poids = 1 } of classements) {
    slugs.forEach((s, i) => scores.set(s, (scores.get(s) ?? 0) + poids / (k + i + 1)))
  }
  return [...scores].map(([slug, score]) => ({ slug, score })).sort((a, b) => b.score - a.score)
}

/** Morceau d'extrait : texte brut ou passage surligné. */
export type MorceauExtrait = { t: string; surligne?: boolean }

/**
 * Choisit la phrase qui contient le plus de mots de la requête et marque ces mots.
 * Les mots sont comparés après normalisation et racine, comme dans l'index. Sans phrase qui
 * corresponde (résultat trouvé par le sens), renvoie null : l'interface montre alors le résumé.
 */
export function extraitSurligne(phrases: string[], requete: string, termesTrouves: string[] = []): MorceauExtrait[] | null {
  // termesTrouves : les mots de l'index que MiniSearch a rapprochés de la requête (fautes de frappe, préfixes).
  const cherches = new Set([...decouper(requete).map(traiterTerme), ...termesTrouves].filter((x): x is string => Boolean(x)))
  if (!cherches.size || !phrases.length) return null
  const correspond = (mot: string) => {
    const r = traiterTerme(mot)
    if (!r) return false
    for (const c of cherches) if (r === c || (c.length >= 3 && r.startsWith(c)) || (r.length >= 4 && c.startsWith(r))) return true
    return false
  }
  let meilleure: { phrase: string; n: number } | null = null
  for (const p of phrases) {
    const n = new Set((p.match(/[\p{L}\p{N}]+/gu) ?? []).filter(correspond).map((m) => traiterTerme(m))).size
    if (n > (meilleure?.n ?? 0)) meilleure = { phrase: p, n }
  }
  if (!meilleure) return null
  const morceaux: MorceauExtrait[] = []
  for (const bout of meilleure.phrase.split(/([\p{L}\p{N}]+)/u)) {
    if (!bout) continue
    const surligne = /[\p{L}\p{N}]/u.test(bout) && correspond(bout)
    const dernier = morceaux[morceaux.length - 1]
    if (dernier && !dernier.surligne && !surligne) dernier.t += bout
    else morceaux.push(surligne ? { t: bout, surligne } : { t: bout })
  }
  // Long début sans mot trouvé : on le coupe pour que le passage surligné reste visible sur deux lignes.
  const debut = morceaux[0]
  if (debut && !debut.surligne && morceaux.length > 1 && debut.t.length > 60) {
    const coupe = debut.t.slice(-45)
    debut.t = '…' + coupe.slice(coupe.indexOf(' ') + 1)
  }
  return morceaux
}
