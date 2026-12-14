import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState, type RefObject } from "react";
import type { Group } from "three";
import { CYCLE_SECONDS, samplePose, type Joints } from "@/lib/pose-timeline";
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

function Limb({ len, r }: { len: number; r: number }) {
  return (
    <mesh position={[0, -len / 2, 0]} castShadow>
      <capsuleGeometry args={[r, len - 2 * r, 6, 12]} />
      <meshStandardMaterial color={SKIN} roughness={0.7} />
    </mesh>
  );
}

function Mannequin({ rig }: { rig: Rig }) {
  const arm = (side: 1 | -1, s: RefObject<Group | null>, e: RefObject<Group | null>) => (
    <group ref={s} position={[0.21 * side, 0.5, 0]}>
      <Limb len={0.3} r={0.045} />
      <group ref={e} position={[0, -0.3, 0]}>
        <Limb len={0.28} r={0.04} />
      </group>
    </group>
  );
  const leg = (side: 1 | -1, h: RefObject<Group | null>, k: RefObject<Group | null>) => (
    <group ref={h} position={[0.09 * side, 0, 0]}>
      <Limb len={0.44} r={0.06} />
      <group ref={k} position={[0, -0.44, 0]}>
        <Limb len={0.42} r={0.05} />
        <mesh position={[0, -0.44, 0.05]}>
          <boxGeometry args={[0.09, 0.05, 0.2]} />
          <meshStandardMaterial color={JOINT} />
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

export default function MannequinViewer() {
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
          <Mannequin rig={rig} />
          <Stepper rig={rig} playing={playing} clock={clock} onEnd={onEnd} status={status} />
        </Canvas>
        <p className="absolute left-3 top-3 bg-background/85 px-2 py-1 text-[11px]">
          Manequim neutro procedural · peças não aplicadas
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={toggle}>
          {playing ? "Pausar" : "Reproduzir"}
        </Button>
        <Button size="sm" variant="outline" onClick={restart}>
          Reiniciar
        </Button>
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
