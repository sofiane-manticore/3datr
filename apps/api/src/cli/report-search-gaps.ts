#!/usr/bin/env node
/**
 * Rapport hebdomadaire des recherches mal servies (tâche planifiée Dokploy, chaque lundi) :
 *   node api/dist/cli/report-search-gaps.js [--jours 7]
 * En développement : MONGO_URL=mongodb://… pnpm --filter @3datr/api report-search-gaps
 */
import { parseArgs } from 'node:util'
import { closeMongo, collections, connectMongo } from '../db.js'
import { formaterRapport, rapportLacunes } from '../lacunes.js'

const { values } = parseArgs({ options: { jours: { type: 'string', default: '7' } } })
const db = await connectMongo(process.env.MONGO_URL)
if (!db) {
  console.error('MONGO_URL manquant')
  process.exit(1)
}
console.log(formaterRapport(await rapportLacunes(collections(db), Number(values.jours) || 7)))
await closeMongo()
