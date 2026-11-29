import { FormuleLive } from '../briques/FormuleLive'
import { formater } from '../briques/math'
import { Coin, defineModule } from '../briques/module'
import { ApercuShader } from '../briques/shader/ApercuShader'
import { GLSL_FBM, GLSL_GRADIENT_NOISE, GLSL_HASH } from '../briques/shader/bruits'

const VUES = [
  { valeur: 'relief', libelle: 'Relief' },
  { valeur: 'gris', libelle: 'Gris' },
  { valeur: 'derniere', libelle: 'Octave seule' },
] as const

const FRAGMENT = `${GLSL_HASH}
${GLSL_GRADIENT_NOISE}
${GLSL_FBM}
float hauteur(vec2 p) { return fbm(p, uOctaves, uLacunarite, uGain, 4.0); }
void main() {
  vec2 p = vUv * uEchelle;
  float h = hauteur(p);
  vec3 c;
  if (uVue < 0.5) {
    // Relief : normales par différences finies, puis couleurs selon l'altitude (eau, herbe, roche, neige).
    float e = 0.004 * uEchelle;
    vec3 N = normalize(vec3((h - hauteur(p + vec2(e, 0.0))) / e, (h - hauteur(p + vec2(0.0, e))) / e, 0.35));
    float l = clamp(dot(N, normalize(vec3(-0.55, 0.45, 0.6))), 0.0, 1.0);
    vec3 base = h < 0.42 ? vec3(0.12, 0.3, 0.5)
      : h < 0.55 ? vec3(0.32, 0.52, 0.24)
      : h < 0.68 ? vec3(0.45, 0.38, 0.3)
      : vec3(0.93, 0.95, 0.98);
    c = base * (0.3 + 0.85 * (h < 0.42 ? 0.8 : l));
  } else if (uVue < 1.5) {
    c = vec3(h);
  } else {
    // L'octave la plus fine seule : fréquence lacunarité^(n-1), amplitude gain^(n-1).
    float n = max(1.0, ceil(uOctaves)) - 1.0;
    vec2 q = p;
    for (int o = 0; o < 8; o++) { if (float(o) >= n) break; q = q * uLacunarite + vec2(1.7, 9.2); }
    float amp = pow(uGain, n);
    c = vec3(0.5 + gradientNoise(q, 4.0 + n * 3.1) * amp * 1.2);
  }
  gl_FragColor = vec4(c, 1.0);
}`

/** Brique « Aperçu de shader » : un terrain fBm dont on ajoute les octaves une à une. */
export default defineModule({
  id: 'FbmPlayground',
  titre: 'fBm : empiler les octaves',
  description: 'Ajoute des octaves, change la lacunarité et le gain, et regarde le relief gagner du détail.',
  brique: 'apercu-shader',
  variables: {
    uOctaves: { type: 'nombre', defaut: 1, min: 1, max: 8, pas: 0.25, couleur: 'orange', libelle: 'Octaves (Detail + 1)', symbole: 'n' },
    uLacunarite: { type: 'nombre', defaut: 2, min: 1.2, max: 4, pas: 0.05, couleur: 'bleu', libelle: 'Lacunarité (Lacunarity)', symbole: 'L' },
    uGain: { type: 'nombre', defaut: 0.5, min: 0.1, max: 0.9, pas: 0.01, couleur: 'violet', libelle: 'Gain (Roughness)', symbole: 'g' },
    uEchelle: { type: 'nombre', defaut: 3, min: 1, max: 10, pas: 0.5, couleur: 'jaune', libelle: 'Échelle', symbole: 'Scale' },
    vue: { type: 'choix', defaut: 'relief', options: VUES, libelle: 'Affichage' },
  },
  presets: [
    { nom: 'Une seule octave', valeurs: { uOctaves: 1, uLacunarite: 2, uGain: 0.5, vue: 'relief' } },
    { nom: 'Montagnes', valeurs: { uOctaves: 7, uLacunarite: 2, uGain: 0.5, vue: 'relief' } },
    { nom: 'Collines douces', valeurs: { uOctaves: 4, uLacunarite: 2, uGain: 0.3, vue: 'relief' } },
    { nom: 'Rocher rugueux', valeurs: { uOctaves: 8, uLacunarite: 2.2, uGain: 0.7, vue: 'gris' } },
  ],
  defi: {
    texte: 'pars d’une octave et monte jusqu’à 6 au moins en gardant une lacunarité proche de 2 (entre 1,9 et 2,1) et un gain entre 0,45 et 0,55 : ce sont les réglages qui imitent le mieux un relief naturel. Passe ensuite sur « Octave seule » pour voir combien elle pèse peu.',
    reussi: (v) => v.uOctaves >= 6 && v.uLacunarite >= 1.9 && v.uLacunarite <= 2.1 && v.uGain >= 0.45 && v.uGain <= 0.55,
  },
  Vue: ({ v }) => (
    <>
      <ApercuShader
        code={FRAGMENT}
        uniforms={{ uOctaves: v.uOctaves, uLacunarite: v.uLacunarite, uGain: v.uGain, uEchelle: v.uEchelle, uVue: v.vue === 'relief' ? 0 : v.vue === 'gris' ? 1 : 2 }}
      />
      <Coin position="bas-gauche">
        <span className="rounded bg-fond/80 px-2 py-1 text-xs text-doux tabular-nums backdrop-blur">
          {formater(v.uOctaves, 2)} octave{v.uOctaves > 1 ? 's' : ''}
        </span>
      </Coin>
    </>
  ),
  Lecture: ({ v }) => {
    const n = Math.ceil(v.uOctaves)
    const lignes = Array.from({ length: n }, (_, i) => ({
      i,
      freq: Math.pow(v.uLacunarite, i),
      amp: Math.pow(v.uGain, i),
    }))
    const max = lignes.reduce((s, l) => s + l.amp, 0)
    return (
      <div className="space-y-2 border-t border-bord pt-3">
        <div className="overflow-x-auto text-[0.85rem]">
        <FormuleLive tex={`\\operatorname{fBm}(p) = \\sum_{i=0}^{\\col{orange}{${n - 1}}} \\col{violet}{${formater(v.uGain)}}^{\\,i}\\ \\operatorname{bruit}(\\col{bleu}{${formater(v.uLacunarite)}}^{\\,i}\\, p)`} />
        </div>
        <table className="w-full text-xs tabular-nums">
          <thead className="text-doux">
            <tr>
              <th className="pr-2 text-left font-normal">octave</th>
              <th className="pr-2 text-right font-normal">fréquence</th>
              <th className="text-right font-normal">amplitude</th>
              <th className="w-1/3" />
            </tr>
          </thead>
          <tbody>
            {lignes.map((l) => (
              <tr key={l.i}>
                <td>{l.i + 1}</td>
                <td className="pr-2 text-right">× {formater(l.freq, 1)}</td>
                <td className="text-right">{formater(l.amp, 3)}</td>
                <td className="pl-2">
                  <span className="block h-1.5 rounded-full bg-[var(--v-violet)]" style={{ width: `${(l.amp / max) * 100}%` }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  },
})
