import { describe, expect, it } from "vitest";
import { ElectropaintEngine } from "../src/engine";
import { JON_TICKS } from "../src/jon-lin";
import { motion, palette, view } from "../src/jon-lin-cues";
import { transformPoint } from "../src/math";
import { jonLinReconstructionForMode } from "../src/reconstructed";
import { advancePlayback, runTimeline, TimelinePlayback, validateTimeline } from "../src/timeline";

const show = jonLinReconstructionForMode();

describe("Jon Lin reconstructed session", () => {
  it("round trips the versioned show and rejects unsupported edits", () => {
    expect(validateTimeline(JSON.parse(JSON.stringify(show)))).toEqual({ ok: true, timeline: show });
    expect(show.metadata?.profile).toBe("jon-lin-quad-v1");
    for (const edit of [
      { metadata: { profile: "jon-lin-quad-v2" } },
      { metadata: { ...show.metadata, seed: 0 } },
      { tickRate: 60 },
      { events: [{ tick: 0, controlId: "size.value", value: 1 }] },
      { loop: { ...show.loop, enabled: false } },
      { loop: { ...show.loop, endTick: JON_TICKS - 1 } },
      { loop: { ...show.loop, startTick: 1 } },
    ]) {
      expect(validateTimeline({ ...show, ...edit }).ok).toBe(false);
    }
  });

  it("matches independently calculated square centers and colors throughout one run", () => {
    const engine = runTimeline(show, 0);
    // Tick, slot age, center before projection, and 8-bit fill RGB.
    const samples = [
      [0, 0, 0.0, 0.0, -0.045, 255, 0, 0],
      [18, 9, 0.043174, 0.105501, -0.047394, 53, 124, 245],
      [392, 78, -0.595395, -0.106988, 4.676988, 186, 41, 121],
      [495, 44, -0.141273, -0.473077, -1.265322, 36, 76, 127],
      [851, 91, -0.325956, -1.186485, 5.87484, 163, 53, 130],
      [953, 15, -0.251376, 0.161693, -5.968711, 230, 16, 198],
      [4274, 44, -0.098664, -0.098122, 0.078245, 129, 220, 250],
      [6434, 31, 0.086568, 0.446224, 0.512391, 2, 29, 89],
      [9906, 0, -0.104801, 2.248394, -0.655151, 8, 124, 26],
    ] as const;
    for (const [tick, age, x, y, z, r, g, b] of samples) {
      while (engine.tick < tick) engine.step();
      const square = engine.renderData().squares[age * 4]!;
      const center = transformPoint(square.model, [0.1, 0.1, 0]);
      [x, y, z].forEach((value, i) => expect(center[i]).toBeCloseTo(value, 5));
      const fill = square.fillColor;
      expect([fill.r, fill.g, fill.b].map(c => Math.round(c * 255))).toEqual([r, g, b]);
    }
  });

  it("uses ordered, finite cues and continuous unwrapped hues", () => {
    for (const track of [motion, palette, view]) {
      expect(track[0]![0]).toBe(0);
      expect(track.at(-1)![0]).toBeGreaterThanOrEqual(JON_TICKS / 36);
      expect(track.every((row, i) => row.every(Number.isFinite) && (!i || row[0] > track[i - 1]![0]))).toBe(true);
    }
    const engine = runTimeline(show, 0);
    const before = engine.renderData().squares[0]!;
    expect(before.fillColor).toMatchObject({ r: 1, g: 0, b: 0 });
    const next = engine.renderData(0.5).squares;
    expect(next[0]!.fillColor.b).toBeGreaterThan(0);
    expect(next[0]!.fillColor.g).toBeLessThan(0.1);
    expect(next[4]!.fillColor).toEqual(before.fillColor);
    engine.step();
    expect(engine.renderData().squares[4]!.fillColor).toEqual(before.fillColor);
  });

  it.each([true, false])("loops without a blank frame with quad mode %s, then replays in quad", quad => {
    const engine = new ElectropaintEngine();
    const playback = new TimelinePlayback(show);
    playback.start(engine);
    const start = engine.renderData();
    expect(start.squares.map(s => s.mirrorIndex)).toEqual([0, 1, 2, 3]);
    if (!quad) engine.toggle1994Look();
    const opening = engine.renderData();
    expect(opening.squares).toHaveLength(quad ? 4 : 1);
    for (let i = 0; i < 9907; i++) {
      playback.beforeStep(engine);
      engine.step();
      playback.afterStep(engine);
    }
    expect(engine.renderData()).toEqual(opening);
    playback.start(engine);
    expect(engine.renderData()).toEqual(start);
  });

  it("keeps time across display rates and strand changes", () => {
    function frame(rate: number) {
      const engine = runTimeline(show, 0);
      let fraction = 0;
      for (let i = 0; i < 10.75 * rate; i++) {
        const update = advancePlayback(fraction, 1000 / rate, show.tickRate);
        fraction = update.fraction;
        for (let j = 0; j < update.steps; j++) engine.step();
      }
      const before = engine.renderData(fraction);
      engine.toggle1994Look();
      expect(engine.renderData(fraction).squares.length * 4).toBe(before.squares.length);
      engine.toggle1994Look();
      expect(engine.renderData(fraction)).toEqual(before);
      return before;
    }
    const first = frame(36);
    for (const rate of [60, 120]) {
      const other = frame(rate);
      expect(other.tick).toBe(first.tick);
      expect(other.squares.length).toBe(first.squares.length);
      other.squares[33]!.model.forEach((value, i) => expect(value).toBeCloseTo(first.squares[33]!.model[i]!, 9));
    }
  });
});
