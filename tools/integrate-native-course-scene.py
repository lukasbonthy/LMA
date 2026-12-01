#!/usr/bin/env python3
"""Connect the academy course stage to the original terrain renderer.

Course visits borrow its existing canvas, geometry backend and bloom. The
independent course camera leaves the main webpage's scene timeline untouched.
"""

import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CHUNKS = ROOT / "dist/client/_next/static/chunks/pages"
MARKER = "renderAcademyCourse(stage, mount)"
METHODS_START = "\nrefreshAcademyCanvas() {"
METHODS_END = "whenIntroAt(e){return this.scene.introClock"

COURSE_METHODS = r'''
refreshAcademyCanvas() {
    this.academyHomeContainer ??= this.canvasManager.container;
    const mount = this.canvasManager.canvas.closest("#academy-native-mount");
    this.canvasManager.container = mount || this.academyHomeContainer;
    this.canvasManager.update(0);
}

endAcademyCourse() {
    if (!this.academyCourse) return;
    this.academyCourse = null;
    this.refreshAcademyCanvas();
    this.veiled = this.transitionFade < 1;
    this.post.setStrengthOverride(null);
    this.bloomOverridden = false;
    const light = $.A.fromHex("#ffbd9e").vector3;
    this.terrain.material.setVector3("_LightColor", light);
    const dust = [this.particles.pointRenderer.material, this.particles.particleLightMap.material];
    for (const material of dust) {
        material.setVector3("_Color0", new b.A(1, .7, .4));
        material.setVector3("_Color1", $.A.fromHex("#9e5ddf").vector3);
    }
    for (const capture of this.academyCaptures?.splice(0) ?? []) {
        capture.reject(new Error("The course was closed before a frame could be captured."));
    }
}

buildAcademyModel(stage, state, index) {
    this.academyModels ??= new Map();
    const key = state.courseId + ":" + index;
    if (this.academyModels.has(key)) return this.academyModels.get(key);
    const pieces = stage.buildSculpture?.(state.courseId, state.track, index);
    if (!Array.isArray(pieces) || !pieces.length) return null;

    const minimum = [Infinity, Infinity, Infinity];
    const maximum = [-Infinity, -Infinity, -Infinity];
    for (const piece of pieces) {
        for (let offset = 0; offset < piece.positions.length; offset += 3) {
            for (let axis = 0; axis < 3; axis++) {
                const value = piece.positions[offset + axis];
                minimum[axis] = Math.min(minimum[axis], value);
                maximum[axis] = Math.max(maximum[axis], value);
            }
        }
    }
    if (!minimum.every(Number.isFinite) || !maximum.every(Number.isFinite)) return null;
    const center = minimum.map((value, axis) => (value + maximum[axis]) * .5);
    const chunks = pieces.map(piece => {
        const mesh = new ef.A(this.renderer);
        const positions = new Float32Array(piece.positions);
        for (let offset = 0; offset < positions.length; offset++) positions[offset] -= center[offset % 3];
        mesh.setPositions(positions);
        mesh.setNormals(new Float32Array(piece.normals));
        mesh.setUV0(new Float32Array(positions.length / 3 * 2));
        mesh.setIndices32(new Uint32Array(piece.indices));
        return {
            mesh,
            color: $.A.fromHex(piece.color || "#ffe4c6").gammaToLinearSpace,
            glow: Math.max(.045, Math.min(1.2, Number(piece.glow) || 0)),
            metal: Math.max(0, Math.min(1, Number(piece.metal) || 0))
        };
    });
    const model = {
        transform: new C(),
        chunks,
        extent: maximum.map((value, axis) => Math.max(.07, (value - minimum[axis]) * .5))
    };
    this.academyModels.set(key, model);
    if (this.academyModels.size > 12) {
        const oldest = this.academyModels.keys().next().value;
        for (const chunk of this.academyModels.get(oldest).chunks) chunk.mesh.destruct();
        this.academyModels.delete(oldest);
    }
    return model;
}

academyCourseBounds(camera, model) {
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    const extent = model.extent;
    const world = model.transform.worldMatrix;
    for (const x of [-extent[0], extent[0]]) {
        for (const y of [-extent[1], extent[1]]) {
            for (const z of [-extent[2], extent[2]]) {
                const point = camera.worldToScreenPoint(new b.A(x, y, z).transform(world));
                if (point.w <= 0) continue;
                left = Math.min(left, point.x);
                right = Math.max(right, point.x);
                top = Math.min(top, point.y);
                bottom = Math.max(bottom, point.y);
            }
        }
    }
    const x = (left + right) * .5, y = (top + bottom) * .5;
    return {x, y, width: right - left, height: bottom - top,
        visible: Number.isFinite(x + y) && right > 0 && left < 1 && bottom > 0 && top < 1};
}

renderAcademyCourse(stage, mount) {
    const state = stage.state;
    const canvas = this.canvasManager.canvas;
    if (this.canvasManager.container !== mount) this.refreshAcademyCanvas();
    const now = performance.now();
    // The film and scroll surface run independently. Once the course arrival has
    // settled, the ambient canvas can relinquish time to media composition.
    const previous = this.academyCourse;
    const ambient = state.reading && previous?.id === state.courseId && now - previous.started > 1250;
    if (ambient && !this.academyCaptures?.length) {
        const fullscreen = document.fullscreenElement;
        if (fullscreen && !fullscreen.contains(mount)) return;
        const frameBudget = state.reduceMotion ? 120 : 1000 / 30;
        if (now - previous.lastFrame < frameBudget - 1) return;
    }
    this.canvasManager.pixelRatio = Math.min(this.basePixelRatio, state.reading ? 1.22 : 1.55);
    this.canvasManager.update(L.instance.dt);
    if (!this.renderer.width || !this.renderer.height || this.renderer.context.isContextLost()) return;
    canvas.style.visibility = "";
    this.terrain.update(this.waitUntilBakeIsDone);

    if (!this.introHeld) {
        this.scene.advanceIntro();
        this.resolveIntroWaiters();
        if (this.onFirstFrame) {
            const done = this.onFirstFrame;
            this.onFirstFrame = null;
            done();
        }
    }

    const preview = Number.isInteger(state.previewIndex) && state.previewIndex >= 0 && state.previewIndex <= 2;
    const focusIndex = state.reading ? state.lessonIndex : preview ? state.previewIndex : -1;
    const model = this.buildAcademyModel(stage, state, focusIndex);
    if (!model) return;

    const reduced = state.reduceMotion || (0,eP.dX)();
    if (this.academyCourse?.id !== state.courseId) {
        const entrance = reduced ? null : window.AcademyCourseEntry?.nativeSample(state.courseId);
        this.academyCourse = {
            id: state.courseId, started: now, lastFrame: now, entrance,
            reading: entrance ? Number(Boolean(state.reading)) : 0, pageDepth: 0, hover: 0, practice: 0, yaw: 0, pitch: 0, pose: 0
        };
    }
    const course = this.academyCourse;
    const blend = reduced ? 1 : 1 - Math.exp(-Math.max(16, Math.min(210, now - course.lastFrame)) / 167);
    course.lastFrame = now;
    for (const [key, value] of Object.entries({
        reading: Number(Boolean(state.reading)),
        pageDepth: state.reading && !reduced ? Math.min(1, Math.max(0, state.pageDepth || 0)) : 0,
        hover: Number(Boolean(state.hover)),
        practice: Math.min(1, Math.max(0, Number(state.practice) || 0)),
        yaw: Math.min(.66, Math.max(-.66, Number(state.yaw) || 0)),
        pitch: Math.min(.3, Math.max(-.3, Number(state.pitch) || 0)),
        pose: focusIndex < 0 ? 0 : (focusIndex - 1) * .10
    })) course[key] += (value - course[key]) * blend;

    const duration = (now - course.started) / 1000;
    const arrival = reduced ? 0 : Math.pow(Math.max(0, 1 - duration / 1.05), 3);
    const entrance = course.entrance;
    const travel = entrance && !reduced ? Math.pow(Math.max(0, 1 - duration / .68), 3) : 0;
    const entryDirection = (.5 - (entrance?.x ?? .5)) * .34 * travel;
    const aspect = this.renderer.aspectRatio;
    const phone = aspect < .88;
    const track = state.track === "god" ? 1 : state.track === "mindset" ? 2 : 0;
    const shades = [
        {sky: [.31, .45, .60], lamp: [1, .73, .46], ember: [.99, .79, .54], mote: [.63, .68, .77]},
        {sky: [.36, .51, .73], lamp: [1, .84, .70], ember: [1, .86, .70], mote: [.65, .72, .85]},
        {sky: [.25, .43, .51], lamp: [.70, .88, .79], ember: [.76, .91, .81], mote: [.56, .69, .77]}
    ][track];
    const camera = this.academyCamera ??= new P(Math.PI / 3, .12, 100);
    camera.pivot ??= new C();
    const distance = 10.65 + .48 * course.reading + .63 * course.pageDepth + .75 * arrival - .98 * travel;
    const yaw = .06 - .12 * course.reading + course.yaw * .57 + .052 * course.pageDepth - .045 * arrival + entryDirection;
    const pitch = course.pitch * .80;
    const center = new b.A(0, .04, 7.72);
    const eye = new b.A(-Math.sin(yaw) * distance, -1.96 + pitch * 3.55 + .15 * course.reading,
        center.z - Math.cos(yaw) * distance);
    camera.lookAt(eye, center);
    camera.pivot.position = center;
    camera.distance = distance;
    camera.projection.aspectRatio = aspect;
    camera.projection.FOV = phone ? 1.09 : 1.025;
    const projection = camera.projection.matrix.clone();
    const narrow = mount.clientWidth < 860;
    const homeX = phone ? .50 : .69;
    const restedX = homeX + ((narrow ? .77 : .252) - homeX) * course.reading;
    const restedY = .485 - (narrow ? .226 : .27) * course.reading - .035 * course.pageDepth;
    const blendX = restedX + (Math.min(.79, Math.max(.21, entrance?.x ?? restedX)) - restedX) * travel;
    const blendY = restedY + (Math.min(.64, Math.max(.29, entrance?.y ?? restedY)) - restedY) * travel;
    projection.m[8] = 1 - 2 * blendX;
    projection.m[9] = 2 * blendY - 1;
    camera.projection.setMatrix(projection);

    const hover = course.hover * (1 - course.reading) * .05;
    const practice = course.practice * course.reading;
    const mapWidth = phone ? .455 : .30;
    const readerWidth = narrow ? .21 : .105;
    const desiredWidth = (mapWidth + (readerWidth - mapWidth) * course.reading) * (1 + .31 * travel);
    const fovWidth = Math.tan(camera.projection.FOV / 2) * aspect;
    const scale = Math.max(.64 - .43 * course.reading, Math.min(2.3, desiredWidth * distance * fovWidth / model.extent[0]));
    const rotation = new M().rotateY(Math.PI + .13 + course.yaw * .54 + course.pose + .38 * practice - arrival * .17 + entryDirection * 1.5);
    rotation.rotateX(-.12 + pitch * .36 + .065 * practice);
    const hoverHeight = reduced ? 0 : Math.sin(duration * .79) * .044 + hover * 1.7;
    model.transform.setPositionRotationScale(
        new b.A(center.x, center.y + hoverHeight + .085 * practice, center.z),
        rotation,
        new b.A(1, 1, 1).multiplyScalar(scale * (1 + hover - .07 * arrival))
    );

    for (const material of this.skyMaterials) material.setVector3("_SkyColor", new b.A(...shades.sky));
    const terrainMaterial = this.terrain.material;
    terrainMaterial.setVector3("_LightColor", new b.A(...shades.lamp));
    terrainMaterial.setFloat("_AcademyLightAmount", .86 + .25 * practice);
    const actual = model.transform.worldPosition;
    terrainMaterial.setVector3("_AcademyLightLeft", new b.A(actual.x - .52, actual.y - .16, actual.z));
    terrainMaterial.setVector3("_AcademyLightRight", new b.A(actual.x + .52, actual.y - .16, actual.z));
    for (const material of [this.particles.pointRenderer.material, this.particles.particleLightMap.material]) {
        material.setVector3("_Color0", new b.A(...shades.ember));
        material.setVector3("_Color1", new b.A(...shades.mote));
    }
    const particles = (reduced ? .76 : .87 + .14 * course.hover + .14 * practice) * (1 - .14 * course.reading);
    this.particles.update(camera, this.terrain, model.transform, 0, reduced ? .04 : .66,
        ts.baseDistance, reduced ? .16 : .75, 0);

    this.renderer.renderTarget = this.renderTarget;
    this.renderer.clear();
    this.sky.draw(camera, 1);
    this.terrain.draw(camera, model.transform, 1, 0, 0, .029, false);
    const material = this.scene.models[0].mat.material;
    this.scene.setUniforms(material, camera);
    material.setMatrix("_World", model.transform.worldMatrix);
    material.setVector3("_LightPosition", new b.A(actual.x - 2.35, actual.y + 2.3, actual.z - 4.2));
    for (const chunk of model.chunks) {
        const emission = chunk.glow * (1.15 - .31 * course.reading + .17 * course.hover + .21 * practice + .12 * travel);
        material.setColor("_Color", chunk.color);
        material.setColor("_EmissionColor", new $.A((.89 * chunk.color.r + .11) * emission,
            (.89 * chunk.color.g + .091) * emission, (.89 * chunk.color.b + .078) * emission, 1));
        material.setFloat("_Metallic", chunk.metal);
        this.renderer.draw(chunk.mesh, material);
    }
    const home = this.scene.models[0].mat;
    material.setColor("_Color", home.color);
    material.setColor("_EmissionColor", home.emission);
    material.setFloat("_Metallic", home.metallic);
    this.particles.draw(camera, this.terrain.transform, particles, this.full, this.full, 0);
    this.renderer.renderTarget = null;
    this.renderTarget.resolveMultisampleBuffer();
    this.post.setFloor(0);
    this.post.reduced = (0,ti.O$)();
    this.post.setStrengthOverride(.51 - .09 * course.reading + .08 * practice + .035 * course.hover + .04 * travel);
    this.post.draw(this.renderTarget);
    this.audioState = {light: .84, intro: 1, hover: course.hover, dispersed: false, logoHovered: Boolean(state.hover)};
    stage.onFrame?.(state.reading ? {visible: false} : this.academyCourseBounds(camera, model));
    for (const capture of this.academyCaptures?.splice(0) ?? []) {
        try { capture.resolve(canvas.toDataURL(capture.type, capture.quality)); } catch (error) { capture.reject(error); }
    }
}

'''

BRIDGE = r'''
window.AcademyNativeScene = Object.freeze({
    get canvas() { return tc.webglApp?.canvasManager.canvas ?? null; },
    get available() {
        const app = tc.webglApp;
        if (tc.unavailable || app?.renderer.context.isContextLost()) return false;
        if (!app?.scene.models.length || !app.post.strength) return undefined;
        return true;
    },
    refresh() { tc.webglApp?.refreshAcademyCanvas(); },
    captureFrame({type = "image/webp", quality = .87} = {}) {
        const app = tc.webglApp;
        if (!app || !window.AcademyCourseStage?.state?.active) {
            return Promise.reject(new Error("Open a native course scene before capturing a frame."));
        }
        return new Promise((resolve, reject) => {
            app.academyCaptures ??= [];
            app.academyCaptures.push({type, quality, resolve, reject});
        });
    }
});
'''


def replace_one(source, before, after):
    occurrences = source.count(before)
    if occurrences != 1:
        raise RuntimeError(f"Expected one renderer anchor, got {occurrences}: {before[:110]!r}")
    return source.replace(before, after, 1)


def fix_preloader(source):
    anchor = "const unsubscribe = t.onProgress(r);"
    if anchor in source:
        return source
    source = replace_one(
        source,
        "onProgress(e){i.push(e),e(r)}",
        "onProgress(e){if(!n)i.push(e);e(r);return()=>{const index=i.indexOf(e);if(index>=0)i.splice(index,1)}}",
    )
    source = replace_one(
        source,
        "t.onProgress(r),Promise.race([t.promise,tf()]).then(e,e)",
        "const unsubscribe = t.onProgress(r);const finish=()=>{unsubscribe();r(1);e()};Promise.race([t.promise,tf()]).then(finish,finish)",
    )
    source = replace_one(
        source,
        "var e=this.tasks.reduce(function(e,t){return e+t.progress*t.task.getWeight()},0);return this.tasks.length?e:0",
        "return this.tasks?.reduce(function(e,t){return e+t.progress*t.task.getWeight()},0)??0",
    )
    source = replace_one(
        source,
        "r.getWeight=function(){return this.options.weight}",
        "r.getWeight=function(){return this.options?.weight??this.disposedWeight??0}",
    )
    return replace_one(
        source,
        "r.dispose=function(){this.options=null,this.batches=null,e.prototype.dispose.call(this)}",
        "r.dispose=function(){this.disposedWeight=this.getWeight(),this.options=null,this.batches=null,e.prototype.dispose.call(this)}",
    )


def add_course_entry_camera(source):
    marker = "const departure = window.AcademyCourseEntry?.homeSample();"
    if marker in source:
        return source
    source = replace_one(
        source,
        'const activeTrack = this.hoverSuppressed ? "" : document.documentElement.dataset.academyHover;',
        marker + '\n    const activeTrack = this.hoverSuppressed ? "" : departure?.track || document.documentElement.dataset.academyHover;',
    )
    source = replace_one(
        source,
        "const portalScale = originalScale.clone().multiplyScalar(size * (1 + .10 * portal.hover));",
        """const push = departure?.track === portal.track ? departure.push : 0;
        const shade = departure && !push ? 1 - departure.push * .12 : 1;
        const portalScale = originalScale.clone().multiplyScalar(size * (1 + .10 * portal.hover + push * .33) * shade);""",
    )
    source = replace_one(
        source,
        "if (side) position.add(camera.worldForward.multiplyScalar(-.18 * spread));",
        """if (side || push) position.add(camera.worldForward.multiplyScalar(-.18 * spread * Number(Boolean(side)) + .64 * push));""",
    )
    source = replace_one(
        source,
        "this.academyLightAmount = spread;",
        "this.academyLightAmount = spread * (1 + (departure?.push ?? 0) * .31);",
    )
    return replace_one(
        source,
        "this.camera.distance=ts.baseDistance+ts.back*this.reelAmount,this.camera.extraPitch=ts.pitch*this.reelAmount,",
        """const entryView = window.AcademyCourseEntry?.homeSample();
this.camera.distance=ts.baseDistance+ts.back*this.reelAmount-(entryView?.push??0)*.64,
this.camera.extraPitch=ts.pitch*this.reelAmount+(entryView?.push??0)*.034,""",
    )


def patch(source):
    source = add_course_entry_camera(fix_preloader(source))
    if MARKER in source:
        start = source.index(METHODS_START)
        end = source.index(METHODS_END, start)
        return source[:start] + COURSE_METHODS + source[end:]

    course_gate = '(this.introHeld||document.body.classList.contains("academy-course-open"))&&this.warmedUp'
    source = replace_one(
        source,
        "if(L.instance.update(e),window.requestAnimationFrame(e=>this.update(e))," + course_gate + ")return;",
        """L.instance.update(e);
window.requestAnimationFrame(e=>this.update(e));
const stage = window.AcademyCourseStage;
const courseMount = stage?.state?.active && this.canvasManager.canvas.closest("#academy-native-mount");
if (courseMount) {
    if (stage.state.rendererFailed) return;
    try { this.renderAcademyCourse(stage, courseMount); }
    catch (error) {
        if (!stage.state.rendererFailed) {
            stage.state.rendererFailed = true;
            stage.onFail?.(error);
            console.warn("The academy course scene could not be rendered.", error);
        }
    }
    return;
}
this.endAcademyCourse();
if((this.introHeld||document.body.classList.contains("academy-course-open"))&&this.warmedUp)return;""",
    )
    source = replace_one(
        source,
        METHODS_END,
        COURSE_METHODS + METHODS_END,
    )
    source = replace_one(
        source, "getAudioState(){let e=this.transitionFade;",
        "getAudioState(){let e=this.academyCourse?0:this.transitionFade;",
    )
    tail = "destruct(){tc.webglApp?.destruct(),tc.externalControl?.destruct()}}"
    source = replace_one(source, tail, tail + "\n" + BRIDGE)
    return source


def main():
    (bundle,) = CHUNKS.glob("_app-*.js")
    relative = bundle.relative_to(ROOT)
    original = subprocess.check_output(["git", "show", f"HEAD:{relative}"], cwd=ROOT, text=True)
    current = bundle.read_text()
    generated = patch(current if MARKER in original and MARKER in current else original)
    if current == generated:
        print("The native course renderer is already integrated.")
        return
    if current != original and MARKER not in current:
        raise RuntimeError("The native app bundle has unrelated local changes. Preserve them before regenerating.")
    bundle.write_text(generated)
    print("Added the native course canvas bridge and course viewport rendering.")


if __name__ == "__main__":
    main()
