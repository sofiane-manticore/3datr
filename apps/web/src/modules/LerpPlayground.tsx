import { useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, type ReactNode } from 'react'
import { BoxGeometry, BufferAttribute, SphereGeometry } from 'three'
import { defineModule } from '../briques/module'
import { FormuleLive } from '../briques/FormuleLive'
import { clamp, formater, lerp, lerp3, sub, type Vec3 } from '../briques/math'
import { Etiquette, PointDeplacable, Scene3D, Trait, useScene } from '../briques/scene/Scene3D'

/* ---------- Couleurs : mélange en sRGB (valeurs affichées) ou en linéaire (comme Blender) ---------- */

type RGB = [number, number, number]
const versRGB = (hex: string): RGB => {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? [...h].map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
const versHex = (c: RGB) => `#${c.map((x) => Math.round(clamp(x, 0, 1) * 255).toString(16).padStart(2, '0')).join('')}`
const lineaire = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
const srgb = (x: number) => (x <= 0.0031308 ? x * 12.92 : 1.055 * Math.max(0, x) ** (1 / 2.4) - 0.055)

export function melanger(a: string, b: string, t: number, espace: 'lineaire' | 'srgb'): string {
  const ca = versRGB(a)
  const cb = versRGB(b)
  if (espace === 'srgb') return versHex([0, 1, 2].map((i) => lerp(ca[i], cb[i], t)) as RGB)
  return versHex([0, 1, 2].map((i) => srgb(lerp(lineaire(ca[i]), lineaire(cb[i]), t))) as RGB)
}

/** Le facteur réellement utilisé : écrêté entre 0 et 1 si « Clamp » est coché. */
const facteur = (t: number, ecreter: boolean) => (ecreter ? clamp(t, 0, 1) : t)

/* ---------- Forme : chaque sommet d'un cube glisse vers la sphère, Mix sur les positions ---------- */

const COTE = 0.36

function FormeMelangee({ position, t, couleur }: { position: Vec3; t: number; couleur: string }) {
  const invalidate = useThree((s) => s.invalidate)
  const { geo, cube, sphere, nCube, nSphere } = useMemo(() => {
    const g = new BoxGeometry(COTE, COTE, COTE, 10, 10, 10)
    const cube = Float32Array.from(g.attributes.position.array)
    const nCube = Float32Array.from(g.attributes.normal.array)
    const r = COTE * 0.62
    const sphere = new Float32Array(cube.length)
    const nSphere = new Float32Array(cube.length)
    for (let i = 0; i < cube.length; i += 3) {
      const l = Math.hypot(cube[i], cube[i + 1], cube[i + 2]) || 1
      for (let k = 0; k < 3; k++) {
        nSphere[i + k] = cube[i + k] / l
        sphere[i + k] = nSphere[i + k] * r
      }
    }
    return { geo: g, cube, sphere, nCube, nSphere }
  }, [])
  useLayoutEffect(() => () => geo.dispose(), [geo])

  useLayoutEffect(() => {
    const p = geo.attributes.position as BufferAttribute
    const n = geo.attributes.normal as BufferAttribute
    for (let i = 0; i < cube.length; i++) {
      ;(p.array as Float32Array)[i] = lerp(cube[i], sphere[i], t)
      ;(n.array as Float32Array)[i] = lerp(nCube[i], nSphere[i], t)
    }
    p.needsUpdate = true
    n.needsUpdate = true
    geo.computeBoundingSphere()
    invalidate()
  }, [geo, cube, sphere, nCube, nSphere, t, invalidate])

  return (
    <mesh geometry={geo} position={position} raycast={() => null}>
      <meshStandardMaterial color={couleur} roughness={0.45} />
    </mesh>
  )
}

/** Fantômes en fil de fer : le cube en A, la sphère en B, pour lire les deux bouts du mélange. */
function Fantomes({ a, b, ca, cb }: { a: Vec3; b: Vec3; ca: string; cb: string }) {
  const boite = useMemo(() => new BoxGeometry(COTE, COTE, COTE), [])
  const boule = useMemo(() => new SphereGeometry(COTE * 0.62, 14, 10), [])
  useLayoutEffect(
    () => () => {
      boite.dispose()
      boule.dispose()
    },
    [boite, boule],
  )
  return (
    <>
      <mesh geometry={boite} position={a} raycast={() => null}>
        <meshBasicMaterial color={ca} wireframe transparent opacity={0.45} />
      </mesh>
      <mesh geometry={boule} position={b} raycast={() => null}>
        <meshBasicMaterial color={cb} wireframe transparent opacity={0.45} />
      </mesh>
    </>
  )
}

/** Étiquette posée juste au-dessus d'un point, quel que soit l'axe du haut (Z ou Y). */
function EtiquetteAuDessus({ position, children }: { position: Vec3; children: ReactNode }) {
  const { convention } = useScene()
  const haut = [...position] as Vec3
  haut[convention === 'z' ? 2 : 1] += 0.34
  return (
    <Etiquette position={haut} couleur="jaune">
      {children}
    </Etiquette>
  )
}

const ESPACES = [
  { valeur: 'lineaire', libelle: 'Linéaire' },
  { valeur: 'srgb', libelle: 'sRGB' },
] as const

const n = (x: number) => formater(x, 2)

/** Interpolation linéaire : un seul facteur t mélange deux positions, deux couleurs et deux formes. */
export default defineModule({
  id: 'LerpPlayground',
  titre: 'Mix : un facteur t entre A et B',
  description: 'Fais glisser t, ou déplace A et B dans la scène. Le même t mélange les positions, les couleurs et les formes.',
  brique: 'scene-vecteurs-3d',
  // Sur ordinateur, la scène s'étire à la hauteur de la colonne de contrôles (pas de vide dessous).
  hauteurVue: 'aspect-[4/3] sm:aspect-[16/10] md:aspect-auto md:min-h-[26rem]',
  variables: {
    t: { type: 'nombre', defaut: 0.35, min: -0.5, max: 1.5, pas: 0.01, couleur: 'jaune', libelle: 'Facteur', symbole: 't' },
    ecreter: { type: 'booleen', defaut: true, libelle: 'Clamp Factor (t entre 0 et 1)' },
    a: { type: 'vec3', defaut: [-1.2, -0.6, 0.4], couleur: 'rouge', libelle: 'Position A', symbole: 'A', min: -2, max: 2, cache: true },
    b: { type: 'vec3', defaut: [1.1, 0.7, 1], couleur: 'bleu', libelle: 'Position B', symbole: 'B', min: -2, max: 2, cache: true },
    ca: { type: 'couleur', defaut: '#e8502f', libelle: 'Couleur A' },
    cb: { type: 'couleur', defaut: '#2f7de8', libelle: 'Couleur B' },
    espace: { type: 'choix', defaut: 'lineaire', options: ESPACES, libelle: 'Couleurs mélangées en' },
    forme: { type: 'booleen', defaut: true, libelle: 'Forme : cube → sphère' },
  },
  presets: [
    { nom: 'Départ', valeurs: { t: 0 } },
    { nom: 'Milieu', valeurs: { t: 0.5 } },
    { nom: 'Arrivée', valeurs: { t: 1 } },
    { nom: 'Au-delà de B', valeurs: { t: 1.4, ecreter: false } },
  ],
  defi: {
    texte: 'décoche Clamp Factor et place le point au-delà de B, à la moitié de la longueur du segment en plus.',
    reussi: ({ t, ecreter }) => !ecreter && Math.abs(t - 1.5) < 0.011,
  },
  Vue: ({ v, set }) => {
    const te = facteur(v.t, v.ecreter)
    const p = lerp3(v.a, v.b, te)
    const couleur = melanger(v.ca, v.cb, te, v.espace)
    // Prolongement de la droite, pour voir où va le point quand t sort de [0, 1].
    const avant = lerp3(v.a, v.b, -0.5)
    const apres = lerp3(v.a, v.b, 1.5)
    const ecrete = v.ecreter && (v.t < 0 || v.t > 1)
    return (
      <Scene3D
        taille={2}
        camera={[3.3, 2.8, 4.5]}
        surimpression={
          <div className="max-w-[15rem] rounded-md border border-bord bg-fond/85 px-2.5 py-1.5 text-[11px] leading-snug text-doux backdrop-blur">
            Glisse <span className="text-texte">A</span> ou <span className="text-texte">B</span> à l’horizontale. <kbd className="font-mono text-texte">Maj</kbd> + glisser : monter ou descendre.
            {ecrete && (
              <>
                <br />
                <span className="text-texte">t est écrêté :</span> le point reste collé au bout.
              </>
            )}
          </div>
        }
      >
        <Trait points={[avant, v.a]} pointille opacite={0.5} epaisseur={1} />
        <Trait points={[v.b, apres]} pointille opacite={0.5} epaisseur={1} />
        <Trait points={[v.a, v.b]} opacite={0.8} epaisseur={1.5} />
        {/* Le chemin déjà parcouru par t, en jaune comme le curseur. */}
        <Trait points={[v.a, p]} couleur="jaune" epaisseur={4} opacite={0.9} />
        {v.forme && <Fantomes a={v.a} b={v.b} ca={v.ca} cb={v.cb} />}
        {v.forme ? (
          <FormeMelangee position={p} t={te} couleur={couleur} />
        ) : (
          <mesh position={p} raycast={() => null}>
            <sphereGeometry args={[0.13, 32, 20]} />
            <meshStandardMaterial color={couleur} roughness={0.4} />
          </mesh>
        )}
        <EtiquetteAuDessus position={p}>t = {n(te)}</EtiquetteAuDessus>
        <PointDeplacable position={v.a} onChange={(x) => set('a', x)} couleur="rouge" nom="A" />
        <PointDeplacable position={v.b} onChange={(x) => set('b', x)} couleur="bleu" nom="B" />
      </Scene3D>
    )
  },
  Lecture: ({ v }) => {
    const te = facteur(v.t, v.ecreter)
    const p = lerp3(v.a, v.b, te)
    const d = sub(v.b, v.a)
    const couleur = melanger(v.ca, v.cb, te, v.espace)
    const autre = melanger(v.ca, v.cb, te, v.espace === 'lineaire' ? 'srgb' : 'lineaire')
    const vec = (x: Vec3, c?: string) => {
      const s = `(${x.map(n).join(',\\,')})`
      return c ? `\\col{${c}}{${s}}` : s
    }
    const tt = `\\col{jaune}{${n(te)}}`
    // Dégradé de A à B tel que le mélange le calcule, avec un repère à t.
    const stops = Array.from({ length: 17 }, (_, i) => `${melanger(v.ca, v.cb, i / 16, v.espace)} ${((i / 16) * 100).toFixed(1)}%`)
    const pos = clamp(te, 0, 1) * 100
    return (
      <div className="space-y-3 border-t border-bord pt-3 text-sm">
        <div>
          <div className="mb-1 text-xs text-doux">Point mélangé, composante par composante :</div>
          <div className="text-[0.85rem] leading-loose">
            <FormuleLive tex={`\\operatorname{mix} = \\col{rouge}{A} + (\\col{bleu}{B} - \\col{rouge}{A})\\,${tt}`} />
            <br />
            <FormuleLive tex={`= ${vec(v.a, 'rouge')} + ${vec(d)} \\times ${tt}`} />
            <br />
            <FormuleLive tex={`= \\mathbf{${vec(p)}}`} />
          </div>
          {v.t !== te && <p className="mt-1 text-xs text-doux">t vaut {n(v.t)} sur le curseur, mais Clamp le ramène à {n(te)}.</p>}
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between text-xs text-doux">
            <span>Couleur obtenue</span>
            <span className="font-mono text-texte">{couleur}</span>
          </div>
          <div className="relative h-5 rounded border border-bord" style={{ background: `linear-gradient(90deg, ${stops.join(', ')})` }}>
            <div
              className="absolute -top-1 -bottom-1 w-1.5 -translate-x-1/2 rounded-sm border border-fond"
              style={{ left: `${pos}%`, background: 'var(--v-jaune)' }}
              aria-hidden="true"
            />
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-doux">
            <span className="size-4 shrink-0 rounded border border-bord" style={{ background: couleur }} aria-hidden="true" />
            <span>
              {v.espace === 'lineaire' ? 'En sRGB' : 'En linéaire'}, le même t donnerait
            </span>
            <span className="size-4 shrink-0 rounded border border-bord" style={{ background: autre }} aria-hidden="true" />
            <span className="font-mono">{autre}</span>
          </div>
          <p className="mt-1 text-xs text-doux">Blender et Unreal mélangent les couleurs en linéaire.</p>
        </div>
      </div>
    )
  },
})
