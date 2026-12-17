# *Electropaint* for Mac & Web

*Electropaint* comes from the **Silicon Graphics (SGI)** workstation era of the
mid-1980s to early 1990s, when demos put real-time graphics horsepower on
display. Created by **David A. Tristram** as an IRIX screensaver, it turns
repeating squares into hypnotic waves of color and motion.

[![Electropaint's 1994 default script animated at 30 fps](docs/assets/electropaint.webp)](https://oppegard.github.io/electropaint/)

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

The default session is a deterministic reconstruction of the famous “mello”
script in [Electropaint 1994 (OpenGL,
decompiled)](https://sgi-demos.org/sgi-demos/demos/ep-1994-ogl-decomp/web/).
Like the Mac screensaver and preview, it runs at **36 steps per second**
and draws intermediate poses at the display refresh rate. Both looks keep
the same pace. Live controls and other sessions run at 60 steps per second.
New `mello` timelines save the 36 Hz rate. Older files retain their saved
60 Hz rate when imported.

The script uses smooth HLS color, randomized actuator timing and a
128-shape transform history. Press `M` to switch between the shipped 1994
camera/single-wing appearance and its restored OpenGL camera/four mirrored
wings. As in the decompiled demo, this changes only the presentation; the
script continues uninterrupted.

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

The 1994 default-script session is based on the decompiled source maintained by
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

The native macOS screensaver runs the preserved 1994 C default script with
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
