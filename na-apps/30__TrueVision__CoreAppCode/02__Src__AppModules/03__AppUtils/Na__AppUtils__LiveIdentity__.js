// =============================================================================
// TRUEVISION3D - APP UTILS - LIVE IDENTITY
// =============================================================================
//
// FILE       : Na__AppUtils__LiveIdentity__.js
// NAMESPACE  : Na__LiveId
// MODULE     : App Utils - Live Identity
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Say who is writing (Adam, or an agent by name) and from which window, on every save
// CREATED    : 14-Dec-2026
//
// DESCRIPTION:
// - WHO. A page is Adam's unless its address says otherwise: an agent's page
//   carries ?tvActor=agent:<name> (the MCP's pages do, IdeaSpace's ivActor
//   convention). The name is 1 to 60 letters, digits, dots, dashes or
//   underscores; anything else reads as Adam.
// - WHICH WINDOW. Every page load mints its own client id, so a tab can tell
//   its own saves from everyone else's when the live events come back.
// - Both travel with every write: as R2 metadata on the Worker's copy
//   (actor, client) and as the X-TrueVision-Actor and X-TrueVision-Client
//   headers on the local server's routes, which announce them to every
//   other open tab.
//
// INTEGRATION:
// - Read by the R2 client (80) and the local mirror (03) for their writes,
//   and by the live collaboration system (73) to ignore its own echo.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 14-Dec-2026 - Version 0.0.1 (v2.190.23)
// - Initial implementation: actor from ?tvActor=, a client id per page load,
//   the two header names and the headers to send.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Header Names (the local server's live events read these)
    // ------------------------------------------------------------
    const Na__LiveId__ACTOR_HEADER  = 'X-TrueVision-Actor';
    const Na__LiveId__CLIENT_HEADER = 'X-TrueVision-Client';
    const Na__LiveId__HUMAN         = 'human';
    const Na__LiveId__PARAM         = 'tvActor';                               // <-- ?tvActor=agent:<name> on an agent's page
    const Na__LiveId__ACTOR_RULE    = /^agent:[A-Za-z0-9_.-]{1,60}$/;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    let Na__LiveId__Actor    = null;                                           // <-- Read once from the address
    let Na__LiveId__ClientId = null;                                           // <-- Minted once per page load

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Identity
// -----------------------------------------------------------------------------

    // FUNCTION | Who Is Writing: 'human', or 'agent:<name>'
    // ------------------------------------------------------------
    function Na__LiveId__GetActor() {
        if (Na__LiveId__Actor) return Na__LiveId__Actor;
        let actor = Na__LiveId__HUMAN;
        try {
            const raw = new URLSearchParams(window.location.search).get(Na__LiveId__PARAM);
            if (raw && Na__LiveId__ACTOR_RULE.test(raw.trim())) actor = raw.trim();
        } catch (error) {
            actor = Na__LiveId__HUMAN;                                         // <-- No address to read: Adam's page
        }
        Na__LiveId__Actor = actor;
        return actor;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is This an Agent's Page
    // ------------------------------------------------------------
    function Na__LiveId__IsAgent() { return Na__LiveId__GetActor() !== Na__LiveId__HUMAN; }
    // ------------------------------------------------------------


    // FUNCTION | An Agent's Name Alone ('' for Adam's page, or 'human' given)
    // ------------------------------------------------------------
    function Na__LiveId__NameOf(actor) {
        const text = String(actor || '');
        return text.indexOf('agent:') === 0 ? text.slice(6) : '';
    }
    // ------------------------------------------------------------


    // FUNCTION | This Window's Own Id
    // ------------------------------------------------------------
    function Na__LiveId__GetClientId() {
        if (Na__LiveId__ClientId) return Na__LiveId__ClientId;
        let random = '';
        try { random = (window.crypto && window.crypto.randomUUID) ? window.crypto.randomUUID().replace(/-/g, '').slice(0, 12) : ''; }
        catch (error) { random = ''; }
        if (!random) random = Math.random().toString(36).slice(2, 14);
        Na__LiveId__ClientId = 'tv-' + random;
        return Na__LiveId__ClientId;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Headers Every Write to the Local Server Carries
    // ------------------------------------------------------------
    function Na__LiveId__Headers() {
        return {
            [Na__LiveId__ACTOR_HEADER]  : Na__LiveId__GetActor(),
            [Na__LiveId__CLIENT_HEADER] : Na__LiveId__GetClientId()
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__LiveId__ACTOR_HEADER,
        Na__LiveId__CLIENT_HEADER,
        Na__LiveId__GetActor,
        Na__LiveId__IsAgent,
        Na__LiveId__NameOf,
        Na__LiveId__GetClientId,
        Na__LiveId__Headers
    };

// endregion -------------------------------------------------------------------
