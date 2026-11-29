# 3DATR · 3D Artist Tools Reminder

Site qui aide les artistes 3D à comprendre les concepts mathématiques et les techniques derrière Geometry Nodes, le Shader Editor de Blender, les matériaux Unreal et la programmation. Chaque concept est accompagné d'un module interactif.

En ligne : https://3datr.manticore-studio.fr

## Structure

```
apps/web        front React (React Router 7 pré-rendu, MDX, KaTeX, Tailwind)
apps/api        API Fastify, sert aussi apps/web/dist
content/        concepts MDX, domaines, parcours
packages/core   types et schémas Zod partagés
packages/content  validation et compilation du contenu
scripts/        scripts serveur (sync-content, embed…)
```

## Développement

```
pnpm install
pnpm dev               # compile le contenu, puis web sur :5173 et API sur :3000
                       # /gabarit montre une page concept complète d'exemple
pnpm contenu:valider   # vérifie le dossier content/
pnpm test
```

Le format des fiches concept est décrit dans [content/README.md](content/README.md).

Variables d'environnement de l'API : `MONGO_URL`, `MONGO_DB` (défaut `3datr`), `PORT` (défaut 3000).

## Carte des concepts

L'accueil (`/`) est une carte mentale sur canevas infini (glisser, molette, pincer) : chaque domaine a son titre
au centre et ses concepts en cartes reliées en arbre (chaque concept est rattaché à son prérequis le plus avancé du
domaine). Les liens de prérequis complets n'apparaissent qu'au survol ; cliquer ouvre la fiche. La disposition est
calculée dans le navigateur (`apps/web/src/carte/disposition.ts`), à partir des mesures réelles du texte, et
garantit qu'aucune carte n'en recouvre une autre.
La liste texte des concepts est sur `/concepts`.

## Pages concept

`pnpm build` pré-rend une page HTML par concept (`/concepts/<slug>`), avec ses données en `.data`.
Le gabarit (9 sections, KaTeX, onglets logiciels, puces de prérequis) vit dans `apps/web/src/concept/`,
les modules interactifs dans `apps/web/src/modules/<Nom>.tsx`. L'API sert `apps/web/dist/client`.

## Modules interactifs

Chaque module est un composant `apps/web/src/modules/<Nom>.tsx` déclaré avec `defineModule`
(`apps/web/src/briques/module.tsx`) et construit sur l'une des six briques de `apps/web/src/briques/` :

| Brique | Composant | Pour |
| --- | --- | --- |
| Scène vecteurs 3D | `scene/Scene3D` (`Fleche`, `PointDeplacable`, `Arc`, `Trait`, `Etiquette`) | vecteurs, normales, espaces, Z-up / Y-up |
| Traceur de courbes 2D | `traceur/TraceurCourbes` | fonctions, interpolation, seuils |
| Aperçu de shader | `shader/ApercuShader` | GLSL sur plan, sphère, tore ou cube, erreurs à la ligne |
| Mini éditeur de nodes | `nodes/EditeurNodes` | node tree compilé en shader (React Flow) |
| Tableur d'attributs | `tableur/TableurAttributs` | Spreadsheet relié à la vue 3D |
| Exécution pas à pas | `pas-a-pas/ExecutionPasAPas` + `tracer` | code, ligne active, variables |

```tsx
export default defineModule({
  id: 'DotProductPlayground',
  titre: 'Produit scalaire de deux directions',
  brique: 'scene-vecteurs-3d',
  variables: {
    a: { type: 'vec3', defaut: [1, 0, 0], couleur: 'rouge', libelle: 'Vecteur a', symbole: 'a' },
  },
  presets: [{ nom: 'Opposés', valeurs: { a: [-1, 0, 0] } }],
  defi: { texte: '…', reussi: (v) => … },
  Vue: ({ v, set }) => <Scene3D>…</Scene3D>,
})
```

Le module reçoit gratuitement : contrôles générés depuis les variables (la couleur d'un curseur est celle de
`\col{rouge}{…}` dans la formule), préréglages, Réinitialiser, plein écran, état dans l'URL (`?a=1,0,0`, lien Partager) et défi.
La page `/labo` (non indexée) liste les briques et tous les modules, `/labo/<Nom>` en montre un seul.
Pour rattacher un module à une fiche : `module: <Nom>` dans son en-tête YAML.

## Déploiement

Dokploy construit le `Dockerfile` à chaque push sur `main` et publie sur 3datr.manticore-studio.fr.
