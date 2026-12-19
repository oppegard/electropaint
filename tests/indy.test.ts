import { describe, expect, it, vi } from "vitest";
import { ElectropaintEngine } from "../src/engine";
import { INDY_PROFILE, indySeed } from "../src/indy";
import { transformPoint } from "../src/math";
import { indyReconstructionForMode } from "../src/reconstructed";
import { runTimeline, TimelinePlayback, validateTimeline } from "../src/timeline";
import type { RenderSquare, TimelineEventV1, TimelineV1 } from "../src/types";
import quadReference from "./fixtures/indy-quad.csv?raw";
import reference from "./fixtures/indy.csv?raw";

function show(seed: number, steps: number) {
  return runTimeline(indyReconstructionForMode("iris-gt", seed), steps);
}

function withEvents(events: TimelineEventV1[], seed = 747693121): TimelineV1 {
  return { ...indyReconstructionForMode("iris-gt", seed), events };
}

function play(timeline: TimelineV1) {
  const engine = new ElectropaintEngine();
  const playback = new TimelinePlayback(timeline);
  playback.start(engine);
  return {
    engine,
    playback,
    step() {
      playback.beforeStep(engine);
      engine.step();
      playback.afterStep(engine);
    },
  };
}

function origin(square: RenderSquare, point: [number, number, number] = [0, 0, 0]) {
  return transformPoint(square.model, point);
}

function side(square: RenderSquare): number {
  const [a, b] = [origin(square), origin(square, [1, 0, 0])];
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
}

// The distance each square moved along the trail axis relative to the default spacing.
function depthShifts(squares: RenderSquare[], reference: RenderSquare[]): number[] {
  return squares.map((square, age) => {
    const shifts = ([[0, 0, 0], [0.2, 0.2, 0]] as const).map((point) => {
      const [a, b] = [origin(square, [...point]), origin(reference[age]!, [...point])];
      return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    });
    shifts[1]!.forEach((value, axis) => expect(value).toBeCloseTo(shifts[0]![axis]!, 9));
    return Math.hypot(...shifts[0]!);
  });
}

// The roll about the x axis that carries each square of b onto the matching square of a.
function rolls(a: RenderSquare[], b: RenderSquare[]): number[] {
  expect(a).toHaveLength(b.length);
  return a.flatMap((square, age) => {
    const [p, q] = [origin(square), origin(b[age]!)];
    expect(p[0]).toBeCloseTo(q[0], 9);
    if (Math.hypot(q[1], q[2]) < 0.05) return [];
    const degrees = (Math.atan2(p[2], p[1]) - Math.atan2(q[2], q[1])) * 180 / Math.PI;
    return [((degrees % 360) + 540) % 360 - 180];
  });
}

// Truncating each angle to 0.1 degree at pose storage can move a difference by up to 0.1.
function expectRoll(a: RenderSquare[], b: RenderSquare[], degrees: number) {
  const found = rolls(a, b);
  expect(found.length).toBeGreaterThan(0);
  for (const roll of found) expect(Math.abs(((roll - degrees) % 360 + 540) % 360 - 180)).toBeLessThan(0.1 + 1e-6);
}

function offsets(a: RenderSquare[], b: RenderSquare[]): number[] {
  return a.map((square, age) => {
    const [p, q] = [origin(square), origin(b[age]!)];
    return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  });
}

function rgb(square: RenderSquare) {
  const { r, g, b } = square.fillColor;
  return [r, g, b].map(v => Math.round(v * 255));
}

function speeds(seed: number, ...changes: [number, number][]): TimelineV1 {
  return withEvents(changes.map(([tick, value]) => ({ tick, controlId: "speed.value", value })), seed);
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

  it("plays size, zoom and count events from a TimelineV1 file", () => {
    const result = validateTimeline(JSON.parse(`{
      "version": 1, "mode": "iris-gt", "tickRate": 36, "compatibilityPolicy": "corrected",
      "metadata": { "profile": "irix-indy", "seed": 747693121 },
      "loop": { "enabled": false, "startTick": 0, "endTick": 100 },
      "events": [
        { "tick": 0, "controlId": "count.value", "value": 12.9 },
        { "tick": 50, "controlId": "size.value", "value": 2.4 },
        { "tick": 60, "controlId": "count.value", "value": 127 }
      ]
    }`));
    if (!result.ok) throw new Error(result.error);
    const run = play(result.timeline);
    for (let i = 0; i < 60; i++) run.step();
    const { squares } = run.engine.renderData();
    expect(squares).toHaveLength(12);
    expect(squares.map(side).map(v => Number(v.toFixed(9)))).toEqual([...Array(10).fill(2.4), 1.2, 1.2]);
    expect(side(run.engine.renderData(0.5).squares[9]!)).toBeCloseTo(1.8, 9);
    run.step();
    expect(run.engine.renderData().squares).toHaveLength(61);
  });

  it("centers the trail on its visible spacing and carries zoom through history", () => {
    const steps = 100;
    const varying = runTimeline(withEvents([{ tick: 0, controlId: "zoom.rate", value: 0.001 }]), steps);
    const zoom = (age: number) => 0.06 + 0.001 * (steps - 1 - age);
    const ages = Array.from({ length: 40 }, (_, age) => age);
    const centered = -ages.reduce((sum, age) => sum + zoom(age), 0) / 2;
    const expected = ages.map(age => Math.abs(centered + ages.slice(0, age).reduce((sum, a) => sum + zoom(a), 0)
      - (-0.03 * 40 + 0.06 * age)));
    const shifts = depthShifts(varying.renderData().squares, runTimeline(withEvents([]), steps).renderData().squares);
    shifts.forEach((shift, age) => expect(shift).toBeCloseTo(expected[age]!, 9));

    const growing = runTimeline(withEvents([{ tick: 0, controlId: "zoom.value", value: 0.2 }]), 10);
    const growingShifts = depthShifts(growing.renderData(0.25).squares, show(747693121, 10).renderData(0.25).squares);
    growingShifts.forEach((shift, age) => expect(shift).toBeCloseTo(Math.abs(0.14 * (age - 9.25 / 2)), 9));
  });

  it("bounces size across the native IRIS GL range", () => {
    const run = play(withEvents([
      { tick: 0, controlId: "size.upper", value: 1.8 },
      { tick: 0, controlId: "size.rate", value: 0.2 },
    ]));
    const values: number[] = [];
    for (let i = 0; i < 300; i++) {
      values.push(run.engine.getControlValue("size.value") as number);
      run.step();
      expect(side(run.engine.renderData().squares[0]!)).toBeCloseTo(values[i]!, 9);
    }
    expect(values[1]! - values[0]!).toBeCloseTo(0.036, 12);
    for (let i = 0; i < 200; i++) expect(values[i + 100]).toBeCloseTo(values[i]!, 9);
    expect(Math.min(...values)).toBeLessThan(0.036);
    expect(Math.max(...values)).toBeLessThanOrEqual(1.8);
  });

  it("leaves the seeded motion unchanged when the sliders move", () => {
    const plain = play(withEvents([]));
    const moved = play(withEvents([
      { tick: 0, controlId: "count.value", value: 90 },
      { tick: 0, controlId: "size.rate", value: 1 },
      { tick: 0, controlId: "zoom.rate", value: 0.01 },
    ]));
    for (let i = 0; i < 400; i++) {
      plain.step();
      moved.step();
      const color = (s: RenderSquare) => [s.fillColor, s.outline];
      expect(moved.engine.renderData().squares.slice(0, 40).map(color))
        .toEqual(plain.engine.renderData().squares.map(color));
    }
    expect(moved.engine.captureState().reconstruction).toEqual(plain.engine.captureState().reconstruction);
  });

  it("restores the Indy sliders on automatic loops and replay", () => {
    const timeline = withEvents([
      { tick: 0, controlId: "zoom.rate", value: 0.01 },
      { tick: 2, controlId: "size.value", value: 2 },
      { tick: 5, controlId: "count.value", value: 3 },
    ], 0);
    timeline.loop = { enabled: true, startTick: 4, endTick: 8 };
    const result = validateTimeline(JSON.parse(JSON.stringify(timeline)));
    if (!result.ok) throw new Error(result.error);
    const run = play(result.timeline);
    for (let i = 0; i < 7; i++) run.step();
    expect(run.engine.renderData().squares).toHaveLength(3);
    run.step();
    const replay = runTimeline(result.timeline, 4);
    expect(run.engine.tick).toBe(4);
    expect(run.engine.renderData()).toEqual(replay.renderData());
    expect(run.engine.captureState().sliders).toEqual(replay.captureState().sliders);
    run.playback.start(run.engine);
    expect(["count", "size", "zoom"].map(id => run.engine.getControlValue(`${id}.value`))).toEqual([40, 1.2, 0.06]);
    expect(run.engine.getControlValue("size.lower")).toBe(0);
  });

  it("draws 127 ages from the wrapped 128-slot history", () => {
    const run = play(withEvents([{ tick: 0, controlId: "count.value", value: 127 }]));
    const color = (s: RenderSquare) => s.fillColor;
    let newest: RenderSquare[][] = [];
    for (let i = 0; i < 300; i++) {
      run.step();
      if (run.engine.tick === 300 - 126) newest = [run.engine.renderData(), run.engine.renderData(0.5)].map(d => d.squares);
    }
    const oldest = [run.engine.renderData(), run.engine.renderData(0.5)].map(d => d.squares);
    for (const [view, squares] of oldest.entries()) {
      expect(squares).toHaveLength(127);
      expect(color(squares[126]!)).toEqual(color(newest[view]![0]!));
    }
  });

  it("turns the whole form by the manual wheel in degrees per step", () => {
    const plain = play(withEvents([]));
    const zero = play(withEvents([{ tick: 100, controlId: "wheel.value", value: 0 }]));
    const turned = play(withEvents([
      { tick: 100, controlId: "wheel.value", value: 0 },
      { tick: 110, controlId: "wheel.value", value: 2 },
      { tick: 120, controlId: "wheel.value", value: -3 },
    ]));
    const rated = play(withEvents([{ tick: 100, controlId: "wheel.rate", value: 0.5 }]));
    let rateTurn = 0;
    for (let tick = 0; tick < 140; tick++) {
      const rate = rated.engine.getControlValue("wheel.value") as number;
      for (const run of [plain, zero, turned, rated]) run.step();
      if (tick >= 100) rateTurn -= rate;
      const expected = tick < 110 ? 0 : tick < 120 ? -2 * (tick - 109) : -20 + 3 * (tick - 119);
      const zeroSquares = zero.engine.renderData().squares;
      expectRoll(turned.engine.renderData().squares, zeroSquares, expected);
      expectRoll(rated.engine.renderData().squares, zeroSquares, rateTurn);
      if (tick < 100) expect(zero.engine.renderData()).toEqual(plain.engine.renderData());
    }
    expect(rateTurn).toBeCloseTo(-0.5 * 39 * 40 / 2, 9);
    // An explicit zero holds the angle while the seeded wheel keeps turning.
    expect(zero.engine.renderData()).not.toEqual(plain.engine.renderData());
    expect(rolls(zero.engine.renderData().squares, plain.engine.renderData().squares)[0]).not.toBeCloseTo(0, 1);
    // Between steps the turn interpolates from the previous pose.
    expectRoll(turned.engine.renderData(0.5).squares, zero.engine.renderData(0.5).squares, -20 + 3 * 20 - 1.5);
  });

  it("returns the wheel to the continuing seeded angle on reset", () => {
    const plain = play(withEvents([]));
    const turned = play(withEvents([
      { tick: 100, controlId: "wheel.value", value: 7 },
      { tick: 100, controlId: "wheel.rate", value: 1 },
      { tick: 120, controlId: "wheel.reset", value: true },
    ]));
    for (let i = 0; i < 121; i++) {
      plain.step();
      turned.step();
    }
    expect(turned.engine.renderData()).toEqual(plain.engine.renderData());
    expect(turned.engine.renderData(0.5)).not.toEqual(plain.engine.renderData(0.5));
    expect(["value", "lower", "upper", "rate", "mode", "sense"].map(f => turned.engine.getControlValue(`wheel.${f}`)))
      .toEqual([0, -60, 60, 0, "bounce", 1]);
    plain.step();
    turned.step();
    expect(turned.engine.renderData(0.5)).toEqual(plain.engine.renderData(0.5));
  });

  it("places the manual arm on new poses only", () => {
    const at = (value: number) => runTimeline(withEvents([{ tick: 100, controlId: "arm.value", value }]), 110);
    const [plain, near, far] = [show(747693121, 110), at(1), at(2.5)];
    const squares = (engine: ElectropaintEngine, fraction = 1) => engine.renderData(fraction).squares;
    expect(squares(near).slice(10)).toEqual(squares(plain).slice(10));
    offsets(squares(near).slice(0, 10), squares(plain)).forEach(offset => expect(offset).toBeGreaterThan(0));
    offsets(squares(far), squares(near)).forEach((offset, age) => expect(offset).toBeCloseTo(age < 10 ? 1.5 : 0, 9));
    offsets(squares(far, 0.5), squares(near, 0.5))
      .forEach((offset, age) => expect(offset).toBeCloseTo(age < 9 ? 1.5 : age === 9 ? 0.75 : 0, 9));
  });

  it("bounces a manual arm rate across 0..3 and resets it completely", () => {
    const held = play(withEvents([{ tick: 50, controlId: "arm.value", value: 0 }]));
    const swept = play(withEvents([
      { tick: 50, controlId: "arm.rate", value: 0.25 },
      { tick: 115, controlId: "arm.reset", value: true },
    ]));
    const plain = play(withEvents([]));
    const values: number[] = [];
    for (let tick = 0; tick < 90; tick++) {
      if (tick >= 50) values.push(swept.engine.getControlValue("arm.value") as number);
      for (const run of [held, swept, plain]) run.step();
    }
    expect(values).toEqual(values.map((_, i) => 3 - Math.abs(3 - (0.25 * i) % 6)));
    offsets(swept.engine.renderData().squares, held.engine.renderData().squares)
      .forEach((offset, age) => expect(offset).toBeCloseTo(values[39 - age]!, 9));
    while (swept.engine.tick < 115) for (const run of [swept, plain]) run.step();
    expect(swept.engine.getControlValue("arm.sense")).toBe(-1);
    for (const run of [swept, plain]) run.step();
    expect(["value", "lower", "upper", "rate", "mode", "sense"].map(f => swept.engine.getControlValue(`arm.${f}`)))
      .toEqual([0, 0, 3, 0, "bounce", 1]);
    const [after, seeded] = [swept, plain].map(run => run.engine.renderData().squares.slice(0, 2));
    expect(after![0]).toEqual(seeded![0]);
    expect(after![1]).not.toEqual(seeded![1]);
  });

  it("keeps the seeded draws and colors under manual wheel and arm", () => {
    const plain = play(withEvents([]));
    const bounded = play(withEvents([
      { tick: 0, controlId: "arm.upper", value: 1.4 },
      { tick: 0, controlId: "arm.mode", value: "wrap" },
      { tick: 0, controlId: "wheel.lower", value: 10 },
    ]));
    const moved = play(withEvents([
      { tick: 10, controlId: "wheel.value", value: 3 },
      { tick: 20, controlId: "arm.rate", value: 0.3 },
      { tick: 200, controlId: "wheel.reset", value: true },
      { tick: 300, controlId: "arm.reset", value: true },
    ]));
    const color = (s: RenderSquare) => [s.fillColor, s.outline];
    for (let i = 0; i < 400; i++) {
      for (const run of [plain, bounded, moved]) run.step();
      expect(bounded.engine.renderData()).toEqual(plain.engine.renderData());
      expect(moved.engine.renderData().squares.map(color)).toEqual(plain.engine.renderData().squares.map(color));
    }
    expect(moved.engine.renderData()).toEqual(plain.engine.renderData());
    expect(moved.engine.captureState().reconstruction).toEqual(plain.engine.captureState().reconstruction);
  });

  it("starts the wheel and arm automatic on replay and loops", () => {
    const manual = (tick: number) => [
      { tick, controlId: "wheel.value", value: 2 },
      { tick, controlId: "arm.value", value: 1.5 },
    ];
    const early = withEvents(manual(2), 0);
    early.loop = { enabled: true, startTick: 4, endTick: 8 };
    const run = play(early);
    for (let i = 0; i < 8; i++) run.step();
    expect(run.engine.tick).toBe(4);
    expect(run.engine.renderData()).toEqual(runTimeline(early, 4).renderData());

    const late = withEvents(manual(6), 0);
    late.loop = { enabled: true, startTick: 4, endTick: 10 };
    const looped = play(late);
    for (let i = 0; i < 10; i++) looped.step();
    expect(looped.engine.tick).toBe(4);
    expect(looped.engine.renderData()).toEqual(show(0, 4).renderData());
    looped.step();
    looped.step();
    expect(looped.engine.renderData()).toEqual(show(0, 6).renderData());
    looped.step();
    expect(looped.engine.renderData()).toEqual(runTimeline(late, 7).renderData());
    expect(looped.engine.renderData()).not.toEqual(show(0, 7).renderData());
    looped.playback.start(looped.engine);
    for (let i = 0; i < 5; i++) looped.engine.step();
    expect(looped.engine.renderData()).toEqual(show(0, 5).renderData());
  });

  it("matches IRIX 5.3 square corners after a quarter step and two full steps", () => {
    const { squares } = runTimeline(speeds(1263906658, [90, 0.25], [91, 1]), 93).renderData();
    const near = origin(squares[0]!);
    const far = origin(squares[39]!, [0.2, 0.2, 0]);
    [-0.70933062, 0.62156213, -0.37059792].forEach((v, i) => expect(near[i]).toBeCloseTo(v, 5));
    [0.41476787, -0.16834815, 1.42840333].forEach((v, i) => expect(far[i]).toBeCloseTo(v, 5));
  });

  it("folds lightness across a large downward transition in IRIX 5.3", () => {
    const run = runTimeline(speeds(683290895, [1442, 0.25], [1443, 1]), 1445);
    expect(rgb(run.renderData().squares[0]!)).toEqual([243, 214, 255]);
  });

  it("blends hue along the shorter arc between frames", () => {
    const squares = show(1263906658, 94).renderData(0.25).squares;
    expect(rgb(squares[0]!)).toEqual([0, 205, 20]);
  });

  it.each([
    { seed: 1263906658, tick: 90, green: [0, 205, 20] },
    { seed: 1137970187, tick: 384, green: [0, 238, 35] },
  ])("carries the IRIX 5.3 quarter-step fill through all 40 ages for seed $seed", ({ seed, tick, green }) => {
    const run = play(speeds(seed, [tick, 0.25], [tick + 1, 1]));
    const draws: [number, number][] = [];
    const first = tick + 3;
    while (run.engine.tick < first + 60) {
      run.step();
      run.engine.renderData().squares.forEach((square, age) => {
        if (rgb(square).every((v, i) => v === green[i])) draws.push([run.engine.tick, age]);
      });
    }
    expect(draws).toEqual(Array.from({ length: 40 }, (_, age) => [first + age, age]));
    expect(run.engine.captureState().reconstruction).toEqual(show(seed, first + 60).captureState().reconstruction);
  });

  it("distinguishes whole and half steps at the same hue jump", () => {
    const half = runTimeline(speeds(1263906658, [90, 0.5], [91, 1]), 93);
    expect(rgb(show(1263906658, 93).renderData().squares[0]!)).toEqual([81, 204, 0]);
    expect(rgb(half.renderData().squares[0]!)).toEqual([0, 206, 122]);
  });

  it("restores speed defaults without discarding the fractional position", () => {
    const run = runTimeline(withEvents([
      { tick: 90, controlId: "speed.value", value: 0.2 },
      { tick: 90, controlId: "speed.mode", value: "wrap" },
      { tick: 90, controlId: "speed.rate", value: 0.25 },
      { tick: 91, controlId: "speed.reset", value: true },
    ], 1263906658), 93);
    expect(run.captureState().sliders.speed).toEqual(show(1263906658, 0).captureState().sliders.speed);
    expect(rgb(run.renderData().squares[0]!)).toEqual([0, 205, 20]);
  });

  it("keeps the previous draw intact at fractional speeds and rounds each advance to single precision", () => {
    const run = play(speeds(432, [0, 0.1]));
    for (let i = 0; i < 49; i++) run.step();
    const previous = run.engine.renderData().squares;
    run.step();
    expect(run.engine.renderData(0).squares).toEqual(previous);
    expect(rgb(run.engine.renderData().squares[0]!)).toEqual([239, 73, 255]);
    expect(run.engine.tick).toBe(50);
  });

  it("holds a whole trail position at zero speed while the seeded draws continue", () => {
    const run = play(speeds(0, [10, 0], [20, 1]));
    for (let i = 0; i < 10; i++) run.step();
    const held = run.engine.renderData().squares;
    for (let i = 0; i < 10; i++) {
      run.step();
      expect(run.engine.renderData(0).squares).toEqual(held);
      expect(run.engine.renderData().squares).toEqual(held);
    }
    expect(run.engine.captureState().reconstruction).toEqual(show(0, 20).captureState().reconstruction);
    run.step();
    expect(run.engine.renderData().squares).toHaveLength(11);
  });

  it("moves the trail half a position per step at half speed", () => {
    const run = play(speeds(0, [10, 0.5]));
    for (let i = 0; i < 11; i++) run.step();
    const halfway = run.engine.renderData().squares;
    const smooth = show(0, 11).renderData(0.5).squares;
    expect(halfway.slice(1, 10).map(rgb)).toEqual(smooth.slice(1, 10).map(rgb));
    expect(run.engine.renderData(0).squares).toEqual(show(0, 10).renderData().squares);
    run.step();
    expect(run.engine.renderData().squares).toHaveLength(11);
  });

  it("uses the IRIX 5.3 modulation order when speed itself has a rate", () => {
    const run = play(withEvents([
      { tick: 0, controlId: "speed.value", value: 0.5 },
      { tick: 0, controlId: "speed.rate", value: 0.25 },
      { tick: 0, controlId: "size.rate", value: 0.2 },
      { tick: 0, controlId: "zoom.rate", value: 0.01 },
    ], 432));
    run.step();
    expect(run.engine.getControlValue("size.value")).toBeCloseTo(1.3);
    expect(run.engine.getControlValue("speed.value")).toBe(0.625);
    expect(run.engine.getControlValue("zoom.value")).toBeCloseTo(0.06625, 6);
    expect(rgb(run.engine.renderData().squares[0]!)).toEqual([255, 100, 97]);
    run.step();
    expect(run.engine.getControlValue("speed.value")).toBe(0.78125);
    expect(run.engine.getControlValue("size.value")).toBeCloseTo(1.425, 6);
  });

  it("scales the slider modulation and the manual wheel by speed", () => {
    const half = (wheel: number) => play(withEvents([
      { tick: 0, controlId: "speed.value", value: 0.5 },
      { tick: 0, controlId: "size.rate", value: 0.2 },
      { tick: 0, controlId: "wheel.value", value: wheel },
    ], 0));
    const [turned, still] = [half(2), half(0)];
    for (let i = 0; i < 4; i++) { turned.step(); still.step(); }
    expect(turned.engine.getControlValue("size.value")).toBeCloseTo(1.6, 9);
    expectRoll(turned.engine.renderData().squares, still.engine.renderData().squares, -4);
  });

  it("draws 127 ages from the 128-slot history between positions", () => {
    const run = play(withEvents([
      { tick: 0, controlId: "count.value", value: 127 },
      { tick: 140, controlId: "speed.value", value: 0.25 },
      { tick: 141, controlId: "speed.value", value: 1 },
    ], 0));
    let newest: RenderSquare[][] = [];
    for (let i = 0; i < 300; i++) {
      run.step();
      if (run.engine.tick === 300 - 126) newest = [run.engine.renderData(), run.engine.renderData(0)].map(d => d.squares);
    }
    const oldest = [run.engine.renderData(), run.engine.renderData(0)].map(d => d.squares);
    for (const [view, squares] of oldest.entries()) {
      expect(squares).toHaveLength(127);
      expect(squares[126]!.fillColor).toEqual(newest[view]![0]!.fillColor);
    }
  });

  it("starts each loop and replay at a whole position", () => {
    const timeline = speeds(0, [6, 0.25], [7, 1]);
    timeline.loop = { enabled: true, startTick: 4, endTick: 10 };
    const looped = play(timeline);
    for (let i = 0; i < 9; i++) looped.step();
    expect(looped.engine.renderData().squares[0]!.fillColor).toEqual(show(0, 10).renderData(0.25).squares[0]!.fillColor);
    looped.step();
    expect(looped.engine.tick).toBe(4);
    expect(looped.engine.renderData()).toEqual(show(0, 4).renderData());
    looped.playback.start(looped.engine);
    for (let i = 0; i < 5; i++) looped.step();
    expect(looped.engine.renderData()).toEqual(show(0, 5).renderData());
  });
});
