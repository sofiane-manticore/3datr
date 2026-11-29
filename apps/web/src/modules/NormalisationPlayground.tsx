import { defineModule } from "../briques/module";
import { FormuleLive } from "../briques/FormuleLive";
import { Jauge } from "../briques/Jauge";
import { teinte } from "../briques/couleurs";
import { formater, length, normalize, type Vec3 } from "../briques/math";
import {
  Etiquette,
  Fleche,
  PointDeplacable,
  Scene3D,
  Trait,
  useScene,
} from "../briques/scene/Scene3D";

const n = (x: number) => formater(x, 2);
/** En dessous, on considère le vecteur comme nul : Normalize n'a plus de direction à garder. */
const NUL = 1e-3;

/** Sphère de rayon 1 en fil de fer, avec son équateur : tous les vecteurs normalisés finissent dessus. */
function SphereUnite() {
  const { jetons, convention } = useScene();
  const c = teinte(jetons, "vert");
  // Équateur dans le plan horizontal du logiciel : XY en Z-up, XZ en Y-up.
  const equateur: Vec3[] = Array.from({ length: 65 }, (_, i) => {
    const t = (i / 64) * Math.PI * 2;
    return convention === "z"
      ? [Math.cos(t), Math.sin(t), 0]
      : [Math.cos(t), 0, Math.sin(t)];
  });
  return (
    <>
      {/* Les pôles de la géométrie three.js sont sur Y : on les remet sur l'axe du haut en Z-up. */}
      <mesh
        rotation={convention === "z" ? [Math.PI / 2, 0, 0] : [0, 0, 0]}
        raycast={() => null}
      >
        <sphereGeometry args={[1, 24, 16]} />
        <meshBasicMaterial
          color={c}
          wireframe
          transparent
          opacity={jetons.theme === "sombre" ? 0.13 : 0.22}
          depthWrite={false}
        />
      </mesh>
      <Trait points={equateur} couleur="vert" opacite={0.55} epaisseur={1.25} />
    </>
  );
}

function lecture(l: number) {
  if (l < NUL)
    return "Le vecteur est nul : il n’a pas de direction et on diviserait par zéro. Blender renvoie (0, 0, 0), GLSL et HLSL des valeurs invalides (NaN).";
  if (Math.abs(l - 1) < 0.02)
    return "v est déjà de longueur 1 : le normaliser ne change rien.";
  if (l > 1)
    return `v est ${formater(l, 1)} fois plus long que 1 : on le raccourcit jusqu’à la sphère.`;
  return `v est plus court que 1 : on l’allonge jusqu’à la sphère (×${formater(1 / l, 1)}).`;
}

/** Brique « Scène vecteurs 3D » : une flèche de longueur libre et sa version normalisée sur la sphère unité. */
export default defineModule({
  id: "NormalisationPlayground",
  titre: "Normaliser un vecteur",
  description:
    "Déplace le bout de la flèche rouge : la flèche verte garde sa direction mais reste toujours de longueur 1, posée sur la sphère.",
  brique: "scene-vecteurs-3d",
  variables: {
    v: {
      type: "vec3",
      defaut: [1.2, 0.6, 1.4],
      couleur: "rouge",
      libelle: "Vecteur v",
      symbole: "v",
      min: -2,
      max: 2,
    },
    sphere: {
      type: "booleen",
      defaut: true,
      libelle: "Montrer la sphère unité",
    },
  },
  presets: [
    { nom: "Long", valeurs: { v: [1.2, 0.6, 1.4] } },
    { nom: "Court", valeurs: { v: [0.3, -0.2, 0.15] } },
    { nom: "Déjà unitaire", valeurs: { v: [0.6, 0, 0.8] } },
    { nom: "Nul", valeurs: { v: [0, 0, 0] } },
  ],
  defi: {
    texte:
      "trouve un vecteur de longueur 1,5 ou plus dont la version normalisée vaut (0,6 ; 0 ; 0,8).",
    reussi: ({ v }) => {
      const l = length(v);
      if (l < 1.5) return false;
      const u = normalize(v);
      return (
        Math.abs(u[0] - 0.6) < 0.02 &&
        Math.abs(u[1]) < 0.02 &&
        Math.abs(u[2] - 0.8) < 0.02
      );
    },
  },
  Vue: ({ v, set }) => {
    const l = length(v.v);
    const u = normalize(v.v);
    const nul = l < NUL;
    return (
      <Scene3D
        taille={2}
        surimpression={
          <div className="max-w-[15rem] rounded-md border border-bord bg-fond/85 px-2.5 py-1.5 text-[11px] leading-snug text-doux backdrop-blur">
            La boule rouge est le <span className="text-texte">bout de v</span>.
            Glisser : déplacer à l’horizontale.
            <br />
            <kbd className="font-mono text-texte">Maj</kbd> + glisser : monter
            ou descendre.
          </div>
        }
      >
        {v.sphere && <SphereUnite />}
        {!nul && (
          <>
            {/* Le rayon qui porte les deux flèches : même direction, seule la longueur change. */}
            <Trait points={[u, v.v]} pointille couleur="rouge" opacite={0.55} />
            <Fleche
              vers={v.v}
              couleur="rouge"
              etiquette="v"
              epaisseur={0.022}
              opacite={0.9}
            />
            <Fleche vers={u} couleur="vert" etiquette="v̂" epaisseur={0.03} />
          </>
        )}
        {nul && (
          <Etiquette position={[0, 0, 0.35]} couleur="orange">
            vecteur nul : aucune direction
          </Etiquette>
        )}
        <PointDeplacable
          position={v.v}
          onChange={(p) => set("v", p)}
          couleur="rouge"
          nom="v"
        />
      </Scene3D>
    );
  },
  Lecture: ({ v }) => {
    const [x, y, z] = v.v;
    const l = length(v.v);
    const nul = l < NUL;
    const u = normalize(v.v);
    const r = (s: string) => `\\col{rouge}{${s}}`;
    const o = (s: string) => `\\col{orange}{${s}}`;
    const g = (s: string) => `\\col{vert}{${s}}`;
    return (
      <div className="space-y-3 border-t border-bord pt-3 text-sm">
        <div>
          <div className="mb-1 text-xs text-doux">
            1. On mesure la longueur :
          </div>
          <div className="overflow-x-auto text-[0.9rem] leading-loose">
            <FormuleLive
              tex={`${o("\\lVert\\vec v\\rVert")} = \\sqrt{${r(n(x))}^2 + ${r(n(y))}^2 + ${r(n(z))}^2} = ${o(`\\mathbf{${n(l)}}`)}`}
            />
          </div>
        </div>
        <div>
          <div className="mb-1 text-xs text-doux">
            2. On divise chaque composante par cette longueur :
          </div>
          <div className="overflow-x-auto text-[0.9rem] leading-loose">
            {nul ? (
              <FormuleLive
                tex={`${g("\\hat v")} = \\frac{${r("\\vec v")}}{${o("0")}}\\ \\Rightarrow\\ (0,\\,0,\\,0)`}
              />
            ) : (
              <FormuleLive
                tex={`${g("\\hat v")} = \\left(\\tfrac{${r(n(x))}}{${o(n(l))}},\\ \\tfrac{${r(n(y))}}{${o(n(l))}},\\ \\tfrac{${r(n(z))}}{${o(n(l))}}\\right) = (${g(n(u[0]))},\\ ${g(n(u[1]))},\\ ${g(n(u[2]))})`}
              />
            )}
          </div>
        </div>
        <p className="text-texte">{lecture(l)}</p>
        <Jauge
          valeur={l}
          min={0}
          max={3.5}
          libelle="Longueur de v (celle de v̂ reste 1)"
          couleur="orange"
          reperes={[0, 1, 2, 3]}
        />
        {!nul && (
          <div className="space-y-1 rounded-md bg-surface-2 px-2.5 py-2 text-xs text-doux">
            <div>
              Pourquoi c’est utile : le produit scalaire de v avec le haut{" "}
              <span className="font-mono">(0, 0, 1)</span> vaut
            </div>
            <div className="flex justify-between font-mono">
              <span>sans normaliser</span>
              <span className={Math.abs(z) > 1.001 ? "v-orange" : "text-texte"}>
                {n(z)}
              </span>
            </div>
            <div className="flex justify-between font-mono">
              <span>avec v̂</span>
              <span className="text-texte">{n(u[2])}</span>
            </div>
            <div>
              {Math.abs(z) > 1.001
                ? "Sans normaliser, le résultat sort de −1…1 : un masque serait surexposé."
                : Math.abs(z - u[2]) > 0.005
                  ? "Sans normaliser, le résultat dépend aussi de la longueur de v : il ne se lit plus comme un cosinus."
                  : "Normalisé, le résultat reste entre −1 et 1 et se lit comme un cosinus."}
            </div>
          </div>
        )}
      </div>
    );
  },
});
