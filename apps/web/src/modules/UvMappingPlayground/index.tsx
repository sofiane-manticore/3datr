import { useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as PE, type ReactNode } from 'react'
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, RepeatWrapping, SRGBColorSpace } from 'three'
import { Curseur } from '../../briques/controles'
import { cssVariable, useJetons } from '../../briques/couleurs'
import { formater, type Vec3 } from '../../briques/math'
import { Coin, defineModule } from '../../briques/module'
import { Scene3D, Trait } from '../../briques/scene/Scene3D'
import type { PropsVue } from '../../briques/types'
import { dessinerTexture, type NomTexture } from './texture'
import {
  boite,
  chevauchements,
  coutures,
  dansLeCarre,
  densite,
  ecrasee,
  FACES,
  IDENTITE,
  ilotsDe,
  retournee,
  uvFinaux,
  type Depliage,
  type FacesUV,
  type Ilot,
  type Transfo,
  type Vec2,
} from './uv'

const DEPLIAGES = [
  { valeur: 'croix', libelle: 'Croix' },
  { valeur: 'separe', libelle: 'Par face' },
  { valeur: 'empile', libelle: 'Empilées' },
  { valeur: 'projection', libelle: 'Projection' },
] as const

const TEXTURES = [
  { valeur: 'damier', libelle: 'Damier' },
  { valeur: 'coordonnees', libelle: 'U V' },
  { valeur: 'logo', libelle: 'Décalco' },
] as const

const variables = {
  depliage: { type: 'choix', defaut: 'croix', options: DEPLIAGES, libelle: 'Dépliage (Unwrap)' },
  texture: { type: 'choix', defaut: 'damier', options: TEXTURES, libelle: 'Texture de test' },
  coutures: { type: 'booleen', defaut: true, libelle: 'Montrer les coutures (seams)' },
  teinte: { type: 'booleen', defaut: false, libelle: 'Teinter le cube par îlot' },
  ilots: { type: 'libre', defaut: {} as Record<string, Partial<Transfo>>, libelle: 'Transformations des îlots', dansUrl: true },
  sel: { type: 'texte', defaut: '', libelle: 'Îlot sélectionné', cache: true, dansUrl: false },
} as const

type Props = PropsVue<typeof variables>

/** État calculé une fois par rendu : îlots du dépliage, UV finaux, diagnostics. */
function etat(v: Props['v']) {
  const ilots = ilotsDe(v.depliage as Depliage)
  const uv = uvFinaux(ilots, v.ilots)
  const sel = ilots.find((i) => i.id === v.sel) ?? ilots[0]
  return { ilots, uv, sel }
}

const MAGNETISME = 1 / 64
const aimanter = (x: number) => Math.round(x / MAGNETISME) * MAGNETISME

export default defineModule({
  id: 'UvMappingPlayground',
  titre: 'Déplier un cube et ranger ses îlots',
  description: 'À gauche les UV, à droite le cube texturé. Glisse un îlot dans l’éditeur d’UV : la texture glisse sur le cube.',
  brique: 'scene-vecteurs-3d',
  disposition: 'dessous',
  hauteurVue: 'h-[46rem] md:h-[26rem]',
  variables,
  presets: [
    { nom: 'Face retournée', valeurs: { depliage: 'separe', ilots: { f0: { m: true } }, sel: 'f0' } },
    { nom: 'Hors du carré 0–1', valeurs: { depliage: 'separe', ilots: { f4: { x: 0.5, y: 0.25 } }, sel: 'f4' } },
    { nom: 'Densité inégale', valeurs: { depliage: 'separe', ilots: { f0: { s: 0.45 }, f2: { s: 0.45 } }, sel: 'f0' } },
  ],
  defi: {
    texte: 'en dépliage « Empilées », range les six faces dans le carré 0–1, sans chevauchement et toutes à la même taille.',
    reussi: (v) => {
      if (v.depliage !== 'empile') return false
      const { uv } = etat(v)
      const d = uv.map((f) => densite(f))
      return chevauchements(uv).length === 0 && dansLeCarre(uv) && Math.min(...d) > 0 && Math.max(...d) / Math.min(...d) < 1.05
    },
  },
  Vue: (props) => <Vue {...props} />,
  Lecture: (props) => <Lecture {...props} />,
})

function useTexture(nom: NomTexture) {
  const [t, setT] = useState<{ url: string; canvas: HTMLCanvasElement } | null>(null)
  useEffect(() => {
    const canvas = dessinerTexture(nom)
    setT({ url: canvas.toDataURL(), canvas })
  }, [nom])
  return t
}

function Vue({ v, set, setPlusieurs }: Props) {
  const { ilots, uv, sel } = etat(v)
  const tex = useTexture(v.texture as NomTexture)
  const cuts = v.coutures ? coutures(uv) : []
  const deplacer = (id: string, t: Partial<Transfo>) => set('ilots', { ...v.ilots, [id]: { ...v.ilots[id], ...t } })

  return (
    <div className="absolute inset-0 grid grid-rows-2 md:grid-cols-2 md:grid-rows-1">
      <div className="relative min-h-0 border-b border-bord md:border-r md:border-b-0">
        <EditeurUV
          ilots={ilots}
          uv={uv}
          transfos={v.ilots}
          sel={sel.id}
          url={tex?.url}
          coutures={cuts}
          onSelect={(id) => set('sel', id)}
          onMove={(id, x, y) => {
            if (id !== v.sel) setPlusieurs({ sel: id, ilots: { ...v.ilots, [id]: { ...v.ilots[id], x, y } } })
            else deplacer(id, { x, y })
          }}
        />
        <Coin position="haut-droite">
          <span className="rounded-md border border-bord bg-fond/85 px-2 py-0.5 text-[11px] text-doux backdrop-blur">
            Éditeur d’UV · glisser un îlot pour le déplacer
          </span>
        </Coin>
      </div>
      <div className="relative min-h-0">
        <Scene3D
          taille={1.3}
          convention="z"
          axes={false}
          camera={[1.9, 1.7, 2.3]}
          surimpression={
            <span className="rounded-md border border-bord bg-fond/85 px-2 py-0.5 text-[11px] text-doux backdrop-blur">
              Vue 3D · cliquer une face pour choisir son îlot
            </span>
          }
        >
          {tex && <Cube uv={uv} ilots={ilots} sel={sel.id} teinte={v.teinte} canvas={tex.canvas} onSelect={(id) => set('sel', id)} />}
          {cuts.map((e, i) => (
            <Trait key={i} points={[e.a, e.b].map((p) => [p[0] * 1.002, p[1] * 1.002, p[2] * 1.002 + 0.5]) as Vec3[]} couleur="rose" epaisseur={4} />
          ))}
        </Scene3D>
      </div>
    </div>
  )
}

/* ---------- Éditeur d'UV en SVG : u vers la droite, v vers le haut ---------- */

const y = (v: number) => 1 - v
const chemin = (p: Vec2[]) => p.map(([u, v], i) => `${i ? 'L' : 'M'}${u} ${y(v)}`).join(' ') + 'Z'

function EditeurUV({
  ilots,
  uv,
  transfos,
  sel,
  url,
  coutures: cuts,
  onSelect,
  onMove,
}: {
  ilots: Ilot[]
  uv: FacesUV
  transfos: Record<string, Partial<Transfo>>
  sel: string
  url?: string
  coutures: ReturnType<typeof coutures>
  onSelect: (id: string) => void
  onMove: (id: string, x: number, y: number) => void
}) {
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<{ id: string; depart: Vec2; x: number; y: number } | null>(null)

  const versUV = (e: PE): Vec2 => {
    const s = svg.current!
    const m = s.getScreenCTM()
    if (!m) return [0, 0]
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
    return [p.x, 1 - p.y]
  }
  const commencer = (id: string) => (e: PE) => {
    e.preventDefault()
    svg.current!.setPointerCapture(e.pointerId)
    const t = { ...IDENTITE, ...transfos[id] }
    drag.current = { id, depart: versUV(e), x: t.x, y: t.y }
    onSelect(id)
  }
  const bouger = (e: PE) => {
    const d = drag.current
    if (!d) return
    const [u, v] = versUV(e)
    const x = Math.max(-1, Math.min(1, aimanter(d.x + u - d.depart[0])))
    const yy = Math.max(-1, Math.min(1, aimanter(d.y + v - d.depart[1])))
    onMove(d.id, x, yy)
  }
  const finir = () => {
    drag.current = null
  }

  // L'îlot choisi passe au premier plan.
  const ordre = [...ilots.filter((i) => i.id !== sel), ...ilots.filter((i) => i.id === sel)]

  // Une seule étiquette pour les faces posées au même endroit (projection, faces empilées).
  const etiquettes = new Map<string, { b: ReturnType<typeof boite>; noms: string[] }>()
  for (const f of uv) {
    if (!f || ecrasee(f)) continue
    const b = boite(f.uv)
    const cle = [b.u0, b.v0, b.u1, b.v1].map((x) => x.toFixed(3)).join()
    const e = etiquettes.get(cle) ?? { b, noms: [] }
    e.noms.push(FACES[f.face].nom)
    etiquettes.set(cle, e)
  }

  return (
    <svg
      ref={svg}
      viewBox="-0.16 -0.16 1.32 1.32"
      preserveAspectRatio="xMidYMid meet"
      className="absolute inset-0 size-full touch-none select-none"
      onPointerMove={bouger}
      onPointerUp={finir}
      onPointerCancel={finir}
      role="application"
      aria-label="Éditeur d’UV : le carré 0–1 de la texture et les îlots du cube"
    >
      {url && (
        <>
          {/* La texture se répète hors du carré 0–1 (Repeat), en plus pâle. */}
          {[-1, 0, 1].flatMap((i) =>
            [-1, 0, 1].map((j) => (
              <image key={`${i}${j}`} href={url} x={i} y={-j} width={1} height={1} opacity={i === 0 && j === 0 ? 0.55 : 0.18} preserveAspectRatio="none" />
            )),
          )}
        </>
      )}
      <rect x={0} y={0} width={1} height={1} fill="none" stroke="var(--doux)" strokeWidth={0.004} strokeDasharray="0.015 0.01" />
      {[0, 1].map((k) => (
        <g key={k} className="fill-[var(--doux)] font-mono" fontSize={0.035}>
          <text x={k} y={1.05} textAnchor="middle">
            {k}
          </text>
          <text x={-0.03} y={y(k) + 0.012} textAnchor="end">
            {k}
          </text>
        </g>
      ))}
      <text x={1.06} y={1.05} fontSize={0.04} className="fill-[var(--v-rouge)] font-mono font-semibold">
        U
      </text>
      <text x={-0.05} y={-0.06} fontSize={0.04} className="fill-[var(--v-vert)] font-mono font-semibold">
        V
      </text>

      {ordre.map((ilot) => {
        const actif = ilot.id === sel
        const faces = uv.filter((f) => f && f.ilot === ilot.id)
        return (
          <g key={ilot.id} onPointerDown={commencer(ilot.id)} className="cursor-grab active:cursor-grabbing">
            {faces.map((f) => {
              const plat = ecrasee(f)
              return (
                <g key={f.face}>
                  <path
                    d={chemin(f.uv)}
                    style={{ fill: cssVariable(ilot.couleur), stroke: cssVariable(ilot.couleur) }}
                    fillOpacity={actif ? 0.22 : 0.1}
                    strokeWidth={plat ? 0.012 : actif ? 0.007 : 0.004}
                    strokeLinejoin="round"
                  />
                </g>
              )
            })}
          </g>
        )
      })}

      {[...etiquettes.values()].map(({ b, noms }) => (
        <text
          key={noms.join()}
          x={(b.u0 + b.u1) / 2}
          y={y((b.v0 + b.v1) / 2) + 0.01}
          textAnchor="middle"
          fontSize={Math.min(0.045, Math.max(b.u1 - b.u0, b.v1 - b.v0) * 0.2)}
          className="pointer-events-none fill-[var(--texte)] font-semibold"
          style={{ paintOrder: 'stroke', stroke: 'var(--fond)', strokeWidth: 0.008 }}
        >
          {noms.length > 2 ? `${noms.length} faces empilées` : noms.join(' + ')}
        </text>
      ))}

      {/* Coutures : les deux bords d'une même arête du cube, posés à deux endroits différents. */}
      {cuts.flatMap((e, i) =>
        e.faces.map((f, k) => {
          const [a, b] = e.coins[k]
          const p = [uv[f].uv[a], uv[f].uv[b]]
          return <path key={`${i}-${k}`} d={`M${p[0][0]} ${y(p[0][1])}L${p[1][0]} ${y(p[1][1])}`} stroke="var(--v-rose)" strokeWidth={0.008} strokeLinecap="round" className="pointer-events-none" />
        }),
      )}
    </svg>
  )
}

/* ---------- Le cube texturé ---------- */

function Cube({ uv, ilots, sel, teinte, canvas, onSelect }: { uv: FacesUV; ilots: Ilot[]; sel: string; teinte: boolean; canvas: HTMLCanvasElement; onSelect: (id: string) => void }) {
  const jetons = useJetons()
  const { invalidate } = useThree()
  const geo = useMemo(() => {
    const g = new BufferGeometry()
    const pos = new Float32Array(FACES.length * 4 * 3)
    const idx: number[] = []
    FACES.forEach((f, i) => {
      f.coins.forEach((p, k) => pos.set([p[0], p[1], p[2] + 0.5], (i * 4 + k) * 3))
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
    })
    g.setAttribute('position', new BufferAttribute(pos, 3))
    g.setAttribute('uv', new BufferAttribute(new Float32Array(FACES.length * 4 * 2), 2))
    g.setAttribute('color', new BufferAttribute(new Float32Array(FACES.length * 4 * 3).fill(1), 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    return g
  }, [])
  useEffect(() => () => geo.dispose(), [geo])

  const texture = useMemo(() => {
    const t = new CanvasTexture(canvas)
    t.wrapS = t.wrapT = RepeatWrapping
    t.colorSpace = SRGBColorSpace
    t.anisotropy = 8
    return t
  }, [canvas])
  useEffect(() => () => texture.dispose(), [texture])

  useLayoutEffect(() => {
    const a = geo.getAttribute('uv') as BufferAttribute
    const c = geo.getAttribute('color') as BufferAttribute
    const blanc = new Color(1, 1, 1)
    const tmp = new Color()
    uv.forEach((f, i) => {
      f.uv.forEach(([u, v], k) => a.setXY(i * 4 + k, u, v))
      const ilot = ilots.find((x) => x.id === f.ilot)!
      const force = teinte ? 0.45 : ilots.length > 1 && f.ilot === sel ? 0.3 : 0
      tmp.set(jetons.variables[ilot.couleur]).convertSRGBToLinear()
      const col = blanc.clone().lerp(tmp, force)
      for (let k = 0; k < 4; k++) c.setXYZ(i * 4 + k, col.r, col.g, col.b)
    })
    a.needsUpdate = true
    c.needsUpdate = true
    invalidate()
  }, [uv, ilots, sel, teinte, geo, jetons, invalidate])

  const clic = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (e.faceIndex == null) return
    const f = uv[Math.floor(e.faceIndex / 2)]
    if (f) onSelect(f.ilot)
  }

  return (
    <mesh geometry={geo} onClick={clic}>
      <meshStandardMaterial map={texture} vertexColors roughness={0.8} />
    </mesh>
  )
}

/* ---------- Sous la vue : outils de l'îlot choisi et diagnostic ---------- */

function Lecture({ v, set }: Props) {
  const { ilots, uv, sel } = etat(v)
  const t = { ...IDENTITE, ...v.ilots[sel.id] }
  const maj = (id: string, x: Partial<Transfo>) => set('ilots', { ...v.ilots, [id]: { ...v.ilots[id], ...x } })
  const cuts = coutures(uv)
  const chev = chevauchements(uv)
  const dens = uv.map((f) => densite(f))
  const vivantes = dens.filter((d) => d > 1)
  const dMin = Math.min(...vivantes)
  const dMax = Math.max(...vivantes)
  const plates = uv.filter(ecrasee)
  const miroirs = uv.filter(retournee)
  const hors = !dansLeCarre(uv)
  const nom = (i: number) => FACES[i].nom
  const liste = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} et ${xs[xs.length - 1]}` : xs[0])

  const bouton = 'rounded-md border border-bord px-2.5 py-1 text-xs text-doux hover:border-doux hover:text-texte'
  return (
    <div className="grid gap-x-6 gap-y-4 border-t border-bord pt-3 text-sm lg:grid-cols-2">
      <div className="space-y-3">
        {ilots.length > 1 && (
          <div className="space-y-1.5">
            <div className="text-doux">Îlot sélectionné</div>
            <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Îlot sélectionné">
              {ilots.map((i) => (
                <button
                  key={i.id}
                  type="button"
                  role="radio"
                  aria-checked={i.id === sel.id}
                  onClick={() => set('sel', i.id)}
                  className={`flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs ${i.id === sel.id ? 'border-accent text-texte' : 'border-bord text-doux hover:text-texte'}`}
                >
                  <span className="size-2 rounded-full" style={{ background: cssVariable(i.couleur) }} />
                  {i.nom}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={bouton} onClick={() => maj(sel.id, { r: (t.r + 1) % 4 })}>
            ↺ Quart de tour
          </button>
          <button type="button" className={bouton} onClick={() => maj(sel.id, { m: !t.m })}>
            ⇋ Retourner
          </button>
          <button type="button" className={bouton} onClick={() => set('ilots', { ...v.ilots, [sel.id]: {} })}>
            Remettre en place
          </button>
          {ilots.length > 1 && (
            <button type="button" className={bouton} onClick={() => set('ilots', Object.fromEntries(ilots.map((i) => [i.id, { ...v.ilots[i.id], s: t.s }])))}>
              Même échelle pour tous
            </button>
          )}
        </div>
        <Curseur libelle="échelle de l’îlot" symbole="s" couleur={sel.couleur} valeur={t.s} min={0.1} max={2} pas={0.01} onChange={(s) => maj(sel.id, { s })} />
        <p className="text-xs text-doux">
          Décalage ({formater(t.x, 3)} ; {formater(t.y, 3)}), {t.r * 90}°{t.m ? ', retourné' : ''}. Le glisser s’aimante tous les 1/64 de texture.
        </p>
      </div>

      <ul className="space-y-1.5 text-[0.8rem] leading-snug" aria-live="polite">
        <Diag ok={cuts.length === 0} neutre>
          {cuts.length === 0 ? 'Aucune couture : ' : `${cuts.length} arête${cuts.length > 1 ? 's' : ''} sur 12 coupée${cuts.length > 1 ? 's' : ''} (coutures roses). `}
          {cuts.length === 0 ? 'chaque arête est au même endroit des UV pour ses deux faces.' : 'Le long d’une couture, la texture ne se suit plus forcément.'}
        </Diag>
        <Diag ok={chev.length === 0}>
          {chev.length === 0
            ? 'Aucun chevauchement : chaque pixel de la texture appartient à une seule face.'
            : `${chev.length} paire${chev.length > 1 ? 's' : ''} de faces se chevauche${chev.length > 1 ? 'nt' : ''} (${liste(chev.slice(0, 3).map(([a, b]) => `${nom(a)}/${nom(b)}`))}) : elles affichent les mêmes pixels, gênant pour peindre ou baker.`}
        </Diag>
        <Diag ok={!hors}>{hors ? 'Un îlot sort du carré 0–1 : la texture s’y répète (mode Repeat).' : 'Tout est rangé dans le carré 0–1.'}</Diag>
        {miroirs.length > 0 && <Diag ok={false}>{`Face${miroirs.length > 1 ? 's' : ''} ${liste(miroirs.map((f) => nom(f.face)))} retournée${miroirs.length > 1 ? 's' : ''} : texte et normal map y apparaissent en miroir.`}</Diag>}
        {plates.length > 0 && (
          <Diag ok={false}>{`Face${plates.length > 1 ? 's' : ''} ${liste(plates.map((f) => nom(f.face)))} écrasée${plates.length > 1 ? 's' : ''} en un trait : la texture s’y étire en rayures.`}</Diag>
        )}
        {vivantes.length > 0 && (
          <Diag ok={dMax / dMin < 1.05}>
            Densité de texels (texture 1024 px) : {dMax / dMin < 1.05 ? `${Math.round(dMin)} px par mètre partout.` : `de ${Math.round(dMin)} à ${Math.round(dMax)} px par mètre : certaines faces seront plus floues.`}
          </Diag>
        )}
      </ul>
    </div>
  )
}

function Diag({ ok, neutre, children }: { ok: boolean; neutre?: boolean; children: ReactNode }) {
  const couleur = neutre ? 'var(--v-rose)' : ok ? 'var(--v-vert)' : 'var(--v-orange)'
  return (
    <li className="flex gap-2">
      <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: couleur }} aria-hidden="true" />
      <span className={ok ? 'text-doux' : 'text-texte'}>{children}</span>
    </li>
  )
}
