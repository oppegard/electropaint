# Jon Lin · reconstructed

Choose **Jon Lin · reconstructed** in the web Session menu, or open
`?session=jon-lin`. Compare the opening red square with
[1.27 seconds into Jon Lin’s video](https://youtu.be/StA81MNuqB8?t=1).
The web session lasts 4 minutes 35.2 seconds. It always starts with four
strands. **IRIX Indy · mello** remains the default.

- **M** switches between one and four strands without changing time.
  The automatic loop keeps that choice. **Replay** restores four strands.
- **Pause** holds the current picture. With reduced motion enabled,
  press **Resume** to start. **F** toggles full screen. The normal stage
  uses the recording’s 4∶3 aspect ratio.
- **Export** saves a TimelineV1 reference to the bundled
  `jon-lin-quad-v1` sequence. **Import** starts it from the beginning.
  The sequence takes no seed or extra control events. **Continue** leaves
  the reconstruction and starts live controls at their defaults.

## What the recording establishes

[Jon Lin’s terminal](https://youtu.be/StA81MNuqB8?t=1) shows `ep -r -q`.
Lin [described recording the control changes](https://www.youtube.com/watch?v=StA81MNuqB8&lc=UggbHNhc0HT5pXgCoAEC.875bW1bC_X6AbRTfgQDyTf)
and [reported losing the script](https://www.youtube.com/watch?v=StA81MNuqB8&lc=UggbHNhc0HT5pXgCoAEC.875bW1bC_X6876YhhzH__n).
David A. Tristram’s [Panel Library playback code](../igl_0.1.8/src/panel/panel.c#L1823-L1883)
reads recorded actions. Michael Stromberg’s IRIX 5.3 analysis documents the
[playback and quad options](https://github.com/MichaelStromberg/electropaint/blob/6cfbbc14be1c85a99f2089998869b3894aa94ffa/docs/spec/controls.md#L475-L493),
[animation](https://github.com/MichaelStromberg/electropaint/blob/6cfbbc14be1c85a99f2089998869b3894aa94ffa/docs/spec/animation.md#L570-L606)
and [projection and draw order](https://github.com/MichaelStromberg/electropaint/blob/6cfbbc14be1c85a99f2089998869b3894aa94ffa/docs/spec/rendering.md#L439-L517).

The original seed, mouse movements and bytes of `panel.script` remain
unknown. A previous seed search could not reproduce the sequence. Different
combinations of size, depth and tilt can produce similar pictures.

## How the web session works

Both 30 fps captures show the red square at frame 38, centered near (80, 60)
on a 160 × 120 grid. We used one continuous 4∶3 shot with no crop. Frame
8293 still shows faint green marks. The last nine frames are black.
There were no identical adjacent frames in the downsampled 480p run.
Blended edges and compression limit individual square measurements.
We found no clear cut or pause that required a change to the time scale.

The web clock uses [36 steps per second](irix-timing.md) with display
interpolation. The 8,256 visible video frames span 9,907.2 steps. Rounding
the loop to 9,907 steps shortens it by about 5.6 ms. The capture rate
alone cannot tell us how fast the Indy calculated poses.

The [cue tables](../src/jon-lin-cues.ts) contain seconds since the opening
and three sets of estimates. The [evaluator](../src/jon-lin.ts) interpolates
angles before wrapping hue. Outline switches at the midpoint.

| Track | What varies | Where it applies |
| --- | --- | --- |
| View | Tilt and visible length | Whole trail at the current time |
| Motion | Arm, wrist, spin, flip, twist, size and depth spacing | Each slot at its birth time |
| Palette | Hue, lightness, outline and saturation | Each slot at its birth time |

We marked changes in spread, center opening, turn spacing, orientation,
square size and color. We fitted the opening by hand. For later sections,
an offline search varied the motion and tilt estimates against blurred
32 × 24 maps of the lit areas. It projected square centers with the Indy
camera and refined one control at a time. Color estimates used pixels near
the projected positions. We adjusted the narrow trail, fan and closing
taper by eye. Saturation approximates the captured colors. The precise
control paths, outline changes and transitions are choices for this replay.

The renderer centers the cumulative depth, then advances by each slot’s
spacing. A partial last slot grows as the trail length changes. The
[shared Indy geometry](../src/indy.ts) generates every square with the
same camera, reflection order and complementary outline rules as mello.
No source frames, search code or network access are required for playback.

## How close is it?

The 30-second pilot improved both median scores over stock quad and
showed the six landmarks in order. The final web version still differs
in the spacing, phase, brightness and colors of individual squares.

| Comparison set | Frames | Stock overlap | Web overlap | Stock RGB | Web RGB |
| --- | ---: | ---: | ---: | ---: | ---: |
| Feasibility checkpoint | 35 | .216 | .361 | .281 | .497 |
| Final opening | 35 | .216 | .403 | .281 | .506 |
| Full run | 300 | .213 | .415 | .236 | .502 |
| Separate full-run check | 275 | .211 | .440 | .231 | .507 |

We compared fixed timestamps. The following timing estimates are a separate
diagnostic. For each landmark we compared a window of up to 21 frames
with offsets of up to one second, using RGB cosine similarity after a
3.5-pixel blur at 160 × 120. Negative offsets mean the web image looked
closest earlier. Shape differences also affect the offsets.

| Video time | Visible feature | Closest offset |
| --- | --- | ---: |
| 0:01.27 | Red square | 0.00 s |
| 0:05.00 | Open ring | −0.17 s |
| 0:12.17 | Pink foreground and yellow center | −0.90 s |
| 0:15.00 | Narrow trail | +0.33 s |
| 0:24.90 | Pink turns | −1.00 s, at the search limit |
| 0:27.73 | Blue and violet spiral | +0.17 s |

Two opening windows missed the half-second goal. At
[1:42.47](https://youtu.be/StA81MNuqB8?t=102), the web strands bend
the wrong way and the colors diverge. At
[1:59.77](https://youtu.be/StA81MNuqB8?t=119), the web trail is too
straight. The [blue fan](https://youtu.be/StA81MNuqB8?t=179) has
different blade spacing. The closing turns are too dense.

## Repeat the comparison

Build the site with `npm ci` and `npm run build`. Serve the build locally.

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist
```

The optional [comparison script](../scripts/compare-jon-lin.py) requires
FFmpeg, Google Chrome and a Python environment with NumPy, SciPy and
Playwright. Run it in another terminal with a local 640 × 480 copy.
The two SHA-256 hashes below identify the encodes used here.

```text
640 × 480  53e80f56b42319dc9c59699b266eb5c07fcd009bd67e823c46b40292f6876f74
480 × 360  d43699663282ab92dd9b8206054bcc6c6eda6a7aa713d5a100b4db0c2ac2cc83
```

```sh
python3 scripts/compare-jon-lin.py /path/to/480.webm --csv /tmp/full.csv
python3 scripts/compare-jon-lin.py /path/to/480.webm --audit --csv /tmp/audit.csv
```

The script drives WebGL2 at 640 × 480. It advances both sessions from
the beginning. Stock quad uses seed `747693121`. Each score compares a
160 × 120 pair. Overlap is intersection over union of pixels with a peak
channel above 0.23, after 5 × 5 dilation. RGB is cosine similarity after
a Gaussian blur with a two-pixel standard deviation. Both range from
zero to one. Neither measures the fraction of original events recovered.

The fit sampled every sixth frame from the red square. It excluded offsets
13–17 within each second and the spans [550, 580), [3000, 3060) and
[6750, 6810). We inspected the 300 comparison frames during development.
The separate check samples offset 7 each second, outside the fitting grid.
Browser rasterization and video decoding can change the last digits.

The [numerical tests](../tests/jon-lin.test.ts) also give square centers
and fill colors for a future port. They check repeatability independently
of how closely the chosen controls match Lin’s recording.
