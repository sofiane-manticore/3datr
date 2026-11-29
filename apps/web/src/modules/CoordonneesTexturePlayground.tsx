import type { Vec3 } from '../briques/math'
import { formater } from '../briques/math'
import { Coin, defineModule } from '../briques/module'
import { ApercuShader, type Forme } from '../briques/shader/ApercuShader'
import { GLSL_BRUIT_3D, GLSL_HASH } from '../briques/shader/bruits'

const SOURCES = [
  { valeur: 'generated', libelle: 'Generated' },
  { valeur: 'object', libelle: 'Object' },
  { valeur: 'uv', libelle: 'UV' },
  { valeur: 'world', libelle: 'World' },
  { valeur: 'screen', libelle: 'Screen' },
] as const
type Source = (typeof SOURCES)[number]['valeur']
const CODE: Record<Source, number> = { generated: 0, object: 1, uv: 2, world: 3, screen: 4 }

const TEXTURES = [
  { valeur: 'damier', libelle: 'Damier' },
  { valeur: 'bruit', libelle: 'Bruit' },
  { valeur: 'couleur', libelle: 'Valeurs en couleur' },
] as const

const FORMES = [
  { valeur: 'cube', libelle: 'Cube' },
  { valeur: 'sphere', libelle: 'Sphère' },
  { valeur: 'tore', libelle: 'Tore' },
] as const

/** Demi-dimensions de chaque forme en Z-up, pour Generated (la boîte englobante ramenée entre 0 et 1). */
const DEMI: Record<string, Vec3> = { cube: [0.6, 0.6, 0.6], sphere: [0.9, 0.9, 0.9], tore: [0.93, 0.28, 0.93] }

const FRAGMENT = `${GLSL_HASH}
${GLSL_BRUIT_3D}
void main() {
  vec3 p;
  float dims = 3.0;
  if (uSource < 0.5) p = (vPosition + uDemi) / (2.0 * uDemi);          // Generated : 0 à 1 dans la boîte de l'objet
  else if (uSource < 1.5) p = vPosition;                                 // Object : mètres, origine de l'objet
  else if (uSource < 2.5) { p = vec3(vUv, 0.0); dims = 2.0; }            // UV : le dépliage
  else if (uSource < 3.5) p = vPosition + vec3(uMonde, 0.0, 0.0);       // World : mètres, origine de la scène
  else { p = vec3(gl_FragCoord.xy / 300.0, 0.0); dims = 2.0; }           // Screen : les pixels de l'image
  // Un cheveu vers l'intérieur : une face posée pile sur une ligne du damier ne scintille pas.
  if (dims > 2.5) p -= normalize(vNormal) * 0.002;
  p *= uEchelle;
  vec3 c;
  if (uTexture < 0.5) {
    vec3 i = floor(p);
    float d = dims > 2.5 ? mod(i.x + i.y + i.z, 2.0) : mod(i.x + i.y, 2.0);
    c = mix(vec3(0.16, 0.18, 0.24), vec3(0.94, 0.62, 0.26), d);
  } else if (uTexture < 1.5) {
    float n = bruit3fbm(p * 2.0);
    c = mix(vec3(0.1, 0.16, 0.3), vec3(0.95, 0.9, 0.8), n);
  } else {
    // Comme en branchant la sortie directement dans la couleur : rouge = X (ou U), vert = Y (ou V), bleu = Z.
    c = fract(p);
    if (uSource < 0.5) c = clamp(p / uEchelle, 0.0, 1.0);
  }
  float l = clamp(dot(normalize(vNormal), normalize(vec3(0.4, -0.6, 0.7))), 0.0, 1.0);
  gl_FragColor = vec4(c * (0.55 + 0.5 * l), 1.0);
}`

/** Brique « Aperçu de shader » : la même texture posée avec chaque sortie du node Texture Coordinate. */
export default defineModule({
  id: 'CoordonneesTexturePlayground',
  titre: 'Les sorties de Texture Coordinate',
  description: 'Branche la même texture sur chaque source de coordonnées, tourne autour de l’objet et déplace-le dans le monde.',
  brique: 'apercu-shader',
  variables: {
    source: { type: 'choix', defaut: 'generated', options: SOURCES, libelle: 'Coordonnées (Texture Coordinate)' },
    texture: { type: 'choix', defaut: 'damier', options: TEXTURES, libelle: 'Texture' },
    forme: { type: 'choix', defaut: 'cube', options: FORMES, libelle: 'Objet' },
    uEchelle: { type: 'nombre', defaut: 4, min: 1, max: 12, pas: 0.5, couleur: 'orange', libelle: 'Échelle (Mapping › Scale)', symbole: 's' },
    uMonde: { type: 'nombre', defaut: 0, min: -2, max: 2, pas: 0.01, couleur: 'bleu', libelle: 'Position de l’objet dans le monde (X)', symbole: 'x', unite: 'm' },
  },
  presets: [
    { nom: 'Generated', valeurs: { source: 'generated', texture: 'damier', forme: 'cube' } },
    { nom: 'UV du tore', valeurs: { source: 'uv', texture: 'damier', forme: 'tore', uEchelle: 8 } },
    { nom: 'World qui glisse', valeurs: { source: 'world', texture: 'bruit', forme: 'sphere', uMonde: 0.8 } },
    { nom: 'Screen', valeurs: { source: 'screen', texture: 'damier', forme: 'sphere' } },
    { nom: 'Voir les valeurs', valeurs: { source: 'object', texture: 'couleur', forme: 'cube', uEchelle: 1 } },
  ],
  defi: {
    texte: 'trouve la seule source pour laquelle la texture glisse sur l’objet quand tu changes sa position dans le monde, et règle cette position au-delà de 1 m. Tourne ensuite la vue : quelle source garde le damier collé à l’écran ?',
    reussi: (v) => v.source === 'world' && Math.abs(v.uMonde) > 1,
  },
  Vue: ({ v }) => (
    <>
      <ApercuShader
        code={FRAGMENT}
        forme={v.forme as Forme}
        uniforms={{
          uSource: CODE[v.source],
          uTexture: v.texture === 'damier' ? 0 : v.texture === 'bruit' ? 1 : 2,
          uEchelle: v.uEchelle,
          uMonde: v.uMonde,
          uDemi: DEMI[v.forme]!,
        }}
      />
      <Coin position="bas-gauche">
        <span className="rounded bg-fond/80 px-2 py-1 text-xs text-doux backdrop-blur">Texture Coordinate › {SOURCES.find((s) => s.valeur === v.source)!.libelle}</span>
      </Coin>
    </>
  ),
  Lecture: ({ v }) => (
    <div className="space-y-2 border-t border-bord pt-3 text-xs text-doux">
      <p>
        {
          {
            generated: 'Generated : la boîte englobante de l’objet ramenée entre 0 et 1, avant déformation. Pas besoin d’UV, mais la texture s’étire si l’objet n’est pas cubique.',
            object: 'Object : la position en mètres par rapport à l’origine de l’objet. La texture suit l’objet quand il bouge et garde ses proportions.',
            uv: 'UV : le dépliage fait à la main. C’est la seule source qui suit exactement la surface, coutures comprises.',
            world: 'World : la position dans la scène. L’objet se déplace dans une texture immobile : parfait pour un terrain ou un mur continu, gênant sur un objet animé.',
            screen: 'Screen : les pixels de l’image. La texture reste collée à l’écran quand la vue tourne, comme une trame de BD.',
          }[v.source]
        }
      </p>
      <p>
        L’objet est à x = {formater(v.uMonde)} m ; la vue le suit pour qu’il reste au centre.{' '}
        {v.source === 'world'
          ? 'Seule la source World voit ce déplacement.'
          : 'Avec cette source, déplacer l’objet ne change rien à sa texture.'}
      </p>
    </div>
  ),
})
