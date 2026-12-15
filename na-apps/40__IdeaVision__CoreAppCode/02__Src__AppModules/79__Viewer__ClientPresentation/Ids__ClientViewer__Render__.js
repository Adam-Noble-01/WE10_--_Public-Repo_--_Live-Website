// =============================================================================
// IDEASPACE - CLIENT VIEWER - DRAWING THE PRESENTATION PAGE
// =============================================================================
//
// FILE       : Ids__ClientViewer__Render__.js
// NAMESPACE  : Ids__ClientViewer
// MODULE     : ClientViewer
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Draw a Presentation page's items into one SVG, in board
//              millimetres, read only: regions with their chip and heading,
//              pictures with their crop and caption, stickies, text, tables,
//              code blocks, ink and highlighter, connectors, markers, link
//              cards, TrueVision drawings and scale drawing canvases
// CREATED    : 23-Nov-2026
//
// DESCRIPTION:
// - THE CLIENT'S OWN DRAWER: the client never loads the editing app (Adam's
//   run token, his tools, his other pages). This file draws every item type
//   with the board's own looks (the region chip and red-orange heading, the
//   "Ref 01 |" caption 3 mm under a picture, the size table's text steps),
//   numbers taken from the features' own configs. When a feature's look
//   changes, change it here too.
// - WORLD POSITION is the sum of the parents' corners (contract section 4.3);
//   draw order follows contract section 7.6: regions first, then by type band,
//   then ZOrder.
// - PICTURES come from the viewer's own asset route (./<CODE>/assets/...),
//   which hands out only the files this page's items name. Each is marked for
//   ../61__Feature__ImageDrop/Ids__ImageDrop__Sharpen__.js, so the original
//   is drawn when the client zooms in past the 1600 px preview.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 0.0.8 (IdeaSpace v0.0.77)
// - Build also returns Regions (every region's id, name and rect), so a
//   shared region link can open on a region inside a frame.
// 03-Dec-2026 - Version 0.0.7 (IdeaSpace v0.0.63)
// - The highlighter's blend mode is set through CSSOM (group.style), not a
//   style attribute, so the public page runs under a CSP with no inline
//   style.
// 30-Nov-2026 - Version 0.0.6 (IdeaSpace v0.0.56)
// - PaperPage draws in band 1 (above Region band 0, below Image band 2) so a
//   paper sheet inside a region is never painted beneath its parent region's
//   fill. Loose top-level paper pages also join Frames so clients can step
//   through standalone ISO sheets like slides.
// 25-Nov-2026 - Version 0.0.5 (IdeaSpace v0.0.41)
// - Pen and highlighter strokes are drawn by the board's own looks
//   (38__System__FreehandAndHighlighter/Ids__Freehand__Looks__.js): the
//   highlighter's chisel band and the pen's Digital, Technical and Sketchy
//   types, so the client sees each stroke exactly as Adam drew it.
// 24-Nov-2026 - Version 0.0.4 (IdeaSpace v0.0.33)
// - A picture turns about its box centre by BoardItem__Placement__RotationDeg,
//   and its caption turns with it.
// 23-Nov-2026 - Version 0.0.3 (IdeaSpace v0.0.32)
// - Pictures are marked for the Sharpen module: the client sees the original
//   when zoomed in, as Adam does on the board.
// 23-Nov-2026 - Version 0.0.2 (IdeaSpace v0.0.29)
// - A code block uses Dark, Paper or Slate (the same hexes as
//   CodeBlockLook__Look__Themes), wraps unless Wrap is false, and draws an
//   all-caps line in Plain in the heading colour.
// 23-Nov-2026 - Version 0.0.1 (IdeaSpace v0.0.23)
// - First build.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports and Constants
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Sharp Pictures, and the Strokes' Looks (the files outside this folder the viewer loads)
    // ------------------------------------------------------------
    import { Ids__ImageSharpen__Mark } from '../61__Feature__ImageDrop/Ids__ImageDrop__Sharpen__.js';
    import { Ids__InkLooks__Paths, Ids__InkLooks__Draw } from '../38__System__FreehandAndHighlighter/Ids__Freehand__Looks__.js';   // <-- Pure; it and its three imports are IDS__PRESENT__SHARED_FILES
    // ------------------------------------------------------------

    const Ids__Viewer__SVG_NS       = 'http://www.w3.org/2000/svg';
    const Ids__Viewer__FONT         = "'Open Sans', 'Segoe UI', Arial, sans-serif";
    const Ids__Viewer__MONO         = "Consolas, 'Cascadia Mono', ui-monospace, monospace";
    const Ids__Viewer__NAVY         = '#172b3a';
    const Ids__Viewer__ACCENT       = '#e15c3e';                               // <-- His red-orange captions and headings
    const Ids__Viewer__PT_TO_MM     = 25.4 / 72;
    const Ids__Viewer__TEXT_STEPS   = { Caption : 3, Body : 4, Subheading : 6, Heading : 8, Title : 12, Display : 20 };
    const Ids__Viewer__WEIGHTS      = { Fine : 0.35, Thin : 0.5, Medium : 0.7, Thick : 1, Heavy : 2, HighlighterXS : 3, HighlighterS : 4.5, Highlighter : 6, HighlighterL : 9, HighlighterXL : 12 };
    const Ids__Viewer__BAND         = { Region : 0, PaperPage : 1, Image : 2, ScaleCanvas : 3, Highlight : 4, TvShape : 5, Ink : 6, Table : 7, CodeBlock : 7, LinkPreview : 7,
                                        TvDimension : 8, TvAnnotation : 8, TvLeader : 8, Connector : 8, Sticky : 9, Marker : 10 };
    const Ids__Viewer__PREVIEWS     = '02__BoardAssets__ImagePreviews';
    const Ids__Viewer__ORIGINALS    = '01__BoardAssets__Images';

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Small Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | An SVG Element With Attributes
    // ------------------------------------------------------------
    function Ids__Viewer__El(tag, attrs, text) {
        const element = document.createElementNS(Ids__Viewer__SVG_NS, tag);
        Object.keys(attrs || {}).forEach((key) => {
            const value = attrs[key];
            if (value !== undefined && value !== null && value !== '') element.setAttribute(key, String(value));
        });
        if (text !== undefined) element.textContent = String(text);
        return element;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Number, or the Fallback
    // ------------------------------------------------------------
    function Ids__Viewer__Num(value, fallback) {
        const number = Number(value);
        return Number.isFinite(number) ? number : fallback;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Item's World Box: Its Own Corner Plus Every Parent's
    // ------------------------------------------------------------
    function Ids__Viewer__WorldRect(item, byId) {
        let x = Ids__Viewer__Num(item.BoardItem__Placement__XMm, 0);
        let y = Ids__Viewer__Num(item.BoardItem__Placement__YMm, 0);
        let parentId = item.BoardItem__Identity__ParentRegionId || item.BoardItem__Identity__ParentCanvasId || null;
        for (let guard = 0; parentId && guard < 64; guard += 1) {
            const parent = byId.get(parentId);
            if (!parent) break;
            x += Ids__Viewer__Num(parent.BoardItem__Placement__XMm, 0);
            y += Ids__Viewer__Num(parent.BoardItem__Placement__YMm, 0);
            parentId = parent.BoardItem__Identity__ParentRegionId || parent.BoardItem__Identity__ParentCanvasId || null;
        }
        return { x : x, y : y, w : Math.max(0.1, Ids__Viewer__Num(item.BoardItem__Placement__WidthMm, 1)), h : Math.max(0.1, Ids__Viewer__Num(item.BoardItem__Placement__HeightMm, 1)) };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Nested [[x, y] ...] Into an SVG Points String, Moved by (ox, oy)
    // ------------------------------------------------------------
    function Ids__Viewer__NestedPoints(points, ox, oy) {
        if (!Array.isArray(points)) return '';
        return points.filter((point) => Array.isArray(point) && point.length >= 2)
            .map((point) => `${(ox + Number(point[0])).toFixed(2)},${(oy + Number(point[1])).toFixed(2)}`).join(' ');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Lines of Text Wrapped to a Width (Characters Measured at About Half the Size)
    // ------------------------------------------------------------
    function Ids__Viewer__Wrap(text, widthMm, sizeMm) {
        const perLine = Math.max(4, Math.floor(widthMm / (sizeMm * 0.55)));
        const lines = [];
        String(text || '').split('\n').forEach((paragraph) => {
            const words = paragraph.split(/\s+/).filter(Boolean);
            if (!words.length) { lines.push(''); return; }
            let line = '';
            words.forEach((word) => {
                const next = line ? `${line} ${word}` : word;
                if (next.length > perLine && line) { lines.push(line); line = word; } else line = next;
            });
            lines.push(line);
        });
        return lines;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Block of Text Lines From a Top-Left Corner
    // ------------------------------------------------------------
    function Ids__Viewer__TextBlock(lines, x, y, sizeMm, attrs) {
        const text = Ids__Viewer__El('text', Object.assign({ x : x, y : y, 'font-size' : sizeMm, 'font-family' : Ids__Viewer__FONT, fill : Ids__Viewer__NAVY }, attrs || {}));
        lines.forEach((line, index) => {
            text.appendChild(Ids__Viewer__El('tspan', { x : x, dy : index === 0 ? sizeMm : sizeMm * 1.25 }, line || ' '));
        });
        return text;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Item Drawers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Region: Its Body, Its Chip (Name) and Its Red-Orange Heading
    // ------------------------------------------------------------
    function Ids__Viewer__DrawRegion(item, r) {
        const group = Ids__Viewer__El('g', { 'data-ids-type' : 'Region' });
        const radius = Ids__Viewer__Num(item.BoardItem__Region__CornerRadiusMm, 2);
        group.appendChild(Ids__Viewer__El('rect', { x : r.x, y : r.y, width : r.w, height : r.h, rx : radius, ry : radius,
            fill : item.BoardItem__Region__FillColour || '#f2f2f2', stroke : 'rgba(23, 43, 58, 0.16)', 'stroke-width' : 0.3 }));
        return group;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Region's Chip and Heading (Drawn Above Its Children, as on the Board)
    // ------------------------------------------------------------
    function Ids__Viewer__DrawRegionTop(item, r) {
        const group = Ids__Viewer__El('g', { 'data-ids-type' : 'RegionTop' });
        const name = String(item.BoardItem__Region__Name || '');
        if (name && item.BoardItem__Region__ShowChip !== false) {
            const size = 3, padX = 2, padY = 1, inset = 1.5;
            const width = padX * 2 + name.length * size * 0.56;
            group.appendChild(Ids__Viewer__El('rect', { x : r.x + inset, y : r.y + inset, width : Math.min(width, r.w - inset * 2), height : padY * 2 + size * 1.25,
                rx : 1.5, ry : 1.5, fill : item.BoardItem__Region__ChipColour || '#e1e1e1' }));
            group.appendChild(Ids__Viewer__El('text', { x : r.x + inset + padX, y : r.y + inset + padY + size * 1.0, 'font-size' : size, 'font-weight' : 600,
                'font-family' : Ids__Viewer__FONT, fill : '#1e1e1e' }, name));
        }
        const heading = String(item.BoardItem__Region__Heading || '');
        if (heading) {
            group.appendChild(Ids__Viewer__El('text', { x : r.x + 13, y : r.y + 16 + 4, 'font-size' : 4, 'font-weight' : 700, 'font-family' : Ids__Viewer__MONO,
                fill : item.BoardItem__Region__HeadingColour || Ids__Viewer__ACCENT }, heading));
        }
        return group;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Picture: Its Crop Inside Its Box, and Its Caption 3 mm Below
    // ------------------------------------------------------------
    function Ids__Viewer__DrawImage(item, r, assetUrl) {
        const group = Ids__Viewer__El('g', { 'data-ids-type' : 'Image' });
        const turn = Number(item.BoardItem__Placement__RotationDeg) || 0;
        if (turn) group.setAttribute('transform', `rotate(${turn} ${r.x + (r.w / 2)} ${r.y + (r.h / 2)})`);
        const file = item.BoardItem__Image__PreviewFileName || item.BoardItem__Image__FileName || '';
        if (!file) {
            group.appendChild(Ids__Viewer__El('rect', { x : r.x, y : r.y, width : r.w, height : r.h, fill : '#ffffff', 'fill-opacity' : 0.55, stroke : '#9a9aa6', 'stroke-width' : 0.4, 'stroke-dasharray' : '2 1.5' }));
        } else {
            const pxW = Math.max(1, Ids__Viewer__Num(item.BoardItem__Image__PixelWidth, r.w));
            const pxH = Math.max(1, Ids__Viewer__Num(item.BoardItem__Image__PixelHeight, r.h));
            const left = Ids__Viewer__Num(item.BoardItem__Image__CropLeftFraction, 0), top = Ids__Viewer__Num(item.BoardItem__Image__CropTopFraction, 0);
            const right = Ids__Viewer__Num(item.BoardItem__Image__CropRightFraction, 0), bottom = Ids__Viewer__Num(item.BoardItem__Image__CropBottomFraction, 0);
            const frame = Ids__Viewer__El('svg', { x : r.x, y : r.y, width : r.w, height : r.h, preserveAspectRatio : 'none', overflow : 'hidden',
                viewBox : `${left * pxW} ${top * pxH} ${Math.max(1, (1 - left - right) * pxW)} ${Math.max(1, (1 - top - bottom) * pxH)}` });
            const picture = Ids__Viewer__El('image', { x : 0, y : 0, width : pxW, height : pxH, preserveAspectRatio : 'none', decoding : 'async' });
            picture.setAttribute('href', assetUrl(item.BoardItem__Image__PreviewFileName ? Ids__Viewer__PREVIEWS : Ids__Viewer__ORIGINALS, file));
            if (item.BoardItem__Image__PreviewFileName && item.BoardItem__Image__FileName) {
                Ids__ImageSharpen__Mark(picture, picture.getAttribute('href'), assetUrl(Ids__Viewer__ORIGINALS, item.BoardItem__Image__FileName),
                    item.BoardItem__Image__FileName, item.BoardItem__Image__PixelWidth, item.BoardItem__Image__PixelHeight);
            }
            frame.appendChild(picture);
            group.appendChild(frame);
        }
        const caption = String(item.BoardItem__Image__Caption || '');
        if (caption) {
            group.appendChild(Ids__Viewer__El('text', { x : r.x, y : r.y + r.h + 3 + 3, 'font-size' : 3, 'font-weight' : 600, 'font-family' : Ids__Viewer__FONT, fill : Ids__Viewer__ACCENT }, caption));
        }
        return group;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Sticky: Its Square, a Soft Shadow and Its Text
    // ------------------------------------------------------------
    function Ids__Viewer__DrawSticky(item, r) {
        const group = Ids__Viewer__El('g', { 'data-ids-type' : 'Sticky' });
        group.appendChild(Ids__Viewer__El('rect', { x : r.x + 0.6, y : r.y + 0.9, width : r.w, height : r.h, rx : 0.8, fill : 'rgba(23, 43, 58, 0.12)' }));
        group.appendChild(Ids__Viewer__El('rect', { x : r.x, y : r.y, width : r.w, height : r.h, rx : 0.8, fill : item.BoardItem__Sticky__FillColour || '#ffe299' }));
        const size = Ids__Viewer__TEXT_STEPS[item.BoardItem__Sticky__TextStepKey] || 4;
        const pad = Math.max(3, r.w * 0.07);
        group.appendChild(Ids__Viewer__TextBlock(Ids__Viewer__Wrap(item.BoardItem__Sticky__Text, r.w - pad * 2, size), r.x + pad, r.y + pad, size, { fill : '#1e1e1e' }));
        return group;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Code Block's Theme (the same hexes as the editor's config)
    // ------------------------------------------------------------
    function Ids__Viewer__CodeTheme(key) {
        const themes = {
            Dark  : { fill : '#1e1e1e', bar : '#2b2b2b', text : '#e6e6e6', title : '#ffffff', heading : '#f2d38a' },
            Paper : { fill : '#f9f8f4', bar : '#f1eee6', text : '#5c5346', title : '#3d3428', heading : '#172b3a' },
            Slate : { fill : '#282a36', bar : '#1e2030', text : '#d7dbe4', title : '#f4f6fb', heading : '#f2d38a' },
            Light : { fill : '#f9f8f4', bar : '#f1eee6', text : '#5c5346', title : '#3d3428', heading : '#172b3a' }
        };
        return themes[key] || themes.Dark;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Code Block: Its Theme, Wrapped Text, Titles in Plain
    // ------------------------------------------------------------
    function Ids__Viewer__DrawCodeBlock(item, r) {
        const group = Ids__Viewer__El('g', { 'data-ids-type' : 'CodeBlock' });
        const theme = Ids__Viewer__CodeTheme(String(item.BoardItem__CodeBlock__Theme || 'Dark'));
        const plain = (item.BoardItem__CodeBlock__Language || 'Plain') === 'Plain';
        const wrap  = item.BoardItem__CodeBlock__Wrap !== false;
        group.appendChild(Ids__Viewer__El('rect', { x : r.x, y : r.y, width : r.w, height : r.h, rx : 1.5, fill : theme.fill }));
        group.appendChild(Ids__Viewer__El('rect', { x : r.x, y : r.y, width : r.w, height : Math.min(6, r.h * 0.16), fill : theme.bar }));
        const size = 3;
        let top = r.y + 1.5;
        if (item.BoardItem__CodeBlock__Title) {
            group.appendChild(Ids__Viewer__El('text', { x : r.x + 3, y : top + size, 'font-size' : size, 'font-weight' : 700, 'font-family' : Ids__Viewer__FONT, fill : theme.title }, item.BoardItem__CodeBlock__Title));
            top += size * 1.8;
        }
        const rows = [];
        String(item.BoardItem__CodeBlock__Text || '').split('\n').forEach((paragraph) => {
            const letters = paragraph.replace(/[^A-Za-z]/g, '');
            const heading = plain && letters.length >= 2 && letters === letters.toUpperCase();
            const pieces  = wrap ? Ids__Viewer__Wrap(paragraph, r.w - 6, size) : [paragraph];
            pieces.forEach((piece) => rows.push({ text : piece, heading : heading }));
        });
        const kept = rows.slice(0, Math.max(1, Math.floor((r.h - (top - r.y) - 2) / (size * 1.25))));
        const text = Ids__Viewer__El('text', { x : r.x + 3, y : top, 'font-size' : size, 'font-family' : Ids__Viewer__MONO, fill : theme.text });
        kept.forEach((row, index) => {
            const span = Ids__Viewer__El('tspan', { x : r.x + 3, dy : index === 0 ? size : size * 1.25 }, row.text || ' ');
            if (row.heading) { span.setAttribute('fill', theme.heading); span.setAttribute('font-weight', '650'); }
            text.appendChild(span);
        });
        group.appendChild(text);
        return group;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Table: Its Grid, Header Fill and Every Cell's Text
    // ------------------------------------------------------------
    function Ids__Viewer__DrawTable(item, r) {
        const group = Ids__Viewer__El('g', { 'data-ids-type' : 'Table' });
        const cells = Array.isArray(item.BoardItem__Table__Cells) ? item.BoardItem__Table__Cells : [];
        const rows = cells.length || 1, cols = Math.max(1, ...cells.map((row) => (Array.isArray(row) ? row.length : 0)));
        const widths = Array.isArray(item.BoardItem__Table__ColumnWidthsMm) && item.BoardItem__Table__ColumnWidthsMm.length === cols ? item.BoardItem__Table__ColumnWidthsMm.map(Number) : Array(cols).fill(r.w / cols);
        const heights = Array.isArray(item.BoardItem__Table__RowHeightsMm) && item.BoardItem__Table__RowHeightsMm.length === rows ? item.BoardItem__Table__RowHeightsMm.map(Number) : Array(rows).fill(r.h / rows);
        const headers = Ids__Viewer__Num(item.BoardItem__Table__HeaderRowCount, 1);
        const aligns = Array.isArray(item.BoardItem__Table__ColumnAligns) ? item.BoardItem__Table__ColumnAligns : [];
        const size = Ids__Viewer__TEXT_STEPS[item.BoardItem__Table__TextStepKey] || 3;
        group.appendChild(Ids__Viewer__El('rect', { x : r.x, y : r.y, width : r.w, height : r.h, fill : '#ffffff', stroke : '#9aa5b1', 'stroke-width' : 0.3 }));
        let y = r.y;
        for (let row = 0; row < rows; row += 1) {
            let x = r.x;
            if (row < headers) group.appendChild(Ids__Viewer__El('rect', { x : r.x, y : y, width : r.w, height : heights[row], fill : item.BoardItem__Table__HeaderFillColour || '#e8edf2' }));
            for (let col = 0; col < cols; col += 1) {
                const value = String(((cells[row] || [])[col]) ?? '');
                const align = String(aligns[col] || 'Left');
                const anchor = align === 'Center' || align === 'Centre' ? 'middle' : (align === 'Right' ? 'end' : 'start');
                const tx = anchor === 'middle' ? x + widths[col] / 2 : (anchor === 'end' ? x + widths[col] - 1.5 : x + 1.5);
                if (value) group.appendChild(Ids__Viewer__El('text', { x : tx, y : y + heights[row] / 2 + size * 0.35, 'font-size' : size, 'text-anchor' : anchor,
                    'font-weight' : row < headers ? 700 : 400, 'font-family' : Ids__Viewer__FONT, fill : Ids__Viewer__NAVY }, value));
                x += widths[col];
                if (col < cols - 1) group.appendChild(Ids__Viewer__El('line', { x1 : x, y1 : r.y, x2 : x, y2 : r.y + r.h, stroke : '#cbd5e1', 'stroke-width' : 0.25 }));
            }
            y += heights[row];
            if (row < rows - 1) group.appendChild(Ids__Viewer__El('line', { x1 : r.x, y1 : y, x2 : r.x + r.w, y2 : y, stroke : '#cbd5e1', 'stroke-width' : 0.25 }));
        }
        return group;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Ink or Highlighter: the Stroke in the Board's Own Look
    // ------------------------------------------------------------
    // The points are relative to the item's corner, so the group is moved
    // there and the look drawn in the item's own millimetres.
    // ------------------------------------------------------------
    function Ids__Viewer__DrawStroke(item, r, isHighlight) {
        const key  = isHighlight ? 'Highlight' : 'Ink';
        const flat = item[`BoardItem__${key}__PointsMm`];
        if (!Array.isArray(flat) || flat.length < 2) return null;
        const width = Ids__Viewer__Num(item[`BoardItem__${key}__WidthMm`], Ids__Viewer__WEIGHTS[item[`BoardItem__${key}__WeightKey`]] || (isHighlight ? 6 : 0.7));
        const group = Ids__Viewer__El('g', { transform : `translate(${Number(r.x.toFixed(2))} ${Number(r.y.toFixed(2))})`,
            opacity : isHighlight ? Ids__Viewer__Num(item.BoardItem__Highlight__Opacity, 0.55) : 1 });
        if (isHighlight) group.style.mixBlendMode = item.BoardItem__Highlight__BlendMode || 'multiply';   // <-- CSSOM, not a style attribute: the CSP allows no inline style
        Ids__InkLooks__Draw(group, Ids__InkLooks__Paths({
            Kind      : key,
            PointsMm  : flat,
            Pressures : isHighlight ? [] : item.BoardItem__Ink__Pressures,
            WidthMm   : width,
            Colour    : item[`BoardItem__${key}__Colour`] || (isHighlight ? '#ffee00' : Ids__Viewer__NAVY),
            PenType   : isHighlight ? '' : item.BoardItem__Ink__PenType
        }));
        return group;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Numbered Marker: a Disc With Its Label
    // ------------------------------------------------------------
    function Ids__Viewer__DrawMarker(item, r) {
        const group = Ids__Viewer__El('g', { 'data-ids-type' : 'Marker' });
        const radius = Math.min(r.w, r.h) / 2;
        group.appendChild(Ids__Viewer__El('circle', { cx : r.x + r.w / 2, cy : r.y + r.h / 2, r : radius, fill : item.BoardItem__Marker__FillColour || Ids__Viewer__ACCENT }));
        group.appendChild(Ids__Viewer__El('text', { x : r.x + r.w / 2, y : r.y + r.h / 2 + radius * 0.32, 'font-size' : radius * 0.85, 'font-weight' : 700, 'text-anchor' : 'middle',
            'font-family' : Ids__Viewer__FONT, fill : item.BoardItem__Marker__TextColour || '#ffffff' }, item.BoardItem__Marker__Label || ''));
        return group;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Connector End: Its Own Point, or Its Item's Anchor
    // ------------------------------------------------------------
    function Ids__Viewer__ConnectorEnd(item, end, byId) {
        const targetId = item[`BoardItem__Connector__${end}ItemId`];
        const target = targetId ? byId.get(targetId) : null;
        if (target) {
            const r = Ids__Viewer__WorldRect(target, byId);
            const anchor = String(item[`BoardItem__Connector__${end}Anchor`] || 'Centre');
            const at = { Top : [0.5, 0], Bottom : [0.5, 1], Left : [0, 0.5], Right : [1, 0.5] }[anchor] || [0.5, 0.5];
            return { x : r.x + r.w * at[0], y : r.y + r.h * at[1] };
        }
        const own = Ids__Viewer__WorldRect(item, byId);
        return { x : own.x + Ids__Viewer__Num(item[`BoardItem__Connector__${end}XMm`], end === 'Start' ? 0 : own.w),
                 y : own.y + Ids__Viewer__Num(item[`BoardItem__Connector__${end}YMm`], end === 'Start' ? 0 : own.h) };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Connector: a Line Between Its Ends, an Arrow, Its Label
    // ------------------------------------------------------------
    function Ids__Viewer__DrawConnector(item, byId) {
        const group = Ids__Viewer__El('g', { 'data-ids-type' : 'Connector' });
        const a = Ids__Viewer__ConnectorEnd(item, 'Start', byId), b = Ids__Viewer__ConnectorEnd(item, 'End', byId);
        const colour = item.BoardItem__Connector__Colour || Ids__Viewer__NAVY;
        const width = Ids__Viewer__WEIGHTS[item.BoardItem__Connector__WeightKey] || 0.7;
        group.appendChild(Ids__Viewer__El('line', { x1 : a.x, y1 : a.y, x2 : b.x, y2 : b.y, stroke : colour, 'stroke-width' : width, 'stroke-linecap' : 'round' }));
        const angle = Math.atan2(b.y - a.y, b.x - a.x), head = Math.max(2.4, width * 4);
        if (String(item.BoardItem__Connector__EndCap || 'Arrow') === 'Arrow') {
            group.appendChild(Ids__Viewer__El('polygon', { fill : colour, points : [[b.x, b.y], [b.x - head * Math.cos(angle - 0.4), b.y - head * Math.sin(angle - 0.4)],
                [b.x - head * Math.cos(angle + 0.4), b.y - head * Math.sin(angle + 0.4)]].map((p) => p.join(',')).join(' ') }));
        }
        if (item.BoardItem__Connector__Label) {
            group.appendChild(Ids__Viewer__El('text', { x : (a.x + b.x) / 2, y : (a.y + b.y) / 2 - 1.5, 'font-size' : 3, 'text-anchor' : 'middle', 'font-family' : Ids__Viewer__FONT,
                fill : colour, 'paint-order' : 'stroke', stroke : '#ffffff', 'stroke-width' : 1 }, item.BoardItem__Connector__Label));
        }
        return group;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Link Card: Its Picture, Title, Description and Site
    // ------------------------------------------------------------
    function Ids__Viewer__DrawLink(item, r, assetUrl) {
        const group = Ids__Viewer__El('g', { 'data-ids-type' : 'LinkPreview' });
        group.appendChild(Ids__Viewer__El('rect', { x : r.x, y : r.y, width : r.w, height : r.h, rx : 1.5, fill : '#ffffff', stroke : '#cbd5e1', 'stroke-width' : 0.3 }));
        let textX = r.x + 3;
        if (item.BoardItem__LinkPreview__ImageFileName) {
            const side = Math.min(r.h - 4, r.w * 0.35);
            const picture = Ids__Viewer__El('image', { x : r.x + 2, y : r.y + 2, width : side, height : r.h - 4, preserveAspectRatio : 'xMidYMid slice' });
            picture.setAttribute('href', assetUrl(Ids__Viewer__ORIGINALS, item.BoardItem__LinkPreview__ImageFileName));
            group.appendChild(picture);
            textX = r.x + side + 5;
        }
        const width = r.x + r.w - textX - 3;
        group.appendChild(Ids__Viewer__TextBlock(Ids__Viewer__Wrap(item.BoardItem__LinkPreview__Title || item.BoardItem__LinkPreview__Url || '', width, 3.4).slice(0, 2), textX, r.y + 3, 3.4, { 'font-weight' : 700 }));
        group.appendChild(Ids__Viewer__TextBlock(Ids__Viewer__Wrap(item.BoardItem__LinkPreview__Description || '', width, 2.6).slice(0, 3), textX, r.y + 13, 2.6, { fill : '#4a5560' }));
        group.appendChild(Ids__Viewer__El('text', { x : textX, y : r.y + r.h - 3, 'font-size' : 2.4, 'font-family' : Ids__Viewer__FONT, fill : '#0d6efd' }, item.BoardItem__LinkPreview__SiteName || ''));
        const link = Ids__Viewer__El('a', { target : '_blank', rel : 'noopener noreferrer' });
        if (/^https?:\/\//i.test(String(item.BoardItem__LinkPreview__Url || ''))) link.setAttribute('href', item.BoardItem__LinkPreview__Url);
        link.appendChild(group);
        return link;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A TrueVision Shape Record, Its Points From (ox, oy)
    // ------------------------------------------------------------
    function Ids__Viewer__DrawShapeRecord(record, ox, oy) {
        const points = Ids__Viewer__NestedPoints(record.Shape__Points, ox, oy);
        if (!points) return null;
        const closed = record.Shape__Closed === true;
        const stroked = record.Shape__Stroked !== false;
        const dash = record.Shape__LineStyle && Array.isArray(record.Shape__LineStyle.LineStyle__DashMm) ? record.Shape__LineStyle.LineStyle__DashMm.join(' ') : '';
        return Ids__Viewer__El(closed ? 'polygon' : 'polyline', { points : points,
            fill : closed && record.Shape__FillColour ? record.Shape__FillColour : 'none',
            'fill-opacity' : closed ? Ids__Viewer__Num(record.Shape__FillOpacity, 1) : '',
            stroke : stroked ? (record.Shape__StrokeColour || Ids__Viewer__NAVY) : 'none',
            'stroke-width' : Math.max(0.1, Ids__Viewer__Num(record.Shape__StrokePt, 0.7) * Ids__Viewer__PT_TO_MM),
            'stroke-opacity' : Ids__Viewer__Num(record.Shape__StrokeOpacity, 1), 'stroke-dasharray' : dash,
            'stroke-linecap' : 'round', 'stroke-linejoin' : 'round' });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A TrueVision Text Record, Every Line, at (ox, oy)
    // ------------------------------------------------------------
    function Ids__Viewer__DrawAnnotationRecord(record, ox, oy) {
        const size = Ids__Viewer__Num(record.Annotation__SizeMm, 3);
        const align = String(record.Annotation__Align || 'Left').toLowerCase();
        const anchor = align === 'center' || align === 'centre' ? 'middle' : (align === 'right' ? 'end' : 'start');
        const x = ox + Ids__Viewer__Num(record.Annotation__PosXMm, 0), y = oy + Ids__Viewer__Num(record.Annotation__PosYMm, 0);
        const text = Ids__Viewer__El('text', { x : x, y : y, 'font-size' : size, 'text-anchor' : anchor, 'font-weight' : record.Annotation__FontWeight || 400,
            'font-family' : record.Annotation__FontFamily || Ids__Viewer__FONT, fill : record.Annotation__Colour || Ids__Viewer__NAVY,
            transform : record.Annotation__RotationDeg ? `rotate(${record.Annotation__RotationDeg} ${x} ${y})` : '' });
        String(record.Annotation__Text || '').split('\n').forEach((line, index) => {
            text.appendChild(Ids__Viewer__El('tspan', { x : x, dy : index === 0 ? size * 0.8 : size * Ids__Viewer__Num(record.Annotation__LineSpacing, 1.2) }, line || ' '));
        });
        return text;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A TrueVision Leader: Its Line, Tip Dot and Text Box
    // ------------------------------------------------------------
    function Ids__Viewer__DrawLeaderRecord(record, ox, oy) {
        const group = Ids__Viewer__El('g', { 'data-ids-type' : 'TvLeader' });
        const tip = { x : ox + Ids__Viewer__Num(record.Leader__TipXMm, 0), y : oy + Ids__Viewer__Num(record.Leader__TipYMm, 0) };
        const anchor = { x : ox + Ids__Viewer__Num(record.Leader__AnchorXMm, 0), y : oy + Ids__Viewer__Num(record.Leader__AnchorYMm, 0) };
        const colour = record.Leader__LineColour || Ids__Viewer__ACCENT;
        if (record.Leader__HideLine !== true) {
            group.appendChild(Ids__Viewer__El('line', { x1 : tip.x, y1 : tip.y, x2 : anchor.x, y2 : anchor.y, stroke : colour, 'stroke-width' : Ids__Viewer__Num(record.Leader__LinePt, 1) * Ids__Viewer__PT_TO_MM }));
            group.appendChild(Ids__Viewer__El('circle', { cx : tip.x, cy : tip.y, r : Ids__Viewer__Num(record.Leader__EndpointSizeMm, 1.2) / 2, fill : record.Leader__EndpointFilled === false ? 'none' : colour, stroke : colour, 'stroke-width' : 0.2 }));
        }
        const size = Ids__Viewer__Num(record.Leader__TextSizeMm, 3);
        const lines = String(record.Leader__Text || '').split('\n');
        group.appendChild(Ids__Viewer__TextBlock(lines, anchor.x + 1, anchor.y - size * 0.6, size, { fill : record.Leader__TextColour || Ids__Viewer__NAVY, 'font-weight' : record.Leader__FontWeight || 400 }));
        return group;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A TrueVision Item on the Open Board (Shape, Text, Leader, Dimension)
    // ------------------------------------------------------------
    function Ids__Viewer__DrawTvItem(item, r) {
        const record = item.BoardItem__TvRecord__Record || {};
        const type = item.BoardItem__Identity__Type;
        if (type === 'TvShape') return Ids__Viewer__DrawShapeRecord(record, r.x, r.y);
        if (type === 'TvAnnotation') return Ids__Viewer__DrawAnnotationRecord(record, r.x, r.y);
        if (type === 'TvLeader') return Ids__Viewer__DrawLeaderRecord(record, r.x, r.y);
        const points = Ids__Viewer__NestedPoints(record.Dimension__Points || [[0, r.h], [r.w, r.h]], r.x, r.y);
        const group = Ids__Viewer__El('g', { 'data-ids-type' : 'TvDimension' });
        group.appendChild(Ids__Viewer__El('polyline', { points : points, fill : 'none', stroke : Ids__Viewer__NAVY, 'stroke-width' : 0.25 }));
        if (record.Dimension__Text || record.Dimension__ValueText) {
            group.appendChild(Ids__Viewer__El('text', { x : r.x + r.w / 2, y : r.y + r.h / 2, 'font-size' : 2.5, 'text-anchor' : 'middle', 'font-family' : Ids__Viewer__FONT, fill : Ids__Viewer__NAVY },
                record.Dimension__Text || record.Dimension__ValueText));
        }
        return group;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Scale Drawing Canvas: Its Paper, Frame, Title and Its Sheet's Drawings
    // ------------------------------------------------------------
    function Ids__Viewer__DrawCanvas(item, r) {
        const group = Ids__Viewer__El('g', { 'data-ids-type' : 'ScaleCanvas' });
        group.appendChild(Ids__Viewer__El('rect', { x : r.x, y : r.y, width : r.w, height : r.h, fill : item.BoardItem__ScaleCanvas__PaperFillColour || '#ffffff',
            stroke : item.BoardItem__ScaleCanvas__FrameColour || Ids__Viewer__NAVY, 'stroke-width' : 0.35 }));
        const clip = Ids__Viewer__El('svg', { x : r.x, y : r.y, width : r.w, height : r.h, overflow : 'hidden', viewBox : `0 0 ${r.w} ${r.h}` });
        const sheet = item.BoardItem__ScaleCanvas__TvSheet || {};
        (Array.isArray(sheet.Sheet__Shapes) ? sheet.Sheet__Shapes : []).forEach((shape) => { const node = Ids__Viewer__DrawShapeRecord(shape, 0, 0); if (node) clip.appendChild(node); });
        (Array.isArray(sheet.Sheet__Annotations) ? sheet.Sheet__Annotations : []).forEach((note) => clip.appendChild(Ids__Viewer__DrawAnnotationRecord(note, 0, 0)));
        (Array.isArray(sheet.Sheet__Leaders) ? sheet.Sheet__Leaders : []).forEach((leader) => clip.appendChild(Ids__Viewer__DrawLeaderRecord(leader, 0, 0)));
        group.appendChild(clip);
        if (item.BoardItem__ScaleCanvas__Title) {
            const scale = Ids__Viewer__Num(item.BoardItem__ScaleCanvas__ScaleDenominator, 0);
            group.appendChild(Ids__Viewer__El('text', { x : r.x, y : r.y - 2, 'font-size' : 3, 'font-weight' : 600, 'font-family' : Ids__Viewer__FONT, fill : Ids__Viewer__NAVY },
                `${item.BoardItem__ScaleCanvas__Title}${scale ? `  1:${scale}` : ''}`));
        }
        return group;
    }
    // ------------------------------------------------------------

    // HELPER FUNCTION | A Paper Page: a White Sheet and a Slight Drop Shadow
    // ------------------------------------------------------------
    function Ids__Viewer__DrawPaper(item, r) {
        const group = Ids__Viewer__El('g', { 'data-ids-type' : 'PaperPage' });
        group.appendChild(Ids__Viewer__El('rect', { x : r.x + 1.8, y : r.y + 2.4, width : r.w, height : r.h, fill : 'rgba(23, 43, 58, 0.10)' }));
        group.appendChild(Ids__Viewer__El('rect', { x : r.x + 0.6, y : r.y + 1.0, width : r.w, height : r.h, fill : 'rgba(23, 43, 58, 0.16)' }));
        group.appendChild(Ids__Viewer__El('rect', { x : r.x, y : r.y, width : r.w, height : r.h, fill : '#ffffff', stroke : 'rgba(23, 43, 58, 0.22)', 'stroke-width' : 0.3 }));
        return group;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Building the Whole Page
// -----------------------------------------------------------------------------

    // FUNCTION | Draw Every Item Into a Group; Return It With the Page's Bounds and Its Frames
    // ------------------------------------------------------------
    // Frames are the top-level regions (regions in no other region), the
    // presentation's "slides", ordered top to bottom then left to right.
    function Ids__ClientViewer__Build(items, assetUrl) {
        const byId = new Map(items.map((item) => [item.BoardItem__Identity__Id, item]));
        const entries = items.filter((item) => item.BoardItem__Identity__Type !== 'Symbol')
            .map((item) => ({ item : item, type : item.BoardItem__Identity__Type, rect : Ids__Viewer__WorldRect(item, byId) }));
        const depth = (item) => { let count = 0, walker = item.BoardItem__Identity__ParentRegionId; while (walker && count < 64) { count += 1; walker = (byId.get(walker) || {}).BoardItem__Identity__ParentRegionId; } return count; };
        entries.sort((a, b) => {
            if (a.type === 'Region' && b.type === 'Region') return depth(a.item) - depth(b.item) || Ids__Viewer__Num(a.item.BoardItem__Placement__ZOrder, 0) - Ids__Viewer__Num(b.item.BoardItem__Placement__ZOrder, 0);
            const bandA = Ids__Viewer__BAND[a.type] ?? 6, bandB = Ids__Viewer__BAND[b.type] ?? 6;
            return bandA - bandB || Ids__Viewer__Num(a.item.BoardItem__Placement__ZOrder, 0) - Ids__Viewer__Num(b.item.BoardItem__Placement__ZOrder, 0);
        });
        const root = Ids__Viewer__El('g', { 'data-ids-role' : 'page' });
        const tops = Ids__Viewer__El('g', { 'data-ids-role' : 'region-tops' });
        let bounds = null;
        entries.forEach(({ item, type, rect }) => {
            let node = null;
            try {
                if (type === 'Region') { node = Ids__Viewer__DrawRegion(item, rect); tops.appendChild(Ids__Viewer__DrawRegionTop(item, rect)); }
                else if (type === 'PaperPage') node = Ids__Viewer__DrawPaper(item, rect);
                else if (type === 'Image') node = Ids__Viewer__DrawImage(item, rect, assetUrl);
                else if (type === 'Sticky') node = Ids__Viewer__DrawSticky(item, rect);
                else if (type === 'CodeBlock') node = Ids__Viewer__DrawCodeBlock(item, rect);
                else if (type === 'Table') node = Ids__Viewer__DrawTable(item, rect);
                else if (type === 'Ink' || type === 'Highlight') node = Ids__Viewer__DrawStroke(item, rect, type === 'Highlight');
                else if (type === 'Marker') node = Ids__Viewer__DrawMarker(item, rect);
                else if (type === 'Connector') node = Ids__Viewer__DrawConnector(item, byId);
                else if (type === 'LinkPreview') node = Ids__Viewer__DrawLink(item, rect, assetUrl);
                else if (type === 'ScaleCanvas') node = Ids__Viewer__DrawCanvas(item, rect);
                else if (type.startsWith('Tv')) node = Ids__Viewer__DrawTvItem(item, rect);
            } catch (error) {
                console.warn('[IdeaSpace Viewer] An item could not be drawn:', item.BoardItem__Identity__Id, error);
            }
            if (!node) return;
            root.appendChild(node);
            const extra = type === 'Image' && item.BoardItem__Image__Caption ? 8 : 0;
            bounds = bounds ? { x0 : Math.min(bounds.x0, rect.x), y0 : Math.min(bounds.y0, rect.y), x1 : Math.max(bounds.x1, rect.x + rect.w), y1 : Math.max(bounds.y1, rect.y + rect.h + extra) }
                            : { x0 : rect.x, y0 : rect.y, x1 : rect.x + rect.w, y1 : rect.y + rect.h + extra };
        });
        root.appendChild(tops);
        const frameEntries = entries.filter((entry) => (entry.type === 'Region' || entry.type === 'PaperPage') && !entry.item.BoardItem__Identity__ParentRegionId)
            .sort((a, b) => (Math.abs(a.rect.y - b.rect.y) > 40 ? a.rect.y - b.rect.y : a.rect.x - b.rect.x));
        let pageNum = 0;
        const frames = frameEntries.map((entry) => {
            if (entry.type === 'PaperPage') {
                pageNum += 1;
                const standard = entry.item.BoardItem__PaperPage__Standard || 'Custom';
                return { Id : entry.item.BoardItem__Identity__Id, Name : `Page ${pageNum} (${standard})`, Rect : entry.rect };
            }
            return { Id : entry.item.BoardItem__Identity__Id, Name : String(entry.item.BoardItem__Region__Heading || entry.item.BoardItem__Region__Name || 'Untitled'), Rect : entry.rect };
        });
        const regions = new Map(entries.filter((entry) => entry.type === 'Region')
            .map((entry) => [entry.item.BoardItem__Identity__Id, { Name : String(entry.item.BoardItem__Region__Heading || entry.item.BoardItem__Region__Name || 'Untitled'), Rect : entry.rect,
                                                       Parent : String(entry.item.BoardItem__Identity__ParentRegionId || '') }]));
        return { Group : root, Bounds : bounds ? { x : bounds.x0, y : bounds.y0, w : bounds.x1 - bounds.x0, h : bounds.y1 - bounds.y0 } : null, Frames : frames, Regions : regions };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | The Client Viewer's Drawer
    // ------------------------------------------------------------
    export {
        Ids__ClientViewer__Build
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
