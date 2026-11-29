import { data } from 'react-router'
import type { Route } from './+types/parcours'
import { donneesParcours } from '../lib/catalogue.server'
import { metaPage } from '../lib/meta'
import { PageParcours } from '../parcours/PageParcours'

/** Exécuté au build pour chaque parcours (pré-rendu). */
export function loader({ params }: Route.LoaderArgs) {
  const d = donneesParcours(params.slug)
  if (!d) throw data('Parcours introuvable', { status: 404 })
  return d
}

export function meta({ data: d }: Route.MetaArgs) {
  if (!d) return [{ title: 'Parcours introuvable · 3DATR' }]
  return metaPage({
    titre: d.titre,
    description: d.description ?? `Parcours 3DATR en ${d.etapes.length} étapes, chacune avec un module interactif.`,
    chemin: `/parcours/${d.slug}`,
  })
}

export default function Parcours({ loaderData }: Route.ComponentProps) {
  return <PageParcours key={loaderData.slug} d={loaderData} />
}
