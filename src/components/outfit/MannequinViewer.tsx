import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState, type RefObject } from "react";
import type { Group } from "three";
import { CYCLE_SECONDS, samplePose, type Joints } from "@/lib/pose-timeline";
import { dominantHex, type MannequinOutfit } from "@/lib/mannequin-outfit";
import type { Role } from "@/lib/outfits";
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

const SKIN = "#cdbfae";
const JOINT = "#b9a994";

function Limb({
  len,
  r,
  color = SKIN,
  top = 0,
}: {
  len: number;
  r: number;
  color?: string;
  top?: number;
}) {
  return (
    <mesh position={[0, top - len / 2, 0]} castShadow>
      <capsuleGeometry args={[r, Math.max(0.001, len - 2 * r), 6, 12]} />
      <meshStandardMaterial color={color} roughness={color === SKIN ? 0.7 : 0.85} />
    </mesh>
  );
}

/** Cor final de cada zona vestida (já resolvida a partir do nome da cor ou da fotografia). */
type Dress = Partial<Record<Role, string>>;

function Mannequin({ rig, dress }: { rig: Rig; dress: Dress }) {
  const { cima: top, camada: coat, calcas: pants, calcado: shoes, mala: bag } = dress;
  const arm = (side: 1 | -1, s: RefObject<Group | null>, e: RefObject<Group | null>) => (
    <group ref={s} position={[0.21 * side, 0.5, 0]}>
      <Limb len={0.3} r={0.045} />
      {top && !coat && <Limb len={0.3} r={0.056} color={top} top={0.03} />}
      {coat && <Limb len={0.32} r={0.064} color={coat} top={0.04} />}
      <group ref={e} position={[0, -0.3, 0]}>
        <Limb len={0.28} r={0.04} />
        {coat && <Limb len={0.24} r={0.055} color={coat} top={0.02} />}
        {bag && side === -1 && (
          <group position={[0, -0.34, 0.02]}>
            <mesh position={[0, -0.09, 0]} castShadow>
              <boxGeometry args={[0.07, 0.15, 0.2]} />
              <meshStandardMaterial color={bag} roughness={0.6} />
            </mesh>
            <mesh position={[0, 0.0, 0]}>
              <boxGeometry args={[0.02, 0.06, 0.08]} />
              <meshStandardMaterial color={bag} roughness={0.6} />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
  const leg = (side: 1 | -1, h: RefObject<Group | null>, k: RefObject<Group | null>) => (
    <group ref={h} position={[0.09 * side, 0, 0]}>
      <Limb len={0.44} r={0.06} />
      {pants && <Limb len={0.5} r={0.072} color={pants} top={0.06} />}
      <group ref={k} position={[0, -0.44, 0]}>
        <Limb len={0.42} r={0.05} />
        {pants && <Limb len={0.38} r={0.062} color={pants} top={0.02} />}
        <mesh position={[0, -0.44, 0.05]} castShadow>
          <boxGeometry args={shoes ? [0.11, 0.07, 0.23] : [0.09, 0.05, 0.2]} />
          <meshStandardMaterial color={shoes ?? JOINT} roughness={shoes ? 0.45 : 1} />
        </mesh>
      </group>
    </group>
  );
  return (
    <group ref={rig.root} position={[0, 0.9, 0]}>
      <group ref={rig.torso}>
        <mesh position={[0, 0.3, 0]} castShadow>
          <capsuleGeometry args={[0.16, 0.34, 6, 16]} />
          <meshStandardMaterial color={SKIN} roughness={0.7} />
        </mesh>
        {top && (
          <mesh position={[0, 0.33, 0]} castShadow>
            <capsuleGeometry args={[0.172, 0.3, 6, 16]} />
            <meshStandardMaterial color={top} roughness={0.85} />
          </mesh>
        )}
        {coat && (
          <mesh position={[0, 0.25, 0]} castShadow>
            <capsuleGeometry args={[0.188, 0.44, 6, 16]} />
            <meshStandardMaterial color={coat} roughness={0.85} />
          </mesh>
        )}
        {coat && top && (
          // Casaco aberto: a parte de cima aparece na frente.
          <mesh position={[0, 0.38, 0.186]}>
            <boxGeometry args={[0.1, 0.4, 0.02]} />
            <meshStandardMaterial color={top} roughness={0.85} />
          </mesh>
        )}
        {pants && (
          <mesh position={[0, 0.02, 0]} castShadow>
            <cylinderGeometry args={[0.165, 0.17, 0.16, 20]} />
            <meshStandardMaterial color={pants} roughness={0.85} />
          </mesh>
        )}
        <group ref={rig.head} position={[0, 0.62, 0]}>
          <mesh position={[0, 0.12, 0]} castShadow>
            <sphereGeometry args={[0.11, 24, 24]} />
            <meshStandardMaterial color={SKIN} roughness={0.6} />
          </mesh>
          {/* nose marker so front/back is legible */}
          <mesh position={[0, 0.12, 0.11]}>
            <sphereGeometry args={[0.018, 8, 8]} />
            <meshStandardMaterial color={JOINT} />
          </mesh>
        </group>
        {arm(1, rig.shoulderL, rig.elbowL)}
        {arm(-1, rig.shoulderR, rig.elbowR)}
      </group>
      {leg(1, rig.hipL, rig.kneeL)}
      {leg(-1, rig.hipR, rig.kneeR)}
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
  const key = JSON.stringify(outfit ?? {});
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
  for (const [role, g] of Object.entries(outfit ?? {}) as [Role, MannequinOutfit[Role]][]) {
    if (g) dress[role] = g.hex ?? (g.image ? sampled[g.image] : undefined) ?? FALLBACK;
  }
  return dress;
}

function apply(rig: Rig, yaw: number, j: Joints) {
  if (rig.root.current) rig.root.current.rotation.y = yaw;
  if (rig.torso.current) rig.torso.current.rotation.y = j.torsoTwist;
  if (rig.head.current) rig.head.current.rotation.y = j.head;
  if (rig.shoulderL.current) rig.shoulderL.current.rotation.z = j.shoulderL;
  if (rig.shoulderR.current) rig.shoulderR.current.rotation.z = j.shoulderR;
  if (rig.elbowL.current) rig.elbowL.current.rotation.x = -Math.abs(j.elbowL);
  if (rig.elbowR.current) rig.elbowR.current.rotation.x = -Math.abs(j.elbowR);
  if (rig.hipL.current) rig.hipL.current.rotation.x = -j.hipL;
  if (rig.hipR.current) rig.hipR.current.rotation.x = -j.hipR;
  if (rig.kneeL.current) rig.kneeL.current.rotation.x = j.kneeL;
  if (rig.kneeR.current) rig.kneeR.current.rotation.x = j.kneeR;
}

function Stepper({
  rig,
  playing,
  clock,
  onEnd,
  status,
}: {
  rig: Rig;
  playing: boolean;
  clock: RefObject<number>;
  onEnd: () => void;
  status: RefObject<HTMLDivElement | null>;
}) {
  useFrame((_, delta) => {
    if (playing) {
      clock.current = Math.min(clock.current + Math.min(delta, 0.05), CYCLE_SECONDS);
      if (clock.current >= CYCLE_SECONDS) onEnd();
    }
    const s = samplePose(clock.current);
    apply(rig, s.rootYaw, s.joints);
    const el = status.current;
    if (el) {
      el.dataset["rootYaw"] = s.rootYaw.toFixed(3);
      el.dataset["pose"] = s.pose;
      el.dataset["time"] = clock.current.toFixed(2);
      el.dataset["sceneReady"] = "true";
    }
  });
  return null;
}

export default function MannequinViewer({ outfit }: { outfit?: MannequinOutfit | undefined }) {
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
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  const [reduced, setReduced] = useState(false);
  const canDress = Object.keys(outfit ?? {}).length > 0;
  const [dressed, setDressed] = useState(true);
  const dress = useDress(outfit);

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

  const onEnd = () => {
    if (loop) clock.current = 0;
    else setPlaying(false);
  };
  const toggle = () => {
    // No fim do ciclo, «Reproduzir» recomeça do início em vez de terminar logo.
    if (!playing && clock.current >= CYCLE_SECONDS) clock.current = 0;
    setPlaying((p) => !p);
  };
  const restart = () => {
    clock.current = 0;
    setPlaying(true);
  };

  return (
    <div className="space-y-3">
      <div
        ref={status}
        data-testid="mannequin-viewer"
        data-cycle-seconds={CYCLE_SECONDS}
        data-reduced-motion={reduced ? "true" : "false"}
        data-playing={playing ? "true" : "false"}
        className="relative aspect-[3/4] w-full overflow-hidden bg-muted"
      >
        <Canvas
          shadows
          // Em pausa só volta a desenhar quando é preciso (redimensionar, etc.).
          frameloop={playing ? "always" : "demand"}
          fallback={
            <p className="p-4 text-sm">Este navegador não consegue mostrar a vista 3D (WebGL).</p>
          }
          style={{ position: "absolute", inset: 0 }}
          camera={{ position: [0, 0.95, 4.4], fov: 32 }}
          dpr={[1, 1.5]}
          onCreated={({ camera }) => camera.lookAt(0, 0.92, 0)}
        >
          <color attach="background" args={["#efe9df"]} />
          <hemisphereLight args={["#fff8ee", "#8a7c6a", 0.9]} />
          <directionalLight position={[2, 4, 3]} intensity={1.6} castShadow />
          <mesh rotation-x={-Math.PI / 2} receiveShadow>
            <circleGeometry args={[1.2, 48]} />
            <meshStandardMaterial color="#ddd3c4" />
          </mesh>
          <Mannequin rig={rig} dress={canDress && dressed ? dress : {}} />
          <Stepper rig={rig} playing={playing} clock={clock} onEnd={onEnd} status={status} />
        </Canvas>
        <p className="absolute left-3 top-3 bg-background/85 px-2 py-1 text-[11px]">
          {canDress && dressed
            ? "Vestido com as cores das peças · forma aproximada"
            : "Manequim neutro procedural · peças não aplicadas"}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={toggle}>
          {playing ? "Pausar" : "Reproduzir"}
        </Button>
        <Button size="sm" variant="outline" onClick={restart}>
          Reiniciar
        </Button>
        {canDress && (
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
