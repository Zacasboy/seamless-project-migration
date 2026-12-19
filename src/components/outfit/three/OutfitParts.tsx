import { useEffect, useMemo, type ReactNode } from "react";
import {
  CylinderGeometry,
  ExtrudeGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Material as ThreeMaterial,
} from "three";
import {
  FORE_ARM,
  SHIN,
  THIGH,
  TORSO,
  UPPER_ARM,
  lowerPattern,
  openingOf,
  ringAt,
  upperPattern,
  type Ring,
} from "@/lib/garment/body";
import { surfaceMaterial, type GarmentKind } from "@/lib/garment/classify";
import type { Garment, MannequinOutfit, Slot } from "@/lib/mannequin-outfit";
import {
  band,
  edgeBand,
  ringsGeometry,
  surfaceLine,
  surfacePatch,
  surfacePoint,
  surfaceStrip,
} from "./geometry";
import { fabricMaterial, metalMaterial, plainMaterial, shade, stitchMaterial } from "./materials";

/** Peças de cada ponto de articulação do manequim. Braços/pernas: [esquerdo (+x), direito (-x)]. */
export type Parts = {
  root: ReactNode[];
  torso: ReactNode[];
  head: ReactNode[];
  upperArm: [ReactNode[], ReactNode[]];
  foreArm: [ReactNode[], ReactNode[]];
  thigh: [ReactNode[], ReactNode[]];
  shin: [ReactNode[], ReactNode[]];
  /** Esconde os pés do manequim quando há calçado. */
  hideFeet: boolean;
};

export type Dress = Partial<Record<Slot, string>>;

/** Malha com geometria própria, criada uma vez por forma e libertada ao sair. */
function Geo({
  make,
  k,
  mat,
  pos = [0, 0, 0],
  rot = [0, 0, 0],
  scale = [1, 1, 1],
  cast = true,
}: {
  make: () => BufferGeometry;
  k: string;
  mat: ThreeMaterial;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
  cast?: boolean;
}) {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- k resume a forma
  const g = useMemo(make, [k]);
  useEffect(() => () => g.dispose(), [g]);
  return (
    <mesh
      geometry={g}
      material={mat}
      position={pos}
      rotation={rot}
      scale={scale}
      castShadow={cast}
      receiveShadow
    />
  );
}

const key = (...v: unknown[]) => JSON.stringify(v);
const SIDES: [1, -1] = [1, -1];

function RingsMesh({
  rings,
  mat,
  arc,
  segments = 40,
  axis = "y",
}: {
  rings: Ring[];
  mat: ThreeMaterial;
  arc?: [number, number];
  segments?: number;
  axis?: "y" | "z";
}) {
  return (
    <Geo
      k={key(rings, arc, segments, axis)}
      make={() => ringsGeometry(rings, arc ? { arc, segments, axis } : { segments, axis })}
      mat={mat}
    />
  );
}

const RIB_KINDS: GarmentKind[] = ["sweater", "sweatshirt", "hoodie", "cardigan"];

function empty(): Parts {
  return {
    root: [],
    torso: [],
    head: [],
    upperArm: [[], []],
    foreArm: [[], []],
    thigh: [[], []],
    shin: [[], []],
    hideFeet: false,
  };
}

/**
 * Monta todas as peças do conjunto sobre o manequim, por camadas e por articulação,
 * para que cada peça acompanhe o membro onde está (sem deslizar durante a rotação).
 */
export function buildParts(outfit: MannequinOutfit, dress: Dress): Parts {
  const parts = empty();
  const lower = outfit.lower;
  const torsoLayers: Ring[][] = [TORSO];
  let wristR = 0;

  // Tronco por camadas: base → meio → fora.
  const layers: Slot[] = ["base", "mid", "outer"];
  let depth = 0;
  layers.forEach((slot, i) => {
    const g = outfit[slot];
    const hex = dress[slot];
    if (!g || !hex) return;
    // A folga de camada conta só as peças que estão mesmo por baixo.
    const { rings, cuff } = upperGarment(parts, g, hex, depth as 0 | 1 | 2, {
      tucked:
        slot === "base" &&
        (g.profile.kind === "formal_shirt" ||
          (g.profile.kind === "casual_shirt" && !!outfit.mid)) &&
        !!lower &&
        lower.profile.kind !== "skirt",
      hasLayerAbove: layers.slice(i + 1).some((s) => !!outfit[s]),
    });
    torsoLayers.push(rings);
    wristR = Math.max(wristR, cuff);
    depth++;
  });

  if (lower && dress.lower) lowerGarment(parts, lower, dress.lower);
  if (outfit.feet && dress.feet) {
    footwear(
      parts,
      outfit.feet,
      dress.feet,
      !!lower && lower.profile.kind !== "shorts" && lower.profile.kind !== "skirt",
    );
    parts.hideFeet = true;
  }
  const outer = torsoLayers[torsoLayers.length - 1]!;
  const base = torsoLayers.length > 1 ? torsoLayers[1]! : TORSO;
  accessories(parts, outfit, dress, {
    outer,
    base,
    wristR,
    waistY: lower ? lowerPattern({ kind: lower.profile.kind, fit: lower.fit }).waistY : 0.16,
  });
  return parts;
}

function upperGarment(
  parts: Parts,
  g: Garment,
  hex: string,
  layer: 0 | 1 | 2,
  opts: { tucked: boolean; hasLayerAbove: boolean },
): { rings: Ring[]; cuff: number } {
  const p = g.profile;
  const mat = fabricMaterial(hex, surfaceMaterial(p));
  const rib = fabricMaterial(hex, "knit", { variant: "rib" });
  const stitch = stitchMaterial(shade(hex, -0.12));
  const isRib = RIB_KINDS.includes(p.kind);
  const pat = upperPattern({
    kind: p.kind,
    fit: g.fit,
    sleeve: p.sleeve,
    neckline: p.neckline,
    layer,
    tucked: opts.tucked,
  });
  const T = pat.torso;
  const id = `${g.slot}-${p.kind}`;
  const opening = openingOf(p.kind);
  const t = parts.torso;

  t.push(<RingsMesh key={`${id}-shell`} rings={T} mat={mat} segments={48} />);

  // Bainha.
  if (!opts.tucked) {
    if (isRib)
      t.push(
        <RingsMesh
          key={`${id}-hem`}
          rings={band(T, pat.hemY, 0.045, 0.003, interp(T, pat.hemY))}
          mat={rib}
          segments={48}
        />,
      );
    else
      t.push(
        <Geo
          key={`${id}-hemst`}
          k={key(T, "hs")}
          make={() =>
            ringsGeometry(band(T, pat.hemY + 0.018, 0.003, 0.0015, interp(T, pat.hemY)), {
              segments: 48,
            })
          }
          mat={stitch}
          cast={false}
        />,
      );
  }

  // Costuras laterais.
  for (const s of SIDES)
    t.push(
      <Geo
        key={`${id}-side${s}`}
        k={key(T, s, "side")}
        make={() =>
          surfaceStrip(T, pat.hemY + 0.01, 0.44, {
            phi: (s * Math.PI) / 2,
            width: 0.003,
            lift: 0.0015,
          })
        }
        mat={stitch}
        cast={false}
      />,
    );

  // Gola.
  const nY = pat.neckY;
  const neck = (rx: number, h: number, grow: number, m: ThreeMaterial, gap = 0, k = "n") => (
    <RingsMesh
      key={`${id}-${k}`}
      rings={[
        { y: nY - 0.012, rx, rz: rx - 0.004, gap },
        { y: nY + h, rx: rx - 0.004 + grow, rz: rx - 0.008 + grow, oz: 0.004, gap },
      ]}
      mat={m}
      segments={40}
    />
  );
  const nr = ringAt(T, nY).rx;
  switch (p.neckline) {
    case "crew":
      t.push(neck(nr + 0.002, 0.012, 0.002, isRib || p.kind === "tshirt" ? rib : mat));
      break;
    case "stand":
      t.push(neck(nr, 0.06, 0, isRib ? rib : mat));
      break;
    case "half_zip":
      t.push(neck(nr, 0.05, 0, isRib ? rib : mat, 0.05));
      t.push(
        <Geo
          key={`${id}-zip`}
          k={key(T, "hz")}
          make={() => surfaceStrip(T, 0.38, nY, { width: 0.008, lift: 0.004 })}
          mat={metalMaterial()}
          cast={false}
        />,
      );
      t.push(
        <mesh
          key={`${id}-pull`}
          position={surfacePoint(T, 0.4, 0, 0.008).toArray()}
          material={metalMaterial()}
        >
          <boxGeometry args={[0.012, 0.024, 0.004]} />
        </mesh>,
      );
      break;
    case "hood": {
      // Capuz em baixo, pousado nas costas, e cordões à frente.
      const hood: Ring[] = [0.42, 0.48, nY + 0.02, nY + 0.07].map((y, i) => ({
        y,
        rx: [0.13, 0.15, 0.13, 0.09][i]!,
        rz: [0.11, 0.12, 0.12, 0.09][i]!,
        oz: -0.025 - i * 0.008,
      }));
      t.push(
        <RingsMesh
          key={`${id}-hood`}
          rings={hood}
          mat={mat}
          arc={[Math.PI / 2 + 0.3, (3 * Math.PI) / 2 - 0.3]}
          segments={24}
        />,
      );
      t.push(neck(nr + 0.004, 0.02, 0.006, rib));
      for (const s of SIDES) {
        const a = surfacePoint(T, nY - 0.02, s * 0.25, 0.006);
        t.push(
          <mesh
            key={`${id}-cord${s}`}
            position={[a.x, a.y - 0.08, a.z + 0.004]}
            material={plainMaterial(shade(hex, 0.25), 0.7)}
          >
            <cylinderGeometry args={[0.003, 0.003, 0.16, 6]} />
          </mesh>,
        );
      }
      t.push(
        <Geo
          key={`${id}-kanga`}
          k={key(T, "kg")}
          make={() => surfacePatch(T, 0.06, 0.2, -0.65, 0.65, 0.005)}
          mat={mat}
        />,
      );
      break;
    }
    case "polo_collar":
    case "shirt_collar": {
      const big = p.region === "outer";
      const leaf = big ? 0.05 : p.neckline === "polo_collar" ? 0.035 : 0.04;
      // Pé da gola + gola dobrada (abre à frente).
      t.push(neck(nr, 0.03, 0, p.neckline === "polo_collar" ? rib : mat, 0.25, "stand"));
      const fall: Ring[] = [
        { y: nY + 0.032, rx: nr + 0.006, rz: nr + 0.002, oz: 0.004, gap: 0.45 },
        {
          y: nY + 0.03 - leaf,
          rx: nr + 0.03 + leaf * 0.6,
          rz: nr + 0.02 + leaf * 0.5,
          oz: 0.004,
          gap: big ? 1.1 : 0.9,
        },
      ];
      t.push(
        <RingsMesh
          key={`${id}-fall`}
          rings={fall}
          mat={p.neckline === "polo_collar" ? rib : mat}
          segments={40}
        />,
      );
      // Pontas da gola.
      for (const s of SIDES) {
        const a = surfacePoint(T, nY - 0.005, s * 0.3, 0.012);
        t.push(
          <Geo
            key={`${id}-tip${s}`}
            k={key("tip", big, s)}
            make={() => tipGeometry(big ? 0.06 : 0.045, big ? 0.05 : 0.04)}
            mat={mat}
            pos={[a.x, a.y, a.z]}
            rot={[-0.35, s * 0.35, s * 0.5]}
          />,
        );
      }
      break;
    }
    case "lapel":
      if (opening) {
        for (const s of SIDES) {
          t.push(
            <Geo
              key={`${id}-lapel${s}`}
              k={key(T, s, "lap")}
              make={() =>
                edgeBand(
                  T,
                  opening.buttonY,
                  nY - 0.005,
                  s,
                  (y) =>
                    0.06 +
                    0.42 * Math.max(0, (y - opening.buttonY) / (nY - opening.buttonY)) ** 0.8,
                  0.007,
                )
              }
              mat={mat}
            />,
          );
        }
        t.push(
          <RingsMesh
            key={`${id}-collar`}
            rings={[
              { y: nY - 0.02, rx: nr + 0.01, rz: nr + 0.004 },
              { y: nY + 0.035, rx: nr + 0.004, rz: nr - 0.002, oz: -0.004 },
            ]}
            mat={mat}
            arc={[0.9, 2 * Math.PI - 0.9]}
          />,
        );
      }
      break;
    case "v":
      if (!opening) {
        for (const s of SIDES)
          t.push(
            <Geo
              key={`${id}-vrib${s}`}
              k={key(T, s, "v")}
              make={() => edgeBand(T, 0.36, nY, s, () => 0.09, 0.004)}
              mat={isRib ? rib : mat}
            />,
          );
      } else {
        for (const s of SIDES)
          t.push(
            <Geo
              key={`${id}-vrib${s}`}
              k={key(T, s, "v")}
              make={() => edgeBand(T, pat.hemY, nY, s, () => 0.08, 0.004)}
              mat={isRib ? rib : mat}
            />,
          );
      }
      break;
  }

  // Fecho: carcela com botões, fecho de correr ou botões na frente aberta.
  const button = plainMaterial(shade(hex, p.kind === "formal_shirt" ? 0.55 : -0.35), 0.35, 0.4);
  if (p.closure === "buttons" && !opening) {
    const top = nY - 0.02;
    const bottom = p.kind === "polo" ? 0.36 : pat.hemY + 0.03;
    t.push(
      <Geo
        key={`${id}-placket`}
        k={key(T, "pl", bottom)}
        make={() => surfaceStrip(T, bottom, top, { width: 0.032, lift: 0.0025 })}
        mat={p.kind === "polo" ? rib : mat}
      />,
    );
    for (const s of SIDES)
      t.push(
        <Geo
          key={`${id}-plst${s}`}
          k={key(T, s, "pls", bottom)}
          make={() =>
            surfaceLine(
              T,
              [
                [bottom, s * 0.09],
                [top, s * 0.09],
              ],
              0.002,
              0.004,
            )
          }
          mat={stitch}
          cast={false}
        />,
      );
    const n = p.kind === "polo" ? 2 : Math.max(3, Math.round((top - bottom) / 0.09));
    for (let i = 0; i < n; i++) {
      const y =
        top - 0.025 - (i * (top - bottom - 0.04)) / Math.max(1, n - (p.kind === "polo" ? 0 : 1));
      const q = surfacePoint(T, y, 0, 0.006);
      t.push(
        <mesh
          key={`${id}-btn${i}`}
          position={q.toArray()}
          rotation={[Math.PI / 2, 0, 0]}
          material={button}
        >
          <cylinderGeometry args={[0.0065, 0.0065, 0.003, 12]} />
        </mesh>,
      );
    }
  } else if (p.closure === "buttons" && opening) {
    const ys =
      p.kind === "cardigan"
        ? [0.3, 0.22, 0.14, 0.06]
        : p.kind === "coat"
          ? [0.28, 0.12, -0.04]
          : p.kind === "waistcoat"
            ? [0.26, 0.19, 0.12, 0.05]
            : [opening.buttonY, opening.buttonY - 0.1];
    ys.forEach((y, i) => {
      const gap = interp(T, y);
      const q = surfacePoint(T, y, -(gap / 2) - 0.07, 0.006);
      t.push(
        <mesh
          key={`${id}-btn${i}`}
          position={q.toArray()}
          rotation={[Math.PI / 2, 0, 0]}
          material={button}
        >
          <cylinderGeometry args={[0.009, 0.009, 0.004, 14]} />
        </mesh>,
      );
    });
  } else if (p.closure === "zip") {
    t.push(
      <Geo
        key={`${id}-zip`}
        k={key(T, "z")}
        make={() => surfaceStrip(T, pat.hemY + 0.01, nY - 0.01, { width: 0.009, lift: 0.004 })}
        mat={metalMaterial("#a8a39a")}
        cast={false}
      />,
    );
    t.push(
      <mesh
        key={`${id}-pull`}
        position={surfacePoint(T, nY - 0.04, 0, 0.009).toArray()}
        material={metalMaterial()}
      >
        <boxGeometry args={[0.012, 0.026, 0.004]} />
      </mesh>,
    );
  }

  // Bolsos.
  if (p.kind === "blazer" || p.kind === "formal_jacket" || p.kind === "coat") {
    const py = p.kind === "coat" ? -0.12 : 0.0;
    for (const s of SIDES)
      t.push(
        <Geo
          key={`${id}-flap${s}`}
          k={key(T, s, "flap", py)}
          make={() =>
            surfacePatch(T, py, py + 0.04, s > 0 ? 0.55 : -1.25, s > 0 ? 1.25 : -0.55, 0.005)
          }
          mat={mat}
        />,
      );
    t.push(
      <Geo
        key={`${id}-welt`}
        k={key(T, "welt")}
        make={() => surfacePatch(T, 0.32, 0.335, 0.62, 0.95, 0.005)}
        mat={mat}
      />,
    );
  } else if (p.kind === "leather_jacket" || p.kind === "jacket") {
    for (const s of SIDES)
      t.push(
        <Geo
          key={`${id}-pk${s}`}
          k={key(T, s, "pk")}
          make={() =>
            surfaceLine(
              T,
              [
                [0.06, s * 0.6],
                [0.16, s * 0.85],
              ],
              0.005,
              0.005,
            )
          }
          mat={p.kind === "leather_jacket" ? metalMaterial() : stitch}
          cast={false}
        />,
      );
    // Cós do blusão.
    t.push(
      <RingsMesh
        key={`${id}-band`}
        rings={band(T, pat.hemY, 0.045, 0.003, interp(T, pat.hemY))}
        mat={mat}
        segments={48}
      />,
    );
  } else if (p.kind === "casual_shirt" && !opts.hasLayerAbove) {
    t.push(
      <Geo
        key={`${id}-chest`}
        k={key(T, "cp")}
        make={() => surfacePatch(T, 0.26, 0.34, 0.45, 0.85, 0.003)}
        mat={mat}
      />,
    );
  }

  // Mangas (seguem o braço).
  SIDES.forEach((s, i) => {
    if (pat.sleeveUpper) {
      parts.upperArm[i]!.push(
        <RingsMesh key={`${id}-su`} rings={pat.sleeveUpper} mat={mat} segments={28} />,
      );
      // Ombro: costura e remate entre o tronco e a manga.
      parts.upperArm[i]!.push(
        <Geo
          key={`${id}-cap`}
          k={key(pat.sleeveUpper[1], "cap")}
          make={() => new SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2)}
          mat={mat}
          scale={[pat.sleeveUpper[1]!.rx, 0.03, pat.sleeveUpper[1]!.rz]}
          pos={[0, -0.012, 0]}
        />,
      );
      const end = pat.sleeveUpper[pat.sleeveUpper.length - 1]!;
      if (!pat.sleeveLower) {
        parts.upperArm[i]!.push(
          <RingsMesh
            key={`${id}-shem`}
            rings={[
              { ...end, y: end.y + 0.015, rx: end.rx + 0.001, rz: end.rz + 0.001 },
              { ...end, y: end.y + 0.012, rx: end.rx + 0.0015, rz: end.rz + 0.0015 },
            ]}
            mat={stitch}
            segments={24}
          />,
        );
      } else {
        // Cotovelo: esfera do tecido para não abrir ao dobrar.
        const el = ringAt(pat.sleeveUpper, -0.29);
        parts.upperArm[i]!.push(
          <Geo
            key={`${id}-elbow`}
            k={key(el, "el")}
            make={() => new SphereGeometry(1, 16, 12)}
            mat={mat}
            pos={[0, -0.29, 0]}
            scale={[el.rx, el.rx, el.rz]}
          />,
        );
        parts.foreArm[i]!.push(
          <RingsMesh key={`${id}-sl`} rings={pat.sleeveLower} mat={mat} segments={28} />,
        );
        const w = pat.sleeveLower[pat.sleeveLower.length - 1]!;
        const cuffMat = isRib ? rib : mat;
        parts.foreArm[i]!.push(
          <RingsMesh
            key={`${id}-cuff`}
            rings={[
              { y: w.y, rx: w.rx + 0.003, rz: w.rz + 0.003 },
              { y: w.y + (isRib ? 0.05 : 0.055), rx: w.rx + 0.004, rz: w.rz + 0.004 },
            ]}
            mat={cuffMat}
            segments={24}
          />,
        );
        if (p.kind === "formal_shirt" || p.kind === "casual_shirt") {
          parts.foreArm[i]!.push(
            <mesh
              key={`${id}-cbtn`}
              position={[s * (w.rx + 0.004), w.y + 0.025, 0]}
              rotation={[0, 0, Math.PI / 2]}
              material={button}
            >
              <cylinderGeometry args={[0.005, 0.005, 0.003, 10]} />
            </mesh>,
          );
        }
      }
    }
  });
  const w = pat.sleeveLower?.[pat.sleeveLower.length - 1];
  return { rings: T, cuff: w ? w.rx + 0.004 : 0 };
}

function tipGeometry(len: number, width: number): BufferGeometry {
  const s = new Shape();
  s.moveTo(-width / 2, 0);
  s.lineTo(width / 2, 0);
  s.lineTo(width * 0.1, -len);
  s.closePath();
  return new ExtrudeGeometry(s, { depth: 0.003, bevelEnabled: false });
}

function interp(rings: Ring[], y: number) {
  const sorted = [...rings].sort((a, b) => a.y - b.y);
  let best = sorted[0]!;
  for (const r of sorted) if (r.y <= y) best = r;
  return best.gap ?? 0;
}

function lowerGarment(parts: Parts, g: Garment, hex: string) {
  const p = g.profile;
  const mat = fabricMaterial(hex, surfaceMaterial(p));
  const isDenim = p.kind === "jeans" || p.materials.includes("denim");
  const stitch = stitchMaterial(isDenim ? "#c7883c" : shade(hex, -0.15));
  const pat = lowerPattern({ kind: p.kind, fit: g.fit });
  const id = `lower-${p.kind}`;
  const r = parts.root;
  const metal = metalMaterial(isDenim ? "#b08d57" : "#9e9a92");

  if (pat.skirt) {
    r.push(<RingsMesh key={`${id}-skirt`} rings={pat.skirt} mat={mat} segments={48} />);
    r.push(
      <RingsMesh
        key={`${id}-wb`}
        rings={band(pat.skirt, pat.waistY - 0.035, 0.035, 0.003)}
        mat={mat}
        segments={48}
      />,
    );
    return;
  }
  const S = pat.seat;
  r.push(<RingsMesh key={`${id}-seat`} rings={S} mat={mat} segments={48} />);
  const elastic = p.kind === "joggers" || p.kind === "sweatpants";
  // Cós.
  r.push(
    <RingsMesh
      key={`${id}-wb`}
      rings={band(S, pat.waistY - 0.038, 0.038, 0.003)}
      mat={elastic ? fabricMaterial(hex, "knit", { variant: "rib" }) : mat}
      segments={48}
    />,
  );
  if (!elastic) {
    // Passadores.
    for (const phi of [0.45, -0.45, 1.45, -1.45, 2.6, -2.6, Math.PI]) {
      const q = surfacePoint(S, pat.waistY - 0.019, phi, 0.006);
      r.push(
        <mesh
          key={`${id}-loop${phi}`}
          position={q.toArray()}
          rotation={[0, phi, 0]}
          material={mat}
          castShadow
        >
          <boxGeometry args={[0.009, 0.042, 0.004]} />
        </mesh>,
      );
    }
    // Braguilha (pesponto em J) e botão do cós.
    r.push(
      <Geo
        key={`${id}-fly`}
        k={key(S, "fly")}
        make={() =>
          surfaceLine(
            S,
            [
              [pat.waistY - 0.04, 0.12],
              [0.02, 0.12],
              [-0.02, 0.03],
            ],
            0.003,
            0.004,
          )
        }
        mat={stitch}
        cast={false}
      />,
    );
    r.push(
      <mesh
        key={`${id}-btn`}
        position={surfacePoint(S, pat.waistY - 0.019, 0, 0.008).toArray()}
        rotation={[Math.PI / 2, 0, 0]}
        material={metal}
      >
        <cylinderGeometry args={[0.008, 0.008, 0.004, 14]} />
      </mesh>,
    );
    // Bolsos da frente.
    for (const s of SIDES) {
      const pts: [number, number][] = isDenim
        ? [
            [pat.waistY - 0.038, s * 0.5],
            [0.07, s * 0.62],
            [0.06, s * 0.95],
          ]
        : [
            [pat.waistY - 0.038, s * 0.62],
            [0.03, s * 1.05],
          ];
      r.push(
        <Geo
          key={`${id}-fp${s}`}
          k={key(S, s, "fp", isDenim)}
          make={() => surfaceLine(S, pts, 0.004, 0.004)}
          mat={isDenim ? stitch : stitchMaterial(shade(hex, -0.3))}
          cast={false}
        />,
      );
      if (isDenim)
        r.push(
          <mesh
            key={`${id}-rivet${s}`}
            position={surfacePoint(S, 0.07, s * 0.62, 0.006).toArray()}
            material={metal}
          >
            <sphereGeometry args={[0.004, 8, 8]} />
          </mesh>,
        );
    }
    // Bolsos de trás (e pala nas gangas).
    for (const s of SIDES) {
      const c = Math.PI + s * 0.5;
      if (isDenim) {
        r.push(
          <Geo
            key={`${id}-bp${s}`}
            k={key(S, s, "bp")}
            make={() =>
              surfaceLine(
                S,
                [
                  [0.11, c - 0.3],
                  [0.0, c - 0.26],
                  [-0.03, c],
                  [0.0, c + 0.26],
                  [0.11, c + 0.3],
                  [0.11, c - 0.3],
                ],
                0.003,
                0.005,
              )
            }
            mat={stitch}
            cast={false}
          />,
        );
      } else {
        r.push(
          <Geo
            key={`${id}-bp${s}`}
            k={key(S, s, "bpw")}
            make={() =>
              surfaceLine(
                S,
                [
                  [0.085, c - 0.22],
                  [0.085, c + 0.22],
                ],
                0.004,
                0.004,
              )
            }
            mat={stitchMaterial(shade(hex, -0.3))}
            cast={false}
          />,
        );
      }
    }
    if (isDenim)
      r.push(
        <Geo
          key={`${id}-yoke`}
          k={key(S, "yoke")}
          make={() =>
            surfaceLine(
              S,
              [
                [0.12, Math.PI - 1.2],
                [0.095, Math.PI],
                [0.12, Math.PI + 1.2],
              ],
              0.003,
              0.004,
            )
          }
          mat={stitch}
          cast={false}
        />,
      );
  } else {
    // Cordão do cós elástico.
    for (const s of SIDES) {
      const q = surfacePoint(S, pat.waistY - 0.03, s * 0.08, 0.007);
      r.push(
        <mesh
          key={`${id}-cord${s}`}
          position={[q.x, q.y - 0.05, q.z]}
          material={plainMaterial(shade(hex, 0.3), 0.7)}
        >
          <cylinderGeometry args={[0.0028, 0.0028, 0.1, 6]} />
        </mesh>,
      );
    }
  }

  // Pernas: coxa no grupo da anca, perna no grupo do joelho (acompanham o passo).
  SIDES.forEach((s, i) => {
    if (pat.thigh) {
      parts.thigh[i]!.push(
        <RingsMesh key={`${id}-th`} rings={pat.thigh} mat={mat} segments={36} />,
      );
      // Costura exterior.
      parts.thigh[i]!.push(
        <Geo
          key={`${id}-os`}
          k={key(pat.thigh, s, "os")}
          make={() =>
            surfaceStrip(pat.thigh!, pat.thigh![pat.thigh!.length - 1]!.y, 0.0, {
              phi: (s * Math.PI) / 2,
              width: 0.003,
              lift: 0.0015,
            })
          }
          mat={stitch}
          cast={false}
        />,
      );
      if (p.kind === "cargo") {
        parts.thigh[i]!.push(
          <Geo
            key={`${id}-cargo`}
            k={key(pat.thigh, s, "cg")}
            make={() =>
              surfacePatch(
                pat.thigh!,
                -0.3,
                -0.13,
                s * (Math.PI / 2) - 0.5,
                s * (Math.PI / 2) + 0.5,
                0.007,
              )
            }
            mat={mat}
          />,
        );
        parts.thigh[i]!.push(
          <Geo
            key={`${id}-cflap`}
            k={key(pat.thigh, s, "cf")}
            make={() =>
              surfacePatch(
                pat.thigh!,
                -0.15,
                -0.12,
                s * (Math.PI / 2) - 0.52,
                s * (Math.PI / 2) + 0.52,
                0.011,
              )
            }
            mat={mat}
          />,
        );
      }
      const crease = p.kind === "formal_trousers" || p.kind === "tailored_trousers";
      if (crease)
        parts.thigh[i]!.push(
          <Geo
            key={`${id}-cr`}
            k={key(pat.thigh, "cr")}
            make={() => surfaceStrip(pat.thigh!, -0.44, -0.02, { width: 0.0025, lift: 0.0015 })}
            mat={stitchMaterial(shade(hex, 0.05))}
            cast={false}
          />,
        );
      if (pat.shin) {
        const kn = ringAt(pat.thigh, -0.44);
        parts.thigh[i]!.push(
          <Geo
            key={`${id}-knee`}
            k={key(kn, "kn")}
            make={() => new SphereGeometry(1, 16, 12)}
            mat={mat}
            pos={[0, -0.44, 0]}
            scale={[kn.rx, kn.rx * 0.9, kn.rz]}
          />,
        );
        parts.shin[i]!.push(
          <RingsMesh key={`${id}-sh`} rings={pat.shin} mat={mat} segments={36} />,
        );
        parts.shin[i]!.push(
          <Geo
            key={`${id}-os2`}
            k={key(pat.shin, s, "os2")}
            make={() =>
              surfaceStrip(pat.shin!, pat.hemY, 0.0, {
                phi: (s * Math.PI) / 2,
                width: 0.003,
                lift: 0.0015,
              })
            }
            mat={stitch}
            cast={false}
          />,
        );
        if (crease)
          parts.shin[i]!.push(
            <Geo
              key={`${id}-cr2`}
              k={key(pat.shin, "cr2")}
              make={() =>
                surfaceStrip(pat.shin!, pat.hemY + 0.01, 0.0, { width: 0.0025, lift: 0.0015 })
              }
              mat={stitchMaterial(shade(hex, 0.05))}
              cast={false}
            />,
          );
        const hem = pat.shin[pat.shin.length - 1]!;
        if (p.kind === "joggers") {
          parts.shin[i]!.push(
            <RingsMesh
              key={`${id}-cuff`}
              rings={[
                { y: hem.y, rx: hem.rx * 0.82, rz: hem.rz * 0.82 },
                { y: hem.y + 0.06, rx: hem.rx * 0.9, rz: hem.rz * 0.9 },
                { y: hem.y + 0.065, rx: hem.rx + 0.001, rz: hem.rz + 0.001 },
              ]}
              mat={fabricMaterial(hex, "knit", { variant: "rib" })}
              segments={28}
            />,
          );
        } else {
          parts.shin[i]!.push(
            <RingsMesh
              key={`${id}-hem`}
              rings={[
                { y: hem.y + 0.025, rx: hem.rx + 0.0012, rz: hem.rz + 0.0012 },
                { y: hem.y + 0.028, rx: hem.rx + 0.0012, rz: hem.rz + 0.0012 },
              ]}
              mat={stitch}
              segments={28}
            />,
          );
        }
      } else {
        const end = pat.thigh[pat.thigh.length - 1]!;
        parts.thigh[i]!.push(
          <RingsMesh
            key={`${id}-hem`}
            rings={[
              { y: end.y + 0.025, rx: end.rx + 0.0012, rz: end.rz + 0.0012 },
              { y: end.y + 0.028, rx: end.rx + 0.0012, rz: end.rz + 0.0012 },
            ]}
            mat={stitch}
            segments={28}
          />,
        );
      }
    }
  });
}

/** Calçado no grupo do joelho; o tornozelo está em y = -0.42 e o chão em -0.46. */
const GROUND = -0.46;
function footwear(parts: Parts, g: Garment, hex: string, trousers: boolean) {
  const k = g.profile.kind;
  const sneaker = k === "sneakers";
  const boot = k === "boots";
  const loafer = k === "loafers";
  const laced = k === "oxford" || k === "derby" || k === "casual_shoes" || sneaker;
  const soleH = sneaker ? 0.028 : boot ? 0.02 : 0.011;
  const soleTop = GROUND + soleH;
  const toeR = sneaker ? 0.044 : k === "oxford" ? 0.03 : 0.036;
  const heightK = loafer ? 0.82 : sneaker ? 1.08 : 1;
  // Perfil do calcanhar à biqueira: (z, meia-largura, meia-altura).
  const prof: [number, number, number][] = [
    [-0.068, 0.026, 0.026],
    [-0.055, 0.037, 0.04],
    [-0.02, 0.042, 0.048],
    [0.03, 0.045, 0.046],
    [0.09, 0.049, 0.036],
    [0.14, 0.047, 0.028],
    [0.18, Math.max(toeR, 0.04), 0.022],
    [0.205, toeR * 0.8, 0.017],
    [0.222, toeR * 0.35, 0.01],
  ];
  const rings: Ring[] = prof.map(([z, w, h]) => ({
    y: z,
    rx: w,
    rz: h * heightK,
    oz: soleTop + h * heightK * 0.72,
  }));
  const id = `feet-${k}`;
  const surf = surfaceMaterial(g.profile);
  const mat = fabricMaterial(hex, surf);
  const soleColor = sneaker ? (isLight(hex) ? "#d9d6d0" : "#f1efea") : shade(hex, -0.55);
  const sole = plainMaterial(soleColor, sneaker ? 0.8 : 0.6);
  const stitch = stitchMaterial(sneaker ? shade(hex, -0.15) : shade(hex, 0.2));

  SIDES.forEach((_, i) => {
    const sh = parts.shin[i]!;
    sh.push(<RingsMesh key={`${id}-up`} rings={rings} mat={mat} axis="z" segments={32} />);
    // Sola (contorno do pé extrudido) e salto.
    sh.push(
      <Geo
        key={`${id}-sole`}
        k={key(prof, soleH)}
        make={() => soleGeometry(prof, soleH)}
        mat={sole}
        pos={[0, soleTop, 0]}
        rot={[Math.PI / 2, 0, 0]}
      />,
    );
    if (!sneaker)
      sh.push(
        <mesh key={`${id}-heel`} position={[0, GROUND + 0.014, -0.045]} material={sole} castShadow>
          <boxGeometry args={[0.064, 0.028, 0.05]} />
        </mesh>,
      );
    // Pesponto da vira.
    sh.push(
      <RingsMesh
        key={`${id}-welt`}
        rings={rings
          .slice(1, -1)
          .map((r) => ({ ...r, y: r.y, rx: r.rx + 0.0015, rz: 0.0025, oz: soleTop + 0.002 }))}
        mat={stitch}
        axis="z"
        segments={32}
      />,
    );
    const topAt = (z: number) => {
      const r = rings.reduce(
        (best, q) => (Math.abs(q.y - z) < Math.abs(best.y - z) ? q : best),
        rings[0]!,
      );
      return (r.oz ?? 0) + r.rz;
    };
    if (laced) {
      // Atacadores cruzados no peito do pé.
      const n = sneaker ? 6 : 5;
      for (let j = 0; j < n; j++) {
        const z = 0.015 + j * (sneaker ? 0.017 : 0.015);
        sh.push(
          <mesh
            key={`${id}-lace${j}`}
            position={[0, topAt(z) + 0.002, z]}
            rotation={[0, 0, Math.PI / 2]}
            material={plainMaterial(sneaker ? "#f4f2ee" : shade(hex, -0.4), 0.7)}
          >
            <cylinderGeometry args={[0.0022, 0.0022, sneaker ? 0.046 : 0.04, 6]} />
          </mesh>,
        );
      }
      // Pala dos ilhós.
      for (const s of SIDES)
        sh.push(
          <mesh
            key={`${id}-eye${s}`}
            position={[s * 0.021, topAt(0.05) - 0.004, 0.05]}
            rotation={[0.25, 0, s * 0.45]}
            material={mat}
          >
            <boxGeometry args={[0.012, 0.004, 0.1]} />
          </mesh>,
        );
      if (sneaker)
        sh.push(
          <mesh key={`${id}-tab`} position={[0, topAt(-0.06) + 0.008, -0.066]} material={mat}>
            <boxGeometry args={[0.026, 0.03, 0.008]} />
          </mesh>,
        );
    }
    if (loafer) {
      // Presilha («penny») e costura do avental.
      sh.push(
        <mesh
          key={`${id}-strap`}
          position={[0, topAt(0.06) + 0.002, 0.06]}
          rotation={[-0.25, 0, 0]}
          material={mat}
          castShadow
        >
          <boxGeometry args={[0.078, 0.006, 0.022]} />
        </mesh>,
      );
      sh.push(
        <mesh
          key={`${id}-slot`}
          position={[0, topAt(0.06) + 0.0055, 0.06]}
          rotation={[-0.25, 0, 0]}
          material={plainMaterial(shade(hex, -0.5), 0.6)}
        >
          <boxGeometry args={[0.03, 0.002, 0.006]} />
        </mesh>,
      );
      sh.push(
        <RingsMesh
          key={`${id}-apron`}
          rings={rings
            .slice(4, 8)
            .map((r) => ({ ...r, rx: r.rx * 0.72, rz: 0.002, oz: (r.oz ?? 0) + r.rz * 0.86 }))}
          mat={stitch}
          axis="z"
          segments={24}
        />,
      );
    }
    if (boot) {
      const shaft: Ring[] = [-0.43, -0.37, -0.3, -0.26].map((y) => {
        const b = ringAt(SHIN, y);
        return { y, rx: b.rx + 0.012, rz: b.rz + 0.016, oz: -0.004 };
      });
      sh.push(<RingsMesh key={`${id}-shaft`} rings={shaft} mat={mat} segments={28} />);
    }
    if (!trousers && !boot) {
      // Sem calças por cima: abertura do sapato com o tornozelo à vista.
      sh.push(
        <RingsMesh
          key={`${id}-collar`}
          rings={[
            { y: -0.4, rx: 0.036, rz: 0.04, oz: -0.012 },
            { y: -0.395, rx: 0.034, rz: 0.038, oz: -0.012 },
          ]}
          mat={plainMaterial(shade(hex, -0.45), 0.7)}
          segments={20}
        />,
      );
    }
  });
}

function isLight(hex: string) {
  const n = parseInt(hex.replace("#", ""), 16);
  return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 > 200;
}

function soleGeometry(prof: [number, number, number][], h: number): BufferGeometry {
  const s = new Shape();
  const pts = prof.map(([z, w]) => [w + 0.004, z] as const);
  s.moveTo(0, pts[0]![1] - 0.004);
  for (const [x, z] of pts) s.lineTo(x, z);
  s.lineTo(0, pts[pts.length - 1]![1] + 0.004);
  for (const [x, z] of [...pts].reverse()) s.lineTo(-x, z);
  s.closePath();
  return new ExtrudeGeometry(s, {
    depth: h,
    bevelEnabled: true,
    bevelSize: 0.002,
    bevelThickness: 0.002,
    bevelSegments: 2,
  });
}

function accessories(
  parts: Parts,
  outfit: MannequinOutfit,
  dress: Dress,
  ctx: { outer: Ring[]; base: Ring[]; wristR: number; waistY: number },
) {
  const belt = outfit.belt;
  if (belt && dress.belt) {
    const mat = fabricMaterial(dress.belt, surfaceMaterial(belt.profile));
    const lower = outfit.lower
      ? lowerPattern({ kind: outfit.lower.profile.kind, fit: outfit.lower.fit }).seat
      : TORSO;
    const y = ctx.waistY - 0.036;
    parts.root.push(
      <RingsMesh key="belt" rings={band(lower, y, 0.032, 0.006)} mat={mat} segments={48} />,
    );
    const q = surfacePoint(lower, y + 0.016, 0, 0.011);
    parts.root.push(
      <mesh key="buckle" position={q.toArray()} material={metalMaterial("#b8a27a")} castShadow>
        <boxGeometry args={[0.046, 0.04, 0.005]} />
      </mesh>,
    );
    parts.root.push(
      <mesh key="buckle-in" position={[q.x, q.y, q.z + 0.0012]} material={mat}>
        <boxGeometry args={[0.034, 0.028, 0.005]} />
      </mesh>,
    );
  }
  const tie = outfit.tie;
  if (tie && dress.tie) {
    const mat = fabricMaterial(dress.tie, surfaceMaterial(tie.profile));
    const B = ctx.base;
    parts.torso.push(
      <Geo
        key="tie"
        k={key(B, "tie")}
        make={() =>
          surfaceStrip(B, 0.12, 0.525, {
            width: (y) => (y > 0.5 ? 0.034 : 0.04 + (0.5 - y) * 0.11),
            lift: 0.007,
            steps: 20,
          })
        }
        mat={mat}
      />,
    );
    const kq = surfacePoint(B, 0.53, 0, 0.01);
    parts.torso.push(
      <mesh key="tie-knot" position={kq.toArray()} material={mat} castShadow>
        <boxGeometry args={[0.034, 0.03, 0.016]} />
      </mesh>,
    );
  }
  const scarf = outfit.scarf;
  if (scarf && dress.scarf) {
    const mat = fabricMaterial(dress.scarf, surfaceMaterial(scarf.profile));
    const O = ctx.outer;
    const nr = ringAt(O, 0.53);
    parts.torso.push(
      <Geo
        key="scarf-wrap"
        k={key(nr, "sw")}
        make={() => new TorusGeometry(1, 0.32, 14, 32)}
        mat={mat}
        pos={[0, 0.535, 0.005]}
        rot={[Math.PI / 2, 0, 0]}
        scale={[nr.rx + 0.02, nr.rz + 0.02, 0.12]}
      />,
    );
    for (const s of SIDES) {
      parts.torso.push(
        <Geo
          key={`scarf-tail${s}`}
          k={key(O, s, "st")}
          make={() => surfaceStrip(O, 0.17, 0.51, { phi: s * 0.22, width: 0.075, lift: 0.014 })}
          mat={mat}
        />,
      );
      const f = surfacePoint(O, 0.155, s * 0.22, 0.014);
      parts.torso.push(
        <mesh
          key={`scarf-fringe${s}`}
          position={f.toArray()}
          material={fabricMaterial(shade(dress.scarf, 0.06), "wool")}
        >
          <boxGeometry args={[0.075, 0.03, 0.003]} />
        </mesh>,
      );
    }
  }
  const watch = outfit.watch;
  if (watch && dress.watch) {
    const strap = fabricMaterial(dress.watch, surfaceMaterial(watch.profile));
    // Com manga comprida, o relógio fica sobre o punho para continuar visível.
    const body = ringAt(FORE_ARM, -0.2);
    const r = Math.max(body.rx + 0.005, ctx.wristR + 0.003);
    const rz = Math.max(body.rz + 0.005, ctx.wristR + 0.003);
    const w = { rx: r };
    parts.foreArm[0].push(
      <RingsMesh
        key="watch-strap"
        rings={[
          { y: -0.21, rx: r, rz },
          { y: -0.19, rx: r, rz },
        ]}
        mat={strap}
        segments={24}
      />,
    );
    parts.foreArm[0].push(
      <mesh
        key="watch-case"
        position={[w.rx + 0.007, -0.2, 0]}
        rotation={[0, 0, Math.PI / 2]}
        material={metalMaterial()}
        castShadow
      >
        <cylinderGeometry args={[0.018, 0.018, 0.008, 24]} />
      </mesh>,
    );
    parts.foreArm[0].push(
      <mesh
        key="watch-dial"
        position={[w.rx + 0.0115, -0.2, 0]}
        rotation={[0, 0, Math.PI / 2]}
        material={plainMaterial("#f3f1ec", 0.3, 0.8)}
      >
        <cylinderGeometry args={[0.015, 0.015, 0.001, 24]} />
      </mesh>,
    );
  }
  const hat = outfit.hat;
  if (hat && dress.hat) {
    const mat = fabricMaterial(dress.hat, surfaceMaterial(hat.profile));
    if (/bon[eé]|cap\b|baseball/i.test(hat.title)) {
      parts.head.push(
        <Geo
          key="cap"
          k="cap"
          make={() => new SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)}
          mat={mat}
          pos={[0, 0.16, -0.004]}
          scale={[0.092, 0.075, 0.104]}
        />,
      );
      parts.head.push(
        <mesh
          key="visor"
          position={[0, 0.162, 0.13]}
          rotation={[0.12, 0, 0]}
          material={mat}
          castShadow
        >
          <boxGeometry args={[0.15, 0.006, 0.075]} />
        </mesh>,
      );
    } else {
      parts.head.push(
        <mesh key="crown" position={[0, 0.215, 0]} material={mat} castShadow>
          <cylinderGeometry args={[0.082, 0.092, 0.1, 28]} />
        </mesh>,
      );
      parts.head.push(
        <mesh key="brim" position={[0, 0.168, 0]} material={mat} castShadow>
          <cylinderGeometry args={[0.16, 0.16, 0.006, 32]} />
        </mesh>,
      );
      parts.head.push(
        <mesh
          key="hatband"
          position={[0, 0.18, 0]}
          material={plainMaterial(shade(dress.hat, -0.5), 0.6)}
        >
          <cylinderGeometry args={[0.0925, 0.0925, 0.018, 28]} />
        </mesh>,
      );
    }
  }
  const glasses = outfit.sunglasses;
  if (glasses && dress.sunglasses) {
    const frame = plainMaterial(dress.sunglasses, 0.25, 0.8);
    const lens = plainMaterial("#1d1c1a", 0.1, 1);
    for (const s of SIDES) {
      parts.head.push(
        <mesh
          key={`lens${s}`}
          position={[s * 0.034, 0.125, 0.093]}
          rotation={[Math.PI / 2, 0, 0]}
          material={lens}
        >
          <cylinderGeometry args={[0.022, 0.022, 0.004, 20]} />
        </mesh>,
      );
      parts.head.push(
        <mesh key={`rim${s}`} position={[s * 0.034, 0.125, 0.093]} material={frame}>
          <torusGeometry args={[0.022, 0.0025, 6, 20]} />
        </mesh>,
      );
      parts.head.push(
        <mesh
          key={`temple${s}`}
          position={[s * 0.08, 0.13, 0.04]}
          rotation={[0, s * 0.12, 0]}
          material={frame}
        >
          <boxGeometry args={[0.004, 0.005, 0.1]} />
        </mesh>,
      );
    }
    parts.head.push(
      <mesh key="bridge" position={[0, 0.13, 0.095]} material={frame}>
        <boxGeometry args={[0.022, 0.004, 0.004]} />
      </mesh>,
    );
  }
  const bag = outfit.bag;
  if (bag && dress.bag) {
    const mat = fabricMaterial(dress.bag, surfaceMaterial(bag.profile));
    parts.foreArm[1].push(
      <group key="bag" position={[0, -0.33, 0.02]}>
        <Geo
          k="bagbody"
          make={() => roundedBox(0.07, 0.17, 0.24, 0.015)}
          mat={mat}
          pos={[0, -0.1, 0]}
        />
        <Geo
          k="baghandle"
          make={() => new TorusGeometry(0.06, 0.006, 8, 24, Math.PI)}
          mat={mat}
          pos={[0, -0.02, 0]}
          rot={[0, Math.PI / 2, 0]}
        />
        <mesh position={[0.037, -0.05, 0]} material={metalMaterial("#b8a27a")}>
          <boxGeometry args={[0.003, 0.02, 0.04]} />
        </mesh>
      </group>,
    );
  }
}

function roundedBox(w: number, h: number, d: number, r: number): BufferGeometry {
  const s = new Shape();
  const x = -d / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + d - r, y);
  s.quadraticCurveTo(x + d, y, x + d, y + r);
  s.lineTo(x + d, y + h - r);
  s.quadraticCurveTo(x + d, y + h, x + d - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  const g = new ExtrudeGeometry(s, {
    depth: w,
    bevelEnabled: true,
    bevelSize: 0.004,
    bevelThickness: 0.004,
    bevelSegments: 2,
  });
  g.translate(0, 0, -w / 2);
  g.rotateY(Math.PI / 2);
  return g;
}

/** Manequim de montra: corpo liso, sem rosto, com as mesmas cotas que os moldes das peças. */
export function bodyParts(hideFeet: boolean) {
  const skin = plainMaterial("#e6e0d6", 0.42, 0.25);
  return {
    torso: [
      <RingsMesh key="b-torso" rings={TORSO} mat={skin} segments={48} />,
      <RingsMesh
        key="b-neck"
        rings={[
          { y: 0.53, rx: 0.056, rz: 0.054 },
          { y: 0.6, rx: 0.047, rz: 0.048, oz: 0.004 },
          { y: 0.655, rx: 0.046, rz: 0.048, oz: 0.008 },
        ]}
        mat={skin}
      />,
    ],
    head: [
      <Geo
        key="b-head"
        k="head"
        make={() => new SphereGeometry(1, 40, 28)}
        mat={skin}
        pos={[0, 0.12, 0.01]}
        scale={[0.085, 0.112, 0.1]}
      />,
      <Geo
        key="b-nose"
        k="nose"
        make={() => new SphereGeometry(1, 12, 10)}
        mat={skin}
        pos={[0, 0.11, 0.104]}
        scale={[0.011, 0.022, 0.014]}
      />,
      <Geo
        key="b-earL"
        k="ear"
        make={() => new SphereGeometry(1, 10, 8)}
        mat={skin}
        pos={[0.084, 0.115, 0]}
        scale={[0.008, 0.024, 0.014]}
      />,
      <Geo
        key="b-earR"
        k="ear"
        make={() => new SphereGeometry(1, 10, 8)}
        mat={skin}
        pos={[-0.084, 0.115, 0]}
        scale={[0.008, 0.024, 0.014]}
      />,
    ],
    upperArm: [
      <RingsMesh key="b-ua" rings={UPPER_ARM} mat={skin} segments={24} />,
      <Geo
        key="b-delt"
        k="delt"
        make={() => new SphereGeometry(1, 20, 14)}
        mat={skin}
        pos={[0, -0.018, 0]}
        scale={[0.05, 0.046, 0.052]}
      />,
      <Geo
        key="b-elb"
        k="elb"
        make={() => new SphereGeometry(1, 14, 10)}
        mat={skin}
        pos={[0, -0.29, 0]}
        scale={[0.033, 0.033, 0.033]}
      />,
    ],
    foreArm: [
      <RingsMesh key="b-fa" rings={FORE_ARM} mat={skin} segments={24} />,
      <Geo
        key="b-hand"
        k="hand"
        make={() => new SphereGeometry(1, 18, 12)}
        mat={skin}
        pos={[0, -0.305, 0.005]}
        scale={[0.022, 0.06, 0.042]}
      />,
      <Geo
        key="b-thumb"
        k="thumb"
        make={() => new CylinderGeometry(0.009, 0.007, 0.05, 8)}
        mat={skin}
        pos={[0, -0.285, 0.042]}
        rot={[0.5, 0, 0]}
      />,
    ],
    thigh: [
      <RingsMesh key="b-th" rings={THIGH} mat={skin} segments={28} />,
      <Geo
        key="b-knee"
        k="knee"
        make={() => new SphereGeometry(1, 14, 10)}
        mat={skin}
        pos={[0, -0.44, 0.004]}
        scale={[0.05, 0.05, 0.052]}
      />,
    ],
    shin: [
      <RingsMesh key="b-sh" rings={SHIN} mat={skin} segments={28} />,
      ...(hideFeet
        ? []
        : [
            <Geo
              key="b-foot"
              k="foot"
              make={() => new SphereGeometry(1, 20, 12)}
              mat={skin}
              pos={[0, -0.44, 0.065]}
              scale={[0.042, 0.024, 0.125]}
            />,
            <Geo
              key="b-heelb"
              k="heelb"
              make={() => new SphereGeometry(1, 14, 10)}
              mat={skin}
              pos={[0, -0.43, -0.03]}
              scale={[0.032, 0.032, 0.04]}
            />,
          ]),
    ],
  };
}
