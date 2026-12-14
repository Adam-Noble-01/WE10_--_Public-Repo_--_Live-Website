// =============================================================================
// TRUEVISION3D - LIVE COLLABORATION - THE DOOR
// =============================================================================
//
// FILE       : Na__LiveCollab__.js
// NAMESPACE  : Na__LiveCollab
// MODULE     : System - Live Collaboration
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Let agents work in a project alongside Adam: their saves appear in his open
//              window as they land, a chip at the top says an agent is working, and his
//              window's saves never put back what an agent saved
// CREATED    : 14-Dec-2026
//
// DESCRIPTION:
// - ADAM, 14-Dec-2026: "Look at how IdeaSpace works. That's a great example of an app like
//   this that has great two-way working for agents ... update this so it comes up with a chip
//   on the top, the same one that tells me when an agent's working in the space, etc. Let
//   agents work in there with less friction, without me having to constantly keep completely
//   resetting the app." And: "the live version should always win."
// - THREE PARTS, AS IN IDEASPACE:
//     1. a stream of the project's events from the local server (the feed), naming who
//        changed what (an agent names itself: agent:<session name>);
//     2. the change taken into the open window (the apply unit): the drawings and the
//        drawing notes live, anything else named with Reload;
//     3. the chip at the top: the agents at work, the live dot, and the notices.
// - SAVES NEVER REVERT. The R2 client's checked save (CfApi 1.7.0) writes only over the copy
//   it read and keeps a key changed on R2 since this window saw it. This door registers the
//   drawings merge with it (sheet by sheet, live wins on a clash, this window's copy set
//   aside), turns a set-aside into a notice with Put mine back, and tells the other open
//   windows of a save that reached R2 alone.
// - AUTHORS ONLY, AND THE STREAM ON LOCALHOST ONLY. A reader never saves, so has nothing to
//   merge. The stream needs the ProjectVision local server with truevision-live-events in
//   /api/health; without it the window works as it always did, and saves are still checked.
//
// INTEGRATION:
// - Initialised from index.html after the loading sequence is armed.
// - @delegate: ./Na__LiveCollab__Feed__.js
// - @delegate: ./Na__LiveCollab__Apply__.js
// - @delegate: ./Na__LiveCollab__Merge__.js
// - @delegate: ./Na__LiveCollab__Chip__.js
// - Server side: <repo>/na-apps/ProjectVision__TrueVisionLiveEvents__Api__.py (port 8090).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 14-Dec-2026 - Version 1.0.0 (TrueVision3D v2.190.23)
// - Initial implementation.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Gate, R2, the Drawings and the Local Server
    // ------------------------------------------------------------
    import { Na__DevGate__IsAuthoringEnabled } from '../03__AppUtils/Na__AppUtils__DevGate__.js';
    import { Na__LiveId__GetClientId, Na__LiveId__GetActor } from '../03__AppUtils/Na__AppUtils__LiveIdentity__.js';
    import { Na__LocalMirror__LiveEvents, Na__LocalMirror__Announce } from '../03__AppUtils/Na__AppUtils__LocalProjectMirror__.js';
    import {
        Na__CfApi__SAVED_EVENT,
        Na__CfApi__SET_ASIDE_EVENT,
        Na__CfApi__RegisterKeyMerge
    } from '../80__CloudflareIntegration/Na__CloudflareIntegration__ApiClient__.js';
    import {
        Na__DrawData__BLOCK_KEY,
        Na__DrawData__CHANGED_EVENT,
        Na__DrawData__IsLoaded,
        Na__DrawData__GetProjectCode
    } from '../40__System__DrawingViewCore/Na__DrawView__ProjectData__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | This System's Units
    // ------------------------------------------------------------
    import { Na__LiveFeed__Start, Na__LiveFeed__Stop, Na__LiveFeed__GetStatus } from './Na__LiveCollab__Feed__.js';
    import { Na__LiveMerge__MergeBlock } from './Na__LiveCollab__Merge__.js';
    import { Na__LiveChip__Mount, Na__LiveChip__SetStatus, Na__LiveChip__Read } from './Na__LiveCollab__Chip__.js';
    import {
        Na__LiveApply__Initialize,
        Na__LiveApply__OnEvent,
        Na__LiveApply__OnSetAside,
        Na__LiveApply__OwnSave,
        Na__LiveApply__MergeOptions,
        Na__LiveApply__GetState
    } from './Na__LiveCollab__Apply__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    const Na__LiveCollab__State = {
        Ready   : false,
        Project : null,                                                         // <-- The project the feed listens to
        Live    : null                                                          // <-- The local server's answer: { live, url, error }
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Drawings Merge for a Save: Sheet by Sheet, the Live Copy Wins a Clash
    // ------------------------------------------------------------
    function Na__LiveCollab__MergeForSave(args) {
        const result = Na__LiveMerge__MergeBlock(args.base, args.mine, args.theirs, Na__LiveApply__MergeOptions('theirs'));
        return {
            value    : result.value,
            setAside : result.clashes.map((clash) => ({
                key   : Na__DrawData__BLOCK_KEY,
                kind  : clash.kind,
                list  : clash.list,
                id    : clash.id,
                label : clash.label,
                mine  : clash.mine
            }))
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Save Landed: Tell the Other Windows When Only R2 Has It
    // ------------------------------------------------------------
    function Na__LiveCollab__OnSaved(event) {
        const detail = (event && event.detail) || {};
        Na__LiveApply__OwnSave(detail.etag || null);
        if (detail.nothing || detail.announce === false) return;                // <-- The local copy's write says it, or there was nothing to say
        const keys = (detail.keys || []).concat(detail.deleted || []);
        if (!keys.length || !Na__LiveCollab__State.Live || !Na__LiveCollab__State.Live.live) return;
        void Na__LocalMirror__Announce({ keys : keys, etag : detail.etag || undefined });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Start the Feed for the Project Now Loaded
    // ------------------------------------------------------------
    async function Na__LiveCollab__Start() {
        const code = Na__DrawData__GetProjectCode();
        if (!code || Na__LiveCollab__State.Project === code) return;
        Na__LiveCollab__State.Project = code;
        const live = await Na__LocalMirror__LiveEvents();
        Na__LiveCollab__State.Live = live;
        if (!live.live) {
            console.log('[TrueVision3D] Live collaboration: no live feed here (' + (live.error || 'not offered') + '). Saves are still checked against R2.');
            return;
        }
        Na__LiveChip__Mount();
        Na__LiveFeed__Start({
            url      : live.url,
            clientId : Na__LiveId__GetClientId(),
            onEvent  : Na__LiveApply__OnEvent,
            onStatus : Na__LiveChip__SetStatus
        });
        console.log('[TrueVision3D] Live collaboration: listening to ' + code + ' as ' + Na__LiveId__GetActor() + ' (window ' + Na__LiveId__GetClientId() + ').');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Start Live Collaboration (authors only; once)
    // ------------------------------------------------------------
    // options: { showToast }. Answers false for a reader.
    // ------------------------------------------------------------
    function Na__LiveCollab__Initialize(options) {
        if (Na__LiveCollab__State.Ready) return true;
        if (!Na__DevGate__IsAuthoringEnabled()) return false;                   // <-- A reader never saves: nothing to merge, nothing to show
        Na__LiveCollab__State.Ready = true;
        const opts = options || {};
        Na__CfApi__RegisterKeyMerge(Na__DrawData__BLOCK_KEY, Na__LiveCollab__MergeForSave);
        Na__LiveApply__Initialize({ showToast : opts.showToast });
        window.addEventListener(Na__CfApi__SAVED_EVENT, Na__LiveCollab__OnSaved);
        window.addEventListener(Na__CfApi__SET_ASIDE_EVENT, (event) => {
            const detail = (event && event.detail) || {};
            Na__LiveChip__Mount();
            Na__LiveApply__OnSetAside(detail.entries || [], detail.liveActor || null);
        });
        window.addEventListener(Na__DrawData__CHANGED_EVENT, (event) => {      // <-- A project load (never a live adopt) starts the feed for that project
            const detail = (event && event.detail) || {};
            if (detail.reason === 'loaded' && detail.remote !== true) void Na__LiveCollab__Start();
        });
        if (Na__DrawData__IsLoaded()) void Na__LiveCollab__Start();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Stop the Feed (the chip stays, with nothing live)
    // ------------------------------------------------------------
    function Na__LiveCollab__Stop() {
        Na__LiveFeed__Stop();
        Na__LiveCollab__State.Project = null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Everything This System Knows Now (for checks and the MCP)
    // ------------------------------------------------------------
    function Na__LiveCollab__GetState() {
        return {
            ready    : Na__LiveCollab__State.Ready,
            project  : Na__LiveCollab__State.Project,
            actor    : Na__LiveId__GetActor(),
            clientId : Na__LiveId__GetClientId(),
            server   : Na__LiveCollab__State.Live,
            feed     : Na__LiveFeed__GetStatus(),
            chip     : Na__LiveChip__Read(),
            apply    : Na__LiveApply__GetState()
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Live Collaboration
    // ------------------------------------------------------------
    export {
        Na__LiveCollab__Initialize,
        Na__LiveCollab__Stop,
        Na__LiveCollab__GetState
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
