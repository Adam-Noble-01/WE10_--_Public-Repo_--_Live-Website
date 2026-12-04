// =============================================================================
// TRUEVISION3D - SCENE INSPECTOR - EXPORT
// =============================================================================
//
// FILE       : Na__SceneInspector__Report__.js
// NAMESPACE  : Na__SiReport
// MODULE     : System - Scene Inspector
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The inspector's Export menu: the tree as CSV (what is shown, or
//              every object), the snapshot as JSON, and the tree as text in the
//              old inspector's report format (copied or downloaded)
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - THE TEXT REPORT keeps the old inspector's layout, so a log pasted before
//   and after this release reads the same: "1. CONCISE REPORT" (type and name,
//   indented) then "2. FULL REPORT WITH STATES & STATISTICS" (with triangles
//   and Visible = True/False), siblings named <base>_ID<n> rolled up as
//   "<base> [x N]". Triangles are now the subtree's total, the GPU's count.
// - Files are saved through the document the panel lives in, so a download
//   from the popped-out window works the same as from the page.
// - File names: TrueVision_SceneLog_<yyyy-mm-dd_hh-mm-ss>.txt (as before),
//   TrueVision_SceneTree_<...>.csv, TrueVision_SceneSnapshot_<...>.json.
//
// INTEGRATION:
// - Called by Na__SceneInspector__Shell__.js. Authoring only.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1 (TrueVision3D v2.190.14)
// - Initial build: the old Copy Tree and Download .txt carried over, CSV and
//   JSON added.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Report's Fixed Words
    // ------------------------------------------------------------
    const Na__SiReport__DIVIDER     = '=======================================';
    const Na__SiReport__INSTANCE_RE = /_ID\d+$/;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Text Report
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Whole Number with Thousands Commas
    // ------------------------------------------------------------
    function Na__SiReport__Number(value) {
        return Math.round(value || 0).toLocaleString('en-GB');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Node's Children with Instances Rolled Up (as the old inspector did)
    // ------------------------------------------------------------
    function Na__SiReport__Children(index, node, minCount) {
        const out     = [];
        const buckets = new Map();
        node.childIds.forEach((id) => {
            const child = index.nodes.get(id);
            if (!child) return;
            const instanceLike = Na__SiReport__INSTANCE_RE.test(child.name || '') || (!child.name && child.family !== 'group' && child.childIds.length === 0);
            if (!instanceLike) { out.push({ kind : 'single', node : child }); return; }
            const base = (child.name || '').replace(Na__SiReport__INSTANCE_RE, '').replace(/_+$/, '');
            const key  = base + '\u0000' + child.type;
            if (!buckets.has(key)) { const item = { kind : 'many', base, type : child.type, nodes : [] }; buckets.set(key, item); out.push(item); }
            buckets.get(key).nodes.push(child);
        });
        const result = [];
        out.forEach((item) => {
            if (item.kind === 'many' && item.nodes.length < minCount) item.nodes.forEach((n) => result.push({ kind : 'single', node : n }));
            else result.push(item);
        });
        return result;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Walk the Index Into Lines
    // ------------------------------------------------------------
    function Na__SiReport__Walk(index, node, depth, concise, full, minCount, isVisible) {
        const tris = node.sub ? node.sub.triangles : 0;
        concise.push('    '.repeat(Math.max(0, depth - 1)) + node.type + ' ' + node.name);
        full.push('  '.repeat(depth) + node.type + ' ' + node.name
            + (tris > 0 ? '  |  ' + Na__SiReport__Number(tris) + ' triangles' : '')
            + '  |  Visible = ' + (isVisible(node.id) ? 'True' : 'False'));

        Na__SiReport__Children(index, node, minCount).forEach((item) => {
            if (item.kind === 'single') { Na__SiReport__Walk(index, item.node, depth + 1, concise, full, minCount, isVisible); return; }
            const name  = (item.base || '[unnamed]') + ' [x' + item.nodes.length + ']';
            const total = item.nodes.reduce((sum, n) => sum + (n.sub ? n.sub.triangles : 0), 0);
            const shown = isVisible(item.nodes[0].id);
            concise.push('    '.repeat(Math.max(0, depth)) + item.type + ' ' + name);
            full.push('  '.repeat(depth + 1) + item.type + ' ' + name
                + (total > 0 ? '  |  ' + Na__SiReport__Number(total) + ' triangles' : '')
                + '  |  Visible = ' + (shown ? 'True' : 'False'));
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | The Whole Tree as the Old Report's Text
    // ------------------------------------------------------------
    // isVisible(id) gives an object's own visible flag now.
    // ------------------------------------------------------------
    function Na__SiReport__TreeText(index, isVisible, minCount) {
        if (!index || !index.nodes.get(index.rootId)) return '';
        const concise = [];
        const full    = [];
        Na__SiReport__Walk(index, index.nodes.get(index.rootId), 0, concise, full, minCount || 2, isVisible || (() => true));
        return [
            '1. CONCISE REPORT', Na__SiReport__DIVIDER, concise.join('\n'), Na__SiReport__DIVIDER, '',
            '2. FULL REPORT WITH STATES & STATISTICS', Na__SiReport__DIVIDER, full.join('\n'), Na__SiReport__DIVIDER, 'END'
        ].join('\n');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | CSV
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | One CSV Cell
    // ------------------------------------------------------------
    function Na__SiReport__Cell(value) {
        const text = value === null || value === undefined ? '' : String(value);
        return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Tree's Rows as CSV (what the tree shows, in its order)
    // ------------------------------------------------------------
    // records: [{ depth, kind, name, type, id, figures }]
    // ------------------------------------------------------------
    function Na__SiReport__TreeCsv(records) {
        const head = ['Depth', 'Row', 'Name', 'Type', 'Triangles', 'Vertices', 'DrawCalls', 'Meshes', 'LineSegments', 'MaterialSlots', 'MemoryBytes', 'Objects', 'Id'];
        const lines = [head.join(',')];
        (records || []).forEach((r) => {
            const f = r.figures || {};
            lines.push([r.depth, r.kind, r.name, r.type, f.triangles || 0, f.vertices || 0, f.drawCalls || 0, f.meshes || 0,
                f.lineSegments || 0, f.materials || 0, Math.round(f.memoryBytes || 0), f.nodes || 0, r.id].map(Na__SiReport__Cell).join(','));
        });
        return lines.join('\r\n');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Saving and Copying (through the panel's own document)
// -----------------------------------------------------------------------------

    // FUNCTION | A Time Stamp for File Names
    // ------------------------------------------------------------
    function Na__SiReport__Stamp() {
        return new Date().toISOString().slice(0, 19).replace('T', '_').replace(/:/g, '-');
    }
    // ------------------------------------------------------------


    // FUNCTION | Save Text as a File
    // ------------------------------------------------------------
    function Na__SiReport__Download(doc, win, fileName, text, mime) {
        const view = win || window;
        const blob = new view.Blob([text], { type : mime || 'text/plain' });
        const url  = view.URL.createObjectURL(blob);
        const a    = (doc || document).createElement('a');
        a.href     = url;
        a.download = fileName;
        (doc || document).body.appendChild(a);
        a.click();
        a.remove();
        view.setTimeout(() => view.URL.revokeObjectURL(url), 1000);
    }
    // ------------------------------------------------------------


    // FUNCTION | Copy Text to the Clipboard (a promise of true or false)
    // ------------------------------------------------------------
    function Na__SiReport__Copy(doc, win, text) {
        const view = win || window;
        if (view.navigator && view.navigator.clipboard && view.navigator.clipboard.writeText) {
            return view.navigator.clipboard.writeText(text).then(() => true, () => Na__SiReport__CopyOldWay(doc, text));
        }
        return Promise.resolve(Na__SiReport__CopyOldWay(doc, text));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Old Way to Copy, When the Clipboard API Refuses
    // ------------------------------------------------------------
    function Na__SiReport__CopyOldWay(doc, text) {
        const d = doc || document;
        const area = d.createElement('textarea');
        area.value = text;
        area.style.position = 'fixed';
        area.style.opacity  = '0';
        d.body.appendChild(area);
        area.select();
        let ok = false;
        try { ok = d.execCommand('copy'); } catch (error) { ok = false; }
        area.remove();
        return ok;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Export API
    // ------------------------------------------------------------
    export {
        Na__SiReport__TreeText,
        Na__SiReport__TreeCsv,
        Na__SiReport__Stamp,
        Na__SiReport__Download,
        Na__SiReport__Copy
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
