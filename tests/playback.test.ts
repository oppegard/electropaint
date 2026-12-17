import { describe, expect, it } from "vitest";
import { TICK_RATE } from "../src/engine";
import {
  CLASSIC_RECONSTRUCTION,
  IRIS_GT_RECONSTRUCTION,
  iamralphtReconstructionForMode,
  melloReconstructionForMode,
} from "../src/reconstructed";
import { advancePlayback, runTimeline, validateTimeline } from "../src/timeline";

describe("Indy playback", () => {
  it("uses 36 Hz only for new mello sessions and preserves saved rates", () => {
    const mello = melloReconstructionForMode();
    expect(mello.tickRate).toBe(36);
    expect(melloReconstructionForMode("classic").tickRate).toBe(36);
    for (const tickRate of [36, 60]) {
      const timeline = { ...mello, tickRate };
      expect(validateTimeline(JSON.parse(JSON.stringify(timeline)))).toEqual({ ok: true, timeline });
    }
    for (const timeline of [CLASSIC_RECONSTRUCTION, IRIS_GT_RECONSTRUCTION, iamralphtReconstructionForMode("iris-gt")]) {
      expect(timeline.tickRate).toBe(60);
      expect(validateTimeline({ ...timeline, tickRate: 36 }).ok).toBe(false);
    }
    expect(validateTimeline({ ...mello, tickRate: 30 }).ok).toBe(false);
    expect(validateTimeline({ ...mello, metadata: undefined }).ok).toBe(false);
  });

  it.each([48, 60, 120, 144])("keeps the same pace at %i display callbacks per second", (hz) => {
    for (const rate of [melloReconstructionForMode().tickRate, TICK_RATE] as const) {
      let fraction = 0;
      let ticks = 0;
      for (let i = 0; i < hz * 10; i++) {
        const update = advancePlayback(fraction, 1000 / hz, rate);
        ticks += update.steps;
        fraction = update.fraction;
      }
      expect(ticks).toBe(rate * 10);
      expect(fraction).toBeCloseTo(0);
    }
  });

  it("keeps fractional progress and caps recovery at eight steps", () => {
    const partial = advancePlayback(0, 10, 36);
    expect(partial.steps).toBe(0);
    expect(partial.fraction).toBeCloseTo(0.36);
    const stalled = advancePlayback(partial.fraction, 10_000, 36);
    expect(stalled.steps).toBe(8);
    expect(stalled.fraction).toBeCloseTo(0.36);
    expect(advancePlayback(stalled.fraction, 18, 36).steps).toBe(1);
  });

  it("interpolates both looks across history rollover without advancing the script or RNG", () => {
    for (const restored of [false, true]) {
      const engine = runTimeline(melloReconstructionForMode(), 127);
      if (restored) engine.toggle1994Look();
      const previous = engine.renderData();
      engine.step();
      const current = engine.renderData();
      const state = engine.captureState();
      expect(engine.renderData(0).squares).toEqual(previous.squares);
      expect(engine.renderData(1)).toEqual(current);
      const mid = engine.renderData(0.5);
      expect(mid.squares[0]?.model).not.toEqual(previous.squares[0]?.model);
      expect(mid.squares[0]?.model).not.toEqual(current.squares[0]?.model);
      expect(mid.squares[0]?.fillColor).not.toEqual(current.squares[0]?.fillColor);
      expect(engine.captureState()).toEqual(state);
    }
  });
});
