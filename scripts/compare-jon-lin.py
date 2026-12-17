"""Compare a local copy of Jon Lin's recording with the built WebGL site.

See docs/jon-lin.md for the source hash, dependencies and sampling protocol.
"""

import argparse
import base64
import subprocess
from pathlib import Path

import numpy as np
from playwright.sync_api import sync_playwright
from scipy.ndimage import gaussian_filter, maximum_filter


def samples(audit):
    if audit:
        return np.arange(7, 8256, 30)
    spans = [(550, 580), (3000, 3060), (6750, 6810)]
    return np.array([
        i for i in range(8256)
        if i % 30 == 15 or (i % 6 == 0 and any(lo <= i < hi for lo, hi in spans))
    ])


def reference(video, indices):
    command = [
        "ffmpeg", "-v", "error", "-i", video, "-vf", "scale=160:120:flags=area",
        "-pix_fmt", "rgb24", "-f", "rawvideo", "-",
    ]
    frames = []
    wanted = set(indices + 38)
    with subprocess.Popen(command, stdout=subprocess.PIPE) as decoder:
        for index in range(8303):
            frame = decoder.stdout.read(160 * 120 * 3)
            if index in wanted:
                frames.append(np.frombuffer(frame, dtype=np.uint8).reshape(120, 160, 3))
        decoder.stdout.read()
    if decoder.returncode:
        raise RuntimeError("FFmpeg could not decode the recording")
    return np.array(frames, dtype=np.float32) / 255


def render(browser, url, indices, stock):
    page = browser.new_page(viewport={"width": 1000, "height": 900}, device_scale_factor=1)
    page.add_init_script("""
        window.now = 0;
        performance.now = () => window.now;
        window.requestAnimationFrame = callback => { window.frame = callback; return 1; };
    """)
    page.goto(url + ("?seed=747693121" if stock else "?session=jon-lin"))
    if stock:
        page.locator("#mirrored").evaluate("button => button.click()")
    page.evaluate("""() => {
        const canvas = document.querySelector("#electropaint");
        canvas.style.width = "640px";
        canvas.style.height = "480px";
        window.frame(0);
        if (!canvas.getContext("webgl2") || canvas.width !== 640 || canvas.height !== 480 ||
            document.querySelector("#strand-action").textContent !== "Single Strand") {
            throw Error("Expected 640 × 480 quad playback with WebGL2");
        }
        const small = document.createElement("canvas");
        small.width = 160;
        small.height = 120;
        const ctx = small.getContext("2d", {willReadFrequently: true});
        window.capture = index => {
            const target = index * 1000 / 30;
            while (window.now < target - 0.001) {
                window.now = Math.min(target, window.now + 200);
                window.frame(window.now);
            }
            ctx.drawImage(canvas, 0, 0, 160, 120);
            const data = ctx.getImageData(0, 0, 160, 120).data;
            let bytes = "";
            for (let i = 0; i < data.length; i += 16384) {
                bytes += String.fromCharCode(...data.subarray(i, i + 16384));
            }
            return btoa(bytes);
        };
    }""")
    frames = []
    for index in indices:
        data = page.evaluate("index => window.capture(index)", int(index))
        frames.append(np.frombuffer(base64.b64decode(data), dtype=np.uint8).reshape(120, 160, 4))
    page.close()
    return np.array(frames, dtype=np.float32)[:, :, :, :3] / 255


def scores(source, rendered):
    def mask(image):
        return maximum_filter(image.max(3) > 0.23, (1, 5, 5))

    def unit(image):
        vec = gaussian_filter(image, (0, 2, 2, 0)).reshape(len(image), -1)
        return vec / np.maximum(np.linalg.norm(vec, axis=1, keepdims=True), 0.001)

    a, b = mask(source), mask(rendered)
    overlap = (a & b).sum((1, 2)) / np.maximum(1, (a | b).sum((1, 2)))
    return np.column_stack([overlap, (unit(source) * unit(rendered)).sum(1)])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video", type=Path)
    parser.add_argument("--url", default="http://127.0.0.1:4173/")
    parser.add_argument("--audit", action="store_true")
    parser.add_argument("--csv", type=Path, default=Path("comparison.csv"))
    args = parser.parse_args()
    indices = samples(args.audit)
    source = reference(args.video, indices)
    with sync_playwright() as playwright:
        chrome = playwright.chromium.launch(channel="chrome")
        stock = scores(source, render(chrome, args.url, indices, True))
        result = scores(source, render(chrome, args.url, indices, False))
        chrome.close()
    for label, selection in [("Opening", indices < 900), ("Full run", indices >= 0)]:
        print(label, selection.sum(), "frames, median overlap and RGB similarity")
        for name, data in [("Stock", stock), ("Jon Lin", result)]:
            print(name, np.median(data[selection], axis=0).round(4))
    np.savetxt(args.csv, np.column_stack([indices + 38, indices / 30, stock, result]),
               header="source_frame,seconds,stock_overlap,stock_rgb,jon_overlap,jon_rgb",
               comments="", delimiter=",", fmt="%.6f")
