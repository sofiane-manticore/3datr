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

Variables d'environnement de l'API : `MONGO_URL`, `MONGO_DB` (défaut `3datr`), `PORT` (défaut 3000),
`EMBEDDINGS=off` pour couper les vecteurs, `MODELES_DIR` (dossier du modèle de vecteurs),
`ADMIN_TOKEN` (lecture des retours). Les tests de l'API qui touchent la base demandent `MONGO_URL_TEST`
(par exemple `docker run -d -p 27017:27017 mongo:8`, puis `MONGO_URL_TEST=mongodb://localhost:27017 pnpm test`) ;
sans elle, ils sont ignorés.

## API

L'API (`apps/api`, Fastify) sert le site et les routes `/api`. Le catalogue compilé (`catalog.json`) reste la source
de vérité : il est chargé en mémoire au démarrage, et MongoDB n'en garde qu'une copie indexée.

| Route | Rôle |
| --- | --- |
| `GET /api/health` | Santé : MongoDB, catalogue, état de sync-content, nombre de vecteurs |
| `GET /api/concepts/:slug/graph?depth=2&types=prerequis,suite` | Voisinage d'un concept (profondeur 1 à 3) |
| `GET /api/path?to=&from=&connus=` | Avec `from` : plus court chemin de prérequis. Sans : tous les prérequis de `to` dans l'ordre, moins les `connus` |
| `GET /api/concept-of-the-day` | Concept du jour, le même pour tous, change à minuit (Paris) |
| `GET /api/concepts/:slug/similaires?n=6` | Concepts les plus proches par le sens (vecteurs) |
| `GET/PUT/DELETE /api/progress` | Progression du visiteur : lire, fusionner (`{concepts:[{slug, vu, defi, favori}]}`), oublier |
| `GET /api/search?q=&n=8` | Recherche hybride : mots (MiniSearch) + sens (vecteurs e5), fusion RRF, extrait surligné |
| `POST /api/events` | Journal : `recherche`, `clic-resultat`, `vue`, `defi` (un objet ou `{evenements:[…]}`) |
| `POST /api/feedback` | « Cette page t'a aidé ? » (`utile`) et signalement d'erreur (`message`) |
| `GET /api/feedback` | Liste des retours, avec `Authorization: Bearer $ADMIN_TOKEN` |

Le visiteur est identifié par un cookie anonyme (`3datr_v`, httpOnly, 13 mois) posé à sa première écriture.
Le site garde aussi la progression dans le navigateur et la fusionne avec le serveur à chaque chargement.
Les routes qui écrivent sont limitées en débit par IP.

| Collection | Contenu | Rempli par |
| --- | --- | --- |
| `concepts` | En-tête de chaque concept et son empreinte | sync-content |
| `links` | Liens typés (prérequis, suite, alternative, cité) | sync-content |
| `embeddings` | Vecteur de 384 dimensions par concept, modèle, empreinte du texte | sync-content |
| `visitors` | Identifiant anonyme, création, dernière visite | API |
| `progress` | Visiteur, concept, première vue, défi réussi, favori | API |
| `events` | Type, requête, concept, rang, date (effacés après 180 jours, index TTL) | API |
| `feedback` | Concept, utile, message, adresse de la page, date, traité | API |
| `meta` | Empreinte du catalogue synchronisé | sync-content |

**sync-content** tourne à chaque démarrage du serveur, en tâche de fond : il recopie le catalogue dans `concepts`
et `links`, puis calcule les vecteurs des seuls concepts dont le texte a changé (titre, synonymes, résumé,
description, questions, effets, nodes). Le modèle n'est chargé que s'il y a des vecteurs à calculer.
À la main : `MONGO_URL=… pnpm --filter @3datr/api sync-content [--sans-vecteurs]`.

**Vecteurs** : `Xenova/multilingual-e5-small` (quantifié, ~120 Mo) exécuté en local par Transformers.js, sans
service externe ni clé API. Le Dockerfile le télécharge pendant le build et l'embarque dans l'image ; c'est aussi
pourquoi l'image est en Debian et non en Alpine (onnxruntime n'existe pas pour musl).

## Carte des concepts

L'accueil (`/`) est une carte mentale sur canevas infini (glisser, molette, pincer) : chaque domaine a son titre
au centre et ses concepts en cartes reliées en arbre (chaque concept est rattaché à son prérequis le plus avancé du
domaine). Les liens de prérequis complets n'apparaissent qu'au survol ; cliquer ouvre la fiche. La disposition est
calculée dans le navigateur (`apps/web/src/carte/disposition.ts`), à partir des mesures réelles du texte, et
garantit qu'aucune carte n'en recouvre une autre.
La liste texte des concepts est sur `/concepts`.

## Parcours

Un parcours est une liste ordonnée de concepts dans `content/parcours/<slug>.yaml` (`slug`, `titre`, `description`,
`concepts`). Rien d'autre à coder : le build pré-rend `/parcours` (tous les parcours, avec la progression) et
`/parcours/<slug>` (`apps/web/src/parcours/PageParcours.tsx`) :

- les étapes dans l'ordre, vues, défi réussi ou en préparation, la prochaine mise en avant ;
- « Commencer » ou « Reprendre » vers la première étape pas encore vue ;
- « Utile à connaître avant » : les prérequis directs des étapes qui ne sont pas dans le parcours ;
- « Allumer sur la carte » : le parcours devient l'objectif de la carte (`/?parcours=<slug>`), qui relie ses étapes
  par un chemin lumineux numéroté et cadre l'ensemble.

Les liens d'étape portent `?parcours=<slug>` : la page concept affiche alors un bandeau « étape 3 / 11 » et remplace
la navigation du chapitre par l'étape précédente et suivante du parcours. La logique partagée est dans
`apps/web/src/lib/parcours.ts`.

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
