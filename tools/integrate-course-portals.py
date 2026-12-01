#!/usr/bin/env python3
"""Instance the original Orchestrated mesh as three academy course portals.

The scene controller comes from the authorized static export. Install bounded
patches to its draw, projection, and terrain lighting code at unique anchors.
The generated bundle is executable independently of this build-time script.
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CHUNKS = ROOT / "dist/client/_next/static/chunks/pages"
MARKER = "prepareAcademyPortals(camera)"
REEL_MARKER = "class AcademyHeroReels"

SCENE_METHODS = """
prepareAcademyPortals(camera) {
    // All three objects share the original mesh, clip, material, and bloom pass.
    if (!document.documentElement.hasAttribute("data-academy-mounted") || !this.models.length) return;
    const model = this.models[0];
    const origin = model.transform.worldPosition;
    const rotation = model.transform.worldRotation;
    const matrix = model.transform.worldMatrix.m;
    const direction = camera.worldRight;
    const projectedOrigin = camera.worldToScreenPoint(origin);
    const projectedRight = camera.worldToScreenPoint(b.A.add(origin, direction));
    const widthPerUnit = Math.abs(projectedRight.x - projectedOrigin.x);
    const originalScale = new b.A(
        Math.hypot(matrix[0], matrix[1], matrix[2]),
        Math.hypot(matrix[4], matrix[5], matrix[6]),
        Math.hypot(matrix[8], matrix[9], matrix[10])
    );
    const maximumWidth = .231;
    const scale = Math.min(.64, maximumWidth / Math.max(.01, widthPerUnit * originalScale.x * 4.59));
    // Use elapsed wall time so slow renderers can finish the three-way intro.
    // The original scene clock clamps frame deltas at 1/30s.
    if (!this.introHeld && this.academyReleasedAt === undefined) {
        this.academyReleasedAt = L.instance.time;
    }
    const spread = this.introHeld ? 0 : (0,a.F0)(.05, .95, L.instance.time - this.academyReleasedAt);
    const screenStride = .258 - Math.min(.040, Math.max(0, this.renderer.aspectRatio - .85) * .036);
    const worldStride = Math.min(9, screenStride / Math.max(.03, widthPerUnit));
    const reduced = (0,eP.dX)();
    const activeTrack = this.hoverSuppressed ? "" : document.documentElement.dataset.academyHover;

    if (!this.academyPortals) {
        this.academyPortals = [
            {track:"wealth", color:new $.A(1,.78,.49,1).gammaToLinearSpace},
            {track:"god", color:model.mat.emission},
            {track:"mindset", color:new $.A(.73,1,.89,1).gammaToLinearSpace}
        ].map(portal => ({...portal, transform:new C, hover:0, worldPosition:new b.A}));
    }
    const active = !!activeTrack;
    if (active !== this.logoHover) {
        this.logoHover = active;
        this.eventDispatcher.dispatchEvent(new eM.A(
            active ? eM.A.LOGO_HOVER_IN : eM.A.LOGO_HOVER_OUT, {}
        ));
    }
    const bounds = [];
    for (let index = 0; index < this.academyPortals.length; index++) {
        const portal = this.academyPortals[index];
        const side = index - 1;
        const hovering = activeTrack === portal.track;
        const hoverRate = reduced ? 1 : Math.min(1, 9 * L.instance.dt);
        portal.hover += (+hovering - portal.hover) * hoverRate;
        const size = side ? scale * spread : 1 + (scale * 1.06 - 1) * spread;
        const portalScale = originalScale.clone().multiplyScalar(size * (1 + .10 * portal.hover));
        const position = origin.clone();
        position.add(direction.clone().multiplyScalar(side * worldStride * spread));
        if (side) position.add(camera.worldForward.multiplyScalar(-.18 * spread));
        if (!reduced) {
            position.y += (Math.sin(L.instance.time * 1.14 + index * 2.07) * .065 + portal.hover * .10) * spread;
        }
        const orientation = rotation.clone();
        orientation.rotateY(-side * .105 * spread);
        portal.transform.setPositionRotationScale(position, orientation, portalScale);
        portal.worldPosition.copy(position);
        portal.drawable = side === 0 || spread > .015;
        const visible = spread > .90 && this.contentTransitionProgress < .35 && !this.hoverSuppressed;
        bounds.push(this.academyPortalBounds(camera, portal, visible));
    }
    this.academyLightAmount = spread;
    window.AcademyPortals?.update(bounds);
}

academyPortalBounds(camera, portal, visible) {
    const transform = portal.transform.worldMatrix;
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const x of [-2.29, 2.245]) {
        for (const y of [-1.535, 1.504]) {
            for (const z of [-.51, .51]) {
                const point = camera.worldToScreenPoint(new b.A(x, y, z).transform(transform));
                left = Math.min(left, point.x);
                right = Math.max(right, point.x);
                top = Math.min(top, point.y);
                bottom = Math.max(bottom, point.y);
            }
        }
    }
    return {
        track: portal.track,
        x: (left + right) / 2,
        y: (top + bottom) / 2,
        width: right - left,
        height: bottom - top,
        visible: visible && Number.isFinite(left + right + top + bottom)
    };
}

draw(e) {
    if (!this.academyPortals) {
        this.handleLogoHover(e);
        for (const model of this.models) {
            const material = model.mat.material;
            this.setUniforms(material, e);
            material.setMatrix("_World", model.transform.worldMatrix);
            this.renderer.draw(model.mesh, material);
        }
        return;
    }
    const model = this.models[0];
    const material = model.mat.material;
    this.setUniforms(material, e);
    for (const portal of this.academyPortals) {
        if (!portal.drawable) continue;
        material.setMatrix("_World", portal.transform.worldMatrix);
        material.setVector3("_LightPosition", portal.worldPosition);
        material.setColor("_EmissionColor", portal.color);
        this.renderer.draw(model.mesh, material);
    }
}
"""

TERRAIN_LIGHT = """
vec3 academyPortalSpill(vec3 p, vec3 n, vec3 source, vec3 color) {
    vec3 delta = source - p;
    float dist2 = dot(delta, delta);
    float facing = max(0., dot(n, delta * inversesqrt(max(dist2, .01))));
    return color * (.15 + .85 * facing) / pow(1. + dist2 / 4.5, 2.);
}
"""

REEL_PREVIEWS = """
const academyLensHalfHeight = .76;
const academyLensAspect = 1.78;
const academyLensDepth = .08;
class AcademyHeroReels {
    constructor(renderer, preloader) {
        this.renderer = renderer;
        this.material = new eA(renderer, preloader, "hoverVideo");
        this.material.setPreMultipliedAlphaBlending();
        this.quad = new tr(renderer);
        this.reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
        this.entries = ["wealth", "god", "mindset"].map(track => {
            const poster = new Image();
            const video = document.createElement("video");
            video.muted = video.defaultMuted = video.loop = video.playsInline = true;
            video.preload = "none";
            poster.addEventListener("error", () => {
                poster.src = `/academy/intros/${track}.webp`;
            }, { once: true });
            poster.src = `/academy/intros/${track}-loop.webp`;
            return {track, poster, video, texture:new Q.A(renderer), lastUpload:0, lastTime:-1};
        });
        document.addEventListener("visibilitychange", () => {
            if (document.hidden) this.setActive(null);
        });
    }

    setActive(entry) {
        if (entry === this.active) return;
        this.active?.video.pause();
        this.active = entry;
        if (!entry) return;
        const video = entry.video;
        if (!video.hasAttribute("src")) video.src = `/academy/intros/${entry.track}-loop.mp4`;
        video.play().catch(() => {});
    }

    getPreview(track) {
        const entry = this.entries.find(item => item.track === track);
        return entry?.source || null;
    }

    getAperture(track) {
        const portal = this.portals?.find(item => item.track === track);
        if (!portal || !this.camera || !this.getPreview(track)) return null;
        const matrix = portal.transform.worldMatrix;
        let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
        for (const x of [-1, 1]) {
            for (const y of [-1, 1]) {
                const point = new b.A(x * academyLensHalfHeight * academyLensAspect, y * academyLensHalfHeight, academyLensDepth);
                const projected = this.camera.worldToScreenPoint(point.transform(matrix));
                left = Math.min(left, projected.x);
                right = Math.max(right, projected.x);
                top = Math.min(top, projected.y);
                bottom = Math.max(bottom, projected.y);
            }
        }
        return {x:(left + right) / 2, y:(top + bottom) / 2, width:right - left, height:bottom - top};
    }

    draw(camera, portals, spread, fade, reel) {
        if (!portals || spread < .43 || fade <= .01 || document.hidden) {
            this.setActive(null);
            return;
        }
        this.camera = camera;
        this.portals = portals;
        const bridge = window.AcademyPortals;
        bridge?.setPreviewProvider?.(this);
        const selected = reel?.track || document.documentElement.dataset.academyHover;
        const now = performance.now();
        if (!this.idleSince || selected) this.idleSince = now;
        const idleIndex = [1, 0, 2][Math.floor((now - this.idleSince) / 7200) % 3];
        const active = selected ? this.entries.find(entry => entry.track === selected) : this.entries[idleIndex];
        this.setActive(this.reduced.matches || reel?.amount >= .95 ? null : active);

        const material = this.material;
        const arrival = Math.min(1, (spread - .43) / .52);
        material.setFloat("_AcademyLens", 1);
        material.setFloat("_Scale", academyLensHalfHeight);
        material.setFloat("_AspectRatio", academyLensAspect);
        material.setFloat("_AcademyLensDepth", academyLensDepth);
        material.setFloat("_Feather", .2);
        material.setFloat("_RayDistance", .12);
        material.setFloat("_Additive", .10);
        material.setMatrix("_ViewProjection", camera.viewProjection);

        for (let index = 0; index < this.entries.length; index++) {
            const entry = this.entries[index];
            const portal = portals[index];
            if (!portal?.drawable) continue;
            const playing = entry === this.active && !entry.video.paused && entry.video.readyState >= 2;
            if (playing && entry.video.currentTime !== entry.lastTime && now - entry.lastUpload >= 66) {
                const startedAt = performance.now();
                entry.texture.setImage(entry.video);
                entry.lastTime = entry.video.currentTime;
                entry.lastUpload = now;
                entry.source = entry.video;
                tt.l.heroVideoUploads += 1;
                tt.l.heroVideoUploadMs = Math.max(tt.l.heroVideoUploadMs, performance.now() - startedAt);
            } else if (!entry.source && entry.poster.naturalWidth) {
                entry.texture.setImage(entry.poster);
                entry.source = entry.poster;
            }
            if (!entry.source) continue;
            const attention = portal.hover * .065 + (entry === active ? .035 : 0);
            const shade = selected && entry.track !== selected ? 1 - (reel?.amount || 0) * .55 : 1;
            material.setFloat("_Opacity", arrival * fade * shade * Math.min(.995, .91 + attention));
            material.setMatrix("_World", portal.transform.worldMatrix);
            material.setTexture("_Texture", entry.texture);
            this.renderer.draw(this.quad, material);
            if (arrival >= .85) bridge?.setPreviewReady?.(entry.track);
        }
    }
}
"""

LENS_FRAGMENT = """
    if (_AcademyLens > 0.5) {
        vec2 uv = vUV;
        vec2 box = abs(uv - .5) - vec2(.45,.43);
        float roundedEdge = length(max(box, 0.)) + min(max(box.x,box.y),0.) - .047;
        float aperture = 1. - smoothstep(-.087, .016, roundedEdge);
        vec2 ray = (uv - .5) * .011;
        vec3 center = texture(_Texture, uv).rgb;
        vec3 fringe = (texture(_Texture, uv + ray).rgb + texture(_Texture, uv - ray).rgb) * .5;
        vec3 footage = mix(center, fringe, .16);
        footage = pow(footage, vec3(1.80));
        float alpha = aperture * _Opacity;
        fragColor = vec4((footage * 1.56 + vec3(.008,.008,.012)) * alpha, alpha);
        return;
    }
"""


def replace_one(source, old, new):
    if source.count(old) != 1:
        raise RuntimeError(f"Expected a unique renderer anchor: {old[:90]!r}")
    return source.replace(old, new, 1)


def glsl(text):
    return json.dumps(text)[1:-1].replace(r"\t", "\t")


def patch_reels(source):
    if REEL_MARKER in source:
        return source

    source = replace_one(source, "class tn{", REEL_PREVIEWS.strip() + "\nclass tn{")
    source = replace_one(
        source,
        'this.hoverVideo=document.documentElement.hasAttribute("data-academy-mounted")||window.matchMedia("(pointer: coarse)").matches?null:new tn(this.renderer,t)',
        'this.academyHeroReels=(document.getElementById("academy-hero-root")||document.documentElement.hasAttribute("data-academy-mounted"))?new AcademyHeroReels(this.renderer,t):null,'
        'this.hoverVideo=this.academyHeroReels||window.matchMedia("(pointer: coarse)").matches?null:new tn(this.renderer,t)',
    )
    source = replace_one(
        source,
        '!academyPortals&&this.hoverVideo?.draw(this.camera,o,this.scene.hoverVideoOpacity*_*(1-h)*this.full);',
        '!academyPortals&&this.hoverVideo?.draw(this.camera,o,this.scene.hoverVideoOpacity*_*(1-h)*this.full);\n'
        'this.academyHeroReels?.draw(this.camera,academyPortals,this.scene.academyLightAmount,(1-h)*(1-l),academyReel);\n',
    )
    source = replace_one(
        source,
        'this.camera.hoverScale=1-ts.hoverDamp*this.reelAmount,',
        'this.camera.hoverScale=1-ts.hoverDamp*this.reelAmount;\n'
        'const academyReel = window.AcademyPortals?.reelState?.();\n'
        'const reelPush = academyReel?.amount ?? 0;\n'
        'if (reelPush) {\n'
        '    this.camera.distance -= 1.38 * reelPush;\n'
        '    this.camera.extraPitch += .063 * reelPush;\n'
        '    this.camera.hoverScale *= 1 - .86 * reelPush;\n'
        '}\n',
    )
    source = replace_one(
        source,
        'if(s!==this.videoOn&&(this.videoOn=s,this.hoverVideo?.setActive(s)),t||',
        'if(t)this.academyHeroReels?.setActive(null);if(s!==this.videoOn&&(this.videoOn=s,this.hoverVideo?.setActive(s)),t||',
    )
    if 'if (courseMount) {\n' in source:
        source = replace_one(source, 'if (courseMount) {\n', 'if (courseMount) {\n    this.academyHeroReels?.setActive(null);\n')

    source = replace_one(
        source,
        "    const reduced = (0,eP.dX)();\n    const ",
        """    const reduced = (0,eP.dX)();
    const reel = window.AcademyPortals?.reelState?.();
    const now = performance.now();
    const lightingStep = reduced ? 1 : 1 - Math.exp(-Math.min(.12,(now - (this.academyReelLightingAt ?? now))/1000) * 8);
    this.academyReelLightingAt = now;
    const """,
    )
    original_size = '        const size = side ? scale * spread : 1 + (scale * 1.06 - 1) * spread;'
    source = replace_one(source, original_size, original_size + '''
        const reelPush = reel?.track === portal.track ? reel.amount : 0;
        const passing = reelPush ? 1 + .29 * reelPush : 1 - .17 * (reel?.amount || 0);
        portal.lensFocus ??= 0;
        portal.lensFocus += (+hovering - portal.lensFocus) * lightingStep;
        const rimGain = 1 - spread * (.10 + .34 * portal.lensFocus * (1 - reelPush)) * (1 - .8 * reelPush);
        portal.rimColor ??= portal.color.clone();
        portal.rimColor.setValues(portal.color.r * rimGain, portal.color.g * rimGain, portal.color.b * rimGain, portal.color.a);''')
    source = replace_one(
        source,
        'material.setColor("_EmissionColor", portal.color);',
        'material.setColor("_EmissionColor", portal.rimColor ?? portal.color);',
    )
    source = replace_one(
        source,
        'portal.transform.setPositionRotationScale(position, orientation, portalScale);',
        '''if (reelPush) {
            position.add(direction.clone().multiplyScalar(-side * worldStride * spread * .64 * reelPush));
            position.add(camera.worldForward.multiplyScalar(.58 * reelPush));
            orientation.rotateY(reelPush * (side * .37 - .065));
        }
        portal.transform.setPositionRotationScale(position, orientation, portalScale.multiplyScalar(passing));''',
    )

    fragment_uniform = 'uniform float _RayDistance;\nuniform float _Feather;'
    lens_uniform = 'uniform mediump float _AcademyLens;'
    source = replace_one(source, glsl(fragment_uniform), glsl(fragment_uniform + '\n' + lens_uniform))
    fragment_main = 'void main(void) {\n    float offset = IGN(gl_FragCoord.xy);'
    source = replace_one(source, glsl(fragment_main), glsl(
        'void main(void) {\n' + LENS_FRAGMENT + '    float offset = IGN(gl_FragCoord.xy);'))
    vertex_uniform = 'uniform float _Scale;\n\nout vec2 vUV;\n\nvoid main(void) {\n    vec3 local = aPos * _Scale;'
    source = replace_one(source, glsl(vertex_uniform), glsl(vertex_uniform.replace(
        'uniform float _Scale;', 'uniform float _Scale;\n' + lens_uniform + '\nuniform float _AcademyLensDepth;')))
    source = replace_one(source, 'local.z += .75;', 'local.z += mix(.75, _AcademyLensDepth, _AcademyLens);')
    return source


def patch(source):
    original_draw = '''draw(e){for(let t of(this.handleLogoHover(e),this.models)){let r=t.mat.material;this.setUniforms(r,e),r.setMatrix("_World",t.transform.worldMatrix),this.renderer.draw(t.mesh,r)}}'''
    source = replace_one(source, original_draw, SCENE_METHODS.strip())
    source = replace_one(
        source,
        "this.hoverAmountX>.001||this.hoverAmountY>.001){let e=this.logoTransform",
        "(!this.academyPortals&&(this.hoverAmountX>.001||this.hoverAmountY>.001))){let e=this.logoTransform",
    )
    source = replace_one(
        source,
        "this.scene.setHoverSuppressed(h>.6||this.reelAmount>.01||!this.logoInteractive),this.renderer.renderTarget",
        "this.scene.setHoverSuppressed(h>.6||this.reelAmount>.01||!this.logoInteractive),"
        "this.scene.prepareAcademyPortals(this.camera),this.renderer.renderTarget",
    )
    source = replace_one(
        source,
        'let v=this.scene.getProperty("Scene.fogAmount");this.terrain.draw(',
        '''let v=this.scene.getProperty("Scene.fogAmount");
const academyPortals = this.scene.academyPortals;
if (academyPortals) {
    this.terrain.material.setVector3("_AcademyLightLeft", academyPortals[0].worldPosition);
    this.terrain.material.setVector3("_AcademyLightRight", academyPortals[2].worldPosition);
    this.terrain.material.setFloat("_AcademyLightAmount", this.scene.academyLightAmount * (1 - h));
}
this.terrain.draw(''',
    )
    source = replace_one(
        source,
        "this.hoverVideo?.draw(this.camera,o,this.scene.hoverVideoOpacity",
        "!academyPortals&&this.hoverVideo?.draw(this.camera,o,this.scene.hoverVideoOpacity",
    )
    source = replace_one(
        source,
        'this.hoverVideo=window.matchMedia("(pointer: coarse)").matches?null:new tn(this.renderer,t)',
        'this.hoverVideo=document.documentElement.hasAttribute("data-academy-mounted")||'
        'window.matchMedia("(pointer: coarse)").matches?null:new tn(this.renderer,t)',
    )

    # Keep the native terrain ready while the course owns the display and GPU.
    source = replace_one(source,
        'window.requestAnimationFrame(e=>this.update(e)),this.introHeld&&this.warmedUp)return;',
        'window.requestAnimationFrame(e=>this.update(e)),(this.introHeld||document.body.classList.contains("academy-course-open"))&&this.warmedUp)return;',
    )

    terrain_head = "uniform float _MicroNormal;\nuniform float _ContentTransitionProgress;"
    source = replace_one(
        source,
        glsl(terrain_head),
        glsl(terrain_head + "\nuniform vec3 _AcademyLightLeft;\nuniform vec3 _AcademyLightRight;"
             "\nuniform float _AcademyLightAmount;"),
    )
    terrain_main = "void main(void) {\n\tvec2 texUV = vUV * 4.;"
    source = replace_one(source, glsl(terrain_main), glsl(TERRAIN_LIGHT + "\n" + terrain_main))
    terrain_combination = "c *= albedo;\n\n\tc += reflection(vWorld, n, roughness);"
    source = replace_one(
        source,
        glsl(terrain_combination),
        glsl("""if (_AcademyLightAmount > .001) {
        vec3 leftSpill = academyPortalSpill(vWorld, n, _AcademyLightLeft, vec3(.83, .37, .12));
        vec3 rightSpill = academyPortalSpill(vWorld, n, _AcademyLightRight, vec3(.31, .69, .51));
        c += (leftSpill + rightSpill) * _AcademyLightAmount * (1. - _ContentTransitionProgress);
    }
    """ + terrain_combination),
    )
    return source


def main():
    (path,) = CHUNKS.glob("_app-*.js")
    source = path.read_text()
    patched = patch_reels(source if MARKER in source else patch(source))
    if patched != source:
        path.write_text(patched)
        print("Installed native academy course portals and their in-scene moving reel previews.")
    else:
        print("Native academy course portals and reel previews are already installed.")


if __name__ == "__main__":
    main()
