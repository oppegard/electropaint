// David Tristram's IRIS GL mello. See docs/irix-timing.md for Michael
// Stromberg's IRIX traces and the matching native implementation in EPIndy.c.
import { foldTwixt, hlsToRgb, multiply, rotationX, rotationY, rotationZ, scaling, translation, twixt } from "./math";
import { MELLO_HISTORY_LENGTH, MELLO_VISIBLE_COUNT } from "./mello";
import type { CompatibilityPolicy, ElectropaintMode, RenderData, RenderSquare } from "./types";

export const INDY_PROFILE = "irix-indy";
const f32 = Math.fround;

// The control panel values sampled by one IRIS GL step.
export interface IndySettings {
  readonly count: number;
  readonly size: number;
  readonly zoom: number;
  readonly speed?: number;
  // Manual wheel and arm sliders. Undefined leaves the seeded motion in control.
  readonly wheel?: number;
  readonly arm?: number;
}

const DEFAULT_SPEED = 1;
export const INDY_SETTINGS: IndySettings = { count: MELLO_VISIBLE_COUNT, size: 1.2, zoom: 0.06, speed: DEFAULT_SPEED };
// IRIS GL's size slider starts at 0; the live slider keeps its 0.1 floor.
export const INDY_SIZE_MIN = 0;

export function isIndySeed(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0xffffffff;
}

export function indySeed(parameter: string | null): number {
  const value = Number(parameter);
  return parameter && /^\d+$/.test(parameter) && isIndySeed(value)
    ? value : Math.floor(Date.now() / 1000) >>> 0;
}

function control(low: number, high: number, duration: number, initial = 0) {
  return { low: f32(low), high: f32(high), duration, value: f32(initial), target: 0, delta: 0, moving: false };
}

interface Phase {
  deadline: number;
  nextFast: boolean;
}

interface Pose {
  arm: number;
  wrist: number;
  spin: number;
  flip: number;
  twist: number;
  hue: number;
  light: number;
  outline: boolean;
  size: number;
  zoom: number;
}

interface TrailFrame {
  cursor: number;
  phase: number;
  count: number;
  wheel: number;
  endpoint: Pose;
}

const angle = (degrees: number) => Math.trunc(degrees * 10) / 10;
const emptyPose: Pose = {
  arm: 0, wrist: 0, spin: 0, flip: 0, twist: 0, hue: 0, light: 0, outline: false, size: 0, zoom: 0,
};

function blendPose(a: Pose, b: Pose, t: number): Pose {
  if (t === 0) return a;
  if (t === 1) return b;
  return {
    arm: twixt(b.arm, a.arm, t), wrist: twixt(b.wrist, a.wrist, t),
    spin: foldTwixt(b.spin, a.spin, t, 360), flip: foldTwixt(b.flip, a.flip, t, 360),
    twist: twixt(b.twist, a.twist, t), outline: a.outline,
    hue: foldTwixt(b.hue % 1, a.hue % 1, t, 1), light: foldTwixt(b.light, a.light, t, 1),
    size: twixt(b.size, a.size, t), zoom: twixt(b.zoom, a.zoom, t),
  };
}

const mirrors = [scaling(1, 1, 1), scaling(1, -1, 1), scaling(-1, 1, 1), scaling(-1, -1, 1)];

export class IndyReconstruction {
  // IRIS GL consumes random draws in this order. Preserve each float store.
  private readonly controls = {
    outline: control(0.2, 1, 5000, 1),
    twist: control(-200, 200, 2250, 60),
    wheel: control(-0.137, 0.137, 120),
    spin: control(-0.23, 0.23, 100),
    flip: control(-2, 2, 50),
    arm: control(-2, 2, 90),
    wrist: control(-1.5, 1.5, 160),
    hue: control(0.544053, 1.295, 60, 1.01),
    light: control(0, 1, 80, 0.5),
  };
  private readonly history: Pose[] = [];
  private current: TrailFrame = { cursor: 0, phase: 0, count: 0, wheel: 0, endpoint: emptyPose };
  private previous = this.current;
  private readonly flipPhase = { deadline: 1, nextFast: false };
  private readonly spinPhase = { deadline: 1, nextFast: false };
  private random: bigint;
  private steps = 0;
  private spin = 0;
  private flip = 0;
  private seededWheel = 0;
  private single = true;

  constructor(private readonly seed: number) {
    this.random = (BigInt(seed) << 16n) | 0x330en;
  }

  private uniform(): number {
    this.random = (this.random * 0x5deece66dn + 11n) & 0xffffffffffffn;
    return Number(this.random) / 2 ** 48;
  }

  private delay(): number {
    return f32(Math.expm1(this.uniform()) / Math.expm1(1));
  }

  private changePhase(phase: Phase, id: "flip" | "spin"): void {
    const c = this.controls[id];
    while (phase.deadline < this.steps + 2.5) {
      const fast = phase.nextFast;
      phase.nextFast = !fast;
      c.high = id === "flip" ? (fast ? 10 : 2) : f32(fast ? 5.23 : 0.23);
      c.low = -c.high;
      c.duration = id === "flip" ? 50 : (fast ? 40 : 100);
      const length = id === "flip" ? (fast ? 220 : 1200) : (fast ? 200 : 1000);
      const next = phase.deadline + 2 * this.delay() * length;
      phase.deadline = next < 2 ** 24 ? f32(next) : next;
    }
  }

  private advance(c: ReturnType<typeof control>): void {
    if (!c.moving) {
      const u = f32(this.uniform());
      c.target = f32(f32(c.high * u) + (1 - u) * c.low);
      // The original duration expression draws twice unless clamped.
      const span = 2 * c.duration;
      const duration = span * this.delay() < 1 ? 1 : span * this.delay();
      c.delta = f32(f32(c.target - c.value) / duration);
      c.moving = true;
    }
    c.value = f32(c.value + c.delta);
    if (c.delta > 0 ? c.value > c.target : c.value < c.target) {
      c.value = c.target;
      c.moving = false;
    }
  }

  private pose(settings: IndySettings): Pose {
    const c = this.controls;
    return {
      arm: settings.arm ?? c.arm.value, wrist: c.wrist.value, twist: c.twist.value,
      spin: this.spin, flip: this.flip, hue: c.hue.value, light: c.light.value,
      size: settings.size, zoom: settings.zoom, outline: c.outline.value > 0.5,
    };
  }

  step(settings: IndySettings = INDY_SETTINGS): void {
    const c = this.controls;
    const speed = f32(settings.speed ?? DEFAULT_SPEED);
    let { cursor, phase } = this.current;
    phase = f32(phase + speed);
    const entering = phase >= 1 ? this.pose(settings) : undefined;
    this.changePhase(this.flipPhase, "flip");
    this.changePhase(this.spinPhase, "spin");
    for (const actuator of Object.values(c)) this.advance(actuator);
    this.seededWheel = f32(this.seededWheel - f32(c.wheel.value * speed)) % 360;
    const wheel = settings.wheel === undefined
      ? this.seededWheel : f32(this.current.wheel - settings.wheel * speed) % 360;
    if (entering) {
      phase--;
      this.spin = f32(this.spin + c.spin.value) % 360;
      this.flip = f32(this.flip + c.flip.value) % 360;
      entering.outline = c.outline.value > 0.5;
      if (f32(this.spin - entering.spin) > 180) entering.spin = f32(entering.spin + 360);
      if (f32(this.flip - entering.flip) > 180) entering.flip = f32(entering.flip + 360);
      this.history[cursor % MELLO_HISTORY_LENGTH] = entering;
      cursor++;
    }
    const limit = Math.trunc(Math.min(MELLO_HISTORY_LENGTH - 1, Math.max(1, settings.count)));
    const count = Math.min(limit, cursor + Math.ceil(phase));
    this.previous = this.current;
    this.current = { cursor, phase, count, wheel, endpoint: this.pose(settings) };
    this.steps++;
  }

  private sample(frame: TrailFrame, age: number): Pose {
    const index = frame.cursor - age - 1;
    const older = index < 0 ? emptyPose : this.history[index % MELLO_HISTORY_LENGTH]!;
    const newer = age === 0 ? frame.endpoint : this.history[(index + 1) % MELLO_HISTORY_LENGTH]!;
    const p = blendPose(older, newer, frame.phase);
    return { ...p, spin: angle(f32(p.spin)), flip: angle(f32(p.flip)), twist: angle(f32(p.twist)) };
  }

  private displayPose(age: number, t: number): Pose {
    if (t === 0) return this.sample(this.previous, age);
    const p = this.sample(this.current, age);
    if (t === 1) return p;
    if (age >= this.previous.cursor + this.previous.phase) {
      return { ...p, size: p.size * t, zoom: p.zoom * t };
    }
    return blendPose(this.sample(this.previous, age), p, t);
  }

  get shippedLook(): boolean {
    return this.single;
  }

  toggleShippedLook(): boolean {
    this.single = !this.single;
    return this.single;
  }

  captureState() {
    return { seed: this.seed, steps: this.steps, single: this.single, random: Number(this.random) };
  }

  renderData(mode: ElectropaintMode, compatibilityPolicy: CompatibilityPolicy, tick: number, fraction = 1): RenderData {
    const squares: RenderSquare[] = [];
    const t = this.steps <= 1 ? 1 : Math.min(1, Math.max(0, fraction));
    const count = t === 0 ? this.previous.count : this.current.count;
    const poses = Array.from({ length: count }, (_, age) => this.displayPose(age, t));
    const before = angle(this.previous.wheel), after = angle(this.current.wheel);
    const wheel = rotationX(t === 1 ? after : t === 0 ? before : foldTwixt(after, before, t, 360));
    let z = -poses.reduce((sum, p) => sum + p.zoom, 0) / 2;
    let turn = 0;
    for (const p of poses) {
      const size = p.size;
      const chain = multiply(multiply(wheel, translation(0, 0, z)), rotationZ(turn));
      let local = multiply(rotationZ(p.spin), translation(0, p.arm, 0));
      local = multiply(local, rotationY(p.flip));
      local = multiply(local, translation(p.wrist - 0.1 * size, -0.1 * size, 0));
      local = multiply(local, scaling(size, size, 1));
      const fillColor = hlsToRgb(p.hue, p.light, 1);
      const { r, g, b } = fillColor;
      const outlineColor = { r: 1 - r, g: 1 - g, b: 1 - b, a: 1 };
      for (const [mirrorIndex, mirror] of mirrors.entries()) {
        squares.push({
          model: multiply(mirrorIndex ? multiply(chain, mirror) : chain, local),
          fill: true, outline: p.outline, fatLine: false, fillColor, outlineColor,
          ambient: 0, shiny: 1, mirrorIndex,
        });
        if (this.single) break;
      }
      turn += p.twist + (this.single ? 0 : 180);
      z += p.zoom;
    }
    return {
      mode, compatibilityPolicy, tick, squares, ribbons: [],
      background: { r: 0, g: 0, b: 0, a: 1 },
      smear: false, smooth: false, fade: false, depth: false, lighting: false, ribbonMode: false,
      camera: { fovDegrees: 30, distance: 10, flipY: false },
    };
  }
}
