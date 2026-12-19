import { describe, expect, it } from "vitest";
import { CYCLE_SECONDS, KEYFRAMES, samplePose } from "./pose-timeline";

describe("pose-timeline", () => {
  it("dura 3 s com seis poses ordenadas", () => {
    expect(CYCLE_SECONDS).toBe(3);
    expect(KEYFRAMES).toHaveLength(6);
    for (let i = 1; i < KEYFRAMES.length; i++)
      expect(KEYFRAMES[i]!.t).toBeGreaterThan(KEYFRAMES[i - 1]!.t);
  });

  it("dá uma volta completa, de frente a frente", () => {
    const start = samplePose(0);
    const end = samplePose(CYCLE_SECONDS);
    expect(start.rootYaw).toBe(0);
    expect(end.rootYaw).toBeCloseTo(2 * Math.PI);
    expect(start.pose).toBe("Frente");
    expect(end.pose).toBe("Frente");
    expect(end.progress).toBe(1);
  });

  it("passa por perfil e costas nos tempos certos", () => {
    expect(samplePose(1.25).rootYaw).toBeCloseTo(Math.PI / 2);
    expect(samplePose(1.25).pose).toBe("Perfil");
    expect(samplePose(1.875).rootYaw).toBeCloseTo(Math.PI);
    expect(samplePose(1.875).pose).toBe("Costas");
  });

  it("limita o tempo e devolve sempre valores finitos", () => {
    expect(samplePose(-1).rootYaw).toBe(0);
    expect(samplePose(99).progress).toBe(1);
    expect(samplePose(Number.NaN).rootYaw).toBe(0);
    expect(samplePose(Number.NaN).progress).toBe(0);
    for (let i = 0; i <= 300; i++) {
      const s = samplePose((i / 300) * CYCLE_SECONDS);
      expect(Number.isFinite(s.rootYaw)).toBe(true);
      for (const v of Object.values(s.joints)) expect(Number.isFinite(v)).toBe(true);
    }
  });
});
