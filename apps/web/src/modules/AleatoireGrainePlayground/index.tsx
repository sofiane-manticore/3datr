import { useMemo } from 'react'
import { defineModule } from '../../briques/module'
import { formater } from '../../briques/math'
import { TableurAttributs } from '../../briques/tableur/TableurAttributs'
import { tirer, zeroLePlusHaut } from './tirage'

/**
 * Random Value sur une ligne de points : changer la graine refait le tirage, revenir à la
 * même graine redonne exactement les mêmes hauteurs. Avec l'Index au lieu de l'ID,
 * supprimer des points rebat les cartes pour tous ceux qui suivent.
 */
export default defineModule({
  id: 'AleatoireGrainePlayground',
  titre: 'Random Value et sa graine',
  description: 'Change la graine, puis reviens à l’ancienne : les hauteurs reviennent à l’identique. Supprime des points et compare un tirage basé sur l’ID et sur l’Index.',
  brique: 'tableur-attributs',
  disposition: 'dessous',
  hauteurVue: 'h-[34rem] md:h-[24rem]',
  variables: {
    graine: { type: 'nombre', defaut: 0, min: 0, max: 60, pas: 1, couleur: 'rose', libelle: 'Seed', symbole: 's' },
    n: { type: 'nombre', defaut: 16, min: 4, max: 40, pas: 1, couleur: 'bleu', libelle: 'Nombre de points', symbole: 'n' },
    mode: {
      type: 'choix',
      defaut: 'float',
      options: [
        { valeur: 'float', libelle: 'Float' },
        { valeur: 'booleen', libelle: 'Boolean' },
      ],
      libelle: 'Type de Random Value',
    },
    min: { type: 'nombre', defaut: 0, min: -1, max: 1, pas: 0.05, couleur: 'orange', libelle: 'Min', symbole: 'min' },
    max: { type: 'nombre', defaut: 1, min: -1, max: 1.5, pas: 0.05, couleur: 'jaune', libelle: 'Max', symbole: 'max' },
    probabilite: { type: 'nombre', defaut: 0.5, min: 0, max: 1, pas: 0.05, couleur: 'violet', libelle: 'Probability', symbole: 'p' },
    cle: {
      type: 'choix',
      defaut: 'id',
      options: [
        { valeur: 'id', libelle: 'ID' },
        { valeur: 'index', libelle: 'Index' },
      ],
      libelle: 'Entrée ID de Random Value',
    },
    supprimer: { type: 'booleen', defaut: false, libelle: 'Delete Geometry : un point sur trois' },
  },
  presets: [
    { nom: 'Seed 0', valeurs: { graine: 0 } },
    { nom: 'Seed 7', valeurs: { graine: 7 } },
    { nom: 'Pile ou face', valeurs: { mode: 'booleen', probabilite: 0.5 } },
    { nom: 'Suppression, par Index', valeurs: { supprimer: true, cle: 'index' } },
  ],
  defi: {
    texte: 'en Float, avec au moins 12 points, trouve une graine où le point d’ID 0 (tout à gauche) est plus haut que tous les autres.',
    reussi: (v) => v.mode === 'float' && v.n >= 12 && v.max > v.min && zeroLePlusHaut(v),
  },
  Vue: ({ v }) => {
    const r = useMemo(() => tirer(v), [v])
    return (
      <TableurAttributs
        taille={1.8}
        positions={r.positions}
        aretes={r.aretes}
        colorerPar="random"
        colonnes={[
          { nom: 'id', valeurs: r.ids, decimales: 0 },
          { nom: 'random', valeurs: r.valeurs, couleur: 'rose', decimales: v.mode === 'booleen' ? 0 : 3 },
          { nom: 'position', valeurs: r.positions },
        ]}
      />
    )
  },
  Lecture: ({ v }) => {
    const r = tirer(v)
    const moyenne = r.valeurs.reduce((s, x) => s + x, 0) / Math.max(1, r.valeurs.length)
    const decales = v.supprimer ? r.ids.filter((id, i) => id !== i).length : 0
    return (
      <div className="space-y-1.5 text-xs text-doux">
        <p>
          Graine <span className="font-mono text-[var(--v-rose)]">{v.graine}</span>, {r.ids.length} points.{' '}
          {v.mode === 'float' ? (
            <>
              Moyenne des valeurs : <span className="font-mono text-texte">{formater(moyenne)}</span> (attendue autour de {formater((v.min + v.max) / 2)}).
            </>
          ) : (
            <>
              <span className="font-mono text-texte">{r.valeurs.filter((x) => x === 1).length}</span> points à 1 sur {r.ids.length}, pour une probabilité de{' '}
              {formater(v.probabilite)}.
            </>
          )}{' '}
          Reviens à une graine déjà vue : les mêmes hauteurs reviennent, au chiffre près.
        </p>
        {v.supprimer && (
          <p className="text-texte">
            {v.cle === 'id'
              ? 'Tirage sur l’ID : les points restants gardent leur hauteur, seuls les supprimés ont disparu.'
              : `Tirage sur l’Index : ${decales} points ont changé de numéro après la suppression, donc de valeur. Tout le décor bouge quand on retire un seul point.`}
          </p>
        )}
      </div>
    )
  },
})
