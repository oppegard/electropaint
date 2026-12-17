import { JON_PROFILE, JON_TICKS } from "./jon-lin";
import { INDY_PROFILE, indySeed } from "./indy";
import type { ElectropaintMode, TimelineV1 } from "./types";
import { IAMRALPHT_PROFILE } from "./iamralpht";
import { MELLO_PROFILE, MELLO_TICK_RATE } from "./mello";

export const CLASSIC_RECONSTRUCTION: TimelineV1 = {
  version: 1,
  mode: "classic",
  tickRate: 60,
  compatibilityPolicy: "corrected",
  metadata: {
    title: "Classic reconstructed showcase",
    reconstructed: true,
  },
  loop: { enabled: true, startTick: 0, endTick: 1440 },
  events: [
    { tick: 0, controlId: "position.x", value: -0.18 },
    { tick: 0, controlId: "arm.value", value: 0.45 },
    { tick: 0, controlId: "wrist.value", value: 0.65 },
    { tick: 0, controlId: "size.value", value: 1.8 },
    { tick: 0, controlId: "spin.value", value: 7.5 },
    { tick: 0, controlId: "flip.value", value: 4.25 },
    { tick: 0, controlId: "twist.value", value: 7 },
    { tick: 0, controlId: "wheel.value", value: 4 },
    { tick: 0, controlId: "map-rate.value", value: 2.3 },
    { tick: 0, controlId: "map-range.value", value: 4.5 },
    { tick: 0, controlId: "outline", value: true },
    { tick: 180, controlId: "arm.rate", value: 0.32 },
    { tick: 180, controlId: "arm.upper", value: 1.4 },
    { tick: 300, controlId: "position.y", value: 0.2 },
    { tick: 420, controlId: "fat-lines", value: true },
    { tick: 660, controlId: "fade", value: true },
    { tick: 840, controlId: "smooth", value: true },
    { tick: 1020, controlId: "fill", value: false },
    { tick: 1140, controlId: "fill", value: true },
    { tick: 1140, controlId: "smooth", value: false },
    { tick: 1140, controlId: "fade", value: false },
  ],
};

export const IRIS_GT_RECONSTRUCTION: TimelineV1 = {
  version: 1,
  mode: "iris-gt",
  tickRate: 60,
  compatibilityPolicy: "corrected",
  metadata: {
    title: "IRIS_GT reconstructed showcase",
    reconstructed: true,
  },
  loop: { enabled: true, startTick: 0, endTick: 1440 },
  events: [
    { tick: 0, controlId: "arm.value", value: 0.5 },
    { tick: 0, controlId: "wrist.value", value: 0.55 },
    { tick: 0, controlId: "size.value", value: 1.65 },
    { tick: 0, controlId: "spin.value", value: 7 },
    { tick: 0, controlId: "flip.value", value: 5 },
    { tick: 0, controlId: "twist.value", value: 8 },
    { tick: 0, controlId: "wheel.value", value: 3.5 },
    { tick: 0, controlId: "hue-0.value", value: 0.04 },
    { tick: 0, controlId: "hue-0.rate", value: 0.04 },
    { tick: 0, controlId: "lightness-0.value", value: 0.48 },
    { tick: 0, controlId: "outline", value: true },
    { tick: 180, controlId: "alpha-0", value: 0.72 },
    { tick: 540, controlId: "lighting", value: true },
    { tick: 540, controlId: "ambient.value", value: 0.22 },
    { tick: 540, controlId: "shiny.value", value: 0.8 },
    { tick: 660, controlId: "depth", value: true },
    { tick: 780, controlId: "ribbons", value: true },
    { tick: 960, controlId: "ribbons", value: false },
    { tick: 1080, controlId: "smooth", value: true },
    { tick: 1200, controlId: "smooth", value: false },
  ],
};

export function reconstructionForMode(mode: ElectropaintMode): TimelineV1 {
  return mode === "classic" ? CLASSIC_RECONSTRUCTION : IRIS_GT_RECONSTRUCTION;
}

export function iamralphtReconstructionForMode(mode: ElectropaintMode): TimelineV1 {
  return {
    version: 1,
    mode,
    tickRate: 60,
    compatibilityPolicy: "corrected",
    metadata: {
      title: "Elektropaint.js screensaver reconstruction",
      reconstructed: true,
      profile: IAMRALPHT_PROFILE,
    },
    loop: { enabled: false, startTick: 0, endTick: Number.MAX_SAFE_INTEGER },
    events: [],
  };
}

export function melloReconstructionForMode(mode: ElectropaintMode = "iris-gt"): TimelineV1 {
  return {
    version: 1,
    mode,
    tickRate: MELLO_TICK_RATE,
    compatibilityPolicy: "corrected",
    metadata: {
      title: "Electropaint 1994 default script",
      reconstructed: true,
      profile: MELLO_PROFILE,
    },
    loop: { enabled: false, startTick: 0, endTick: Number.MAX_SAFE_INTEGER },
    events: [],
  };
}

export function indyReconstructionForMode(mode: ElectropaintMode = "iris-gt", seed = indySeed(null)): TimelineV1 {
  return {
    ...melloReconstructionForMode(mode),
    metadata: { title: "IRIX Indy · mello", reconstructed: true, profile: INDY_PROFILE, seed },
  };
}

export function jonLinReconstructionForMode(mode: ElectropaintMode = "iris-gt"): TimelineV1 {
  return {
    ...melloReconstructionForMode(mode),
    metadata: { title: "Jon Lin · reconstructed", reconstructed: true, profile: JON_PROFILE },
    loop: { enabled: true, startTick: 0, endTick: JON_TICKS },
  };
}
