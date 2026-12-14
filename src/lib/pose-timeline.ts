/**
 * Deterministic editorial pose sequence for the full-body viewer.
 * The whole body (root transform) rotates front → ¾ → profile → back → other profile → front.
 * Pure module: no React/three imports so it can be unit tested.
 */
export type Joints = {
  torsoTwist: number;
  head: number;
  shoulderL: number; // arm raise (z) left
  shoulderR: number;
  elbowL: number;
  elbowR: number;
  hipL: number; // leg swing (x)
  hipR: number;
  kneeL: number;
  kneeR: number;
};

export type Keyframe = { t: number; name: string; rootYaw: number; joints: Joints };

const D = Math.PI / 180;
const base: Joints = {
  torsoTwist: 0,
  head: 0,
  shoulderL: 8 * D,
  shoulderR: -8 * D,
  elbowL: 0,
  elbowR: 0,
  hipL: 0,
  hipR: 0,
  kneeL: 0,
  kneeR: 0,
};

export const CYCLE_SECONDS = 3;

export const KEYFRAMES: Keyframe[] = [
  { t: 0, name: "Frente", rootYaw: 0, joints: base },
  {
    t: 0.625,
    name: "Três-quartos",
    rootYaw: 45 * D,
    joints: {
      ...base,
      torsoTwist: -8 * D,
      head: -12 * D,
      shoulderR: -35 * D,
      elbowR: -70 * D,
      hipL: 6 * D,
      kneeL: 10 * D,
    },
  },
  {
    t: 1.25,
    name: "Perfil",
    rootYaw: 90 * D,
    joints: {
      ...base,
      head: -20 * D,
      hipL: 14 * D,
      hipR: -6 * D,
      kneeL: 14 * D,
      shoulderL: 14 * D,
    },
  },
  {
    t: 1.875,
    name: "Costas",
    rootYaw: 180 * D,
    joints: {
      ...base,
      torsoTwist: 10 * D,
      head: 35 * D,
      shoulderL: 30 * D,
      elbowL: 60 * D,
      hipR: 5 * D,
      kneeR: 8 * D,
    },
  },
  {
    t: 2.5,
    name: "Perfil oposto",
    rootYaw: 270 * D,
    joints: { ...base, head: 15 * D, hipR: 12 * D, kneeR: 12 * D, shoulderR: -14 * D },
  },
  { t: CYCLE_SECONDS, name: "Frente", rootYaw: 360 * D, joints: base },
];

export const easeInOutCubic = (x: number) =>
  x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

export type Sample = { rootYaw: number; joints: Joints; pose: string; progress: number };

/** Sample the timeline at time t (seconds). t is clamped to [0, CYCLE_SECONDS]; non-finite t counts as 0. */
export function samplePose(t: number): Sample {
  const time = Number.isFinite(t) ? Math.min(Math.max(t, 0), CYCLE_SECONDS) : 0;
  let i = 0;
  while (i < KEYFRAMES.length - 2) {
    const next = KEYFRAMES[i + 1];
    if (!next || time < next.t) break;
    i++;
  }
  const a = KEYFRAMES[i];
  const b = KEYFRAMES[i + 1];
  if (!a || !b) throw new Error("Sequência de poses incompleta");
  const k = easeInOutCubic((time - a.t) / (b.t - a.t));
  const joints = {} as Joints;
  for (const key of Object.keys(a.joints) as (keyof Joints)[]) {
    joints[key] = a.joints[key] + (b.joints[key] - a.joints[key]) * k;
  }
  return {
    rootYaw: a.rootYaw + (b.rootYaw - a.rootYaw) * k,
    joints,
    pose: k < 0.5 ? a.name : b.name,
    progress: time / CYCLE_SECONDS,
  };
}

/** Contract for future real assets. Null means "not available" — never faked. */
export type BodyModelAsset = { url: string; rig: "humanoid"; license: string } | null;
export type GarmentAsset = { productId: string; url: string; slot: "full" | "feet" | "hand" };
