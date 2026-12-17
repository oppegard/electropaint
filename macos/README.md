# *Electropaint* for macOS

A faithful reconstruction of David A. Tristram’s original IRIS GL "mello"
screensaver behavior, rendered through Metal at a [cadence](/docs/irix-timing.md)
modeled on a physical [SGI Indy](https://en.wikipedia.org/wiki/SGI_Indy).

## Build and install

Install Apple's Command Line Tools (`xcode-select --install`) if needed, then:

```sh
bash macos/build.sh
open 'macos/build/Electropaint Preview.app'
```

Double-click `macos/build/Electropaint.saver` to install through macOS, then
select Electropaint in System Settings → Screen Saver. The build uses an
ad-hoc signature for local use. It is not Developer ID signed or notarized;
downloaded copies may require approval through macOS Privacy & Security.

If macOS says Apple could not verify the downloaded build is free of malware,
first attempt to open it, then go to System Settings → Privacy & Security,
find the blocked-app notice and choose Open Anyway for the build you trust.
See [Apple's instructions](https://support.apple.com/en-lamr/102445). This build
does not disable Gatekeeper or remove quarantine attributes. Developer ID
signing and notarization would avoid this warning for distributed builds.

Both bundles include a neon square-spiral icon, generated from the checked-in
`generate-icon.swift` drawing script at all standard macOS icon sizes.
The preview app declares it as its app icon; the saver includes the same
bundle-icon metadata, with presentation determined by macOS.

The preview application runs the same ScreenSaverView and Metal renderer.
Resizing its window changes the projection without restarting the script.
Its title includes the build's seven-character Git commit hash in parentheses
(`unknown` when built without Git metadata). Press Space to pause or resume
from the current script position; holding Space toggles only once. Use
Control-Command-F to enter or leave full screen, Command-W to close the window,
and Command-Q to quit. Closing the last window also quits the preview app.
The screensaver pauses on stop and resumes on start. Each view owns its
animation state; there is no customization sheet, alternate session, or key
binding to change the animation.

Each new screensaver view has a 50% chance of showing one strand and a
50% chance of showing four mirrored strands. Resizing, pausing and resuming
keep that choice. All four strands share one animation and one clock.

## Replay a recording

To replay [the long run at 0:12 in hirudov’s Indy video](https://youtu.be/tf5xnR_Qj6Y?t=12),
build the app and run this command from the repository root. For a
side-by-side comparison, start the preview when the first red square appears.

```sh
open -n 'macos/build/Electropaint Preview.app' --args --seed 747693121
```

The standalone preview starts with one strand, as in the video. To see
the same sequence with four mirrored strands, add `-q`.

```sh
open -n 'macos/build/Electropaint Preview.app' --args -q --seed 747693121
```

Use `--args -q` alone for four strands with a fresh time seed. The `-n`
flag opens a new instance even if Preview is already running. If you
downloaded the ZIP, run these commands from the extracted folder and
omit `macos/build/`.

Use `747693110` for [the short run at 0:01](https://youtu.be/tf5xnR_Qj6Y?t=1).
The preview accepts decimal seeds from 0 through 4294967295. An invalid
`--seed` argument stops startup. The preview uses `--seed` first, then a
valid `ELECTROPAINT_SEED` environment variable. Otherwise it uses the
current time in whole seconds, as the screensaver does.

The [original IRIS GL options](../docs/irix-timing.md#original-iris-gl-command-line-options)
included `-q`. We added `--seed` to make replays easier. On the web,
append `?seed=747693121` to the page address and press `M` to switch
between one and four strands.

## Display refresh and playback speed

Drawing follows the display through `CAMetalDisplayLink` on macOS 14 and
later, requesting its reported maximum refresh rate, including 120 Hz
ProMotion. macOS 11–13 uses `CVDisplayLink` for the window's current monitor.
Both bundles share this driver; the demo has no separate animation timer.
A 60 Hz timer is used only when there is no attached display or display-link
setup fails. Window changes replace the driver; monitor changes update its refresh request.

The screensaver and preview advance the script at **36 steps per second**.
The [IRIX timing analysis](../docs/irix-timing.md) explains how a recording
of an SGI Indy led to this choice. Only simulation steps can advance
the controls, random sequence and history. Between steps, the renderer
interpolates positions, angles and HLS colors. It handles wraparound
for the global wheel angle. Fill and outline flags change at step boundaries.

The renderer buffers one step, which adds about 27.8 ms of latency.
Pause and resume preserve the fractional position within the step.
After a long stall, the clock processes at most eight steps (about 222 ms)
and discards the remaining delay.

Intermediate poses smooth the motion between reconstructed IRIS GL steps.
The operating system controls actual callback frequency and may reduce it for power or visibility. Timing tests cover
47.95, 48, 50, 59.94, 60, 75, 120, 144, 165 and 240 Hz; physical high-refresh
presentation and macOS 11–13 runtime behavior still need hardware validation.
Tests of the previous OpenGL reconstruction on 2026-10-01 verified continuous
drawing and resumed callbacks on a 60 Hz built-in display. The new IRIS GL
show still needs those checks in an unlocked session.

## Source fidelity

[EPIndy.c](EPIndy.c) reconstructs the show from [Michael Stromberg’s
IRIX 5.3 traces](https://github.com/MichaelStromberg/electropaint/blob/6cfbbc14be1c85a99f2089998869b3894aa94ffa/docs/ground-truth.md)
and the two launches in the IRIX 6.2 recording. Each view owns its 48-bit
generator, controls, angles and 128 history slots. The first red square
has a cyan outline. The trail grows to 40 squares. The script controls
when the complementary outlines appear.

The camera uses a 30° vertical field of view at distance 10. The square
scale is 1.2. At each step, rotations use tenths of a degree. Metal draws
the newest square first and uses one physical pixel for outlines. Edge
coverage and display color can differ from the recording. See the
[comparison with the capture](../docs/irix-timing.md#checking-both-ports).

### Preserved OpenGL reference

The earlier Mac port ran the OpenGL version recovered by Mark Laws and
adapted by Brendan Shanks. The files `vendor/ep.c` and `vendor/ep.h`
remain byte-for-byte copies of [ElectroPortis at 8a8d165](https://github.com/bslabs/electroportis/tree/8a8d165f28dc267491fd0bac0d2c5fae54e8587c).
The local reference tests still exercise that version through
[EPAdapter.c](EPAdapter.c). The saver and preview now link `EPIndy.c`.
Neither bundle links OpenGL.

Preserved SHA-256 values:

```text
fa0287ce4b03e9fdd4537620dc5f0ee95dc4c154162f1cfd000471a56243fc28  ep.c
a30ed159d0a74c33a0677b3d638d4265f1dd0743a4cd66ce647463bdbfe59c70  ep.h
11156627907032592a75d0a3e4f7ed5d451f51960389a7911ed33227236f6026  LICENSE.md
```

## Verification

```sh
bash macos/test.sh
bash macos/build.sh
bash macos/smoke-test.sh
shellcheck macos/build.sh macos/test.sh macos/smoke-test.sh
npm test
npm run build
```

The Indy tests check projected corners, colors and outlines against the
[same replay samples](../tests/fixtures/indy.csv) as the web tests. They
also check resizing, interpolation and isolated views. Both native engine
test suites use AddressSanitizer and UndefinedBehaviorSanitizer.

The preserved OpenGL adapter test covers
12,000 canonical frames and another 12,000 interpolated frame pairs. It checks
exact endpoints, finite intermediate geometry, simulation/RNG purity,
interleaved views, resizing and repeated allocation/destruction. Synthetic
clock tests cover the refresh rates above, changing rates, reversed timestamps,
pause/resume and bounded catch-up. The independent reference test compiles the unchanged
engine with libc's RNG and native OpenGL matrices; it compares all ordered
geometry and colors for 12,000 frames. OpenGL is used only by this test oracle,
and is not linked into the screensaver or preview app.

GitHub Actions builds universal bundles on pull requests and pushes to `main`.
Updates to `main` after merging a PR update the
[`latest` prerelease](https://github.com/oppegard/electropaint/releases/tag/latest)
with one ZIP containing the screensaver and preview app and SHA-256 checksums. The rolling tag follows the source commit of the
last successful publishing run; release notes link to that exact source.
Pull requests upload workflow artifacts without changing the prerelease.
For PRs from this repository, a bot maintains a download comment linking to
the latest successful build for the current commit. Artifacts expire after
14 days and require GitHub sign-in. Fork PRs retain the run-summary download
link; their read-only tokens cannot post the comment.
PR downloads use names such as `electropaint-macos-abc1234.zip`. Extracting
this single ZIP reveals `Electropaint.saver` and `Electropaint Preview.app`
directly, with their executable permissions preserved. The SHA identifies the
checked-out build commit (the actual PR head commit for PRs). Published
prerelease downloads include `latest`, for example
`electropaint-macos-latest-abc1234.zip`, alongside a SHA-256 checksum file.
After a successful prerelease update, older generated `latest` ZIPs are removed
from that release.
Publishing verifies that the main commit belongs to a merged PR; direct
pushes to main build artifacts but do not update the prerelease.
Hosted builds use `bash macos/test.sh --engine-only` because GPU/OpenGL access
is not guaranteed. The full reference and native smoke checks remain local.

The bundle smoke test checks actual principal-class loading, Metal shader
compilation, initial display callbacks, duplicate host-callback suppression,
preview/full-size view initialization, resize, detach, stop/restart and release.
It also uses controlled display identities to check primary selection,
secondary and unknown-display black rendering, transitions back to animation,
and the preview exemption. These checks do not verify display identity
reported by the actual macOS screensaver host. When the display session is
locked, macOS suppresses continuous Metal presentation; the test reports this
and leaves continuous/resumed display callbacks for an unlocked session.
Timer fallback callbacks are still checked. System
Settings installation, lock-screen operation, multiple physical displays,
sleep/wake and Intel execution require manual testing on the respective host.

## Licensing

[`LICENSE`](LICENSE) records the project code's GPL-2.0-only terms and preserves
the historical source's custom notices. The unchanged upstream notice remains
in [`vendor/LICENSE.md`](vendor/LICENSE.md). Both built bundles include the
macOS notice as `LICENSE`, the upstream notice as `LICENSE.md`, and the full
GPL text as `GPL-2.0.txt` in `Contents/Resources`.

The historical code is not relicensed under the GPL. Its ownership, sale and
source-sharing statements require clarification from the rights holder before
claiming GPL-compatible redistribution rights for the combined executable;
including license files alone does not resolve that issue.
