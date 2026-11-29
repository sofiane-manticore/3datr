import { useMemo } from 'react'
import { defineModule } from '../../briques/module'
import { formater } from '../../briques/math'
import { TableurAttributs } from '../../briques/tableur/TableurAttributs'
import { COLONNES, distinctes, evaluer, NOMS_ENTREES, type Entree } from './champ'

/** Le socket : losange pour un champ (une valeur par élément), rond pour une valeur unique. */
function Socket({ champ }: { champ: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-2.5 shrink-0 border border-[var(--v-violet)] ${champ ? 'rotate-45 bg-[var(--v-violet)]/40' : 'rounded-full bg-[var(--v-violet)]'}`}
    />
  )
}

/** La chaîne de nodes, de gauche à droite, avec la forme de chaque socket. */
function Chaine({ entree, f, A }: { entree: Entree; f: number; A: number }) {
  const champ = entree !== 'valeur'
  const etapes = [NOMS_ENTREES[entree], `× ${formater(f, 1)}`, 'Sine', `× ${formater(A, 2)}`]
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 font-mono text-[11px]">
      {etapes.map((e, i) => (
        <span key={i} className="flex items-center gap-1.5">
          <span className="rounded border border-bord bg-surface-2 px-1.5 py-0.5 text-texte">{e}</span>
          <Socket champ={champ} />
          <span className="text-doux">→</span>
        </span>
      ))}
      <span className="rounded border border-bord bg-surface-2 px-1.5 py-0.5 text-texte">Set Position · Offset Z</span>
    </div>
  )
}

/**
 * Un champ branché dans Set Position : la même recette donne une valeur par point,
 * calculée sur la géométrie qui arrive au node. Le tableur montre chaque étape du calcul.
 */
export default defineModule({
  id: 'ChampsPlayground',
  titre: 'Un champ évalué point par point',
  description: 'Choisis ce que lit le champ et sur quelle géométrie Set Position l’évalue : chaque étape de la formule devient une colonne du tableur, une valeur par point.',
  brique: 'tableur-attributs',
  disposition: 'dessous',
  hauteurVue: 'h-[34rem] md:h-[24rem]',
  variables: {
    geometrie: {
      type: 'choix',
      defaut: 'grille',
      options: [
        { valeur: 'grille', libelle: 'Grid 8 × 8' },
        { valeur: 'ligne', libelle: 'Mesh Line × 16' },
      ],
      libelle: 'Géométrie',
    },
    entree: {
      type: 'choix',
      defaut: 'x',
      options: (['x', 'index', 'distance', 'valeur'] as const).map((e) => ({ valeur: e, libelle: NOMS_ENTREES[e] })),
      libelle: 'Le champ lit',
    },
    f: { type: 'nombre', defaut: 2, min: 0, max: 6, pas: 0.1, couleur: 'orange', libelle: 'Fréquence', symbole: 'f' },
    A: { type: 'nombre', defaut: 0.3, min: 0, max: 0.8, pas: 0.05, couleur: 'jaune', libelle: 'Amplitude', symbole: 'A' },
    c: { type: 'nombre', defaut: 0.5, min: -2, max: 2, pas: 0.05, couleur: 'bleu', libelle: 'Value', symbole: 'c' },
  },
  presets: [
    { nom: 'Vague en X', valeurs: { geometrie: 'grille', entree: 'x', f: 2, A: 0.3 } },
    { nom: 'Index sur la grille', valeurs: { geometrie: 'grille', entree: 'index', f: 0.8, A: 0.25 } },
    { nom: 'Index sur la ligne', valeurs: { geometrie: 'ligne', entree: 'index', f: 0.8, A: 0.25 } },
    { nom: 'Valeur unique', valeurs: { entree: 'valeur', c: 1, A: 0.4 } },
  ],
  defi: {
    texte: 'sur la grille, fais une onde circulaire qui part du centre comme un caillou dans l’eau, avec une amplitude d’au moins 0,3.',
    reussi: ({ geometrie, entree, f, A }) => geometrie === 'grille' && entree === 'distance' && f >= 1 && A >= 0.3,
  },
  Vue: ({ v }) => {
    const r = useMemo(() => evaluer(v.geometrie, v.entree, v.f, v.A, v.c), [v.geometrie, v.entree, v.f, v.A, v.c])
    const entier = v.entree === 'index'
    return (
      <TableurAttributs
        taille={1.7}
        positions={r.positions}
        aretes={r.aretes}
        colorerPar="offset"
        colonnes={[
          { nom: COLONNES[v.entree], valeurs: r.lu, couleur: v.entree === 'valeur' ? 'bleu' : undefined, decimales: entier ? 0 : 3 },
          { nom: 'sin', valeurs: r.onde, couleur: 'orange' },
          { nom: 'offset', valeurs: r.offset, couleur: 'vert' },
          { nom: 'position', valeurs: r.positions },
        ]}
      />
    )
  },
  Lecture: ({ v }) => {
    const r = evaluer(v.geometrie, v.entree, v.f, v.A, v.c)
    const champ = v.entree !== 'valeur'
    const n = r.positions.length
    const d = distinctes(r.offset)
    return (
      <div className="space-y-2 text-xs text-doux">
        <Chaine entree={v.entree} f={v.f} A={v.A} />
        <p>
          Set Position reçoit la recette et la calcule pour ses <span className="font-mono text-texte">{n}</span> points :{' '}
          <span className="font-mono text-[var(--v-vert)]">{d}</span> {d > 1 ? 'valeurs différentes' : 'seule valeur'} d’Offset.{' '}
          {champ ? (
            v.entree === 'index' ? (
              <>Index vaut 0, 1, 2… dans l’ordre où les points ont été créés : sur la grille il parcourt une rangée puis la suivante, d’où un motif haché ; sur la ligne il la suit d’un bout à l’autre. Même champ, autre géométrie, autre résultat.</>
            ) : (
              <>Les sockets sont des losanges : chaque point a sa propre valeur, lue sur sa propre position.</>
            )
          ) : (
            <>Le node Value n’a qu’une valeur : les sockets sont ronds et tous les points montent d’autant, comme un simple déplacement.</>
          )}
        </p>
      </div>
    )
  },
})
