// =============================================================================
// IDEASPACE - IMAGE DROP - SHARPEN (THE ORIGINAL WHEN THE PREVIEW IS TOO SMALL)
// =============================================================================
//
// FILE       : Ids__ImageDrop__Sharpen__.js
// NAMESPACE  : Ids__ImageSharpen
// MODULE     : ImageDrop Sharpen
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Draw a picture from its original file whenever it is shown
//              bigger on screen than its 1600 px preview can carry, and go
//              back to the preview when zoomed out again
// CREATED    : 23-Nov-2026
//
// DESCRIPTION:
// - Adam, 23-Nov-2026: "Investigate why the images seem to be so low
//   resolution when pasted, loaded, and viewed ... the text is kind of
//   unreadable." The board drew the 1600 px WebP preview at every zoom: a
//   3600 px comparison sheet shown 2,060 px wide at 165 % was a 1600 px copy
//   stretched, its table text a few pixels tall.
// - THE RULE: a picture's need is its long side on screen in DEVICE pixels
//   (CSS pixels x devicePixelRatio), measured on the whole uncropped picture,
//   so a tight crop needs more. Above the preview's long side x UP_RATIO the
//   original is loaded; below x DOWN_RATIO the preview comes back. The gap
//   between the two stops a picture flicking at one zoom.
// - NO FLASH: the original is decoded off screen first and swapped in only
//   when ready, and only if it is still wanted. A file that fails is never
//   tried again this session; the preview stays.
// - MARKED, NOT CALLED: a drawer marks a picture with Ids__ImageSharpen__Mark
//   (the preview and original URLs and their long sides as data-ids-sharp-*
//   attributes). A pass reads only the marks, so the board and the client's
//   IdeaVision viewer share this one file.
// - SELF-CONTAINED: no imports. The client viewer may load only its own
//   folder and this one file (Ids__Api__Present__.py, the shared files).
// - Pictures off screen or culled (no size) are left as they are.
//
// INTEGRATION:
// - Ids__ImageDrop__Render__.js marks the board's pictures and schedules a
//   pass on ids-camera-changed and ids-board-rendered.
// - Ids__ClientViewer__Render__.js marks the client's pictures;
//   Ids__ClientViewer__App__.js schedules a pass when its camera moves.
// - Ids__RegionContainers__Actions__.js asks Ids__ImageSharpen__ExportUrl
//   which file a PNG export should embed.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 23-Nov-2026 - Version 0.0.1 (IdeaSpace v0.0.32)
// - First build.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Thresholds
    // ------------------------------------------------------------
    // Kept here, not in a config file: the client viewer can load no JSON.
    // ------------------------------------------------------------
    const Ids__ImageSharpen__PREVIEW_LONG_PX = 1600;                           // <-- Contract section 5, as Upload and the server make it
    const Ids__ImageSharpen__UP_RATIO        = 1.1;                            // <-- Original once the screen needs 10 % more than the preview has
    const Ids__ImageSharpen__DOWN_RATIO      = 0.9;                            // <-- Preview again below 90 %
    const Ids__ImageSharpen__SETTLE_MS       = 140;                            // <-- A pass this long after the camera stops
    const Ids__ImageSharpen__MAX_LOADING     = 4;                              // <-- Originals fetched at once
    const Ids__ImageSharpen__MARGIN_PX       = 200;                            // <-- Just off screen counts as on screen
    const Ids__ImageSharpen__DRAWABLE        = /\.(png|jpe?g|webp|bmp|avif)$/i;   // <-- A GIF original would animate; TIFF and HEIC the browser cannot draw
    const Ids__ImageSharpen__SELECTOR        = 'image[data-ids-sharp-original]';
    // ------------------------------------------------------------

    // MODULE VARIABLES | Loads in Flight, Files That Failed, the Pending Pass
    // ------------------------------------------------------------
    const Ids__ImageSharpen__State = {
        Loading : new Map(),                                                   // <-- Original URL -> Promise of true (decoded) or false
        Ready   : new Set(),                                                   // <-- Original URLs decoded this session
        Failed  : new Set(),
        Timer   : 0,
        Roots   : new Set()
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Marking a Picture
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Preview's Long Side for an Original of This Size
    // ------------------------------------------------------------
    function Ids__ImageSharpen__PreviewLongPx(pixelWidth, pixelHeight) {
        const long = Math.max(Number(pixelWidth) || 0, Number(pixelHeight) || 0);
        return long > 0 ? Math.min(Ids__ImageSharpen__PREVIEW_LONG_PX, long) : Ids__ImageSharpen__PREVIEW_LONG_PX;
    }
    // ------------------------------------------------------------


    // FUNCTION | Mark an <image> Drawn From a Preview So a Pass Can Sharpen It
    // ------------------------------------------------------------
    // element: the <image>, its href the preview. originalFileName decides
    // whether the browser can draw the original at all. The current href is
    // kept when the element already shows the original (a redraw of a picture
    // that is sharp stays sharp).
    // ------------------------------------------------------------
    function Ids__ImageSharpen__Mark(element, previewUrl, originalUrl, originalFileName, pixelWidth, pixelHeight) {
        if (!element || !previewUrl || !originalUrl || previewUrl === originalUrl) return element;
        if (!Ids__ImageSharpen__DRAWABLE.test(String(originalFileName || ''))) return element;
        element.setAttribute('data-ids-sharp-preview', previewUrl);
        element.setAttribute('data-ids-sharp-original', originalUrl);
        element.setAttribute('data-ids-sharp-preview-px', String(Ids__ImageSharpen__PreviewLongPx(pixelWidth, pixelHeight)));
        element.setAttribute('data-ids-sharp-original-px', String(Math.max(Number(pixelWidth) || 0, Number(pixelHeight) || 0)));
        return element;
    }
    // ------------------------------------------------------------


    // FUNCTION | The URL a Picture Was Drawn From Before Any Sharpening (its preview)
    // ------------------------------------------------------------
    function Ids__ImageSharpen__BaseUrl(element) {
        if (!element) return '';
        return element.getAttribute('data-ids-sharp-preview') || element.getAttribute('href') || '';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Pass
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Decode an Original Off Screen (true when it can be drawn)
    // ------------------------------------------------------------
    function Ids__ImageSharpen__Load(url) {
        if (Ids__ImageSharpen__State.Ready.has(url)) return Promise.resolve(true);
        if (Ids__ImageSharpen__State.Loading.has(url)) return Ids__ImageSharpen__State.Loading.get(url);
        const picture = new Image();
        picture.decoding = 'async';
        picture.src = url;
        const done = picture.decode()
            .then(() => { Ids__ImageSharpen__State.Ready.add(url); return true; })
            .catch(() => { Ids__ImageSharpen__State.Failed.add(url); console.warn('[IdeaSpace Images] The original could not be drawn; the preview stays: ' + url); return false; })
            .finally(() => { Ids__ImageSharpen__State.Loading.delete(url); Ids__ImageSharpen__Schedule(); });
        Ids__ImageSharpen__State.Loading.set(url, done);
        return done;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is a Screen Rectangle On (or Just Off) the Screen?
    // ------------------------------------------------------------
    function Ids__ImageSharpen__OnScreen(box) {
        const margin = Ids__ImageSharpen__MARGIN_PX;
        return box.width > 0 && box.height > 0
            && box.right > -margin && box.bottom > -margin
            && box.left < window.innerWidth + margin && box.top < window.innerHeight + margin;
    }
    // ------------------------------------------------------------


    // FUNCTION | One Pass Over Every Marked Picture Under a Root (the document by default)
    // ------------------------------------------------------------
    // Answers { sharp, preview, loading } counts, for tests and the MCP.
    // ------------------------------------------------------------
    function Ids__ImageSharpen__Pass(root) {
        const scope   = root || document;
        const ratio   = window.devicePixelRatio || 1;
        const counts  = { sharp : 0, preview : 0, loading : 0 };
        const wanted  = [];
        scope.querySelectorAll(Ids__ImageSharpen__SELECTOR).forEach((element) => {
            const preview  = element.getAttribute('data-ids-sharp-preview');
            const original = element.getAttribute('data-ids-sharp-original');
            const showing  = element.getAttribute('href') === original;
            const box      = element.getBoundingClientRect();                  // <-- The whole picture, crop or not: the frame's viewBox scales it
            if (!Ids__ImageSharpen__OnScreen(box)) { counts[showing ? 'sharp' : 'preview'] += 1; return; }
            const needPx   = Math.max(box.width, box.height) * ratio;
            const hasPx    = Number(element.getAttribute('data-ids-sharp-preview-px')) || Ids__ImageSharpen__PREVIEW_LONG_PX;
            if (showing && needPx < hasPx * Ids__ImageSharpen__DOWN_RATIO) {
                element.setAttribute('href', preview);
                counts.preview += 1;
                return;
            }
            if (!showing && needPx > hasPx * Ids__ImageSharpen__UP_RATIO && !Ids__ImageSharpen__State.Failed.has(original)) {
                wanted.push({ element : element, original : original, need : needPx / hasPx });
            }
            counts[showing ? 'sharp' : 'preview'] += 1;
        });
        wanted.sort((a, b) => b.need - a.need);                                // <-- The most stretched first
        wanted.forEach((entry) => {
            if (Ids__ImageSharpen__State.Ready.has(entry.original)) {
                entry.element.setAttribute('href', entry.original);
                counts.sharp += 1; counts.preview -= 1;
                return;
            }
            counts.loading += 1;
            if (Ids__ImageSharpen__State.Loading.size >= Ids__ImageSharpen__MAX_LOADING && !Ids__ImageSharpen__State.Loading.has(entry.original)) return;   // <-- The next pass (when one finishes) takes it
            Ids__ImageSharpen__Load(entry.original);
        });
        return counts;
    }
    // ------------------------------------------------------------


    // FUNCTION | Ask for a Pass Once the View Has Settled
    // ------------------------------------------------------------
    function Ids__ImageSharpen__Schedule(root) {
        if (root) Ids__ImageSharpen__State.Roots.add(root);
        if (Ids__ImageSharpen__State.Timer) window.clearTimeout(Ids__ImageSharpen__State.Timer);
        Ids__ImageSharpen__State.Timer = window.setTimeout(() => {
            Ids__ImageSharpen__State.Timer = 0;
            const roots = Ids__ImageSharpen__State.Roots.size ? Array.from(Ids__ImageSharpen__State.Roots) : [document];
            roots.forEach((each) => { if (each === document || each.isConnected) Ids__ImageSharpen__Pass(each); else Ids__ImageSharpen__State.Roots.delete(each); });
        }, Ids__ImageSharpen__SETTLE_MS);
    }
    // ------------------------------------------------------------


    // FUNCTION | The File a PNG Export Should Embed for a Picture
    // ------------------------------------------------------------
    // The original when the export draws the picture bigger than its preview
    // carries (exportLongPx: the picture's long side in the exported PNG).
    // ------------------------------------------------------------
    function Ids__ImageSharpen__ExportUrl(element, exportLongPx) {
        const href     = element ? (element.getAttribute('href') || element.getAttribute('xlink:href') || '') : '';
        const original = element ? element.getAttribute('data-ids-sharp-original') : '';
        if (!original || Ids__ImageSharpen__State.Failed.has(original)) return href;
        const hasPx = Number(element.getAttribute('data-ids-sharp-preview-px')) || Ids__ImageSharpen__PREVIEW_LONG_PX;
        return exportLongPx > hasPx * Ids__ImageSharpen__UP_RATIO ? original : (element.getAttribute('data-ids-sharp-preview') || href);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Sharpen API
    // ------------------------------------------------------------
    export {
        Ids__ImageSharpen__PREVIEW_LONG_PX,
        Ids__ImageSharpen__UP_RATIO,
        Ids__ImageSharpen__DOWN_RATIO,
        Ids__ImageSharpen__PreviewLongPx,
        Ids__ImageSharpen__Mark,
        Ids__ImageSharpen__BaseUrl,
        Ids__ImageSharpen__Pass,
        Ids__ImageSharpen__Schedule,
        Ids__ImageSharpen__ExportUrl
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
