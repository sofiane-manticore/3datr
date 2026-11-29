import { MongoClient, type Collection, type Db, type ObjectId } from 'mongodb'
import type { TypeLien } from '@3datr/core'

let client: MongoClient | null = null
let db: Db | null = null

/** Documents des collections MongoDB (voir README, section API). */
export interface DocConcept {
  _id: string
  slug: string
  titre: string
  domaine: string
  chapitre: string
  niveau: string
  statut: string
  logiciels: string[]
  usages: string[]
  nodes: string[]
  resume?: string
  description?: string
  synonymes: string[]
  questions: string[]
  effets: string[]
  module: string | null
  hash: string
  majLe: Date
}
export interface DocLien {
  _id: string
  from: string
  to: string
  type: TypeLien
}
export interface DocEmbedding {
  _id: string
  slug: string
  /** Empreinte du texte vectorisé et du modèle : recalcul seulement si elle change. */
  hash: string
  modele: string
  dimensions: number
  vecteur: number[]
  majLe: Date
}
export interface DocVisiteur {
  _id: string
  creeLe: Date
  derniereVisite: Date
}
export interface DocProgression {
  _id?: ObjectId
  visiteur: string
  slug: string
  vuLe?: Date
  defiLe?: Date
  favori?: boolean
  majLe: Date
}
export interface DocEvenement {
  _id?: ObjectId
  type: string
  visiteur?: string
  slug?: string
  module?: string
  q?: string
  rang?: number
  resultats?: number
  date: Date
}
export interface DocRetour {
  _id?: ObjectId
  slug: string
  utile?: boolean
  message?: string
  visiteur?: string
  page?: string
  date: Date
  traite: boolean
}
export interface DocMeta {
  _id: string
  hash?: string
  syncLe?: Date
  concepts?: number
  liens?: number
}

/** Durée de conservation des événements (index TTL). */
export const EVENEMENTS_TTL_JOURS = 180

export interface Collections {
  concepts: Collection<DocConcept>
  liens: Collection<DocLien>
  embeddings: Collection<DocEmbedding>
  visiteurs: Collection<DocVisiteur>
  progression: Collection<DocProgression>
  evenements: Collection<DocEvenement>
  retours: Collection<DocRetour>
  meta: Collection<DocMeta>
}

export function collections(d: Db): Collections {
  return {
    concepts: d.collection('concepts'),
    liens: d.collection('links'),
    embeddings: d.collection('embeddings'),
    visiteurs: d.collection('visitors'),
    progression: d.collection('progress'),
    evenements: d.collection('events'),
    retours: d.collection('feedback'),
    meta: d.collection('meta'),
  }
}

/** Crée les index (idempotent). */
export async function creerIndex(c: Collections) {
  await Promise.all([
    c.concepts.createIndex({ domaine: 1, chapitre: 1 }),
    c.liens.createIndex({ from: 1 }),
    c.liens.createIndex({ to: 1 }),
    c.progression.createIndex({ visiteur: 1, slug: 1 }, { unique: true }),
    c.evenements.createIndex({ date: 1 }, { expireAfterSeconds: EVENEMENTS_TTL_JOURS * 86400 }),
    c.evenements.createIndex({ type: 1, date: -1 }),
    c.retours.createIndex({ slug: 1, date: -1 }),
    c.visiteurs.createIndex({ derniereVisite: 1 }),
  ])
}

export async function connectMongo(url: string | undefined, nom = process.env.MONGO_DB ?? '3datr'): Promise<Db | null> {
  if (!url) return null
  client = new MongoClient(url, { serverSelectionTimeoutMS: 5000 })
  await client.connect()
  db = client.db(nom)
  return db
}

export async function pingMongo(): Promise<'ok' | 'down' | 'not-configured'> {
  if (!db) return 'not-configured'
  try {
    await db.command({ ping: 1 })
    return 'ok'
  } catch {
    return 'down'
  }
}

export async function closeMongo() {
  await client?.close()
  client = null
  db = null
}
