import { FormuleLive } from '../briques/FormuleLive'
import { formater } from '../briques/math'
import { Coin, defineModule } from '../briques/module'
import { ApercuShader } from '../briques/shader/ApercuShader'

const VUES = [
  { valeur: 'sphere', libelle: 'Une sphère' },
  { valeur: 'grille', libelle: 'Grille 5 × 5' },
] as const

const FRAGMENT = `
const float PI = 3.14159265;
// Ciel simple : horizon clair, zénith bleu, sol sombre, et un soleil. Le flou imite la rugosité.
vec3 ciel(vec3 R, float r, vec3 haut, vec3 L) {
  float h = dot(R, haut);
  vec3 sol = vec3(0.18, 0.16, 0.14);
  vec3 horizon = vec3(0.85, 0.82, 0.78);
  vec3 zenith = vec3(0.32, 0.5, 0.85);
  float s = mix(0.04, 0.6, r);
  vec3 c = h > 0.0 ? mix(horizon, zenith, smoothstep(0.0, 0.6 + s, h)) : mix(horizon, sol, smoothstep(0.0, 0.08 + s, -h));
  // Rugueux : le reflet tend vers la couleur moyenne du ciel.
  c = mix(c, vec3(0.55, 0.58, 0.6), r * r);
  float soleil = pow(max(dot(R, L), 0.0), mix(900.0, 4.0, r)) * mix(30.0, 0.6, r);
  return c + soleil * vec3(1.0, 0.95, 0.85);
}
vec3 fresnelSchlick(float c, vec3 F0) { return F0 + (1.0 - F0) * pow(1.0 - c, 5.0); }
vec3 ombrer(vec3 N, vec3 V, vec3 L, vec3 haut, vec3 base, float metal, float rough) {
  float a = max(rough * rough, 0.002);
  vec3 H = normalize(V + L);
  float NdL = max(dot(N, L), 0.0);
  float NdV = max(dot(N, V), 1e-3);
  float NdH = max(dot(N, H), 0.0);
  // F0 : 4 % de reflet pour un diélectrique, la couleur de base pour un métal.
  vec3 F0 = mix(vec3(0.04), base, metal);
  vec3 F = fresnelSchlick(max(dot(H, V), 0.0), F0);
  float d = NdH * NdH * (a * a - 1.0) + 1.0;
  float D = a * a / (PI * d * d);
  float k = (rough + 1.0) * (rough + 1.0) / 8.0;
  float G = NdL / (NdL * (1.0 - k) + k) * NdV / (NdV * (1.0 - k) + k);
  vec3 spec = D * G * F / max(4.0 * NdL * NdV, 1e-3);
  vec3 kd = (1.0 - F) * (1.0 - metal);
  vec3 direct = (kd * base / PI + spec) * NdL * 3.0;
  // Lumière du ciel : diffuse (couleur moyenne) et spéculaire (reflet flouté).
  vec3 R = reflect(-V, N);
  vec3 Fe = fresnelSchlick(NdV, F0) * (1.0 - rough * 0.6);
  vec3 envDiff = kd * base * mix(vec3(0.22, 0.2, 0.18), vec3(0.55, 0.62, 0.75), dot(N, haut) * 0.5 + 0.5);
  vec3 envSpec = Fe * ciel(R, rough, haut, L);
  return direct + envDiff + envSpec;
}
vec3 tonemap(vec3 c) {
  c = c / (1.0 + c * 0.6);
  return pow(c, vec3(1.0 / 2.2));
}
void main() {
  vec3 c;
  // La couleur choisie est en sRGB, comme dans un sélecteur de couleur : on la ramène en linéaire avant le calcul.
  vec3 base = pow(uBase, vec3(2.2));
  if (uGrille) {
    // Plan : 5 × 5 sphères tracées dans le pixel. Metallic croît vers la droite, roughness vers le haut.
    vec2 g = vUv * 5.0;
    vec2 cell = floor(g);
    vec2 q = (fract(g) - 0.5) * 2.25;
    float r2 = dot(q, q);
    float metal = cell.x / 4.0;
    float rough = mix(0.04, 1.0, cell.y / 4.0);
    if (r2 > 1.0) {
      c = vec3(0.09, 0.1, 0.12) + 0.02 * mod(cell.x + cell.y, 2.0);
    } else {
      vec3 N = vec3(q, sqrt(1.0 - r2));
      vec3 V = vec3(0.0, 0.0, 1.0);
      vec3 L = normalize(vec3(-0.5, 0.6, 0.65));
      c = tonemap(ombrer(N, V, L, vec3(0.0, 1.0, 0.0), base, metal, rough));
    }
  } else {
    // Sphère : normale et caméra en Z-up, comme Blender.
    vec3 cam = vec3(cameraPosition.x, -cameraPosition.z, cameraPosition.y);
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cam - vPosition);
    vec3 L = normalize(vec3(-0.6, -0.4, 0.7));
    c = tonemap(ombrer(N, V, L, vec3(0.0, 0.0, 1.0), base, uMetallic, uRoughness));
  }
  gl_FragColor = vec4(c, 1.0);
}`

/** Brique « Aperçu de shader » : un Principled BSDF réduit à l'essentiel (GGX), sur une sphère ou en grille. */
export default defineModule({
  id: 'PbrPlayground',
  titre: 'Base color, metallic, roughness',
  description: 'Règle les trois entrées principales d’un matériau PBR, ou compare-les toutes sur la grille.',
  brique: 'apercu-shader',
  variables: {
    uBase: { type: 'couleur', defaut: '#b0412e', libelle: 'Base Color' },
    uMetallic: { type: 'nombre', defaut: 0, min: 0, max: 1, pas: 0.01, couleur: 'orange', libelle: 'Metallic', symbole: 'm' },
    uRoughness: { type: 'nombre', defaut: 0.4, min: 0, max: 1, pas: 0.01, couleur: 'bleu', libelle: 'Roughness', symbole: 'r' },
    vue: { type: 'choix', defaut: 'sphere', options: VUES, libelle: 'Affichage' },
  },
  presets: [
    { nom: 'Plastique rouge', valeurs: { uBase: '#b0412e', uMetallic: 0, uRoughness: 0.35, vue: 'sphere' } },
    { nom: 'Or poli', valeurs: { uBase: '#ffc35a', uMetallic: 1, uRoughness: 0.15, vue: 'sphere' } },
    { nom: 'Cuivre brossé', valeurs: { uBase: '#f2a27a', uMetallic: 1, uRoughness: 0.45, vue: 'sphere' } },
    { nom: 'Caoutchouc', valeurs: { uBase: '#2a2a2a', uMetallic: 0, uRoughness: 0.9, vue: 'sphere' } },
    { nom: 'Chrome', valeurs: { uBase: '#e6e6e6', uMetallic: 1, uRoughness: 0.03, vue: 'sphere' } },
    { nom: 'La grille', valeurs: { vue: 'grille', uBase: '#c8a070' } },
  ],
  defi: {
    texte: 'fabrique un aluminium brossé : un métal pur (metallic à 1), une couleur de base gris clair (chaque canal au-dessus de 70 %, sans teinte marquée) et un reflet flou mais encore lisible (roughness entre 0,3 et 0,5).',
    reussi: (v) => {
      const n = parseInt(v.uBase.slice(1), 16)
      const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
      return v.uMetallic >= 0.99 && v.uRoughness >= 0.3 && v.uRoughness <= 0.5 && c.every((x) => x >= 179) && Math.max(...c) - Math.min(...c) <= 30
    },
  },
  Vue: ({ v }) => (
    <>
      <ApercuShader
        code={FRAGMENT}
        forme={v.vue === 'grille' ? 'plan' : 'sphere'}
        uniforms={{ uBase: v.uBase, uMetallic: v.uMetallic, uRoughness: v.uRoughness, uGrille: v.vue === 'grille' }}
      />
      {v.vue === 'grille' && (
        <>
          <Coin position="bas-gauche">
            <span className="rounded bg-fond/80 px-2 py-1 text-xs backdrop-blur">metallic 0 → 1, vers la droite</span>
          </Coin>
          <Coin position="haut-gauche">
            <span className="rounded bg-fond/80 px-2 py-1 text-xs backdrop-blur">roughness 0 → 1, vers le haut</span>
          </Coin>
        </>
      )}
    </>
  ),
  Lecture: ({ v }) => {
    const metal = v.uMetallic
    return (
      <div className="space-y-2 border-t border-bord pt-3">
        <FormuleLive tex={`F_0 = \\operatorname{lerp}(0{,}04,\\ \\text{base},\\ \\col{orange}{${formater(metal)}})`} />
        <p className="text-xs text-doux">
          {metal < 0.05
            ? 'Diélectrique (plastique, bois, peinture) : la base color part en diffus, le reflet reste blanc et faible (4 %), sauf en bord d’objet grâce au Fresnel.'
            : metal > 0.95
              ? 'Métal : plus aucun diffus. La base color teinte directement le reflet, d’où l’importance d’un ciel ou d’une HDRI à refléter.'
              : 'Entre les deux : un réglage rarement physique. Garde metallic à 0 ou 1, et réserve les valeurs intermédiaires aux transitions (rouille, poussière sur métal).'}{' '}
          {v.uRoughness < 0.15 ? 'Surface polie : reflet net et petit point de soleil.' : v.uRoughness > 0.7 ? 'Surface très rugueuse : le reflet s’étale jusqu’à disparaître.' : 'Rugosité moyenne : le reflet du soleil s’élargit et s’adoucit.'}
        </p>
      </div>
    )
  },
})
