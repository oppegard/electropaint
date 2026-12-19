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
  // Manual wheel and arm sliders. Undefined leaves the seeded motion in control.
  readonly wheel?: number;
  readonly arm?: number;
}

export const INDY_SETTINGS: IndySettings = { count: MELLO_VISIBLE_COUNT, size: 1.2, zoom: 0.06 };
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
  wheel: number;
  hue: number;
  light: number;
  outline: boolean;
  size: number;
  zoom: number;
}

const angle = (degrees: number) => Math.trunc(degrees * 10) / 10;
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
  private readonly poses: Pose[] = [];
  private readonly flipPhase = { deadline: 1, nextFast: false };
  private readonly spinPhase = { deadline: 1, nextFast: false };
  private random: bigint;
  private steps = 0;
  private spin = 0;
  private flip = 0;
  private wheel = 0;
  // The displayed wheel angle. It follows the seeded wheel unless a manual wheel turns it.
  private shownWheel = 0;
  private single = true;
  private count = INDY_SETTINGS.count;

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

  step(settings: IndySettings = INDY_SETTINGS): void {
    const c = this.controls;
    const { spin, flip } = this;
    const arm = settings.arm ?? c.arm.value, wrist = c.wrist.value, twist = angle(c.twist.value);
    const hue = c.hue.value, light = c.light.value;
    this.changePhase(this.flipPhase, "flip");
    this.changePhase(this.spinPhase, "spin");
    for (const actuator of Object.values(c)) this.advance(actuator);
    this.wheel = f32(this.wheel - c.wheel.value) % 360;
    this.shownWheel = settings.wheel === undefined ? this.wheel : f32(this.shownWheel - settings.wheel) % 360;
    this.spin = f32(spin + c.spin.value) % 360;
    this.flip = f32(flip + c.flip.value) % 360;
    // A new count applies to the whole trail; size and zoom travel with each pose.
    this.count = Math.trunc(Math.min(MELLO_HISTORY_LENGTH - 1, Math.max(1, settings.count)));
    // The new wheel and outline apply to the preceding history sample.
    this.poses[this.steps % MELLO_HISTORY_LENGTH] = {
      arm, wrist, twist, hue, light, wheel: angle(this.shownWheel), outline: c.outline.value > 0.5,
      size: settings.size, zoom: settings.zoom,
      spin: angle(f32(this.spin - spin) > 180 ? f32(spin + 360) : spin),
      flip: angle(f32(this.flip - flip) > 180 ? f32(flip + 360) : flip),
    };
    this.steps++;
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

  private sample(age: number, t: number): Pose {
    const i = this.steps - age - 1;
    const b = this.poses[i % MELLO_HISTORY_LENGTH]!;
    if (!i || t >= 1) return b;
    const a = this.poses[(i - 1) % MELLO_HISTORY_LENGTH]!;
    if (t === 0) return a;
    return {
      arm: twixt(b.arm, a.arm, t), wrist: twixt(b.wrist, a.wrist, t),
      spin: foldTwixt(b.spin, a.spin, t, 360), flip: foldTwixt(b.flip, a.flip, t, 360),
      twist: twixt(b.twist, a.twist, t), wheel: foldTwixt(b.wheel, a.wheel, t, 360),
      hue: twixt(b.hue, a.hue, t), light: twixt(b.light, a.light, t), outline: a.outline,
      size: twixt(b.size, a.size, t), zoom: twixt(b.zoom, a.zoom, t),
    };
  }

  renderData(mode: ElectropaintMode, compatibilityPolicy: CompatibilityPolicy, tick: number, fraction = 1): RenderData {
    const squares: RenderSquare[] = [];
    const t = Math.min(1, Math.max(0, fraction));
    const count = Math.min(this.steps, this.count);
    const growing = this.steps > 1 && this.steps <= this.count;
    const poses = Array.from({ length: count }, (_, age) => this.sample(age, t));
    const grown = (age: number) => (growing && age === count - 1 ? t : 1);
    const wheel = rotationX(poses[0]?.wheel ?? 0);
    // Center the trail on the sum of its visible spacing.
    let z = -poses.reduce((sum, p, age) => sum + p.zoom * grown(age), 0) / 2;
    let turn = 0;
    for (const [age, p] of poses.entries()) {
      if (!grown(age)) break;
      const size = p.size * grown(age);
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
