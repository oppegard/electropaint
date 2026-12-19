import "./styles.css";
import { controlsForMode } from "./controls";
import { ElectropaintEngine, TICK_RATE } from "./engine";
import {
  iamralphtReconstructionForMode,
  indyReconstructionForMode,
  reconstructionForMode,
} from "./reconstructed";
import { INDY_PROFILE, indySeed } from "./indy";
import { ElectropaintRenderer } from "./renderer";
import { advancePlayback, TimelinePlayback, TimelineRecorder, validateTimeline } from "./timeline";
import type {
  CompatibilityPolicy,
  ControlDefinition,
  ElectropaintMode,
  SliderControlDefinition,
  TimelineEventValue,
  TimelineV1,
} from "./types";

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("Electropaint application root is missing");

app.innerHTML = `
  <header class="masthead">
    <div>
      <p class="eyebrow">1986 / 2026</p>
      <h1>Electro<span>paint</span></h1>
      <p class="byline">by David A. Tristram · faithful browser reconstruction</p>
    </div>
    <div class="edition-switcher" aria-label="Session and historical edition">
      <label for="session">Session</label>
      <select id="session">
        <option value="mello">IRIX Indy · mello</option>
        <option value="showcase">Source showcase</option>
        <option value="elektropaintjs">Elektropaint.js screensaver</option>
        <option value="opengl" hidden>1994 OpenGL · mello</option>
        <option value="custom" hidden>Imported / custom</option>
      </select>
      <label for="mode">Edition</label>
      <select id="mode">
        <option value="classic">IRIS_4D · indexed</option>
        <option value="iris-gt" selected>IRIS_GT · RGB</option>
      </select>
      <label for="policy">Compatibility</label>
      <select id="policy">
        <option value="corrected">Corrected</option>
        <option value="source">Source exact</option>
      </select>
    </div>
  </header>

  <section class="workspace">
    <div class="stage-shell">
      <div class="stage" id="stage">
        <canvas id="electropaint" width="400" height="400" aria-label="Animated Electropaint canvas"></canvas>
        <div class="webgl-message" id="webgl-message" role="status" hidden></div>
        <div class="stage-overlay">
          <span class="live-dot" aria-hidden="true"></span>
          <span id="playback-label">IRIX Indy · mello</span>
          <span id="tick-label">000000</span>
        </div>
      </div>
      <div class="player" role="group" aria-label="Playback position">
        <div class="player-buttons">
          <button type="button" id="prev-frame" aria-label="Previous frame" title="Previous frame (←, Shift+← for one second)">◂</button>
          <button type="button" id="pause" aria-keyshortcuts="Space"><span id="pause-action">Pause</span> <kbd>Space</kbd></button>
          <button type="button" id="next-frame" aria-label="Next frame" title="Next frame (→, Shift+→ for one second)">▸</button>
        </div>
        <input id="seek" type="range" min="0" max="0" step="1" value="0" aria-label="Timeline frame" />
        <label class="player-field" for="seek-frame">Frame
          <input id="seek-frame" type="number" inputmode="numeric" enterkeyhint="go" title="Enter a frame number and press Enter" min="0" step="1" value="0" />
        </label>
        <label class="player-field" for="seek-time">Seconds
          <input id="seek-time" type="number" inputmode="decimal" enterkeyhint="go" title="Enter seconds and press Enter" min="0" step="any" value="0.00" />
        </label>
      </div>
      <div class="transport" aria-label="Timeline transport">
        <button type="button" id="record">Record</button>
        <button type="button" id="append">Append</button>
        <button type="button" id="record-stop">Stop rec</button>
        <button type="button" id="replay">Replay</button>
        <button type="button" id="continue">Continue</button>
        <button type="button" id="import">Import</button>
        <button type="button" id="export">Export</button>
        <div class="view-controls">
          <button type="button" id="mirrored" aria-keyshortcuts="M"><span id="strand-action">Quad Strands</span> <kbd>M</kbd></button>
          <button type="button" id="fullscreen">Full screen <kbd>F</kbd></button>
        </div>
        <input id="import-file" type="file" accept="application/json,.json" hidden />
      </div>
      <p class="session-status" id="session-status" role="status"></p>
    </div>

    <aside class="control-panel" id="control-panel">
      <div class="panel-heading">
        <div>
          <p class="eyebrow">Panel</p>
          <h2>electro-paint</h2>
        </div>
        <button type="button" id="about">About</button>
      </div>
      <div id="controls"></div>
    </aside>
  </section>

  <footer>
    <p>Panel Library / Electropaint © 1986 David A. Tristram.</p>
    <p>Electropaint™ is a Registered U.S. Trademark of Tristram Visual.</p>
  </footer>

  <dialog id="about-dialog">
    <button class="dialog-close" type="button" aria-label="Close">×</button>
    <p class="eyebrow">About</p>
    <h2>Electropaint</h2>
    <p>Panel Library / Electropaint Copyright © 1986 David A. Tristram.</p>
    <p>Electropaint™ is a Registered U.S. Trademark of Tristram Visual.</p>
    <p>IRIX Indy reconstructs the “mello” show from the IRIS GL demo. Press M to switch between one strand and four mirrored strands. Export saves the seed for replay.</p>
    <p>The source showcases are new reconstructions, not recovered SGI screensaver scripts.</p>
    <p>The Elektropaint.js session reconstructs Ralph Thomas's 2013 WebKit interpretation with deterministic random walks and native WebGL squares.</p>
    <p><a href="https://www.tristram.com/" rel="noreferrer">Tristram Visual</a></p>
  </dialog>
`;

function required<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Required element ${selector} is missing`);
  return element;
}

const canvas = required<HTMLCanvasElement>("#electropaint");
const stage = required<HTMLElement>("#stage");
const mirrorButton = required<HTMLButtonElement>("#mirrored");
const strandAction = required<HTMLElement>("#strand-action");
const controlPanel = required<HTMLElement>("#control-panel");
const controlsRoot = required<HTMLElement>("#controls");
const sessionSelect = required<HTMLSelectElement>("#session");
const modeSelect = required<HTMLSelectElement>("#mode");
const policySelect = required<HTMLSelectElement>("#policy");
const sessionStatus = required<HTMLElement>("#session-status");
const playbackLabel = required<HTMLElement>("#playback-label");
const tickLabel = required<HTMLElement>("#tick-label");
const webglMessage = required<HTMLElement>("#webgl-message");
const importFile = required<HTMLInputElement>("#import-file");
const pauseButton = required<HTMLButtonElement>("#pause");
const pauseAction = required<HTMLElement>("#pause-action");
const prevFrameButton = required<HTMLButtonElement>("#prev-frame");
const nextFrameButton = required<HTMLButtonElement>("#next-frame");
const seekRange = required<HTMLInputElement>("#seek");
const seekFrame = required<HTMLInputElement>("#seek-frame");
const seekTime = required<HTMLInputElement>("#seek-time");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let engine = new ElectropaintEngine("iris-gt", "corrected");
const seedParameter = new URLSearchParams(location.search).get("seed");
let activeTimeline = indyReconstructionForMode("iris-gt", indySeed(seedParameter));
let playback = new TimelinePlayback(activeTimeline);
const recorder = new TimelineRecorder();
let hasRecording = false;
let motionPaused = reducedMotion;
let fraction = 0;
let interpolating = false;
let timelineSession = true;
let replay: { targetTick: number } | null = null;
let renderRevision = 0;
let renderedRevision = -1;
let renderedTick = -1;

const renderer = new ElectropaintRenderer(canvas, (message) => {
  webglMessage.hidden = message === null;
  webglMessage.textContent = message ?? "";
  canvas.classList.toggle("unavailable", message !== null);
  renderRevision += 1;
});

function setStatus(message: string, kind: "normal" | "error" = "normal"): void {
  sessionStatus.textContent = message;
  sessionStatus.dataset.kind = kind;
}

function decimals(definition: SliderControlDefinition): number {
  const span = definition.max - definition.min;
  if (span <= 2) return 3;
  if (span <= 20) return 2;
  return 1;
}

function stepFor(min: number, max: number): string {
  const span = max - min;
  if (span <= 1) return "0.001";
  if (span <= 10) return "0.01";
  if (span <= 200) return "0.1";
  return "1";
}

function rangeInput(
  controlId: string,
  label: string,
  min: number,
  max: number,
  value: number,
  className = "",
): HTMLLabelElement {
  const wrapper = document.createElement("label");
  wrapper.className = `range-row ${className}`;
  const text = document.createElement("span");
  text.textContent = label;
  const input = document.createElement("input");
  input.type = "range";
  input.min = String(min);
  input.max = String(max);
  input.step = stepFor(min, max);
  input.value = String(value);
  input.dataset.controlId = controlId;
  const output = document.createElement("output");
  output.dataset.outputFor = controlId;
  output.textContent = value.toFixed(spanDecimals(min, max));
  wrapper.append(text, input, output);
  return wrapper;
}

function spanDecimals(min: number, max: number): number {
  const span = max - min;
  if (span <= 2) return 3;
  if (span <= 20) return 2;
  return 1;
}

function renderSlider(definition: SliderControlDefinition): HTMLElement {
  const state = engine.captureState().sliders[definition.id];
  if (!state) throw new Error(`Missing slider state for ${definition.id}`);
  const details = document.createElement("details");
  details.className = "compound-control";
  const summary = document.createElement("summary");
  summary.title = engine.reconstructionProfile === INDY_PROFILE && definition.id === "speed"
    ? `Trail advance per tick. The timeline stays at ${activeTimeline.tickRate} Hz. Export keeps the original events.`
    : definition.description;
  const label = document.createElement("span");
  label.textContent = definition.label;
  const value = document.createElement("output");
  value.dataset.outputFor = `${definition.id}.value`;
  value.textContent = state.value.toFixed(decimals(definition));
  summary.append(label, value);
  details.append(summary);

  const body = document.createElement("div");
  body.className = "compound-body";
  body.append(
    rangeInput(`${definition.id}.value`, "value", definition.min, definition.max, state.value, "primary-range"),
    rangeInput(`${definition.id}.upper`, "upper", definition.min, definition.max, state.upper),
    rangeInput(`${definition.id}.lower`, "lower", definition.min, definition.max, state.lower),
    rangeInput(`${definition.id}.rate`, "rate", 0, (definition.max - definition.min) / 2, state.rate),
  );

  const actions = document.createElement("div");
  actions.className = "compound-actions";
  const mode = document.createElement("select");
  mode.dataset.controlId = `${definition.id}.mode`;
  mode.setAttribute("aria-label", `${definition.label} modulation mode`);
  for (const optionValue of ["bounce", "wrap"] as const) {
    const option = document.createElement("option");
    option.value = optionValue;
    option.textContent = optionValue;
    option.selected = state.mode === optionValue;
    mode.append(option);
  }
  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset";
  reset.dataset.controlId = `${definition.id}.reset`;
  actions.append(mode, reset);
  body.append(actions);
  details.append(body);
  return details;
}

function renderControl(definition: ControlDefinition): HTMLElement {
  if (definition.kind === "slider") return renderSlider(definition);
  if (definition.kind === "puck") {
    const group = document.createElement("fieldset");
    group.className = "puck-control";
    const legend = document.createElement("legend");
    legend.textContent = definition.label;
    const surface = document.createElement("div");
    surface.className = "puck-surface";
    surface.tabIndex = 0;
    surface.setAttribute("role", "application");
    surface.setAttribute("aria-label", "Floating position puck; drag or use arrow keys");
    const cursor = document.createElement("span");
    cursor.className = "puck-cursor";
    cursor.setAttribute("aria-hidden", "true");
    surface.append(cursor);
    group.append(
      legend,
      surface,
      rangeInput(`${definition.id}.x`, "x", definition.min, definition.max, definition.defaultX),
      rangeInput(`${definition.id}.y`, "y", definition.min, definition.max, definition.defaultY),
    );
    return group;
  }
  if (definition.kind === "toggle") {
    const label = document.createElement("label");
    label.className = "toggle-control";
    label.title = definition.description;
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = definition.defaultValue;
    input.dataset.controlId = definition.id;
    const text = document.createElement("span");
    text.textContent = definition.label;
    label.append(input, text);
    if (definition.shortcut) {
      const key = document.createElement("kbd");
      key.textContent = definition.shortcut.toUpperCase();
      label.append(key);
    }
    return label;
  }
  return rangeInput(
    definition.id,
    definition.label,
    definition.min,
    definition.max,
    definition.defaultValue,
  );
}

function renderControls(): void {
  controlsRoot.replaceChildren();
  const definitions = controlsForMode(engine.mode);
  const puckSection = document.createElement("section");
  const togglesSection = document.createElement("section");
  const slidersSection = document.createElement("section");
  const colorsSection = document.createElement("section");
  puckSection.className = "control-section";
  togglesSection.className = "control-section toggle-grid";
  slidersSection.className = "control-section slider-grid";
  colorsSection.className = "control-section color-grid";
  const speedOnly = engine.reconstructionProfile === INDY_PROFILE;

  for (const definition of definitions) {
    const control = renderControl(definition);
    control.inert = speedOnly && definition.id !== "speed";
    if (definition.kind === "puck") puckSection.append(control);
    else if (definition.kind === "toggle") togglesSection.append(control);
    else if (definition.id.startsWith("hue-")
      || definition.id.startsWith("lightness-")
      || definition.id.startsWith("alpha-")
      || definition.id.startsWith("dwell-")
      || definition.id.startsWith("active-")
      || ["background-hue-rate", "channel-rate"].includes(definition.id)) {
      colorsSection.append(control);
    } else slidersSection.append(control);
  }
  controlsRoot.append(puckSection, togglesSection, slidersSection);
  if (colorsSection.childElementCount > 0) {
    const heading = document.createElement("h3");
    heading.textContent = "Color channels";
    colorsSection.prepend(heading);
    controlsRoot.append(colorsSection);
  }
  bindControls();
  syncControls();
}

function valueFromElement(element: HTMLInputElement | HTMLSelectElement | HTMLButtonElement): TimelineEventValue {
  if (element instanceof HTMLButtonElement) return true;
  if (element instanceof HTMLInputElement && element.type === "checkbox") return element.checked;
  if (element instanceof HTMLSelectElement) return element.value === "wrap" ? "wrap" : "bounce";
  return Number(element.value);
}

function handleControl(element: HTMLInputElement | HTMLSelectElement | HTMLButtonElement): void {
  const controlId = element.dataset.controlId;
  if (!controlId) return;
  const value = valueFromElement(element);
  if (!engine.apply(controlId, value)) return;
  renderRevision += 1;
  if (engine.reconstructionProfile === INDY_PROFILE) {
    syncControls();
    return;
  }
  recorder.capture(engine.tick, controlId, value);
  if (recorder.isRecording) hasRecording = true;
  if (timelineSession) {
    releasePlayback();
    playbackLabel.textContent = "Custom session";
    sessionSelect.value = "custom";
  }
  syncControls();
}

function bindControls(): void {
  controlsRoot.querySelectorAll<HTMLInputElement>("input[data-control-id]").forEach((element) => {
    element.addEventListener("input", () => handleControl(element));
  });
  controlsRoot.querySelectorAll<HTMLSelectElement>("select[data-control-id]").forEach((element) => {
    element.addEventListener("change", () => handleControl(element));
  });
  controlsRoot.querySelectorAll<HTMLButtonElement>("button[data-control-id]").forEach((element) => {
    element.addEventListener("click", () => handleControl(element));
  });
  controlsRoot.querySelectorAll<HTMLElement>(".puck-surface").forEach((surface) => {
    const update = (event: PointerEvent): void => {
      const bounds = surface.getBoundingClientRect();
      const x = Math.max(-1, Math.min(1, ((event.clientX - bounds.left) / bounds.width) * 2 - 1));
      const y = Math.max(-1, Math.min(1, 1 - ((event.clientY - bounds.top) / bounds.height) * 2));
      applyPuck(x, y);
    };
    surface.addEventListener("pointerdown", (event) => {
      surface.setPointerCapture(event.pointerId);
      update(event);
    });
    surface.addEventListener("pointermove", (event) => {
      if (surface.hasPointerCapture(event.pointerId)) update(event);
    });
    surface.addEventListener("keydown", (event) => {
      const offsets: Record<string, [number, number]> = {
        ArrowLeft: [-0.05, 0],
        ArrowRight: [0.05, 0],
        ArrowDown: [0, -0.05],
        ArrowUp: [0, 0.05],
      };
      const offset = offsets[event.key];
      if (!offset) return;
      event.preventDefault();
      const x = Number(engine.getControlValue("position.x") ?? 0);
      const y = Number(engine.getControlValue("position.y") ?? 0);
      applyPuck(Math.max(-1, Math.min(1, x + offset[0])), Math.max(-1, Math.min(1, y + offset[1])));
    });
  });
}

function applyPuck(x: number, y: number): void {
  engine.apply("position.x", x);
  engine.apply("position.y", y);
  recorder.capture(engine.tick, "position.x", x);
  recorder.capture(engine.tick, "position.y", y);
  if (recorder.isRecording) hasRecording = true;
  if (timelineSession) {
    releasePlayback();
    playbackLabel.textContent = "Custom session";
    sessionSelect.value = "custom";
  }
  renderRevision += 1;
  syncControls();
}

function syncControls(): void {
  controlsRoot.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-control-id]").forEach((element) => {
    const controlId = element.dataset.controlId;
    if (!controlId) return;
    const value = engine.getControlValue(controlId);
    if (value === undefined) return;
    if (element instanceof HTMLInputElement && element.type === "checkbox") {
      element.checked = value === true;
    } else if (document.activeElement !== element || engine.reconstructionProfile === INDY_PROFILE) {
      element.value = String(value);
    }
  });
  controlsRoot.querySelectorAll<HTMLOutputElement>("output[data-output-for]").forEach((output) => {
    const controlId = output.dataset.outputFor;
    if (!controlId) return;
    const value = engine.getControlValue(controlId);
    if (typeof value === "number") {
      const baseId = controlId.split(".")[0] ?? "";
      const definition = controlsForMode(engine.mode).find((candidate) => candidate.id === baseId);
      const precision = definition?.kind === "slider" ? decimals(definition) : 3;
      output.value = value.toFixed(precision);
    }
  });
  const puckCursor = controlsRoot.querySelector<HTMLElement>(".puck-cursor");
  if (puckCursor) {
    const x = Number(engine.getControlValue("position.x") ?? 0);
    const y = Number(engine.getControlValue("position.y") ?? 0);
    puckCursor.style.left = `${(x + 1) * 50}%`;
    puckCursor.style.top = `${(1 - y) * 50}%`;
  }
  syncTransport();
}

function startTimeline(timeline: TimelineV1, message?: string): void {
  activeTimeline = structuredClone(timeline);
  playback = new TimelinePlayback(activeTimeline);
  playback.start(engine);
  resetClock();
  motionPaused = reducedMotion;
  timelineSession = true;
  replay = null;
  advance();
  renderRevision += 1;
  modeSelect.value = engine.mode;
  policySelect.value = engine.compatibilityPolicy;
  const isIamralpht = timeline.metadata?.profile === "iamralpht-elektropaintjs";
  const isMello = engine.isMello;
  const isProfile = isIamralpht || isMello;
  const locksPanel = isProfile && engine.reconstructionProfile !== INDY_PROFILE;
  mirrorButton.hidden = !isMello;
  if (isMello) {
    sessionSelect.value = timeline.metadata?.profile === INDY_PROFILE ? "mello" : "opengl";
    syncMirrorButton();
  } else if (isIamralpht) {
    sessionSelect.value = "elektropaintjs";
    playbackLabel.textContent = "Elektropaint.js reconstruction";
  } else {
    sessionSelect.value = timeline.metadata?.reconstructed ? "showcase" : "custom";
    playbackLabel.textContent = timeline.metadata?.reconstructed
      ? "Reconstructed showcase"
      : timeline.metadata?.title ?? "Imported timeline";
  }
  renderControls();
  controlsRoot.inert = locksPanel;
  controlsRoot.setAttribute("aria-disabled", String(locksPanel));
  controlPanel.classList.toggle("session-locked", locksPanel);
  setStatus(message ?? (reducedMotion
    ? isMello
      ? "Reduced motion is enabled. The mello script is paused on its initial frame. Press M to switch looks."
      : isIamralpht
      ? "Reduced motion is enabled; Ralph Thomas’s Elektropaint.js reconstruction is paused on its initial frame."
      : "Reduced motion is enabled; the reconstructed session is paused on its initial frame."
    : isMello
      ? `Playing “mello” at ${timeline.tickRate} Hz. Press M to switch looks without restarting.`
      : isIamralpht
      ? "Playing Ralph Thomas’s Elektropaint.js behavior as a deterministic reconstructed session. Choose Continue to return to live controls."
      : "Playing a deterministic reconstructed showcase at 60 Hz."));
}

function selectedReconstruction(mode: ElectropaintMode): TimelineV1 {
  if (sessionSelect.value === "opengl") return { ...activeTimeline, mode };
  const timeline = sessionSelect.value === "mello"
    ? indyReconstructionForMode(mode, indySeed(seedParameter))
    : sessionSelect.value === "elektropaintjs"
      ? iamralphtReconstructionForMode(mode)
      : structuredClone(reconstructionForMode(mode));
  timeline.compatibilityPolicy = policySelect.value as CompatibilityPolicy;
  return timeline;
}

function switchMode(mode: ElectropaintMode): void {
  const timeline = selectedReconstruction(mode);
  startTimeline(timeline);
}

sessionSelect.addEventListener("change", () => switchMode(modeSelect.value as ElectropaintMode));
modeSelect.addEventListener("change", () => switchMode(modeSelect.value as ElectropaintMode));
policySelect.addEventListener("change", () => {
  const policy = policySelect.value as CompatibilityPolicy;
  const timeline = selectedReconstruction(engine.mode);
  timeline.compatibilityPolicy = policy;
  startTimeline(timeline, `Restarted ${engine.mode} in ${policy} compatibility mode.`);
});

function releaseReconstructionForLiveControls(): boolean {
  if (!engine.reconstructionProfile) return false;
  releasePlayback();
  engine.reset(modeSelect.value as ElectropaintMode, policySelect.value as CompatibilityPolicy);
  resetClock();
  mirrorButton.hidden = true;
  sessionSelect.value = "custom";
  controlsRoot.inert = false;
  controlsRoot.setAttribute("aria-disabled", "false");
  controlPanel.classList.remove("session-locked");
  renderControls();
  renderRevision += 1;
  return true;
}

required<HTMLButtonElement>("#record").addEventListener("click", () => {
  releaseReconstructionForLiveControls();
  releasePlayback();
  motionPaused = false;
  recorder.start(engine.tick, false);
  hasRecording = false;
  playbackLabel.textContent = "Recording";
  setStatus("Recording control events into a new TimelineV1.");
});

required<HTMLButtonElement>("#append").addEventListener("click", () => {
  releaseReconstructionForLiveControls();
  releasePlayback();
  motionPaused = false;
  recorder.start(engine.tick, true);
  playbackLabel.textContent = "Appending recording";
  setStatus("Appending control events to the current recording.");
});

required<HTMLButtonElement>("#record-stop").addEventListener("click", () => {
  recorder.stop();
  playbackLabel.textContent = "Recording stopped";
  setStatus(hasRecording ? "Recording stopped and ready to export or replay." : "Recording stopped; no control events were captured.");
});

required<HTMLButtonElement>("#replay").addEventListener("click", () => {
  const timeline = hasRecording
    ? recorder.timeline(engine.mode, engine.compatibilityPolicy)
    : activeTimeline;
  recorder.stop();
  motionPaused = false;
  startTimeline(timeline, "Replaying TimelineV1 from its initial state.");
  motionPaused = false;
});

required<HTMLButtonElement>("#continue").addEventListener("click", () => {
  const restarted = releaseReconstructionForLiveControls();
  releasePlayback();
  engine.apply("stop", false);
  renderRevision += 1;
  motionPaused = false;
  playbackLabel.textContent = "Live controls";
  setStatus(restarted
    ? "The prerecorded reconstruction ended; live controls restarted from the selected edition’s defaults."
    : "Timeline playback released; simulation is continuing from the current state.");
  syncControls();
});

required<HTMLButtonElement>("#import").addEventListener("click", () => importFile.click());
importFile.addEventListener("change", async () => {
  const file = importFile.files?.[0];
  importFile.value = "";
  if (!file) return;
  try {
    const parsed: unknown = JSON.parse(await file.text());
    const result = validateTimeline(parsed);
    if (!result.ok) {
      setStatus(`Import rejected: ${result.error} The current session was not changed.`, "error");
      return;
    }
    hasRecording = false;
    startTimeline(result.timeline, `Imported “${result.timeline.metadata?.title ?? file.name}”.`);
    motionPaused = false;
  } catch (error) {
    setStatus(`Import rejected: ${error instanceof Error ? error.message : String(error)}. The current session was not changed.`, "error");
  }
});

required<HTMLButtonElement>("#export").addEventListener("click", () => {
  const timeline = hasRecording
    ? recorder.timeline(engine.mode, engine.compatibilityPolicy)
    : activeTimeline;
  const blob = new Blob([`${JSON.stringify(timeline, null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `electropaint-${engine.mode}-timeline-v1.json`;
  link.click();
  URL.revokeObjectURL(url);
  setStatus("Exported TimelineV1 JSON.");
});

function syncMirrorButton(): void {
  const mirrored = engine.isMirrored;
  strandAction.textContent = mirrored ? "Single Strand" : "Quad Strands";
  playbackLabel.textContent = engine.reconstructionProfile === INDY_PROFILE
    ? `IRIX Indy · ${mirrored ? "four strands" : "one strand"}`
    : `1994 default script · ${mirrored ? "restored" : "shipped"} look`;
}

function toggleMirrors(): void {
  engine.toggle1994Look();
  syncMirrorButton();
  renderRevision += 1;
  if (motionPaused) pausedStatus();
  else setStatus(engine.isMirrored ? "Showing four mirrored strands." : "Showing one strand.");
}

mirrorButton.addEventListener("click", toggleMirrors);
required<HTMLButtonElement>("#fullscreen").addEventListener("click", () => {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void stage.requestFullscreen();
});
document.addEventListener("fullscreenchange", () => { renderRevision += 1; });
window.addEventListener("resize", () => { renderRevision += 1; });

const aboutDialog = required<HTMLDialogElement>("#about-dialog");
required<HTMLButtonElement>("#about").addEventListener("click", () => aboutDialog.showModal());
required<HTMLButtonElement>(".dialog-close").addEventListener("click", () => aboutDialog.close());
aboutDialog.addEventListener("click", (event) => {
  if (event.target === aboutDialog) aboutDialog.close();
});

document.addEventListener("keydown", (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement) return;
  if (handleTransportKey(event)) return;
  if (event.key.toLowerCase() === "f") {
    event.preventDefault();
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stage.requestFullscreen();
    return;
  }
  if (event.key.toLowerCase() === "m" && engine.isMello && !event.metaKey && !event.altKey && !event.ctrlKey) {
    event.preventDefault();
    if (!event.repeat) toggleMirrors();
    return;
  }
  if (engine.reconstructionProfile) return;
  const definition = controlsForMode(engine.mode).find(
    (candidate) => candidate.kind === "toggle" && candidate.shortcut === event.key.toLowerCase(),
  );
  if (definition?.kind !== "toggle") return;
  const current = engine.getControlValue(definition.id) === true;
  const value = !current;
  engine.apply(definition.id, value);
  renderRevision += 1;
  recorder.capture(engine.tick, definition.id, value);
  if (timelineSession) releasePlayback();
  playbackLabel.textContent = "Custom session";
  sessionSelect.value = "custom";
  syncControls();
});

document.addEventListener("visibilitychange", () => {
  lastFrame = performance.now();
  if (!document.hidden && !motionPaused) setStatus("Simulation resumed without a hidden-tab catch-up jump.");
});

let lastFrame = performance.now();
let controlSyncCounter = 0;
const REPLAY_BUDGET_MS = 8;

function resetClock(): void {
  lastFrame = performance.now();
  fraction = 0;
  interpolating = false;
}

function playbackRate(): TimelineV1["tickRate"] {
  return engine.isMello ? activeTimeline.tickRate : TICK_RATE;
}

function advance(): void {
  playback.afterStep(engine);
  playback.beforeStep(engine);
  engine.step();
}

function advanceFrames(frames: number): void {
  if (frames === 0) return;
  const alreadySampled = interpolating ? 1 : 0;
  for (let i = alreadySampled; i < frames; i++) advance();
  interpolating = false;
}

function displayedFrame(): number {
  if (replay) return replay.targetTick - 1;
  return Math.max(0, engine.tick - (interpolating ? 2 : 1));
}

function formatSeconds(frame: number): string {
  return (frame / playbackRate()).toFixed(2);
}

function releasePlayback(): void {
  playback.continueLive();
  timelineSession = false;
  replay = null;
}

function pausedStatus(): void {
  const frame = displayedFrame();
  setStatus(`Paused at frame ${frame} · ${formatSeconds(frame)} s.`);
}

function seek(frame: number): void {
  if (!timelineSession) return;
  const { enabled, endTick } = activeTimeline.loop;
  const targetTick = Math.min(Math.max(0, Math.round(frame)) + 1, enabled ? endTick : Number.MAX_SAFE_INTEGER);
  motionPaused = true;
  resetClock();
  if (!replay || targetTick < engine.tick) {
    const mirrored = engine.isMirrored;
    playback.start(engine);
    if (engine.isMirrored !== mirrored) engine.toggle1994Look();
  }
  replay = { targetTick };
  runReplay();
}

function runReplay(): void {
  if (!replay) return;
  const deadline = performance.now() + REPLAY_BUDGET_MS;
  for (let steps = 1; engine.tick < replay.targetTick; steps += 1) {
    advance();
    if (steps % 256 === 0 && performance.now() > deadline) break;
  }
  if (engine.tick < replay.targetTick) {
    const percent = Math.floor((engine.tick / replay.targetTick) * 100);
    setStatus(`Seeking frame ${replay.targetTick - 1}… ${percent}%`);
    return;
  }
  replay = null;
  renderRevision += 1;
  pausedStatus();
  syncControls();
}

function stepForward(frames: number): void {
  if (replay) {
    seek(replay.targetTick - 1 + frames);
    return;
  }
  motionPaused = true;
  advanceFrames(frames);
  resetClock();
  renderRevision += 1;
  pausedStatus();
  syncControls();
}

function stepBack(frames: number): void {
  seek(displayedFrame() - frames);
}

function togglePause(): void {
  if (replay) {
    replay = null;
    renderRevision += 1;
  }
  motionPaused = !motionPaused;
  lastFrame = performance.now();
  if (motionPaused) pausedStatus();
  else setStatus(`Playing from frame ${displayedFrame()}.`);
  syncTransport();
}

function syncTransport(): void {
  const frame = displayedFrame();
  const { enabled, endTick } = activeTimeline.loop;
  const last = Math.max(endTick - 1, frame);
  const bounded = endTick < Number.MAX_SAFE_INTEGER;
  pauseAction.textContent = motionPaused ? "Resume" : "Pause";
  tickLabel.textContent = String(frame).padStart(6, "0");
  seekRange.hidden = !bounded;
  seekRange.max = String(last);
  seekRange.value = String(frame);
  if (bounded && enabled) seekFrame.max = String(last);
  else seekFrame.removeAttribute("max");
  if (document.activeElement !== seekFrame) seekFrame.value = String(frame);
  if (document.activeElement !== seekTime) seekTime.value = formatSeconds(frame);
  for (const control of [prevFrameButton, seekRange, seekFrame, seekTime]) control.disabled = !timelineSession;
}

function seekFromField(field: HTMLInputElement, toFrame: (value: number) => number): void {
  field.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const value = field.valueAsNumber;
    if (!Number.isFinite(value) || value < 0) {
      setStatus("Enter a frame or time of 0 or more.", "error");
      return;
    }
    field.blur();
    seek(toFrame(value));
  });
}

seekFromField(seekFrame, (value) => value);
seekFromField(seekTime, (value) => value * playbackRate());
seekRange.addEventListener("input", () => seek(seekRange.valueAsNumber));
pauseButton.addEventListener("click", togglePause);
prevFrameButton.addEventListener("click", () => stepBack(1));
nextFrameButton.addEventListener("click", () => stepForward(1));

function handleTransportKey(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || aboutDialog.open) return false;
  const target = event.target instanceof Element ? event.target : null;
  if (event.key === " ") {
    if (target?.closest("button, a[href], summary, [role='application'], [contenteditable='true']")) return false;
    event.preventDefault();
    if (!event.repeat) togglePause();
    return true;
  }
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return false;
  if (target?.closest("[role='application']")) return false;
  event.preventDefault();
  const frames = event.shiftKey ? Math.round(playbackRate()) : 1;
  if (event.key === "ArrowRight") stepForward(frames);
  else stepBack(frames);
  return true;
}

function frame(now: number): void {
  const elapsed = now - lastFrame;
  lastFrame = now;
  runReplay();
  const running = !document.hidden && !motionPaused;
  if (running) {
    const update = advancePlayback(fraction, elapsed, playbackRate());
    fraction = update.fraction;
    advanceFrames(update.steps);
    const { enabled, endTick } = activeTimeline.loop;
    const waitingForLoop = enabled && engine.tick === endTick;
    if (engine.isMello && fraction > 0 && !interpolating && !waitingForLoop) {
      advance();
      interpolating = true;
    }
  }
  if (!replay && renderer.available
    && ((running && engine.isMello) || renderedTick !== engine.tick || renderedRevision !== renderRevision)) {
    renderer.render(engine.renderData(interpolating ? fraction : 1));
    renderedTick = engine.tick;
    renderedRevision = renderRevision;
  }
  controlSyncCounter = (controlSyncCounter + 1) % 6;
  if (controlSyncCounter === 0) syncControls();
  else syncTransport();
  requestAnimationFrame(frame);
}

startTimeline(activeTimeline);
if (import.meta.env.DEV) {
  window.addEventListener("electropaint-test-advance", (event) => {
    const requested = event instanceof CustomEvent && typeof event.detail === "number"
      ? Math.max(0, Math.trunc(event.detail))
      : 0;
    motionPaused = true;
    replay = null;
    for (let index = 0; index < requested; index += 1) {
      advance();
      renderer.render(engine.renderData());
    }
    resetClock();
    renderedTick = engine.tick;
    renderedRevision = renderRevision;
    syncControls();
  });
}
requestAnimationFrame(frame);
