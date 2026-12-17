# How fast did Electropaint run on an SGI Indy?

```mermaid
flowchart TD
    A["IRIX idle or redraw callback"] --> B["Advance the script one step"]
    B --> C["Draw the squares and wait for OpenGL"]
    C --> D["Request a buffer swap"]
    D --> E["Yield the CPU and return"]
    E --> A
    D --> F["Display the next completed picture"]
    G["Monitor refresh"] --> F
```

**The recovered OpenGL program advances once per display callback.**
The time between callbacks depends on the machine and its workload.
For the IRIX Indy preset we chose **36 steps per second**. That matches
the pace of one recorded Indy closely. The program has no fixed 36 Hz or
60 Hz animation timer in this path.

## What the program does

David A. Tristram wrote Electropaint. Two generations of code survive here.

- The earlier [Panel Library source](../igl_0.1.8/src/panel/D.app/ep.c#L724-L755)
  adds the speed slider value to a phase on each pass through its main loop.
  It then [animates the sliders, draws and swaps buffers](../igl_0.1.8/src/panel/D.app/ep.c#L889-L908).
- The Mac uses the OpenGL screensaver commonly called the 1994 version.
  The [SGI demos timeline](https://sgi-demos.org/timeline/) describes that
  date as an estimate. Mark Laws (drvink) recovered the program from MIPS
  machine code with [EPANOS](https://github.com/drvink/epanos).
  [Brendan Shanks's portable ElectroPortis fork](https://github.com/bslabs/electroportis/tree/8a8d165f28dc267491fd0bac0d2c5fae54e8587c)
  supplies the [preserved C implementation](../macos/vendor/ep.c).
  The exact executable in the Indy recording has yet to be identified.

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
keeps zero for tests. The [Mac adapter](../macos/EPAdapter.c#L57-L61) implements
the same [48-bit generator as SGI libc][random]. This clock selects the
sequence of targets. It does not set the pace. We have not recovered the
recording's seed.

There is also a visible startup difference. Both [the first launch](https://youtu.be/tf5xnR_Qj6Y?t=1)
and [the second launch](https://youtu.be/tf5xnR_Qj6Y?t=12) show a red square
at the center. The portable C code [clears the lightness history](../macos/vendor/ep.c#L214-L241)
to zero. The [drawing loop](../macos/vendor/ep.c#L310-L388) draws the oldest
squares last, so a black square covers the center at startup regardless of
seed. The earlier [Panel Library code](../igl_0.1.8/src/panel/D.app/ep.c#L1824-L1825)
does define a red starting color. This clue alone cannot identify the build
that ran in the video.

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

## Why the preset uses 36 steps per second

The [`mello` script](../macos/vendor/ep.c#L91) keeps 40 squares visible.
Replacing all 40 takes about **1.11 seconds at 36 steps per second** and
**0.67 seconds at 60**. The earlier 60 Hz choice was a reasonable playback
rate for a machine that could complete a step on each 60 Hz refresh.
It makes this particular trail turn over about 67% faster than at 36 Hz.

The [Mac clock](../macos/EPClock.h) advances the script from elapsed time.
The [renderer](../macos/ElectropaintView.m#L209-L218) can draw intermediate
poses between those steps without consuming random numbers. This lets a
fast display show smoother motion while the trail lasts the same time.

The [default web session](../src/reconstructed.ts) uses the same rate.
Its [TypeScript renderer](../src/mello.ts) interpolates the two most recent
poses in either camera mode. The browser uses a repeatable seed. The Mac
[uses the launch time](../macos/ElectropaintView.m#L47). Matching their
playback speed does not guarantee identical patterns.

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
