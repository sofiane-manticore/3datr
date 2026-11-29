import type { Collections } from './db.js'

/**
 * report-search-gaps : les recherches mal servies de la période, pour savoir quels concepts
 * ou quels synonymes ajouter. Lit seulement le journal anonyme des événements.
 */
export interface RapportLacunes {
  depuis: Date
  recherches: number
  /** Requêtes qui n'ont rien trouvé. */
  sansResultat: { q: string; fois: number }[]
  /** Requêtes avec résultats mais jamais suivies d'un clic. */
  sansClic: { q: string; fois: number }[]
  /** Clics sur un résultat loin dans la liste : le bon concept était mal classé. */
  malClasses: { q: string; slug: string; rang: number; fois: number }[]
}

const normaliser = (q: string) => q.trim().toLowerCase().replace(/\s+/g, ' ')

export async function rapportLacunes(c: Collections, jours = 7, maintenant = new Date()): Promise<RapportLacunes> {
  const depuis = new Date(maintenant.getTime() - jours * 86_400_000)
  const evts = await c.evenements
    .find({ type: { $in: ['recherche', 'clic-resultat'] }, date: { $gte: depuis } }, { projection: { type: 1, q: 1, resultats: 1, slug: 1, rang: 1 } })
    .toArray()

  const recherches = new Map<string, { fois: number; vides: number }>()
  const cliquees = new Set<string>()
  const rangs = new Map<string, { q: string; slug: string; rang: number; fois: number }>()
  for (const e of evts) {
    if (!e.q) continue
    const q = normaliser(e.q)
    if (e.type === 'recherche') {
      const r = recherches.get(q) ?? { fois: 0, vides: 0 }
      r.fois++
      if (e.resultats === 0) r.vides++
      recherches.set(q, r)
    } else {
      cliquees.add(q)
      if (e.slug && (e.rang ?? 0) > 3) {
        const cle = `${q}\0${e.slug}`
        const r = rangs.get(cle) ?? { q, slug: e.slug, rang: e.rang!, fois: 0 }
        r.fois++
        r.rang = Math.min(r.rang, e.rang!)
        rangs.set(cle, r)
      }
    }
  }
  // Une requête tapée lettre par lettre laisse ses préfixes : on garde la plus longue.
  const toutes = [...recherches.keys()]
  const prefixe = (q: string) => toutes.some((x) => x !== q && x.startsWith(q))
  const parFois = <T extends { fois: number }>(a: T, b: T) => b.fois - a.fois
  return {
    depuis,
    recherches: [...recherches.values()].reduce((s, r) => s + r.fois, 0),
    sansResultat: [...recherches]
      .filter(([q, r]) => r.vides > 0 && !prefixe(q))
      .map(([q, r]) => ({ q, fois: r.vides }))
      .sort(parFois),
    sansClic: [...recherches]
      .filter(([q, r]) => r.vides < r.fois && !cliquees.has(q) && !prefixe(q))
      .map(([q, r]) => ({ q, fois: r.fois }))
      .sort(parFois),
    malClasses: [...rangs.values()].sort(parFois),
  }
}

export function formaterRapport(r: RapportLacunes, max = 30): string {
  const l: string[] = [`Recherches depuis le ${r.depuis.toISOString().slice(0, 10)} : ${r.recherches}`]
  const bloc = (titre: string, lignes: string[]) => {
    l.push('', `${titre} (${lignes.length})`)
    l.push(...(lignes.length ? lignes.slice(0, max).map((x) => `  ${x}`) : ['  aucune']))
  }
  bloc('Sans résultat', r.sansResultat.map((x) => `${x.fois}×  ${x.q}`))
  bloc('Sans clic', r.sansClic.map((x) => `${x.fois}×  ${x.q}`))
  bloc('Bon concept mal classé (cliqué au-delà du 3e rang)', r.malClasses.map((x) => `${x.fois}×  ${x.q} → ${x.slug} (rang ${x.rang})`))
  l.push('', 'À faire : ajouter ces requêtes à content/recherche/requetes-test.yaml et enrichir les fiches (synonymes, questions types).')
  return l.join('\n')
}
