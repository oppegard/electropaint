import { describe, expect, it, vi } from "vitest";
import { ElectropaintEngine } from "../src/engine";
import { INDY_PROFILE, indySeed } from "../src/indy";
import { transformPoint } from "../src/math";
import { indyReconstructionForMode } from "../src/reconstructed";
import { runTimeline, TimelinePlayback, validateTimeline } from "../src/timeline";
import quadReference from "./fixtures/indy-quad.csv?raw";
import reference from "./fixtures/indy.csv?raw";

function show(seed: number, steps: number) {
  return runTimeline(indyReconstructionForMode("iris-gt", seed), steps);
}

describe("IRIX Indy", () => {
  it.each([
    { strands: 1, data: reference, steps: 17517 },
    { strands: 4, data: quadReference, steps: 355 },
  ])("matches the independent replay for $strands strand(s)", ({ strands, data, steps }) => {
    let engine = new ElectropaintEngine();
    let lastSeed;
    for (const row of data.trim().split("\n")) {
      const [seed, step, index, x, y, x2, y2, r, g, b, outline] = row.split(",").map(Number);
      if (seed === undefined || step === undefined || index === undefined || x === undefined || y === undefined
        || x2 === undefined || y2 === undefined) throw new Error("Incomplete Indy reference row");
      if (lastSeed !== seed) {
        engine = show(seed, 0);
        if (strands === 4) engine.toggle1994Look();
      }
      lastSeed = seed;
      while (engine.tick <= step) engine.step();
      const { squares, camera } = engine.renderData();
      expect(camera).toEqual({ fovDegrees: 30, distance: 10, flipY: false });
      expect(squares).toHaveLength(strands * Math.min(40, step + 1));
      const square = squares[index]!;
      const { fillColor, outlineColor } = square;
      expect([fillColor.r, fillColor.g, fillColor.b].map(v => Math.round(v * 255))).toEqual([r, g, b]);
      expect(square.outline).toBe(Boolean(outline));
      expect(outlineColor).toEqual({ r: 1 - fillColor.r, g: 1 - fillColor.g, b: 1 - fillColor.b, a: 1 });
      function corner(offset: number, expectedX: number, expectedY: number) {
        const [u, v, z] = transformPoint(square.model, [offset, offset, 0]);
        const scale = 1 / (Math.tan(Math.PI / 12) * (10 - z));
        expect(u * scale * 720 / 888).toBeCloseTo(expectedX, 5);
        expect(v * scale).toBeCloseTo(expectedY, 5);
      }
      corner(0, x, y);
      corner(0.2, x2, y2);
    }
    expect(engine.tick).toBe(steps);
  });

  it("interpolates without advancing the show or changing another view", () => {
    const a = show(0, 128);
    const b = show(0, 128);
    a.step();
    const before = a.captureState();
    expect(a.renderData(0).squares).toEqual(b.renderData().squares);
    expect(a.renderData(0.5).squares).not.toEqual(b.renderData().squares);
    expect(a.captureState()).toEqual(before);
    expect(a.toggle1994Look()).toBe(false);
    expect(a.renderData().squares).toHaveLength(160);
    b.step();
    a.toggle1994Look();
    expect(a.renderData()).toEqual(b.renderData());
  });

  it("keeps the selected view across automatic loops and resets it on replay", () => {
    const timeline = indyReconstructionForMode("iris-gt", 0);
    timeline.loop = { enabled: true, startTick: 1, endTick: 2 };
    const playback = new TimelinePlayback(timeline);
    const engine = new ElectropaintEngine();
    playback.start(engine);
    expect(engine.isMirrored).toBe(false);
    engine.toggle1994Look();
    engine.step();
    engine.step();
    playback.afterStep(engine);
    expect(engine.tick).toBe(1);
    expect(engine.isMirrored).toBe(true);
    expect(engine.renderData().squares).toHaveLength(4);
    playback.start(engine);
    expect(engine.isMirrored).toBe(false);
  });

  it("takes whole seconds unless a valid decimal seed is supplied", () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(747693121999);
    try {
      expect(indyReconstructionForMode().metadata?.seed).toBe(747693121);
      expect(indySeed("0")).toBe(0);
      expect(indySeed("747693110")).toBe(747693110);
      for (const bad of [null, "", "-1", "0x10", "1.2", "4294967296"]) expect(indySeed(bad)).toBe(747693121);
    } finally {
      clock.mockRestore();
    }
  });

  it("preserves the seed through export, replay and loop restart", () => {
    const timeline = indyReconstructionForMode("iris-gt", 0xffffffff);
    expect(timeline.tickRate).toBe(36);
    expect(timeline.metadata?.profile).toBe(INDY_PROFILE);
    timeline.loop = { enabled: true, startTick: 4, endTick: 8 };
    const result = validateTimeline(JSON.parse(JSON.stringify(timeline)));
    if (!result.ok) throw new Error(result.error);
    expect(result.timeline).toEqual(timeline);
    const playback = new TimelinePlayback(result.timeline);
    const engine = new ElectropaintEngine();
    playback.start(engine);
    for (let i = 0; i < 8; i++) {
      engine.step();
      playback.afterStep(engine);
    }
    expect(engine.renderData()).toEqual(show(0xffffffff, 4).renderData());
    expect(engine.renderData()).not.toEqual(show(0, 4).renderData());
    for (const seed of [undefined, -1, 2 ** 32, 1.1, "0", null]) {
      expect(validateTimeline({ ...timeline, metadata: { profile: INDY_PROFILE, seed } }).ok).toBe(false);
    }
    expect(validateTimeline({ ...timeline, tickRate: 60 }).ok).toBe(false);
  });
});
