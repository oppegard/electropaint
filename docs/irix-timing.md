# How fast did Electropaint run on an SGI Indy?

```mermaid
flowchart TD
    subgraph OpenGL["Recovered OpenGL display path"]
    A["IRIX idle or redraw callback"] --> B["Advance the script one step"]
    B --> C["Draw the squares and wait for OpenGL"]
    C --> D["Request a buffer swap"]
    D --> E["Yield the CPU and return"]
    E --> A
    D --> F["Display the next completed picture"]
    G["Monitor refresh"] --> F
    end
```

**The Indy recording matches the IRIS GL version of Electropaint.**
The IRIS GL demo advances once per pass through its main loop. The
OpenGL program preserved in this repository advances once per display
callback, as shown above. Both count animation steps. Neither sets a
fixed animation rate of 36 or 60 Hz. We chose **36 steps per second**
to approximate the first four minutes of the long Indy run.

## What the program does

David A. Tristram wrote Electropaint. These sources document different versions.

- The earlier [Panel Library source](../igl_0.1.8/src/panel/D.app/ep.c#L724-L755)
  adds the speed slider value to a phase on each pass through its main loop.
  It then [animates the sliders, draws and swaps buffers](../igl_0.1.8/src/panel/D.app/ep.c#L889-L908).
- The earlier Mac port used the OpenGL screensaver often called the 1994 version.
  The [SGI demos timeline](https://sgi-demos.org/timeline/) describes that
  date as an estimate. Mark Laws (drvink) recovered the program from MIPS
  machine code with [EPANOS](https://github.com/drvink/epanos).
  [Brendan Shanks's portable ElectroPortis fork](https://github.com/bslabs/electroportis/tree/8a8d165f28dc267491fd0bac0d2c5fae54e8587c)
  supplies the [preserved C implementation](../macos/vendor/ep.c).
- Michael Stromberg [traced the IRIS GL demo on IRIX 5.3][trace] and
  documented its [main loop][loop]. It calls `swapbuffers()` after drawing.
  The two captured runs reproduce the motion of this version. The video
  alone cannot establish the exact IRIX 6.2 binary or graphics driver.

## What the OpenGL assembly tells us

The MIPS listing preserves calls to the IRIX window system that the portable
C version leaves to its host. Follow one frame through both sources.

1. The program registers the same [display routine for redraw and idle events][callbacks].
2. The [display routine][display] runs the script queue, selects targets and
   advances the controls. The [MIPS addition and store][counter] correspond to
   [`currentFrame = currentFrame + 1.0f`](../macos/vendor/ep.c#L1190-L1204).
   The [default speed control](../macos/vendor/ep.c#L1388-L1402) advances the
   [128-slot history](../macos/vendor/ep.c#L1774-L1844) one slot per call.
3. After drawing, the [MIPS code][swap] calls `glFinish`, the window's
   `swapBuffers` and `sginap(0)`. OpenGL finishes outstanding work before
   the swap request. The instruction immediately after the call to `sginap`
   sets the argument register to zero. On this MIPS processor that instruction
   executes before the function starts. The [IRIX manual][nap] says zero
   yields the CPU to eligible threads. It requests no timed sleep.

The workstation clock enters at **startup**. The [binary][seed] seeds
`drand48` with zero, then replaces that seed with `time(NULL)`. IRIX
[`time(2)`][time] returns whole seconds. The [portable C code](../macos/vendor/ep.c#L247-L252)
keeps zero for tests. The [preserved adapter](../macos/EPAdapter.c#L57-L61) implements
the same [48-bit generator as SGI libc][random]. This clock selects the
sequence of targets. It does not set the pace.

## Replaying the two launches

| Launch in [hirudov’s video](https://youtu.be/tf5xnR_Qj6Y) | First red square, zero-based frame | Recovered `srand48` seed |
| --- | ---: | ---: |
| [Short run](https://youtu.be/tf5xnR_Qj6Y?t=1) | 102 | `747693110` |
| [Long run](https://youtu.be/tf5xnR_Qj6Y?t=12) | 738 | `747693121` |

The red center was the first clue. The preserved OpenGL code
[zeros the lightness history](../macos/vendor/ep.c#L214-L241) and
[draws the oldest squares last](../macos/vendor/ep.c#L310-L388).
The IRIS GL demo starts with lightness 0.5. Its [control ranges][controls],
[initial hue update][hue] and [drawing transforms][drawing] also differ.
It uses a 30° field of view, a camera distance of 10, a square scale of
1.2 and rotations in tenths of a degree. Changing the seed alone in our
OpenGL port cannot reproduce this recording.

The first two red squares appear 10.61 seconds apart. We searched for
seeds separated by 9–12 seconds. We used the [IRIS GL random draw order][rng]
and the measured horizontal and vertical motion to filter candidates.
We ranked 14,596 surviving pairs against video frames 122, 165, 752,
761 and 804. The best pair differs by 11 seconds. These values represent
the workstation clock, which could have been set incorrectly.

We then simulated the long run from its seed without resetting it. We took
47 more samples, one every 600 video frames from frame 1,338 to 28,938.
For each sample we compared the 56 × 45 RGB image with 18,400 simulated
steps using cosine similarity. The best matches progressed in order from
step 354 to 17,398, with a median similarity of 0.975. The
[last sample](https://youtu.be/tf5xnR_Qj6Y?t=482) falls more than eight
minutes into the video. This is strong evidence for both the generator
and the animation model. Color response and line coverage still differ.

## Original IRIS GL command-line options

Michael Stromberg [recovered the option parser][options] from the IRIX
5.3 IRIS GL binary. At `0x40eaec`, `main` uses the option string
`Scrabsqot`. Its help text lists `-s` twice and omits `-t` from the
synopsis. The parser distinguishes these options.

| Option | Effect at startup |
| --- | --- |
| `-s` | Draw one strand (default). |
| `-q` | Draw four mirrored strands. |
| `-S` | Run as a screensaver under SGI’s Haven manager. |
| `-b` | Run the built-in `mello` script (default). |
| `-a` | Read a text animation script from standard input. |
| `-c` | Show the control panels and disable the animation script. |
| `-r` | Read the Panel Library recording `panel.script`. The animation script can run alongside it. |
| `-o` | Print script commands and control values for debugging. |
| `-t` | Enable texture buttons for `./*.rgb` files. |

The last of `-a`, `-b` and `-c` determines the script mode. There is
**no seed option in this parser**. Both [the IRIS GL trace][startup]
and [the OpenGL assembly][seed] show a call to `srand48(0)` followed by
`srand48(time(NULL))`. Our [Mac preview](../macos/README.md#replay-a-recording)
supports the historical `-q` and adds `--seed N` for repeatable runs.

The web shortcut `M` comes from the [SGI demos browser port][mirror-key].
Think of **M** for **mirrored**. In OpenGL playback it switches both
mirrors and camera. In IRIX Indy it changes only the strands. The
[IRIS GL control panel][keys] used `M` for smoothing and `Q` for smear.
The web live controls keep those bindings.

## Checking both ports

The [Mac engine](../macos/EPIndy.c) and [web engine](../src/indy.ts)
implement the same IRIS GL show. Each new view starts from the clock in
whole seconds. For a repeatable run, use the [Mac preview command](../macos/README.md#replay-a-recording)
or append `?seed=747693121` to the web address. Web exports store the
seed in `metadata.seed` and the profile name `irix-indy` in `metadata.profile`.
A saved OpenGL profile still selects the [OpenGL reconstruction](../src/mello.ts).

Both engines start with hue 1.01, lightness 0.5 and a twist of 60°.
The flip and spin schedules run before the nine controls choose targets.
An unclamped duration consumes a second random draw. Changing that order
changes every later target. Both ports round the control state to single
precision and truncate the rotations to tenths of a degree. Each step
uses the previous square’s pose with the updated wheel and outline flag.
For runs past 2²⁴ steps, the ports keep phase deadlines in double precision
so the schedule can still distinguish consecutive steps.
The default trail has 40 squares per strand, newest first.

### Speed and color in IRIX 5.3

The web Indy clock runs at 36 ticks per second. On each tick the seeded
controls choose or approach their targets. The **spd** slider sets how far
the trail advances on that tick. Its default is 1. At 0.5 the trail advances
one whole pose every two ticks. At 0 the trail stops advancing, but the
script and timeline events still run. At a fractional position the newest
square can still change as the script updates its target.

The IRIX 5.3 executable adds speed to a fractional position. When it
crosses 1, it advances the trail, spin and flip and keeps the remainder.
The wheel turns in proportion to speed. Returning speed to 1 preserves
the fraction. Replay starts at a whole pose. The web player also smooths
between ticks for display. That smoothing never changes the stored fraction.

When `speed.rate` is active, update order matters. Of the six controls
used by the web player, IRIX 5.3 updates size, arm, wheel and count first.
It then updates speed. Zoom and the trail advance use the new speed on
that same tick. All slider rates scale with speed, including the rate for
speed itself. At zero, use **spd**, a `speed.value` event or a
`speed.reset` event to start advancing again.

The drawing routine normalizes hue to one turn. It then calls
`foldtwixt` for both hue and lightness (at `0x411bd4` and `0x411c3c` in
the 5.3 executable). If the endpoints differ by more than half a unit,
it adds 1 to the smaller endpoint before blending. This can produce a
green fill between two targets that both lie outside the green range.
The Mac and web renderers use this rule for fractional samples.

### Checking the strands and fixtures

In [quad mode][quad], each history entry produces four copies. In local
coordinates the renderer draws the square as is, then reflects the y
coordinate, then x alone, then both. The final reflection leaves a 180°
turn in the transform for the next entry. All four copies use the same
pose and color. The Mac saver chooses the mode with system randomness
once per view, so the choice consumes no draws from the animation generator.

The [shared test data](../tests/fixtures/indy.csv) comes from a separate
C++ replay based on the [IRIS GL animation][controls] and [drawing][drawing]
specifications. Each row gives the seed, zero-based step, square age
(0 is newest), projected x and y for two opposite corners at 888 × 720,
three 8-bit RGB channels and an outline flag. Both test suites check 34
rows across the two launches. The final row checks step 17,516.
The [quad data](../tests/fixtures/indy-quad.csv) checks all four copies
of the newest and oldest squares at step 354. Its third column gives
the draw index, `4 × age + copy`, with copies numbered 0 through 3.

We also captured the built saver through Metal and the web app through
Chrome WebGL2. We compared these steps of the long run with their matching
video frames. Both lists start at zero.

| Animation step | Video frame |
| --- | --- |
| 0, 8, 39, 127 | 738, 752, 804, 953 |
| 354, 712, 3,243, 6,838 | 1,338, 1,937, 6,137, 12,137 |
| 10,177, 13,974, 17,398, 17,516 | 17,537, 23,538, 28,938, 29,134 |

For each comparison, crop the recording to its central 888 × 720 pixels.
Use an 888 × 720 viewport for each port. Pad each image with four black
pixels on each side, average each 16 × 16 block and compare the resulting
56 × 45 RGB arrays by cosine similarity. A score of 1 means the arrays
are proportional. The lowest score between the two ports was 0.9989.
The median against the recording was 0.971 for Metal and 0.971 for WebGL.
This check compares patterns at matching steps. The ports fit the viewport
without reproducing capture distortion, hardware dithering or video encoding.

## How often the display refreshed

SGI's [Newport graphics initialization code][monitor] selects a video mode
from the monitor ID, firmware settings and graphics board revision.
These are examples from the archived IRIX 6.5.7m source.

| Resolution | Refresh rates in the table |
| --- | --- |
| 1024 × 768 | 60 or 70 Hz |
| 1280 × 1024 | 60, 72 or 76 Hz |

For example, the code selects 72 Hz for monitor ID 9. It also falls back
from 76 to 72 Hz on boards earlier than revision 4. The recording does
not identify the active video mode.

The [SGI GLX swap control specification][interval] sets a default minimum
of one refresh between swaps. A monitor can scan the same picture several
times while the program prepares the next one. A 72 Hz monitor showing each
picture twice would produce 36 changes per second. That arithmetic alone
cannot establish the monitor mode or swap interval on the recorded Indy.

## What the recording shows

[**hirudov's recording**](https://youtu.be/tf5xnR_Qj6Y?t=15), published
9 August 2025, identifies the machine as a 100 MHz R4600 Indy running
IRIX 6.2. The YouTube stream we measured contains 1280 × 720 video at
60,000/1,001 frames per second. Many adjacent frames repeat.

| Video interval | Visible changes | Changes per second |
| --- | ---: | ---: |
| [0:15–4:15](https://youtu.be/tf5xnR_Qj6Y?t=15) | 8,624 | 35.93 |
| [5:00–5:15](https://youtu.be/tf5xnR_Qj6Y?t=300) | 583 | 38.87 |
| [7:30–8:00](https://youtu.be/tf5xnR_Qj6Y?t=450) | 1,146 | 38.20 |

To repeat the count, crop the central 888 × 720 pixels, scale to 444 × 360
and convert to 8-bit grayscale. Compare each frame with its predecessor.
Count one change when more than 100 pixels differ by more than 30 gray
levels. Include frames from the start time up to, but excluding, the end
time. Lowering the pixel count threshold to 30 gave the same counts for
these three windows. Small movements, compression and capture loss can
affect other intervals. These counts measure changes visible in the video.
They cannot tell us how many callbacks ran between captured frames.

Matching the reconstructed sequence to the video provides a second
estimate. The long run advances about 35.95 steps per second from
0:15 to 4:15 and 38.11 from 4:15 to 8:00. These estimates use the change
in matched step number divided by elapsed video time. They explain why
a fixed 36 Hz replay gradually falls behind the recording.

## Why the preset uses 36 steps per second

The IRIS GL `mello` show keeps 40 squares per strand after startup.
Replacing all 40 takes about **1.11 seconds at 36 steps per second** and
**0.67 seconds at 60**. The earlier 60 Hz choice was a reasonable playback
rate for a machine that could complete a step on each 60 Hz refresh.
It makes this particular trail turn over about 67% faster than at 36 Hz.

The [Mac clock](../macos/EPClock.h) advances the script from elapsed time.
The [renderer](../macos/ElectropaintView.m) can draw intermediate
poses between those steps without consuming random numbers. This lets a
fast display show smoother motion while the trail lasts the same time.

The [default web session](../src/reconstructed.ts) uses the same rate.
Its [renderer](../src/indy.ts) interpolates the same steps. Pressing
`M` to mirror the strand leaves the sequence unchanged. The display can
show intermediate poses while the simulation retains the same pace.

[callbacks]: https://github.com/drvink/epanos/blob/826beaba42e6304368f5cc926e49d794b8a6a311/notes/ep_new.asm#L2969-L2987
[display]: https://github.com/drvink/epanos/blob/826beaba42e6304368f5cc926e49d794b8a6a311/notes/ep_new.asm#L2673-L2719
[counter]: https://github.com/drvink/epanos/blob/826beaba42e6304368f5cc926e49d794b8a6a311/notes/ep_new.asm#L1646-L1658
[swap]: https://github.com/drvink/epanos/blob/826beaba42e6304368f5cc926e49d794b8a6a311/notes/ep_new.asm#L2849-L2873
[nap]: https://www.typewritten.org/Manual/SGI/IRIX/6.5.3f/man2/sginap.html
[seed]: https://github.com/drvink/epanos/blob/826beaba42e6304368f5cc926e49d794b8a6a311/notes/ep_new.asm#L2919-L2927
[time]: https://github.com/calmsacibis995/irix-657m-src/blob/822f4fcb99524a2fa03747acc4c5946eeb63ea3c/eoe/man/man2/time.2#L18-L23
[random]: https://github.com/calmsacibis995/irix-657m-src/blob/822f4fcb99524a2fa03747acc4c5946eeb63ea3c/irix/lib/libc/src/math/drand48.c#L99-L173
[monitor]: https://github.com/calmsacibis995/irix-657m-src/blob/822f4fcb99524a2fa03747acc4c5946eeb63ea3c/stand/arcs/lib/libsk/graphics/NEWPORT/ng1_init.c#L405-L484
[interval]: https://registry.khronos.org/OpenGL/extensions/SGI/GLX_SGI_swap_control.txt
[trace]: https://github.com/MichaelStromberg/electropaint/blob/6cfbbc14be1c85a99f2089998869b3894aa94ffa/docs/ground-truth.md#L1-L24
[loop]: https://github.com/MichaelStromberg/electropaint/blob/6cfbbc14be1c85a99f2089998869b3894aa94ffa/docs/spec/animation.md#L563-L605
[controls]: https://github.com/MichaelStromberg/electropaint/blob/6cfbbc14be1c85a99f2089998869b3894aa94ffa/docs/spec/animation.md#L205-L219
[hue]: https://github.com/MichaelStromberg/electropaint/blob/6cfbbc14be1c85a99f2089998869b3894aa94ffa/docs/spec/animation.md#L489-L495
[drawing]: https://github.com/MichaelStromberg/electropaint/blob/6cfbbc14be1c85a99f2089998869b3894aa94ffa/docs/spec/rendering.md#L43-L61
[rng]: https://github.com/MichaelStromberg/electropaint/blob/6cfbbc14be1c85a99f2089998869b3894aa94ffa/docs/spec/animation.md#L529-L557
[options]: https://github.com/MichaelStromberg/electropaint/blob/6cfbbc14be1c85a99f2089998869b3894aa94ffa/docs/spec/controls.md#L475-L493
[keys]: https://github.com/MichaelStromberg/electropaint/blob/6cfbbc14be1c85a99f2089998869b3894aa94ffa/docs/spec/controls.md#L247-L251
[startup]: https://github.com/MichaelStromberg/electropaint/blob/6cfbbc14be1c85a99f2089998869b3894aa94ffa/docs/ground-truth.md#L37-L50
[quad]: https://github.com/MichaelStromberg/electropaint/blob/6cfbbc14be1c85a99f2089998869b3894aa94ffa/docs/spec/rendering.md#L484-L493
[mirror-key]: https://github.com/sgi-demos/sgi-demos/blob/aa8f82c17547cabd268aed37f922ab8fef68b534/demos/ep-1994/decomp/README.md#L19-L29
