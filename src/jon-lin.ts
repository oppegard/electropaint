import { appendIndySquares, indyFrame, type IndySquarePose } from "./indy";
import { motion, palette, view } from "./jon-lin-cues";
import { rotationX } from "./math";
import { MELLO_TICK_RATE } from "./mello";
import type { CompatibilityPolicy, ElectropaintMode, RenderData, RenderSquare } from "./types";

export const JON_PROFILE = "jon-lin-quad-v1";
// Source frames 38 through 8293 inclusive at 30 fps.
export const JON_TICKS = Math.round(8256 * MELLO_TICK_RATE / 30);

function sample<Row extends [number, ...number[]]>(track: readonly Row[], seconds: number): Row {
  let lo = 0;
  let hi = track.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (track[mid]![0] <= seconds) lo = mid;
    else hi = mid;
  }
  const a = track[lo]!;
  const b = track[hi]!;
  const f = Math.max(0, Math.min(1, (seconds - a[0]) / (b[0] - a[0])));
  return a.map((value, i) => value + f * (b[i]! - value)) as Row;
}

interface Slot extends IndySquarePose {
  size: number;
  spacing: number;
}

function slot(seconds: number): Slot {
  const [, arm, wrist, spin, flip, twist, size, spacing] = sample(motion, seconds);
  const [, degrees, light, outline, saturation] = sample(palette, seconds);
  return {
    arm, wrist, spin, flip, twist, size, spacing, light, saturation,
    hue: ((degrees % 360) + 360) % 360 / 360,
    outline: outline >= 0.5,
  };
}

export class JonLinReconstruction {
  private steps = 0;
  shippedLook = false;

  step(): void {
    this.steps++;
  }

  toggleShippedLook(): boolean {
    this.shippedLook = !this.shippedLook;
    return this.shippedLook;
  }

  captureState() {
    return { steps: this.steps, single: this.shippedLook };
  }

  renderData(mode: ElectropaintMode, policy: CompatibilityPolicy, tick: number, fraction = 0): RenderData {
    const squares: RenderSquare[] = [];
    const time = this.steps + Math.max(0, Math.min(1, fraction));
    const [, tilt, length] = sample(view, time / MELLO_TICK_RATE);
    const wheel = rotationX(tilt);
    const count = Math.min(length, time + 1);
    const trail: Slot[] = [];
    let z = 0;
    // Each slot retains its original controls. A zoom change travels down the strand.
    for (let age = 0; age < count; age++) {
      const p = slot(Math.max(0, time - age) / MELLO_TICK_RATE);
      const weight = Math.min(1, count - age);
      p.size *= weight;
      z -= p.spacing * weight * 0.5;
      trail.push(p);
    }
    let turn = 0;
    for (const p of trail) {
      turn = appendIndySquares(squares, p, wheel, turn, z, p.size, this.shippedLook);
      z += p.spacing;
    }
    return indyFrame(squares, mode, policy, tick);
  }
}
