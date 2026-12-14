// =============================================================================
// TRUEVISION3D - LIVE COLLABORATION - THE PROJECT EVENT FEED
// =============================================================================
//
// FILE       : Na__LiveCollab__Feed__.js
// NAMESPACE  : Na__LiveFeed
// MODULE     : System - Live Collaboration - Feed
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Listen to the local server's event stream for the open project and hand each
//              event on: who changed which keys or which file, and which agents are at work
// CREATED    : 14-Dec-2026
//
// DESCRIPTION:
// - ONE STREAM PER PROJECT. GET /api/projects/<code>/events on the ProjectVision local
//   server (ProjectVision__TrueVisionLiveEvents__Api__.py), the way IdeaSpace listens to a
//   board: Hello first (the server's boot and its latest sequence number), then every
//   ProjectChanged, FileChanged and Presence as it happens, with ': hb' every 15 seconds.
// - A DROPPED STREAM COMES BACK BY ITSELF. The browser reconnects every 2 seconds (the
//   server's retry) and sends the last event id it had; the server replays what was missed,
//   or answers Resync when it cannot (it restarted, or the gap is older than its log). A
//   stream the browser gives up on (an error answer) is opened again after 1, 2, 4 ... 15
//   seconds. The status goes to Connecting, Live, Reconnecting or Off.
// - THIS WINDOW'S OWN WRITES ARE NOT HANDED ON: every write carries this window's client id
//   (Na__AppUtils__LiveIdentity__), and the event names it.
// - A NEW BOOT IS A RESYNC. A Hello from a server that restarted since the last one is
//   handed on as Resync: whatever happened in between is read from R2, not from events.
// - THE FEED IS A TRIGGER, NOT THE DATA. The apply unit reads R2 after each event and
//   compares; an event lost or doubled changes nothing.
//
// INTEGRATION:
// - Started and stopped by Na__LiveCollab__.js, on localhost, for an author, only when the
//   local server lists truevision-live-events in /api/health.
// - onEvent(type, envelope) goes to Na__LiveCollab__Apply__.js; onStatus(status) to the chip.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 14-Dec-2026 - Version 1.0.0 (TrueVision3D v2.190.23)
// - Initial implementation.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Event Types and Backoff
    // ------------------------------------------------------------
    const Na__LiveFeed__TYPES       = [ 'Hello', 'ProjectChanged', 'FileChanged', 'Presence', 'Resync' ];
    const Na__LiveFeed__BACKOFF_MS  = [ 1000, 2000, 4000, 8000, 15000 ];        // <-- A stream the browser gave up on is opened again after these
    const Na__LiveFeed__E           = 'LiveEvent__Envelope__';                   // <-- The envelope's key prefix
    // ------------------------------------------------------------

    // MODULE STATE | One Feed at a Time
    // ------------------------------------------------------------
    const Na__LiveFeed__State = {
        Source   : null,
        Url      : null,
        ClientId : null,
        OnEvent  : null,
        OnStatus : null,
        Status   : 'Off',
        Boot     : null,                                                        // <-- The server's boot, from its Hello
        Since    : null,                                                        // <-- The last logged sequence number seen
        Attempt  : 0,
        Timer    : 0
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Say the Status Once Each Time It Changes
    // ------------------------------------------------------------
    function Na__LiveFeed__SetStatus(status) {
        if (Na__LiveFeed__State.Status === status) return;
        Na__LiveFeed__State.Status = status;
        if (typeof Na__LiveFeed__State.OnStatus === 'function') {
            try { Na__LiveFeed__State.OnStatus(status); } catch (error) { console.warn('[TrueVision3D] Live feed: the status listener failed.', error); }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Hand an Event On
    // ------------------------------------------------------------
    function Na__LiveFeed__Hand(type, envelope) {
        if (typeof Na__LiveFeed__State.OnEvent !== 'function') return;
        try { Na__LiveFeed__State.OnEvent(type, envelope || {}); } catch (error) { console.warn('[TrueVision3D] Live feed: the ' + type + ' listener failed.', error); }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Message Off the Stream
    // ------------------------------------------------------------
    function Na__LiveFeed__OnMessage(type, message) {
        let envelope = null;
        try { envelope = JSON.parse(message.data); } catch (error) { return; }
        if (!envelope || typeof envelope !== 'object') return;
        if (message.lastEventId && Number.isFinite(Number(message.lastEventId))) Na__LiveFeed__State.Since = Number(message.lastEventId);
        Na__LiveFeed__State.Attempt = 0;
        Na__LiveFeed__SetStatus('Live');

        if (type === 'Hello') {
            const boot   = envelope[Na__LiveFeed__E + 'Boot'] || null;
            const latest = Number(envelope[Na__LiveFeed__E + 'Seq__Latest']);
            const restarted = !!(Na__LiveFeed__State.Boot && boot && boot !== Na__LiveFeed__State.Boot);
            Na__LiveFeed__State.Boot = boot;
            if (Na__LiveFeed__State.Since === null && Number.isFinite(latest)) Na__LiveFeed__State.Since = latest;
            if (restarted) Na__LiveFeed__Hand('Resync', envelope);             // <-- The server restarted: read R2 rather than trust the gap
            Na__LiveFeed__Hand('Hello', envelope);
            return;
        }
        if (type === 'Resync') { Na__LiveFeed__Hand('Resync', envelope); return; }
        if (Na__LiveFeed__State.ClientId && envelope[Na__LiveFeed__E + 'ClientId'] === Na__LiveFeed__State.ClientId) return;   // <-- This window's own write
        Na__LiveFeed__Hand(type, envelope);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Open the Stream, With What Was Last Seen
    // ------------------------------------------------------------
    function Na__LiveFeed__Open() {
        if (!Na__LiveFeed__State.Url || typeof EventSource !== 'function') { Na__LiveFeed__SetStatus('Off'); return; }
        const query = new URLSearchParams();
        if (Na__LiveFeed__State.Since !== null) query.set('since', String(Na__LiveFeed__State.Since));
        if (Na__LiveFeed__State.Boot) query.set('boot', Na__LiveFeed__State.Boot);
        const url = Na__LiveFeed__State.Url + (query.toString() ? '?' + query.toString() : '');
        let source = null;
        try { source = new EventSource(url); }
        catch (error) { Na__LiveFeed__Later(); return; }
        Na__LiveFeed__State.Source = source;
        Na__LiveFeed__SetStatus(Na__LiveFeed__State.Boot ? 'Reconnecting' : 'Connecting');
        Na__LiveFeed__TYPES.forEach((type) => source.addEventListener(type, (message) => Na__LiveFeed__OnMessage(type, message)));
        source.onopen  = () => { Na__LiveFeed__State.Attempt = 0; };
        source.onerror = () => {
            if (Na__LiveFeed__State.Source !== source) return;
            if (source.readyState === EventSource.CLOSED) { Na__LiveFeed__State.Source = null; Na__LiveFeed__Later(); return; }   // <-- Given up on: opened again after a while
            Na__LiveFeed__SetStatus('Reconnecting');                            // <-- The browser is reconnecting by itself
        };
    }
    function Na__LiveFeed__Later() {
        Na__LiveFeed__SetStatus('Reconnecting');
        const wait = Na__LiveFeed__BACKOFF_MS[Math.min(Na__LiveFeed__State.Attempt, Na__LiveFeed__BACKOFF_MS.length - 1)];
        Na__LiveFeed__State.Attempt += 1;
        window.clearTimeout(Na__LiveFeed__State.Timer);
        Na__LiveFeed__State.Timer = window.setTimeout(Na__LiveFeed__Open, wait);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Start Listening to a Project's Stream
    // ------------------------------------------------------------
    // options: { url, clientId, onEvent(type, envelope), onStatus(status) }. A feed already
    // running is stopped first. Answers true when a stream was opened.
    // ------------------------------------------------------------
    function Na__LiveFeed__Start(options) {
        const opts = options || {};
        Na__LiveFeed__Stop();
        if (!opts.url) return false;
        Object.assign(Na__LiveFeed__State, {
            Url      : opts.url,
            ClientId : opts.clientId || null,
            OnEvent  : opts.onEvent || null,
            OnStatus : opts.onStatus || null,
            Boot     : null,
            Since    : null,
            Attempt  : 0
        });
        Na__LiveFeed__Open();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Stop Listening
    // ------------------------------------------------------------
    function Na__LiveFeed__Stop() {
        window.clearTimeout(Na__LiveFeed__State.Timer);
        if (Na__LiveFeed__State.Source) { try { Na__LiveFeed__State.Source.close(); } catch (error) { /* already closed */ } }
        Na__LiveFeed__State.Source = null;
        Na__LiveFeed__SetStatus('Off');
    }
    // ------------------------------------------------------------


    // FUNCTION | The Feed's Status: Off, Connecting, Live or Reconnecting
    // ------------------------------------------------------------
    function Na__LiveFeed__GetStatus() { return Na__LiveFeed__State.Status; }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | The Project Event Feed
    // ------------------------------------------------------------
    export {
        Na__LiveFeed__Start,
        Na__LiveFeed__Stop,
        Na__LiveFeed__GetStatus
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
