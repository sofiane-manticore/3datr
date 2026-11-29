import fastifyStatic from '@fastify/static'
import { existsSync, statSync } from 'node:fs'
import { join, normalize, resolve, sep } from 'node:path'
import { construireApp, type Contexte } from './app.js'
import { chargerCatalogue, trouverCatalogue } from './catalogue.js'
import { closeMongo, connectMongo } from './db.js'
import { chargerVecteurs, synchroniserAuDemarrage, vecteursActives } from './demarrage.js'
import { vectoriseurLocal } from './vecteurs.js'

const port = Number(process.env.PORT ?? 3000)
const webDist = resolve(process.env.WEB_DIST ?? 'apps/web/dist/client')

const ctx: Contexte = { index: null, db: null, vecteurs: { modele: null, parSlug: new Map() }, sync: { etat: 'attente' } }
// /api/search vectorise les requêtes avec le même modèle que les concepts.
if (vecteursActives()) ctx.vectoriseur = vectoriseurLocal
const erreursDemarrage: { err: unknown; msg: string }[] = []

const cheminCatalogue = trouverCatalogue(webDist)
try {
  if (cheminCatalogue) ctx.index = chargerCatalogue(cheminCatalogue)
  else erreursDemarrage.push({ err: null, msg: 'catalog.json introuvable : lancer pnpm contenu:compiler' })
} catch (err) {
  erreursDemarrage.push({ err, msg: `catalog.json illisible (${cheminCatalogue})` })
}
try {
  ctx.db = await connectMongo(process.env.MONGO_URL)
} catch (err) {
  erreursDemarrage.push({ err, msg: 'MongoDB connection failed, API starts without database' })
}

const app = await construireApp(ctx, { logger: true })
for (const e of erreursDemarrage) app.log.error({ err: e.err }, e.msg)

if (existsSync(webDist)) {
  // Pages pré-rendues : /concepts/<slug> → concepts/<slug>/index.html.
  // Le reste (URL inconnue) reçoit le fallback SPA avec un statut 404.
  const fallback = existsSync(join(webDist, '__spa-fallback.html')) ? '__spa-fallback.html' : 'index.html'
  const pagePrerendue = (url: string) => {
    let chemin: string
    try {
      chemin = decodeURIComponent(url.split('?')[0]).replace(/\/+$/, '')
    } catch {
      return null
    }
    const rel = normalize(join(chemin, 'index.html')).replace(/^[\\/]+/, '')
    const absolu = join(webDist, rel)
    if (!absolu.startsWith(webDist + sep)) return null
    return existsSync(absolu) && statSync(absolu).isFile() ? rel : null
  }

  await app.register(fastifyStatic, {
    root: webDist,
    redirect: false,
    setHeaders(res, chemin) {
      // Les fichiers d'assets portent une empreinte : cache long. Le HTML et les .data : toujours revalider.
      if (chemin.includes(`${sep}assets${sep}`)) res.setHeader('cache-control', 'public, max-age=31536000, immutable')
      else res.setHeader('cache-control', 'public, max-age=0, must-revalidate')
    },
  })
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/')) return reply.code(404).send({ error: 'not found' })
    if (req.method !== 'GET' && req.method !== 'HEAD') return reply.code(404).send()
    const page = pagePrerendue(req.url)
    if (page) return reply.type('text/html').sendFile(page)
    return reply.code(404).type('text/html').sendFile(fallback)
  })
}

const shutdown = async () => {
  await app.close()
  await closeMongo()
  process.exit(0)
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)

await app.listen({ port, host: '0.0.0.0' })

// Après l'écoute : les vecteurs déjà en base servent tout de suite, puis sync-content met à jour.
if (ctx.db) {
  await chargerVecteurs(ctx.db, ctx).catch((err) => app.log.warn({ err }, 'vecteurs non chargés'))
  await synchroniserAuDemarrage(ctx, app.log)
  // Modèle chargé d'avance : la première recherche par le sens ne paie pas les quelques secondes de chargement.
  if (ctx.vectoriseur && ctx.vecteurs.parSlug.size) ctx.vectoriseur().catch((err) => app.log.warn({ err }, 'modèle de recherche non chargé'))
}
