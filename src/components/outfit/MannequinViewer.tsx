import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { PMREMGenerator, type Group } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { CYCLE_SECONDS, samplePose, type Joints } from "@/lib/pose-timeline";
import { JOINTS } from "@/lib/garment/body";
import { upperShape } from "@/lib/garment/materials";
import { dominantHex, SLOT_ORDER, type MannequinOutfit, type Slot } from "@/lib/mannequin-outfit";
import {
  bodyParts,
  buildParts,
  type Dress,
  type Parts,
} from "@/components/outfit/three/OutfitParts";
import { Button } from "@/components/ui/button";

type Rig = {
  root: RefObject<Group | null>;
  torso: RefObject<Group | null>;
  head: RefObject<Group | null>;
  shoulderL: RefObject<Group | null>;
  shoulderR: RefObject<Group | null>;
  elbowL: RefObject<Group | null>;
  elbowR: RefObject<Group | null>;
  hipL: RefObject<Group | null>;
  hipR: RefObject<Group | null>;
  kneeL: RefObject<Group | null>;
  kneeR: RefObject<Group | null>;
};

const D = Math.PI / 180;

/** Vistas fixas para inspecionar a peça (rotação do manequim, câmara parada). */
export const VIEWS: { label: string; yaw: number }[] = [
  { label: "Frente", yaw: 0 },
  { label: "¾ frente", yaw: 45 * D },
  { label: "Perfil", yaw: 90 * D },
  { label: "¾ costas", yaw: 135 * D },
  { label: "Costas", yaw: 180 * D },
];

function Mannequin({ rig, parts }: { rig: Rig; parts: Parts }) {
  const body = useMemo(() => bodyParts(parts.hideFeet), [parts.hideFeet]);
  const arms: [RefObject<Group | null>, RefObject<Group | null>][] = [
    [rig.shoulderL, rig.elbowL],
    [rig.shoulderR, rig.elbowR],
  ];
  const legs: [RefObject<Group | null>, RefObject<Group | null>][] = [
    [rig.hipL, rig.kneeL],
    [rig.hipR, rig.kneeR],
  ];
  return (
    <group ref={rig.root} position={[0, JOINTS.hipRoot, 0]}>
      {parts.root}
      <group ref={rig.torso}>
        {body.torso}
        {parts.torso}
        <group ref={rig.head} position={[0, JOINTS.neck, 0]}>
          {body.head}
          {parts.head}
        </group>
        {arms.map(([s, e], i) => (
          <group
            key={i}
            ref={s}
            position={[(i ? -1 : 1) * JOINTS.shoulder.x, JOINTS.shoulder.y, 0]}
          >
            {body.upperArm}
            {parts.upperArm[i as 0 | 1]}
            <group ref={e} position={[0, -JOINTS.upperArm, 0]}>
              {body.foreArm}
              {parts.foreArm[i as 0 | 1]}
            </group>
          </group>
        ))}
      </group>
      {legs.map(([h, k], i) => (
        <group key={i} ref={h} position={[(i ? -1 : 1) * JOINTS.hip.x, JOINTS.hip.y, 0]}>
          {body.thigh}
          {parts.thigh[i as 0 | 1]}
          <group ref={k} position={[0, -JOINTS.thigh, 0]}>
            {body.shin}
            {parts.shin[i as 0 | 1]}
          </group>
        </group>
      ))}
    </group>
  );
}

const FALLBACK = "#8d8a86";

/** Lê a cor dominante de uma fotografia (pode falhar por CORS: nesse caso fica cinzento neutro). */
function sampleImage(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = c.height = 32;
        const ctx = c.getContext("2d");
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, 32, 32);
        resolve(dominantHex(ctx.getImageData(0, 0, 32, 32).data));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function useDress(outfit: MannequinOutfit | undefined): Dress {
  const [sampled, setSampled] = useState<Record<string, string>>({});
  const key = JSON.stringify(Object.values(outfit ?? {}).map((g) => [g?.hex, g?.image]));
  useEffect(() => {
    let alive = true;
    const pending = Object.values(outfit ?? {}).filter(
      (g) => g && !g.hex && g.image && !(g.image in sampled),
    );
    for (const g of pending) {
      void sampleImage(g!.image!).then((hex) => {
        if (alive) setSampled((s) => ({ ...s, [g!.image!]: hex ?? FALLBACK }));
      });
    }
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key resume o outfit
  }, [key]);
  const dress: Dress = {};
  for (const slot of SLOT_ORDER) {
    const g = outfit?.[slot];
    if (!g) continue;
    // Ganga sem cor conhecida: azul índigo em vez de cinzento.
    const typical = g.profile.kind === "jeans" ? "#3a4a66" : undefined;
    dress[slot] = g.hex ?? (g.image ? sampled[g.image] : undefined) ?? typical ?? FALLBACK;
  }
  return dress;
}

type Motion = {
  /** Abertura extra dos braços para não atravessarem peças largas. */
  armSpread: number;
  /** Amplitude do passo (sobretudos e saias pedem menos). */
  stride: number;
};

function apply(rig: Rig, yaw: number, j: Joints, m: Motion) {
  if (rig.root.current) rig.root.current.rotation.y = yaw;
  if (rig.torso.current) rig.torso.current.rotation.y = j.torsoTwist;
  if (rig.head.current) rig.head.current.rotation.y = j.head;
  if (rig.shoulderL.current) rig.shoulderL.current.rotation.z = j.shoulderL + m.armSpread;
  if (rig.shoulderR.current) rig.shoulderR.current.rotation.z = j.shoulderR - m.armSpread;
  if (rig.elbowL.current) rig.elbowL.current.rotation.x = -Math.abs(j.elbowL);
  if (rig.elbowR.current) rig.elbowR.current.rotation.x = -Math.abs(j.elbowR);
  if (rig.hipL.current) rig.hipL.current.rotation.x = -j.hipL * m.stride;
  if (rig.hipR.current) rig.hipR.current.rotation.x = -j.hipR * m.stride;
  if (rig.kneeL.current) rig.kneeL.current.rotation.x = j.kneeL * m.stride;
  if (rig.kneeR.current) rig.kneeR.current.rotation.x = j.kneeR * m.stride;
}

type Manual = { active: boolean; yaw: number; target: number };

function Stepper({
  rig,
  playing,
  clock,
  onEnd,
  status,
  manual,
  motion,
  invalidateRef,
}: {
  rig: Rig;
  playing: boolean;
  clock: RefObject<number>;
  onEnd: () => void;
  status: RefObject<HTMLDivElement | null>;
  manual: RefObject<Manual>;
  motion: Motion;
  invalidateRef: RefObject<(() => void) | null>;
}) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidateRef.current = invalidate;
  }, [invalidate, invalidateRef]);
  useFrame((_, delta) => {
    const m = manual.current;
    let yaw: number;
    let joints: Joints;
    let pose: string;
    if (m.active) {
      // Vista manual: pose neutra e rotação suave até ao ângulo pedido.
      const d = m.target - m.yaw;
      m.yaw += Math.abs(d) < 0.002 ? d : d * Math.min(1, delta * 9);
      yaw = m.yaw;
      joints = samplePose(0).joints;
      pose = "Manual";
      if (Math.abs(m.target - m.yaw) > 0.001) invalidate();
    } else {
      if (playing) {
        clock.current = Math.min(clock.current + Math.min(delta, 0.05), CYCLE_SECONDS);
        if (clock.current >= CYCLE_SECONDS) onEnd();
      }
      const s = samplePose(clock.current);
      yaw = s.rootYaw;
      joints = s.joints;
      pose = s.pose;
    }
    apply(rig, yaw, joints, motion);
    const el = status.current;
    if (el) {
      el.dataset["rootYaw"] = yaw.toFixed(3);
      el.dataset["pose"] = pose;
      el.dataset["time"] = clock.current.toFixed(2);
      el.dataset["sceneReady"] = "true";
    }
  });
  return null;
}

/** Luz de estúdio refletida pelos materiais (couro, metal, cetim), gerada sem ficheiros externos. */
function StudioEnvironment() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.45;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
      room.traverse((o) => {
        const mesh = o as { geometry?: { dispose(): void }; material?: { dispose(): void } };
        mesh.geometry?.dispose();
        mesh.material?.dispose();
      });
    };
  }, [gl, scene]);
  return null;
}

export default function MannequinViewer({
  outfit,
  compact = false,
}: {
  outfit?: MannequinOutfit | undefined;
  compact?: boolean | undefined;
}) {
  const rig: Rig = {
    root: useRef<Group>(null),
    torso: useRef<Group>(null),
    head: useRef<Group>(null),
    shoulderL: useRef<Group>(null),
    shoulderR: useRef<Group>(null),
    elbowL: useRef<Group>(null),
    elbowR: useRef<Group>(null),
    hipL: useRef<Group>(null),
    hipR: useRef<Group>(null),
    kneeL: useRef<Group>(null),
    kneeR: useRef<Group>(null),
  };
  const clock = useRef(0);
  const status = useRef<HTMLDivElement>(null);
  const manual = useRef<Manual>({ active: false, yaw: 0, target: 0 });
  const invalidateRef = useRef<(() => void) | null>(null);
  const drag = useRef<{ x: number; id: number } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [view, setView] = useState<string | null>(null);
  const canDress = Object.keys(outfit ?? {}).length > 0;
  const [dressed, setDressed] = useState(true);
  const dress = useDress(outfit);
  const worn = canDress && dressed ? (outfit ?? {}) : {};
  const partsKey = JSON.stringify([
    Object.entries(worn).map(([s, g]) => [
      s,
      g?.profile.kind,
      g?.fit,
      g?.profile.sleeve,
      g?.profile.neckline,
      g?.profile.closure,
      g?.profile.materials,
      g?.title,
    ]),
    dress,
    canDress && dressed,
  ]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- partsKey resume as peças e as cores
  const parts = useMemo(() => buildParts(worn, canDress && dressed ? dress : {}), [partsKey]);
  const motion = useMemo<Motion>(() => {
    let spread = 0;
    for (const s of ["base", "mid", "outer"] as Slot[]) {
      const g = worn[s];
      if (g) {
        const sh = upperShape(g.fit);
        spread = Math.max(
          spread,
          (sh.waist + sh.sleeveTop) * 1.2 + (s === "outer" ? 0.03 : s === "mid" ? 0.015 : 0),
        );
      }
    }
    const long = worn.outer?.profile.kind === "coat" || worn.lower?.profile.kind === "skirt";
    return { armSpread: spread, stride: long ? 0.35 : 1 };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- partsKey resume as peças
  }, [partsKey]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    if (!mq.matches) setPlaying(true);
    // Se a preferência mudar com o visualizador aberto, parar logo a animação.
    const onChange = (e: MediaQueryListEvent) => {
      setReduced(e.matches);
      if (e.matches) setPlaying(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    invalidateRef.current?.();
  }, [partsKey]);

  const onEnd = () => {
    if (loop) clock.current = 0;
    else setPlaying(false);
  };
  const leaveManual = () => {
    manual.current.active = false;
    setView(null);
  };
  const toggle = () => {
    leaveManual();
    // No fim do ciclo, «Reproduzir» recomeça do início em vez de terminar logo.
    if (!playing && clock.current >= CYCLE_SECONDS) clock.current = 0;
    setPlaying((p) => !p);
  };
  const restart = () => {
    leaveManual();
    clock.current = 0;
    setPlaying(true);
  };
  const enterManual = () => {
    const m = manual.current;
    if (!m.active) {
      // Parte do ângulo em que o manequim está agora, para não saltar.
      const yaw = samplePose(clock.current).rootYaw % (2 * Math.PI);
      m.yaw = yaw;
      m.target = yaw;
      m.active = true;
    }
    setPlaying(false);
  };
  const goTo = (label: string, yaw: number) => {
    enterManual();
    const m = manual.current;
    // Caminho mais curto até à vista pedida.
    const turn = Math.round((m.target - yaw) / (2 * Math.PI));
    m.target = yaw + turn * 2 * Math.PI;
    setView(label);
    invalidateRef.current?.();
  };

  return (
    <div className="space-y-3">
      <div
        ref={status}
        data-testid="mannequin-viewer"
        data-cycle-seconds={CYCLE_SECONDS}
        data-reduced-motion={reduced ? "true" : "false"}
        data-playing={playing ? "true" : "false"}
        className="relative aspect-[3/4] w-full cursor-grab touch-none overflow-hidden bg-[#ece7df] active:cursor-grabbing"
        onPointerDown={(e) => {
          enterManual();
          drag.current = { x: e.clientX, id: e.pointerId };
          e.currentTarget.setPointerCapture(e.pointerId);
          setView(null);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          manual.current.target += (e.clientX - d.x) * 0.012;
          d.x = e.clientX;
          invalidateRef.current?.();
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <Canvas
          shadows
          // Em pausa só volta a desenhar quando é preciso (rodar à mão, mudar de vista, redimensionar).
          frameloop={playing ? "always" : "demand"}
          fallback={
            <p className="p-4 text-sm">Este navegador não consegue mostrar a vista 3D (WebGL).</p>
          }
          style={{ position: "absolute", inset: 0 }}
          camera={{ position: [0, 0.98, 4.1], fov: 32 }}
          dpr={[1, 1.75]}
          onCreated={({ camera }) => camera.lookAt(0, 0.92, 0)}
        >
          <color attach="background" args={["#ece7df"]} />
          <StudioEnvironment />
          <hemisphereLight args={["#fffaf2", "#8f8272", 0.35]} />
          {/* Luz principal suave, luz de enchimento e contraluz para separar do fundo. */}
          <directionalLight
            position={[2.2, 4, 3]}
            intensity={1.9}
            castShadow
            shadow-mapSize={[1024, 1024]}
            shadow-bias={-0.0004}
            shadow-normalBias={0.02}
            shadow-radius={4}
          >
            <orthographicCamera attach="shadow-camera" args={[-1.2, 1.2, 2.2, -0.2, 0.5, 10]} />
          </directionalLight>
          <directionalLight position={[-3, 2, 2]} intensity={0.55} color="#f3efe8" />
          <directionalLight position={[0, 3, -4]} intensity={0.8} color="#fff6ea" />
          <mesh rotation-x={-Math.PI / 2} receiveShadow>
            <circleGeometry args={[1.3, 64]} />
            <meshStandardMaterial color="#ddd5c9" roughness={0.95} />
          </mesh>
          <Mannequin rig={rig} parts={parts} />
          <Stepper
            rig={rig}
            playing={playing}
            clock={clock}
            onEnd={onEnd}
            status={status}
            manual={manual}
            motion={motion}
            invalidateRef={invalidateRef}
          />
        </Canvas>
        {!compact && (
          <p className="pointer-events-none absolute left-3 top-3 bg-background/85 px-2 py-1 text-[11px]">
            {canDress && dressed
              ? "Moldes 3D por tipo, corte e tecido · representação aproximada"
              : "Manequim sem peças"}
          </p>
        )}
        <p className="pointer-events-none absolute bottom-2 right-3 text-[10px] text-muted-foreground">
          Arraste para rodar
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {VIEWS.map((v) => (
          <Button
            key={v.label}
            size="sm"
            variant={view === v.label ? "default" : "outline"}
            onClick={() => goTo(v.label, v.yaw)}
            aria-pressed={view === v.label}
          >
            {v.label}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={toggle}>
          {playing ? "Pausar" : "Reproduzir"}
        </Button>
        <Button size="sm" variant="outline" onClick={restart}>
          Reiniciar
        </Button>
        {canDress && !compact && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={dressed}
              onChange={(e) => setDressed(e.target.checked)}
            />
            Vestir com o conjunto
          </label>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} />
          Repetir em ciclo
        </label>
        <span className="text-xs text-muted-foreground">
          Ciclo de {CYCLE_SECONDS.toFixed(1)} s
          {reduced ? " · movimento reduzido: sem reprodução automática" : ""}
        </span>
      </div>
    </div>
  );
}
