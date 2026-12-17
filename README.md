# *Electropaint* for Mac & Web

*Electropaint* comes from the **Silicon Graphics (SGI)** workstation era of the
mid-1980s to early 1990s, when demos put real-time graphics horsepower on
display. Created by **David A. Tristram** as an IRIX screensaver, it turns
repeating squares into hypnotic waves of color and motion.

[![IRIX Indy in the Mac preview at 30 fps, seed 747693121](docs/assets/electropaint.webp)](https://oppegard.github.io/electropaint/)

[**Run the live demo →**](https://oppegard.github.io/electropaint/)

[**Download the Mac Screensaver →**](https://github.com/oppegard/electropaint/releases/tag/latest)

## Background

Growing up in the 1990s, I remember being captivated by an [SGI O2](https://en.wikipedia.org/wiki/SGI_O2) on the cover of *UNIX Review* magazine at my local grocery store. SGI workstations always held a certain mystique for me. Beautiful, almost alien machines that seemed impossibly out of reach. The closest I ever got was popping Jurassic Park into the VCR ("It's a UNIX system! I know this!").

Somewhere along the way, I discovered *Electropaint*, a mesmerizing screensaver for SGI workstations. I never had the chance to see it running on actual SGI hardware.

This is my love letter to *Electropaint*.

## Historical context

David A. Tristram created Electropaint as an SGI IRIX screensaver. The preserved
source carries a 1986 Panel Library/Electropaint copyright notice and describes
both a screensaver and an interactive mode. Its apparent complexity comes from
a compact system: a history of shapes is transformed by controls such as
wheel, spin, flip, arm, wrist, twist, and zoom. The Panel Library's compound
sliders can modulate those values automatically, while its recorder can capture
and replay a changing control state.

The surviving source represents two historical editions:

- The classic IRIS_4D edition uses an indexed 128-color spectrum map.
- The IRIS_GT edition adds RGB color, alpha blending, lighting, material and
  depth controls, ribbons, and additional color channels.

[How fast did Electropaint run on an SGI Indy?](docs/irix-timing.md)
traces the display loop through the recovered MIPS code and compares it
with a recording of the screensaver running on IRIX 6.2.

## Project goal

The goal is to preserve the behavior and character of those editions in a
browser, not merely reproduce a similar animation. The port therefore aims to:

- translate the source constants, defaults, history, interpolation, matrix
  order, color behavior, and compound controls into a deterministic engine;
- express the original fixed-function graphics behavior explicitly in WebGL2,
  including accumulation, smear, smooth, stippled fade, outlines, alpha,
  lighting, and depth;
- retain the original controls and shortcuts in a usable desktop interface;
- provide versioned JSON recording and replay with stable control IDs; and
- remain a backend-free build that can be hosted on any static file host.

## IRIX Indy

The Mac screensaver, preview app and default web session reconstruct
David Tristram’s IRIS GL `mello` show. A red square with a cyan outline
grows into a trail of 40 squares per strand. The script varies the motion, color and
outlines. Both platforms advance **36 steps per second** and draw smooth
intermediate poses at the display refresh rate.

The Mac screensaver gives each new view an equal chance of showing one
strand or four mirrored strands. The Mac preview and the web session
start with one strand. Pass `-q` to the preview for four.

Each launch uses the current time in whole seconds as its seed. To replay
[hirudov’s Indy recording](https://youtu.be/tf5xnR_Qj6Y), open the
[short run](https://oppegard.github.io/electropaint/?seed=747693110) or
[long run](https://oppegard.github.io/electropaint/?seed=747693121).
For a local build, append `?seed=747693121` to the web address.
The [Mac guide](macos/README.md#replay-a-recording) explains how to use
the same seed in the preview. The recording speeds up later, so compare
the order of patterns at matching steps.

### Web playback

- Click **Quad Strands M** next to **Full Screen F** to show four mirrored
  strands. Click **Single Strand M** to return to one. Pressing `M` does
  the same thing. The script continues from the same step.
- **Export** saves the `irix-indy` profile, seed and rate in a TimelineV1
  file. **Replay** and **Import** start the same sequence again.
- Older `ep-1994-ogl-decomp` files retain the OpenGL animation, its two
  camera modes and the saved rate of 36 or 60 Hz.
- Live controls and other sessions run at 60 steps per second. In live
  controls, [`M` toggles smoothing](docs/irix-timing.md#original-iris-gl-command-line-options).

The other bundled autoplay sequences are clearly labeled reconstructions. A
`source` compatibility mode preserves known source behavior, while `corrected`
mode applies the one documented visual correction: restoring the omitted
outline on the first mirrored shape.

The Session menu also includes a deterministic reconstruction of Ralph
Thomas's 2013 [Elektropaint.js](https://github.com/iamralpht/elektropaintjs)
interpretation—the rolling, perspective-stacked animation many people
recognize as the Electropaint screensaver. It retains the original
implementation's random-walk motion, RGB behavior, and square geometry.

## Source material and credits

The primary historical reference for this project is the
[archived IGL project page](https://web.archive.org/web/20060210060733/http://users.volja.net/wesley/igl.html).
IGL was an open-source IrisGL-to-OpenGL compatibility project for Win32 and X11;
its later releases incorporated the Panel Library and Electropaint sources.

The `igl_0.1.8.zip` release from that archive is extracted in
[`igl_0.1.8/`](igl_0.1.8/). It is kept beside the browser implementation as the
behavioral authority and as the basis for the small C reference harness used by
the numeric tests.

Thanks also to the [sgi-demos/igl](https://github.com/sgi-demos/igl) archive for
pointing the way to the surviving IGL material.

The Indy reconstruction draws on [Michael Stromberg’s IRIX 5.3 traces](https://github.com/MichaelStromberg/electropaint/blob/6cfbbc14be1c85a99f2089998869b3894aa94ffa/docs/ground-truth.md)
and hirudov’s recording of IRIX 6.2. The [timing and replay notes](docs/irix-timing.md#replaying-the-two-launches)
explain the evidence and how we recovered both seeds.

Playback of older OpenGL files uses the decompiled source maintained by
the [sgi-demos project](https://github.com/sgi-demos/sgi-demos/tree/main/demos/ep-1994-ogl-decomp),
with credit to drvink for the decompilation.

Panel Library/Electropaint Copyright © 1986 David A. Tristram. Electropaint™ is
a Registered U.S. Trademark of Tristram Visual.

## License

The browser implementation is distributed under the
[GNU General Public License, version 2](LICENSE). The extracted historical
material remains subject to its original notices and
[`igl_0.1.8/license.txt`](igl_0.1.8/license.txt), which is preserved unchanged.

## Development

The native macOS screensaver runs the same IRIX Indy show with
Metal rendering and no settings. See [build and installation instructions](macos/README.md).

```sh
npm install
npm run dev
```

Run the checks with:

```sh
npm test
npm run build
```

`npm run fixtures` rebuilds the checked-in numeric fixture from the small C
reference harness.

## Repository layout

- `src/` — deterministic engine, controls, timeline support, UI, and WebGL2
  renderer.
- `tests/` — source-derived numeric fixtures and unit tests.
- `igl_0.1.8/` — extracted historical IGL, Panel Library, and Electropaint
  source material.
- `docs/plans/` — implementation plan and per-deviation implementation notes.
