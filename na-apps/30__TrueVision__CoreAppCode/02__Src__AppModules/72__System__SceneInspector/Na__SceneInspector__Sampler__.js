// =============================================================================
// SCENE INSPECTOR - DATA - LIVE SAMPLER
// =============================================================================
//
// FILE       : Na__SceneInspector__Sampler__.js
// NAMESPACE  : Na__SiSampler
// MODULE     : System - Scene Inspector (72__System__SceneInspector)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : What each frame costs, recorded frame by frame while the inspector is open
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - One record per frame that drew the main scene, in a ring buffer of typed
//   arrays: frame time, the main scene's render time on the CPU, how many times the
//   frame drew it, draw calls, triangles, line segments, points, the renderer's
//   memory counts and programs, and the JS heap where the browser gives it.
// - How it measures without changing the app: three.js r184 calls
//   scene.onBeforeRender BEFORE renderer.info resets and scene.onAfterRender AFTER
//   the draw (three.module.js render()), so the after hook reads the true figures of
//   that one render of the scene. Read at rest, renderer.info shows only the
//   composer's last pass (its full-screen quad), never the scene.
// - TrueVision draws on demand: a still view draws no frames, so the record has
//   gaps, and a frame after a gap has no frame time (NaN), never a slow one.
// - Keep drawing (Na__SiSampler__SetKeepDrawing): while on, the app's render loop is
//   asked to draw every frame (its own active-render reason, so no other reason is
//   touched), so a steady frame cost can be read on a still view. Off by default;
//   Stop turns it off, so a closed inspector costs nothing.
// - Costs nothing when stopped: Stop cancels its own frame loop and takes both hooks
//   out (the scene's own onAfterRender is put back when it is still the sampler's).
//
// INTEGRATION:
// - Data shapes: the job's DataShapes note (Coding Monkey 02 is their authority).
// - Started and stopped by the Scene Inspector as it opens and closes. Import it
//   lazily (on first open): it pulls in the scene render hooks module.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1
// - First version: per-frame ring buffer, before and after render hooks, stats
//   (latest, p50, p95, max), subscribe at a set rate, pause.
// - Frozen contract 0.0.2: Keep drawing; GetSeries and GetStats take an end time,
//   so a paused chart can be scrubbed while the record goes on.
// - Keep drawing also says "the scene changed" every frame: on a still camera the
//   refiner otherwise stops drawing the scene after about 2 s (measured on SK02:
//   9 records a second for 2 s, then none at 60 rAF a second). The picture does not
//   refine while it is on.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Scene Render Hooks and the Render Loop
    // ------------------------------------------------------------
    import { Na__SceneHooks__Add }           from '../05__RenderPipeline/Na__RenderLoop__SceneRenderHooks__.js';
    import {
        Na__RenderLoop__RequestRender,
        Na__RenderLoop__RequestActiveRender,
        Na__RenderLoop__StopActiveRender
    } from '../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Tunables
    // ------------------------------------------------------------
    const Na__SiSampler__Tunables = {
        CapacityFrames     : 36000,                                              // <-- 10 minutes at 60 fps
        NotifyHz           : 4,                                                  // <-- How often subscribers hear (the contract's drawing rate)
        HeapReadEveryMs    : 1000,                                               // <-- performance.memory is read at most this often
        KeepDrawingReason  : 'scene-inspector-keep-drawing'                      // <-- The render loop's active-render reason for Keep drawing
    };
    // ------------------------------------------------------------


    // MODULE CONSTANTS | The Fields of a Record
    // ------------------------------------------------------------
    const Na__SiSampler__Fields = [
        'frameTimeMs', 'renderCpuMs', 'sceneRenders', 'drawCalls', 'triangles', 'lineSegments', 'points',
        'geometriesInMemory', 'texturesInMemory', 'programsLive', 'jsHeapUsedBytes'
    ];
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | The Run
    // ------------------------------------------------------------
    const Na__SiSampler__State = {
        scene          : null,
        renderer       : null,
        running        : false,
        paused         : false,
        removeBefore   : null,
        afterHook      : null,
        afterOriginal  : null,
        afterWrapper   : null,
        frameHandle    : 0,
        frameWindow    : null,
        lastTickMs     : 0,
        lastTickDrew   : false,
        lastNotifyMs   : 0,
        lastHeapMs     : -Infinity,
        heapBytes      : NaN,
        subscribers    : new Set(),
        keepDrawing    : false,
        rendererWaiters: []
    };
    // ------------------------------------------------------------


    // MODULE VARIABLES | The Frame in Hand
    // ------------------------------------------------------------
    const Na__SiSampler__Frame = {
        renderStartMs : -1,
        infoAtStart   : null,
        cpuMs         : 0,
        renders       : 0,
        calls         : 0,
        triangles     : 0,
        lines         : 0,
        points        : 0
    };
    // ------------------------------------------------------------


    // MODULE VARIABLES | The Ring Buffer
    // ------------------------------------------------------------
    const Na__SiSampler__Ring = {
        capacity : 0,
        count    : 0,
        head     : 0,                                                            // <-- Next slot to write
        timesMs  : null,
        fields   : {}
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Ring Buffer
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Make the Ring Buffer (once, or when the capacity changes)
    // ------------------------------------------------------------
    function Na__SiSampler__EnsureRing(capacity) {
        if (Na__SiSampler__Ring.capacity === capacity && Na__SiSampler__Ring.timesMs) return;
        Na__SiSampler__Ring.capacity = capacity;
        Na__SiSampler__Ring.count    = 0;
        Na__SiSampler__Ring.head     = 0;
        Na__SiSampler__Ring.timesMs  = new Float64Array(capacity);
        Na__SiSampler__Ring.fields   = {};
        for (const field of Na__SiSampler__Fields) Na__SiSampler__Ring.fields[field] = new Float32Array(capacity);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Write One Record
    // ------------------------------------------------------------
    function Na__SiSampler__Push(timeMs, values) {
        const ring = Na__SiSampler__Ring;
        const slot = ring.head;
        ring.timesMs[slot] = timeMs;
        for (const field of Na__SiSampler__Fields) ring.fields[field][slot] = values[field];
        ring.head  = (slot + 1) % ring.capacity;
        ring.count = Math.min(ring.count + 1, ring.capacity);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Slot of the k-th Oldest Record
    // ------------------------------------------------------------
    function Na__SiSampler__SlotAt(k) {
        const ring = Na__SiSampler__Ring;
        return (ring.head - ring.count + k + ring.capacity) % ring.capacity;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Render Hooks and the Frame Loop
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Before a Render of the Scene
    // ------------------------------------------------------------
    function Na__SiSampler__OnBefore(renderer) {
        const state = Na__SiSampler__State;
        if (renderer && state.renderer !== renderer) {
            state.renderer = renderer;
            const waiters = state.rendererWaiters.splice(0);
            for (const resolve of waiters) resolve(renderer);
        }
        if (!state.running || state.paused || !renderer) return;
        const frame = Na__SiSampler__Frame;
        frame.renderStartMs = performance.now();
        const info = renderer.info.render;
        frame.infoAtStart = renderer.info.autoReset === false
            ? { calls : info.calls, triangles : info.triangles, lines : info.lines, points : info.points }
            : null;                                                              // <-- With autoReset (the default) the render starts from zero
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | After a Render of the Scene
    // ------------------------------------------------------------
    function Na__SiSampler__OnAfter(renderer) {
        const state = Na__SiSampler__State;
        const frame = Na__SiSampler__Frame;
        if (!state.running || state.paused || !renderer || frame.renderStartMs < 0) return;
        const info  = renderer.info.render;
        const start = frame.infoAtStart;
        frame.cpuMs     += performance.now() - frame.renderStartMs;
        frame.renders   += 1;
        frame.calls     += start ? info.calls - start.calls         : info.calls;
        frame.triangles += start ? info.triangles - start.triangles : info.triangles;
        frame.lines     += start ? info.lines - start.lines         : info.lines;
        frame.points    += start ? info.points - start.points       : info.points;
        frame.renderStartMs = -1;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Chain onto scene.onAfterRender (nothing else in the app writes it)
    // ------------------------------------------------------------
    function Na__SiSampler__InstallAfter(scene) {
        const state    = Na__SiSampler__State;
        const original = scene.onAfterRender;
        const wrapper  = function (renderer, sceneNow, camera) {
            if (typeof original === 'function') original.call(this, renderer, sceneNow, camera);
            Na__SiSampler__OnAfter(renderer);
        };
        state.afterOriginal = original;
        state.afterWrapper  = wrapper;
        scene.onAfterRender = wrapper;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Take the After Hook Out
    // ------------------------------------------------------------
    function Na__SiSampler__RemoveAfter(scene) {
        const state = Na__SiSampler__State;
        if (scene && state.afterWrapper && scene.onAfterRender === state.afterWrapper) {
            scene.onAfterRender = state.afterOriginal;                           // <-- Put back only when it is still ours
        }
        state.afterWrapper  = null;
        state.afterOriginal = null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Tick of the Sampler's Own Frame Loop
    // ------------------------------------------------------------
    function Na__SiSampler__Tick(nowMs) {
        const state = Na__SiSampler__State;
        if (!state.running) return;
        state.frameHandle = state.frameWindow.requestAnimationFrame(Na__SiSampler__Tick);

        const frame = Na__SiSampler__Frame;
        const now   = performance.now();
        const drew  = frame.renders > 0;

        if (drew && !state.paused) {
            if (now - state.lastHeapMs >= Na__SiSampler__Tunables.HeapReadEveryMs) {
                state.lastHeapMs = now;
                state.heapBytes  = (performance.memory && performance.memory.usedJSHeapSize) || NaN;
            }
            const renderer = state.renderer;
            const memory   = renderer ? renderer.info.memory : null;
            const programs = renderer && Array.isArray(renderer.info.programs) ? renderer.info.programs.length : NaN;
            Na__SiSampler__Push(now, {
                frameTimeMs        : state.lastTickDrew ? now - state.lastTickMs : NaN,
                renderCpuMs        : frame.cpuMs,
                sceneRenders       : frame.renders,
                drawCalls          : frame.calls,
                triangles          : frame.triangles,
                lineSegments       : frame.lines,
                points             : frame.points,
                geometriesInMemory : memory ? memory.geometries : NaN,
                texturesInMemory   : memory ? memory.textures : NaN,
                programsLive       : programs,
                jsHeapUsedBytes    : state.heapBytes
            });
        }

        state.lastTickDrew = drew;
        state.lastTickMs   = now;

        // KEEP DRAWING | The active-render reason keeps the loop running, but on a still
        // camera the progressive refiner takes over within about 2 s and then shows its
        // finished picture again without drawing the scene. "The scene changed" each
        // frame resets it, so every frame is a full scene render: the steady cost this is for.
        if (state.keepDrawing) Na__RenderLoop__RequestRender();
        frame.cpuMs = 0; frame.renders = 0; frame.calls = 0; frame.triangles = 0; frame.lines = 0; frame.points = 0;

        if (state.subscribers.size && now - state.lastNotifyMs >= 1000 / Na__SiSampler__Tunables.NotifyHz) {
            state.lastNotifyMs = now;
            for (const callback of state.subscribers) {
                try { callback(now); } catch (error) { console.warn('Na__SiSampler: a subscriber failed', error); }
            }
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Start Sampling the Scene's Frames
    // ------------------------------------------------------------
    // options: { capacityFrames, notifyHz }. Safe to call when already running.
    // ------------------------------------------------------------
    function Na__SiSampler__Start(scene, options) {
        const state = Na__SiSampler__State;
        if (!scene || !scene.isScene) return false;
        if (state.running && state.scene === scene) return true;
        if (state.running) Na__SiSampler__Stop();

        const settings = options || {};
        if (settings.notifyHz > 0) Na__SiSampler__Tunables.NotifyHz = settings.notifyHz;
        Na__SiSampler__EnsureRing(settings.capacityFrames > 0 ? settings.capacityFrames | 0 : Na__SiSampler__Tunables.CapacityFrames);

        state.scene        = scene;
        state.running      = true;
        state.paused       = false;
        state.lastTickDrew = false;
        state.lastTickMs   = performance.now();
        state.removeBefore = Na__SceneHooks__Add(scene, Na__SiSampler__OnBefore);
        Na__SiSampler__InstallAfter(scene);
        state.frameWindow  = window;                                             // <-- The main window: the app's render loop runs on its frames
        state.frameHandle  = state.frameWindow.requestAnimationFrame(Na__SiSampler__Tick);
        Na__RenderLoop__RequestRender();                                         // <-- One frame now, so the renderer is caught at once
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Stop Sampling (keeps the record; nothing of the sampler runs after this)
    // ------------------------------------------------------------
    function Na__SiSampler__Stop() {
        const state = Na__SiSampler__State;
        if (!state.running) return false;
        Na__SiSampler__SetKeepDrawing(false);                                    // <-- Never left drawing once the inspector is shut
        state.running = false;
        if (state.frameHandle && state.frameWindow) state.frameWindow.cancelAnimationFrame(state.frameHandle);
        state.frameHandle = 0;
        if (typeof state.removeBefore === 'function') state.removeBefore();
        state.removeBefore = null;
        Na__SiSampler__RemoveAfter(state.scene);
        Na__SiSampler__Frame.renderStartMs = -1;
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Keep Drawing: Ask the Render Loop for a Frame Every Frame
    // ------------------------------------------------------------
    // Only while the sampler runs. Returns the state now in force.
    // ------------------------------------------------------------
    function Na__SiSampler__SetKeepDrawing(on) {
        const state  = Na__SiSampler__State;
        const wanted = !!on && state.running;
        if (wanted === state.keepDrawing) return state.keepDrawing;
        state.keepDrawing = wanted;
        if (wanted) Na__RenderLoop__RequestActiveRender(Na__SiSampler__Tunables.KeepDrawingReason);
        else        Na__RenderLoop__StopActiveRender(Na__SiSampler__Tunables.KeepDrawingReason);
        return state.keepDrawing;
    }
    function Na__SiSampler__IsKeepDrawing() { return Na__SiSampler__State.keepDrawing; }
    // ------------------------------------------------------------


    // FUNCTION | Pause and Resume Recording (the hooks stay, records stop)
    // ------------------------------------------------------------
    function Na__SiSampler__Pause()  { Na__SiSampler__State.paused = true; }
    function Na__SiSampler__Resume() { Na__SiSampler__State.paused = false; Na__SiSampler__State.lastTickDrew = false; }
    function Na__SiSampler__IsRunning() { return Na__SiSampler__State.running; }
    function Na__SiSampler__IsPaused()  { return Na__SiSampler__State.paused; }
    // ------------------------------------------------------------


    // FUNCTION | Empty the Record
    // ------------------------------------------------------------
    function Na__SiSampler__Clear() {
        Na__SiSampler__Ring.count = 0;
        Na__SiSampler__Ring.head  = 0;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Renderer (null until the scene has drawn once with the sampler hooked)
    // ------------------------------------------------------------
    function Na__SiSampler__GetRenderer() { return Na__SiSampler__State.renderer; }
    // ------------------------------------------------------------


    // FUNCTION | Wait for the Renderer (catches it from the scene's next render)
    // ------------------------------------------------------------
    function Na__SiSampler__WhenRenderer(scene) {
        const state = Na__SiSampler__State;
        if (state.renderer) return Promise.resolve(state.renderer);
        return new Promise((resolve) => {
            let remove = null;
            state.rendererWaiters.push((renderer) => { if (remove) remove(); resolve(renderer); });
            if (!state.running && scene && scene.isScene) remove = Na__SceneHooks__Add(scene, Na__SiSampler__OnBefore);
            Na__RenderLoop__RequestRender();
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Hear About New Records (at most NotifyHz a second); returns the unsubscribe
    // ------------------------------------------------------------
    function Na__SiSampler__Subscribe(callback) {
        Na__SiSampler__State.subscribers.add(callback);
        return () => Na__SiSampler__State.subscribers.delete(callback);
    }
    // ------------------------------------------------------------


    // FUNCTION | A Field's Records Within the Last windowMs (oldest first)
    // ------------------------------------------------------------
    // Returns { timesMs, values, count, nowMs }: copies, safe to keep. A windowMs of 0
    // or none gives the whole record. endMs (optional) fixes the window's right end
    // (a paused chart being scrubbed); nowMs is then endMs.
    // ------------------------------------------------------------
    function Na__SiSampler__GetSeries(field, windowMs, endMs) {
        const ring   = Na__SiSampler__Ring;
        const nowMs  = Number.isFinite(endMs) ? endMs : performance.now();
        const source = ring.fields[field];
        if (!source || !ring.count) return { timesMs : new Float64Array(0), values : new Float32Array(0), count : 0, nowMs };
        const fromMs = windowMs > 0 ? nowMs - windowMs : -Infinity;

        let first = 0;
        let low = 0, high = ring.count;                                          // <-- Times rise oldest to newest: binary search
        while (low < high) {
            const mid = (low + high) >> 1;
            if (ring.timesMs[Na__SiSampler__SlotAt(mid)] < fromMs) low = mid + 1; else high = mid;
        }
        first = low;

        let last = ring.count;                                                   // <-- One past the newest record at or before nowMs
        if (Number.isFinite(endMs)) {
            low = first; high = ring.count;
            while (low < high) {
                const mid = (low + high) >> 1;
                if (ring.timesMs[Na__SiSampler__SlotAt(mid)] <= nowMs) low = mid + 1; else high = mid;
            }
            last = low;
        }

        const count   = last - first;
        const timesMs = new Float64Array(count);
        const values  = new Float32Array(count);
        for (let k = 0; k < count; k++) {
            const slot = Na__SiSampler__SlotAt(first + k);
            timesMs[k] = ring.timesMs[slot];
            values[k]  = source[slot];
        }
        return { timesMs, values, count, nowMs };
    }
    // ------------------------------------------------------------


    // FUNCTION | A Field's Figures Within the Last windowMs
    // ------------------------------------------------------------
    // { latest, p50, p95, max, min, count }, NaN where there are none. 'fps' is
    // 1000 / the median frame time.
    // ------------------------------------------------------------
    function Na__SiSampler__GetStats(field, windowMs, endMs) {
        const asFps  = field === 'fps';
        const series = Na__SiSampler__GetSeries(asFps ? 'frameTimeMs' : field, windowMs, endMs);
        const values = [];
        for (let k = 0; k < series.count; k++) if (Number.isFinite(series.values[k])) values.push(series.values[k]);
        if (!values.length) return { latest : NaN, p50 : NaN, p95 : NaN, max : NaN, min : NaN, count : 0 };
        const latest = values[values.length - 1];
        values.sort((a, b) => a - b);
        const pick = (q) => values[Math.min(values.length - 1, Math.floor(q * (values.length - 1) + 0.5))];
        const stats = { latest, p50 : pick(0.5), p95 : pick(0.95), max : values[values.length - 1], min : values[0], count : values.length };
        if (asFps) {
            const toFps = (ms) => (ms > 0 ? 1000 / ms : NaN);
            return { latest : toFps(stats.latest), p50 : toFps(stats.p50), p95 : toFps(stats.p95), max : toFps(stats.min), min : toFps(stats.max), count : stats.count };
        }
        return stats;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Newest Record (null when there is none)
    // ------------------------------------------------------------
    function Na__SiSampler__GetLatest() {
        const ring = Na__SiSampler__Ring;
        if (!ring.count) return null;
        const slot   = Na__SiSampler__SlotAt(ring.count - 1);
        const record = { timeMs : ring.timesMs[slot] };
        for (const field of Na__SiSampler__Fields) record[field] = ring.fields[field][slot];
        return record;
    }
    // ------------------------------------------------------------


    // FUNCTION | How Many Records Are Held, and the Field Names
    // ------------------------------------------------------------
    function Na__SiSampler__GetCount()  { return Na__SiSampler__Ring.count; }
    function Na__SiSampler__GetFields() { return Na__SiSampler__Fields.slice(); }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Live Sampler API
    // ------------------------------------------------------------
    export {
        Na__SiSampler__Start,
        Na__SiSampler__Stop,
        Na__SiSampler__Pause,
        Na__SiSampler__Resume,
        Na__SiSampler__IsRunning,
        Na__SiSampler__IsPaused,
        Na__SiSampler__SetKeepDrawing,
        Na__SiSampler__IsKeepDrawing,
        Na__SiSampler__Clear,
        Na__SiSampler__GetRenderer,
        Na__SiSampler__WhenRenderer,
        Na__SiSampler__Subscribe,
        Na__SiSampler__GetSeries,
        Na__SiSampler__GetStats,
        Na__SiSampler__GetLatest,
        Na__SiSampler__GetCount,
        Na__SiSampler__GetFields
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
