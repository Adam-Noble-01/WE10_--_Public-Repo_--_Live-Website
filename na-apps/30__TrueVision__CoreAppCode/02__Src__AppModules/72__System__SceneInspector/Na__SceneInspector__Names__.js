// =============================================================================
// TRUEVISION3D - SCENE INSPECTOR - NAMES
// =============================================================================
//
// FILE       : Na__SceneInspector__Names__.js
// NAMESPACE  : Na__SiName
// MODULE     : System - Scene Inspector
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : An object's name as saved, read into short parts a person can
//              scan ("Bed · King · DaughtersBedroom"), and cut in the middle
//              when it does not fit its box, never from the right alone
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - READ INTO PARTS (the design contract's section 3.3.1): split on "__"; the
//   leading SUB__, Na__, ProposedDwelling__ and NN__Proposed(Building)__ go;
//   a trailing _ID<digits> (and _<n> after it) goes; SharedMesh_<code>__ and a
//   leading 19_4111_11__ give a library code chip; a trailing ___<n> is
//   "part n+1"; <Cat>MATnnn__Group__Name is [Cat words, Name] with the
//   context MATnnn; <Cat>Default is [Cat words, "default material"]; a leading
//   part equal to the parent's category goes; "mm_x_" reads "mm x ".
// - CATEGORY GROUPS read as the category ("Furniture", the storey "First
//   floor" as context); their __MeshRoot and __LineworkRoot read "Meshes" and
//   "Linework".
// - THE CUT: the first of these that fits wins: the whole name; the MAT
//   context dropped ("part 2" never is); the first k parts, the cut, the last
//   part (k from n - 2 down to 1); two parts: the first cut in its own middle;
//   the cut and the last part; the cut and the last part cut in its middle.
//   Widths are measured with the row's own font on a canvas: no layout per
//   try.
//
// INTEGRATION:
// - Read by the tree and the Selection pane; views may use it too. Authoring
//   only.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1 (TrueVision3D v2.190.14)
// - Initial build.
// - Library items read item first, with sizes and Type parts kept out of
//   every name (T6); Na__SiName__LiveRootRead names the model's own root (V2).
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The App's Naming (its category groups, its model roots)
    // @delegate: ./Na__SceneInspector__AppSeams__.js
    // ------------------------------------------------------------
    import { Na__SiSeam__CATEGORY_PATTERN, Na__SiSeam__RoleWordOfName, Na__SiSeam__ModelRoleOf, Na__SiSeam__PhaseLabel, Na__SiSeam__PhaseRootUuid, Na__SiSeam__WORDS } from './Na__SceneInspector__AppSeams__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Shapes Names Take
    // ------------------------------------------------------------
    const Na__SiName__LEADING_RE    = /^(?:SUB__|Na__|ProposedDwelling__|\d{2}__Proposed(?:Building)?__)/;
    const Na__SiName__NUMBERED_RE   = /^\d{2}__(?=[A-Z][A-Za-z]*(?:MAT\d+__|Default$))/;      // <-- "20__ProposedBuildingDefault": the number before a batch
    const Na__SiName__ID_TAIL_RE    = /_+ID(\d+)(?:_\d+)?$/;
    const Na__SiName__SHARED_RE     = /^SharedMesh_(\d{2}_\d{3,5})__(.*)$/;
    const Na__SiName__LIBRARY_RE    = /^(\d{2}_\d{3,5})_\d+__(.*)$/;                          // <-- 19_4111_11__Plant__...: a library part
    const Na__SiName__PART_TAIL_RE  = /___(\d+)$/;
    const Na__SiName__LIBRARY_HEAD_RE = /^(\d{2}_\d{4})__(.*)$/;                          // <-- 17_2002__Laundry__TumbleDryer__...: a library item, no part (T6)
    const Na__SiName__GLUED_CODE_RE = /(^|__)([A-Za-z][A-Za-z]*)_(\d{2}_\d{4})(?=__|$)/;      // <-- bowl_19_4121: the code goes to the chip (T6)
    const Na__SiName__SIZE_PART_RE  = /^(?:L|W|D|H|Dia)\d+mm(?:(?:_x_|x|_)?(?:L|W|D|H|Dia)\d+mm)*$/;   // <-- A part made only of size tokens: never a name part (T6)
    const Na__SiName__TYPE_PART_RE  = /^Type-\w+$/;
    const Na__SiName__PLACE_RE      = /^(?:Interior|Exterior)$/;
    const Na__SiName__MAT_RE        = /^([A-Z][A-Za-z]*?)(MAT\d+)__(.*)$/;
    const Na__SiName__DEFAULT_RE    = /^([A-Z][A-Za-z]*?)Default$/;
    const Na__SiName__CATEGORY_RE   = Na__SiSeam__CATEGORY_PATTERN;            // <-- The app's own (the seams): TrueVision__<Cat>, Storey__<Storey>__<Cat>
    const Na__SiName__SEP_TEXT      = ' · ';
    const Na__SiName__CUT_TEXT      = '…';
    const Na__SiName__CTX_GAP_PX    = 6;                                       // <-- The context's left margin in the stylesheet
    // ------------------------------------------------------------

    // MODULE VARIABLES | One Canvas a Document, Widths Remembered
    // ------------------------------------------------------------
    const Na__SiName__Canvases = new WeakMap();                                // <-- document -> 2D context
    const Na__SiName__Widths   = new Map();                                    // <-- font + text -> px
    const Na__SiName__WIDTHS_MAX = 20000;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Reading a Name Into Parts
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | CamelCase Into Plain Words ("InteriorDecor" -> "Interior decor"; "Proposed" goes)
    // ------------------------------------------------------------
    function Na__SiName__Words(camel) {
        const words = String(camel || '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').trim().split(/\s+/);
        if (words.length > 1 && words[0] === 'Proposed') words.shift();
        return words.map((w, i) => (i === 0 || /^[A-Z0-9]+$/.test(w) ? w : w.toLowerCase())).join(' ');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Plain Text for a Part ("W800mm_x_D450mm" -> "W800mm x D450mm")
    // ------------------------------------------------------------
    function Na__SiName__Tidy(part) {
        const text = String(part).replace(/mm_x_/g, 'mm x ').replace(/_+$/, '');
        const camel = /^([A-Za-z]+?)(\d*)$/.exec(text);                    // <-- "PlantFoliage1" reads "Plant foliage 1"
        if (!camel || !/[a-z][A-Z]/.test(camel[1])) return text;
        return Na__SiName__Words(camel[1]) + (camel[2] ? ' ' + camel[2] : '');   // <-- "MasterEnSuite" reads "Master en suite"
    }
    // ------------------------------------------------------------


    // FUNCTION | The Model's Own Root, Unnamed: "Scheme-01 design phase", or the App's Word ("Model") With No Phase (V2)
    // ------------------------------------------------------------
    // (id) -> a read, or null when id is not the live root. The tree and the
    // Selection both read it here.
    // ------------------------------------------------------------
    function Na__SiName__LiveRootRead(id) {
        let rootId = null;
        try { rootId = Na__SiSeam__PhaseRootUuid(); } catch (error) { rootId = null; }
        if (!id || !rootId || id !== rootId) return null;
        const phase = Na__SiSeam__PhaseLabel();
        return { parts : [phase ? phase + ' design phase' : (Na__SiSeam__WORDS.model || 'Model')], context : '', library : null, id : null };
    }
    // ------------------------------------------------------------


    // FUNCTION | A Model Root Read by Its Role ("Meshes", "Linework"), Before Its Name, or Null
    // ------------------------------------------------------------
    // The app's seam says what a root is (TrueVision by its name's ending,
    // ValeVision by userData.Na__ModelType), so a root with no name still reads
    // as its role, never "(no name) group".
    // ------------------------------------------------------------
    function Na__SiName__RoleRead(object) {
        const role = object ? Na__SiSeam__ModelRoleOf(object) : null;
        if (!role) return null;
        return { parts : [role.role === 'mesh' ? 'Meshes' : 'Linework'], context : '', library : null, id : null };
    }
    // ------------------------------------------------------------


    // FUNCTION | An Unnamed Object Read: "Scene" for the Scene, Else "(no name)" and Its Type, Muted
    // ------------------------------------------------------------
    function Na__SiName__Unnamed(type) {
        const kind = String(type || '');
        if (kind === 'Scene') return { parts : ['Scene'], context : '', library : null, id : null };
        return { parts : ['(no name)'], context : kind ? Na__SiName__Words(kind).toLowerCase() : '', library : null, id : null };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Size Part in Words ("W1500mm_x_D380mm_x_H800mm" -> "1,500 x 380 x 800 mm")
    // ------------------------------------------------------------
    function Na__SiName__SizeWords(part) {
        const tokens = String(part).match(/(L|W|D|H|Dia)(\d+)mm/g) || [];
        const values = tokens.map((token) => { const m = /(L|W|D|H|Dia)(\d+)mm/.exec(token); return { key : m[1], mm : Number(m[2]).toLocaleString('en-GB') }; });
        if (values.length === 1 && values[0].key === 'Dia') return values[0].mm + ' mm diameter';
        return values.map((v) => (v.key === 'Dia' ? 'dia ' : '') + v.mm).join(' x ') + ' mm';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Library Item's Parts: [Item, Then Any Variant After the Size] (T6, Contract 3.3.1)
    // ------------------------------------------------------------
    // Family__Item__Style__Type-NN__Size__Variant: the item is the part after
    // the family (after a place word: PottedPlant__Interior__Pilea...), the
    // variant whatever follows the size; style, type and size go to the
    // Selection's Asset and Asset size.
    // ------------------------------------------------------------
    function Na__SiName__LibraryItem(name, out) {
        const bits   = name.split('__').filter(Boolean);
        const sizeAt = bits.findIndex((bit) => Na__SiName__SIZE_PART_RE.test(bit));
        let at = bits.length > 1 ? 1 : 0;
        if (Na__SiName__PLACE_RE.test(bits[at] || '') && bits.length > at + 1) at += 1;
        const item    = bits[at] || bits[0] || '';
        const end     = sizeAt >= 0 ? sizeAt : bits.length;
        const style   = bits.slice(at + 1, end).filter((bit) => !Na__SiName__TYPE_PART_RE.test(bit) && !Na__SiName__SIZE_PART_RE.test(bit));
        const variant = sizeAt >= 0 ? bits.slice(sizeAt + 1).filter((bit) => !Na__SiName__TYPE_PART_RE.test(bit) && !Na__SiName__SIZE_PART_RE.test(bit)) : [];
        out.parts     = [item, ...variant].map(Na__SiName__Tidy).filter(Boolean);
        out.itemFirst = out.parts.length > 1;
        const assetWords = [item, ...style].map((bit) => (/[a-z0-9][A-Z]/.test(bit) && !/_/.test(bit) ? Na__SiName__Words(bit) : Na__SiName__Tidy(bit))).filter(Boolean);   // <-- "Shaker2Drawer" reads "Shaker2 drawer"
        out.asset     = assetWords.map((w, i) => (i === 0 ? w : w.charAt(0).toLowerCase() + w.slice(1))).join(', ');
        if (sizeAt >= 0) out.size = Na__SiName__SizeWords(bits[sizeAt]);
    }
    // ------------------------------------------------------------


    // FUNCTION | Read a Name Into { parts, context, library, id }
    // ------------------------------------------------------------
    // parentCategory: the parent row's category words ("Furniture"), or ''.
    // id: the _ID digits when the name has them (rows that still read the
    // same are told apart by it).
    // ------------------------------------------------------------
    function Na__SiName__Read(raw, parentCategory) {
        const out = { parts : [], context : '', library : null, id : null };
        let name = String(raw || '');
        if (!name) return out;

        // CATEGORY GROUPS | Storey__FirstFloor__ProposedFurniture(__MeshRoot)
        if (Na__SiName__CATEGORY_RE.test(name)) {
            const bits = name.split('__').filter(Boolean);
            const role = Na__SiSeam__RoleWordOfName(name);
            if (role) { out.parts = [role]; return out; }
            if (bits[0] === 'Storey' && bits.length >= 3) {
                out.parts   = bits.slice(2).map(Na__SiName__Words);
                out.context = Na__SiName__Words(bits[1]).toLowerCase();       // <-- The storey as the Selection, bars and legends say it: "ground floor" (V4, one reader)
                return out;
            }
            out.parts = bits.slice(1).map(Na__SiName__Words);
            if (out.parts.length > 1) out.parts = out.parts.filter((part) => part !== 'Proposed');   // <-- "Main building model", not "Main building model · Proposed" (D4, as Words drops a leading Proposed)
            return out;
        }

        // THE ID | _ID38037390, _ID52431140_1, ___ID46032692_1
        const idTail = name.match(Na__SiName__ID_TAIL_RE);
        if (idTail) { out.id = idTail[1]; name = name.slice(0, idTail.index); }

        // LIBRARY | SharedMesh_18_2214__... (an item, in parts), 19_4111_11__... (a sub-part), 17_2002__... (an item)
        const sharedMesh = name.match(Na__SiName__SHARED_RE);
        const shared = sharedMesh || name.match(Na__SiName__LIBRARY_RE);
        const head   = !shared ? name.match(Na__SiName__LIBRARY_HEAD_RE) : null;
        if (shared || head) { out.library = (shared || head)[1]; name = (shared || head)[2]; }
        const partTail = name.match(Na__SiName__PART_TAIL_RE);
        if (partTail) { out.context = 'part ' + (Number(partTail[1]) + 1); name = name.slice(0, partTail.index); }
        else if (sharedMesh) out.context = 'part 1';                          // <-- A shared mesh is always one part of its item (T6: "Lamp only, part 1")
        const libraryItem = Boolean(sharedMesh || head);

        // LEADING WORDS | SUB__, Na__, ProposedDwelling__, 24__ProposedBuilding__, 20__ before a batch
        let guard = 0;
        while (guard++ < 6) {
            const next = name.replace(Na__SiName__LEADING_RE, '').replace(Na__SiName__NUMBERED_RE, '');
            if (next === name) break;
            name = next;
        }

        // GLUED LIBRARY CODES | Decor__bowl_19_4121: the code to the chip, the word alone ("Bowl")
        const glued = !out.library ? name.match(Na__SiName__GLUED_CODE_RE) : null;
        if (glued) {
            out.library = glued[3];
            name = name.slice(0, glued.index) + glued[1] + glued[2].charAt(0).toUpperCase() + glued[2].slice(1) + name.slice(glued.index + glued[0].length);
        }

        // BATCHES | WindowsMAT101__Glass__ClearDefault, ArchitraveDefault
        const mat = libraryItem ? null : name.match(Na__SiName__MAT_RE);
        const def = !mat ? name.match(Na__SiName__DEFAULT_RE) : null;
        if (mat) {
            const tail = mat[3].split('__').filter(Boolean);
            out.parts   = [Na__SiName__Words(mat[1]), Na__SiName__Tidy(tail[tail.length - 1] || mat[3])];
            out.context = out.context || mat[2];
        } else if (libraryItem) {
            Na__SiName__LibraryItem(name, out);
        } else if (def && !name.includes('__')) {
            out.parts = [Na__SiName__Words(def[1]), 'default material'];
        } else {
            const bits = name.split('__').filter(Boolean);
            const size = bits.find((bit) => Na__SiName__SIZE_PART_RE.test(bit));
            if (size) out.size = Na__SiName__SizeWords(size);
            out.parts = bits.filter((bit) => !Na__SiName__SIZE_PART_RE.test(bit) && !Na__SiName__TYPE_PART_RE.test(bit))   // <-- A size or a Type-NN is never a name part (T6)
                .map(Na__SiName__Tidy).filter(Boolean);
        }

        // THE PARENT'S CATEGORY | "default material" under Furniture, not "Furniture · default material"
        if (parentCategory && out.parts.length > 1 && out.parts[0].toLowerCase() === String(parentCategory).toLowerCase()) out.parts.shift();
        if (!out.parts.length) out.parts = [String(raw)];
        return out;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Cutting a Name to Fit
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Escape Text for innerHTML
    // ------------------------------------------------------------
    function Na__SiName__Esc(text) {
        return String(text == null ? '' : text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Ever Shorter Middle Cuts of One Word (its start and end kept)
    // ------------------------------------------------------------
    function Na__SiName__MidCuts(word, minSide) {
        const out = [];
        for (let n = word.length - 1; n >= minSide * 2; n -= 1) {
            const tail = Math.ceil(n / 2);
            out.push([word.slice(0, n - tail), word.slice(word.length - tail)]);
        }
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Cut's Steps, Longest First: Each { text, html } (context separate)
    // ------------------------------------------------------------
    function Na__SiName__Levels(parts, context, itemFirst) {
        const E    = Na__SiName__Esc;
        const SEP  = '<span class="na-si-name__sep">·</span>';
        const CUT  = '<span class="na-si-name__cut">…</span>';
        const keep = context && !/^MAT\d/.test(context) ? context : '';
        const last = parts[parts.length - 1];
        const out  = [];
        const add  = (text, html, ctx) => out.push({ text, html, context : ctx });

        add(parts.join(Na__SiName__SEP_TEXT), parts.map(E).join(SEP), context);
        if (itemFirst && parts.length >= 2) {                                  // <-- A library item: the variant gives way first, then goes; the item and "part n" stay (T6)
            const item = parts[0];
            const variant = parts.slice(1).join(Na__SiName__SEP_TEXT);
            const words = variant.split(' ');
            for (let k = words.length - 1; k >= 1; k -= 1) {
                const head = words.slice(0, k).join(' ');
                add(item + Na__SiName__SEP_TEXT + head + Na__SiName__CUT_TEXT, E(item) + SEP + E(head) + CUT, keep);
            }
            return out.concat(Na__SiName__Levels([item], keep, false).map((step) => Object.assign(step, { lastCut : step.lastCut || false })));
        }
        if (context && !keep) add(parts.join(Na__SiName__SEP_TEXT), parts.map(E).join(SEP), '');
        if (parts.length >= 3) {
            for (let k = parts.length - 2; k >= 1; k -= 1) {
                add(parts.slice(0, k).join(Na__SiName__SEP_TEXT) + ' ' + Na__SiName__CUT_TEXT + ' ' + last,
                    parts.slice(0, k).map(E).join(SEP) + CUT + E(last), keep);
            }
        }
        if (parts.length === 2) {
            const words = parts[0].split(' ');
            for (let k = words.length - 1; k >= 1; k -= 1) {                  // <-- Cut between words, never inside one ("Interior …", not "Inte…ecor"); one word goes whole (F31)
                const head = words.slice(0, k).join(' ');
                add(head + Na__SiName__CUT_TEXT + Na__SiName__SEP_TEXT + last, E(head) + CUT + SEP + E(last), keep);
            }
        }
        if (parts.length >= 2) add(Na__SiName__CUT_TEXT + ' ' + last, CUT + E(last), keep);
        const lead  = parts.length >= 2 ? Na__SiName__CUT_TEXT + ' ' : '';
        const leadH = parts.length >= 2 ? CUT : '';
        const lastWords = last.split(' ');
        if (lastWords.length >= 3) {                                           // <-- First and last word kept ("Master … suite") before any letter is cut
            out.push({ text : lead + lastWords[0] + ' ' + Na__SiName__CUT_TEXT + ' ' + lastWords[lastWords.length - 1],
                html : leadH + E(lastWords[0]) + CUT + E(lastWords[lastWords.length - 1]), context : keep, lastCut : true });
        }
        for (let k = lastWords.length - 1; k >= 1; k -= 1) {                  // <-- Then its first words whole ("default …"), before any letter is cut (F31)
            const head = lastWords.slice(0, k).join(' ');
            out.push({ text : lead + head + ' ' + Na__SiName__CUT_TEXT, html : leadH + E(head) + CUT, context : keep, lastCut : true });
        }
        Na__SiName__MidCuts(last, 2).forEach(([a, b]) => out.push({ text : lead + a + Na__SiName__CUT_TEXT + b,
            html : leadH + E(a) + CUT + E(b), context : keep, lastCut : true }));   // <-- lastCut: a library chip on the row gives way first
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Text's Width in a Font, on a Canvas of the Panel's Own Document
    // ------------------------------------------------------------
    function Na__SiName__Width(doc, font, text) {
        const key = font + '\u0000' + text;
        if (Na__SiName__Widths.has(key)) return Na__SiName__Widths.get(key);
        let ctx = Na__SiName__Canvases.get(doc);
        if (!ctx) { ctx = doc.createElement('canvas').getContext('2d'); Na__SiName__Canvases.set(doc, ctx); }
        ctx.font = font;
        const width = ctx.measureText(text).width;
        if (doc.fonts && doc.fonts.status !== 'loaded') return width;            // <-- Measured in a stand-in font: never remembered
        if (Na__SiName__Widths.size > Na__SiName__WIDTHS_MAX) Na__SiName__Widths.clear();
        Na__SiName__Widths.set(key, width);
        return width;
    }
    // ------------------------------------------------------------


    // FUNCTION | The HTML of a Read Name: Whole, or the First Cut That Fits widthPx
    // ------------------------------------------------------------
    // fit: { doc, font, contextFont, widthPx } or null for the whole name.
    // ------------------------------------------------------------
    function Na__SiName__Html(read, fit) {
        return Na__SiName__Fit(read, fit).html;
    }
    // ------------------------------------------------------------


    // FUNCTION | The First Cut That Fits: { html, lastCut } (lastCut: the last part had to be cut)
    // ------------------------------------------------------------
    // A row with a library chip hides the chip and fits again when lastCut is
    // true (the reference's chip rule), so the name keeps its last part whole.
    // ------------------------------------------------------------
    function Na__SiName__Fit(read, fit) {
        const steps = Na__SiName__Levels(read.parts, read.context, read.itemFirst);
        const html  = (step) => ({ html : step.html + (step.context ? '<span class="na-si-name__ctx">' + Na__SiName__Esc(step.context) + '</span>' : ''), lastCut : Boolean(step.lastCut) });
        if (!fit || !(fit.widthPx > 0)) return html(steps[0]);
        for (const step of steps) {
            let width = Na__SiName__Width(fit.doc, fit.font, step.text);
            if (step.context) width += Na__SiName__CTX_GAP_PX + Na__SiName__Width(fit.doc, fit.contextFont || fit.font, step.context);
            if (width <= fit.widthPx) return html(step);
        }
        return html(steps[steps.length - 1]);
    }
    // ------------------------------------------------------------


    // FUNCTION | A Search Match: the Text With the Match Marked, Cut Round the Match So It Always Shows
    // ------------------------------------------------------------
    // text: what the row shows; at, length: the match in it; fit as Html's.
    // Whole when it fits; else the match stays and the text either side of
    // it grows a letter at a time (after first) until the width is used.
    // ------------------------------------------------------------
    function Na__SiName__MatchHtml(text, at, length, fit) {
        const hit  = (a, b) => (a > 0 ? Na__SiName__CUT_TEXT : '') + Na__SiName__Esc(text.slice(a, at))
            + '<b class="na-si-name__hit">' + Na__SiName__Esc(text.slice(at, at + length)) + '</b>'
            + Na__SiName__Esc(text.slice(at + length, b)) + (b < text.length ? Na__SiName__CUT_TEXT : '');
        if (!fit || !(fit.widthPx > 0)) return hit(0, text.length);
        const width = (a, b) => Na__SiName__Width(fit.doc, fit.font, (a > 0 ? Na__SiName__CUT_TEXT : '') + text.slice(a, b) + (b < text.length ? Na__SiName__CUT_TEXT : ''));
        if (width(0, text.length) <= fit.widthPx) return hit(0, text.length);
        let a = at;
        let b = at + length;
        let grew = true;
        while (grew) {
            grew = false;
            if (b < text.length && width(a, b + 1) <= fit.widthPx) { b++; grew = true; }
            if (a > 0 && width(a - 1, b) <= fit.widthPx) { a--; grew = true; }
        }
        return hit(a, b);
    }
    // ------------------------------------------------------------


    // FUNCTION | A Read Name With a Search Term Marked: the First Cut That Fits and Still Shows the Term
    // ------------------------------------------------------------
    // The name is cut by its own rules; a cut that would lose the term is
    // passed over. When none keeps it, the plain text is cut round the term.
    // ------------------------------------------------------------
    function Na__SiName__FitMatch(read, term, fit) {
        const lower = String(term || '').toLowerCase();
        const steps = Na__SiName__Levels(read.parts, read.context, read.itemFirst);
        const esc   = Na__SiName__Esc(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const mark  = (html) => html.replace(new RegExp('(^|>)([^<]*?)(' + esc + ')', 'i'), '$1$2<b class="na-si-name__hit">$3</b>');
        const html  = (step) => mark(step.html) + (step.context ? '<span class="na-si-name__ctx">' + Na__SiName__Esc(step.context) + '</span>' : '');
        for (const step of steps) {
            if (!step.text.toLowerCase().includes(lower)) continue;
            if (!fit || !(fit.widthPx > 0)) return html(step);
            let width = Na__SiName__Width(fit.doc, fit.font, step.text);
            if (step.context) width += Na__SiName__CTX_GAP_PX + Na__SiName__Width(fit.doc, fit.contextFont || fit.font, step.context);
            if (width <= fit.widthPx) return html(step);
        }
        const text = Na__SiName__Text(read);
        const at   = text.toLowerCase().indexOf(lower);
        return at >= 0 ? Na__SiName__MatchHtml(text, at, lower.length, fit) : Na__SiName__Html(read, fit);
    }
    // ------------------------------------------------------------


    // FUNCTION | A Read Name as Plain Text (tips, exports, the status line)
    // ------------------------------------------------------------
    function Na__SiName__Text(read) {
        return read.parts.join(Na__SiName__SEP_TEXT) + (read.context ? '  ' + read.context : '');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Names API
    // ------------------------------------------------------------
    export {
        Na__SiName__LiveRootRead,
        Na__SiName__Read,
        Na__SiName__Unnamed,
        Na__SiName__RoleRead,
        Na__SiName__Words,
        Na__SiName__Levels,
        Na__SiName__Html,
        Na__SiName__MatchHtml,
        Na__SiName__FitMatch,
        Na__SiName__Fit,
        Na__SiName__Text,
        Na__SiName__Esc
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
