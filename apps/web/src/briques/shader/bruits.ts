/**
 * Bruits procéduraux en GLSL, partagés par les modules (value noise, gradient noise, fBm…).
 * À coller avant le `main()` d'un fragment de la brique « Aperçu de shader ».
 * Le hash est sans sinus (Dave Hoskins), stable d'un GPU à l'autre.
 */
export const GLSL_HASH = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
`

/** Valeur aléatoire du coin (i, j) de la grille, décalée par une graine. */
export const GLSL_VALUE_NOISE = /* glsl */ `
float valeurCoin(vec2 c, float graine) { return hash12(c + graine * 17.17); }
// interp : 0 = plus proche, 1 = linéaire, 2 = smoothstep (Hermite), 3 = quintique
vec2 lissage(vec2 f, float interp) {
  if (interp < 0.5) return step(0.5, f);
  if (interp < 1.5) return f;
  if (interp < 2.5) return f * f * (3.0 - 2.0 * f);
  return f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
}
float valueNoise(vec2 p, float graine, float interp) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = lissage(f, interp);
  float a = valeurCoin(i, graine);
  float b = valeurCoin(i + vec2(1.0, 0.0), graine);
  float c = valeurCoin(i + vec2(0.0, 1.0), graine);
  float d = valeurCoin(i + vec2(1.0, 1.0), graine);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`

/** Gradient (Perlin) : une direction aléatoire par coin, projetée par produit scalaire. Résultat environ dans [-0,7 ; 0,7]. */
export const GLSL_GRADIENT_NOISE = /* glsl */ `
vec2 gradientCoin(vec2 c, float graine) {
  float a = hash12(c + graine * 17.17 + 91.7) * 6.2831853;
  return vec2(cos(a), sin(a));
}
float gradientNoise(vec2 p, float graine) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(gradientCoin(i, graine), f);
  float b = dot(gradientCoin(i + vec2(1.0, 0.0), graine), f - vec2(1.0, 0.0));
  float c = dot(gradientCoin(i + vec2(0.0, 1.0), graine), f - vec2(0.0, 1.0));
  float d = dot(gradientCoin(i + vec2(1.0, 1.0), graine), f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`

/**
 * fBm : jusqu'à 8 octaves de gradient noise. Chaque octave multiplie la fréquence par la lacunarité
 * et l'amplitude par le gain ; le total est normalisé pour rester entre 0 et 1.
 */
export const GLSL_FBM = /* glsl */ `
float fbm(vec2 p, float octaves, float lacunarite, float gain, float graine) {
  float somme = 0.0;
  float amp = 1.0;
  float total = 0.0;
  for (int o = 0; o < 8; o++) {
    float poids = clamp(octaves - float(o), 0.0, 1.0); // octave fractionnaire : fondu, comme Detail dans Blender
    if (poids <= 0.0) break;
    somme += poids * amp * gradientNoise(p, graine + float(o) * 3.1);
    total += poids * amp;
    amp *= gain;
    p = p * lacunarite + vec2(1.7, 9.2);
  }
  return somme / max(total, 1e-4) * 0.75 + 0.5;
}
`

/** Bruit 3D simple (value noise trilinéaire lissé), pour texturer un volume sans UV. */
export const GLSL_BRUIT_3D = /* glsl */ `
float bruit3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n000 = hash13(i);
  float n100 = hash13(i + vec3(1, 0, 0));
  float n010 = hash13(i + vec3(0, 1, 0));
  float n110 = hash13(i + vec3(1, 1, 0));
  float n001 = hash13(i + vec3(0, 0, 1));
  float n101 = hash13(i + vec3(1, 0, 1));
  float n011 = hash13(i + vec3(0, 1, 1));
  float n111 = hash13(i + vec3(1, 1, 1));
  return mix(mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y), mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y), u.z);
}
float bruit3fbm(vec3 p) {
  return bruit3(p) * 0.55 + bruit3(p * 2.03 + 7.1) * 0.3 + bruit3(p * 4.01 + 3.7) * 0.15;
}
`
