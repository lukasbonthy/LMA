#!/usr/bin/env python3
"""Expose the existing Orchestrated image and video mesh renderer for Wisdom."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIRECTORY = ROOT / "dist/client/_next/static/chunks/pages"
MARKER = "window.AcademyWisdomGallery"
ANCHOR = "class ty{constructor"
START = "// Wisdom renders video"

ADAPTER = """
// Wisdom renders video with the same geometry, UV warp, cloth and motion as the
// original case gallery. The caller supplies its marked-up video elements.
window.AcademyWisdomGallery = {
    mount(canvas, frames) {
        const touch = window.matchMedia("(pointer: coarse)").matches;
        const renderer = new tv(canvas, frames, "gl", {
            scrollAttached: touch,
            overscan: .25 * Number((0,G.mO)()),
        });
        // Reels keep the original gallery mesh and pinch. Their captions and
        // controls share the film's position, so there is no separate entry lift.
        Object.assign(renderer.params, {
            strength:.092, bow:.43, depth:0, lift:0, oil:0,
            flow:0, flare:.045, flareWave:0, flareFast:1.2
        });
        // A video may have a decoded poster before the GPU texture is resident.
        // Keep that native picture visible until the renderer can paint it.
        const tick = renderer.tick;
        renderer.tick = (time, delta)=>{
            tick(time, delta);
            if (renderer.suspended || !renderer.renderer) return;
            for (const item of renderer.items) {
                const painted = !!(renderer.canvasShown && item.entry?.ready && !item.entry.evicted);
                if (item.inner.hasAttribute("data-wisdom-painted") !== painted)
                    item.inner.toggleAttribute("data-wisdom-painted", painted);
            }
        };
        const compact = window.matchMedia("(max-width: 850px), (max-aspect-ratio: 4/5)");
        const updateFilmEdge = ()=>{
            renderer.material?.setFloat("uWisdomEdge", compact.matches ? .15 : 0);
            renderer.dirty = true;
        };
        updateFilmEdge();
        compact.addEventListener("change", updateFilmEdge);
        renderer.setReducedMotion((0,p.dX)());
        renderer.setLite((0,R.O$)(), true);
        const stopMotion = (0,p.oj)(()=>renderer.setReducedMotion((0,p.dX)()));
        const stopLite = (0,R.Xg)(value=>renderer.setLite(value));
        const region = canvas.parentElement;
        region.dataset.wisdomRenderer = renderer.isGl ? "native" : "fallback";
        canvas.addEventListener("webglcontextlost", ()=>{
            region.dataset.wisdomRenderer = "fallback";
        });
        renderer.setSuspended(true);
        renderer.start();
        return {
            measure:()=>renderer.measure(),
            refreshPage:()=>{
                window.lenis?.resize?.();
                c.u.refresh();
                renderer.measure();
            },
            rectangle:frame=>renderer.drawnRect(frame),
            suspend:value=>renderer.setSuspended(value),
            ripple:frame=>renderer.ripple(frame, .77, void 0, .023, .21),
            destroy:()=>{
                compact.removeEventListener("change", updateFilmEdge);
                stopMotion();
                stopLite();
                renderer.destroy();
            },
        };
    },
};
"""


def main():
    (path,) = DIRECTORY.glob("index-*.js")
    source = path.read_text()
    if source.count(ANCHOR) != 1:
        raise RuntimeError("The original case gallery renderer anchor changed")
    if MARKER in source:
        if source.count(MARKER) != 1 or source.count(START) != 1:
            raise RuntimeError("Could not identify the Wisdom gallery adapter")
        start = source.index(START)
        end = source.index(ANCHOR, start)
        updated = source[:start] + ADAPTER.lstrip() + source[end:]
    else:
        updated = source.replace(ANCHOR, ADAPTER + ANCHOR, 1)
    # Zero is the native gallery default. Wisdom's phone layout sets this
    # uniform on its own material so the mask follows each deformed vertex.
    uniform = "uniform float uWisdomEdge;"
    if uniform not in updated:
        anchor = "uniform float uAlpha;\nuniform float uMorph;"
        if updated.count(anchor) != 1:
            raise RuntimeError("The gallery alpha uniform changed")
        updated = updated.replace(anchor, uniform + "\n" + anchor, 1)
    edge = "if (uWisdomEdge > 0.0) alpha *= smoothstep(0.0, uWisdomEdge, 1.0 - vUv.y);"
    if edge not in updated:
        anchor = "  float alpha = uAlpha;\n"
        if updated.count(anchor) != 1:
            raise RuntimeError("The gallery alpha calculation changed")
        updated = updated.replace(anchor, anchor + "  " + edge + "\n", 1)
    if updated != source:
        path.write_text(updated)
    print("Wisdom feed wired to the original WebGL media gallery.")


if __name__ == "__main__":
    main()
