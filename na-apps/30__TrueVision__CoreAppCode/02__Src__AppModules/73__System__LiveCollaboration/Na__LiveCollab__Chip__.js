// =============================================================================
// TRUEVISION3D - LIVE COLLABORATION - THE CHIP AT THE TOP
// =============================================================================
//
// FILE       : Na__LiveCollab__Chip__.js
// NAMESPACE  : Na__LiveChip
// MODULE     : System - Live Collaboration - Chip
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Show at the top of the window that an agent is working, whether the live feed
//              is live, and the notices a live change leaves (set aside, waiting, reload)
// CREATED    : 14-Dec-2026
//
// DESCRIPTION:
// - IDEASPACE'S CHIP (Adam, 14-Dec-2026: "update this so it comes up with a chip on the top,
//   the same one that tells me when an agent's working in the space"). The same look as
//   IdeaSpace's top bar (Ids__AgentCollab__Presence__): an orange chip per agent, named by its
//   session (agent:WORKER__Sheets shows WORKER__Sheets), its latest act beside the name and
//   its note on hover; shown for 2 minutes after the agent's last act, redrawn every 15
//   seconds. Beside it the feed's dot: green Live, orange Reconnecting.
// - LEFT OF LIVE (Adam, 14-Dec-2026, ringing the tab strip's empty right end: "Ensure when
//   the agents are editing, it shows up here, because I can't see when they're editing
//   still"). The agents come first and Live last, so Live keeps the right end and the
//   agents fill the space to its left. An agent heard in the last 30 seconds has a pulsing
//   dot: it is at work now. At most three agents show, the three heard most recently, and
//   a +N chip names the rest on hover.
// - NOTICES sit under the header, one card each, with their own buttons: Put mine back when
//   this window's copy was set aside, Reload for a change not yet taken in live, Dismiss on
//   every one. A notice of the same id replaces the last.
// - Nothing shows for a reader, or on a page whose local server has no live events.
//
// INTEGRATION:
// - Driven by Na__LiveCollab__.js and Na__LiveCollab__Apply__.js.
// - Styles: Na__LiveCollab__Styles__.css, imported from Na__CoreUi__Styles__Index__.css.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.2.0 (TrueVision3D v2.190.40)
// - Na__LiveChip__SyncHeaderOffset measures the right header title container on
//   mount, font load and resize so the Live chip and agent chips sit cleanly
//   just to the left of the TrueVision 3D title (Adam, 15-Dec-2026).
//
// 14-Dec-2026 - Version 1.1.0 (TrueVision3D v2.190.28)
// - The agents sit left of Live; a pulsing dot while an agent is at work; three agents at
//   most, then +N; Touch takes when the act was heard, so an agent the local server names
//   to a tab that has just opened shows for what is left of its 2 minutes, not 2 more.
//
// 14-Dec-2026 - Version 1.0.0 (TrueVision3D v2.190.23)
// - Initial implementation.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Timings and Labels
    // ------------------------------------------------------------
    const Na__LiveChip__AGENT_LINGER_MS = 120000;                               // <-- An agent shows for 2 minutes after its last act (IdeaSpace's)
    const Na__LiveChip__AGENT_ACTIVE_MS = 30000;                                // <-- Heard this recently, its dot pulses: at work now
    const Na__LiveChip__AGENT_MAX_CHIPS = 3;                                    // <-- More than this, the rest go under +N
    const Na__LiveChip__REDRAW_MS       = 15000;
    const Na__LiveChip__ACT_MAX_CHARS   = 48;
    const Na__LiveChip__STATUS_WORDS    = { Live : 'Live', Reconnecting : 'Reconnecting', Connecting : 'Connecting' };
    // ------------------------------------------------------------

    // MODULE STATE | The Chip's Elements, the Agents and the Notices
    // ------------------------------------------------------------
    const Na__LiveChip__State = {
        Bar     : null,
        Live    : null,
        Agents  : null,
        Notices : null,
        People  : new Map(),                                                    // <-- name -> { last, act, note }
        Cards   : new Map(),                                                    // <-- notice id -> element
        Timer   : 0,
        Calm    : 0                                                             // <-- The redraw that stops a dot pulsing on time
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | An Element With a Class and Text
    // ------------------------------------------------------------
    function Na__LiveChip__El(tag, className, text) {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (text !== undefined && text !== null) element.textContent = String(text);
        return element;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Agent's Display Name From Its Actor
    // ------------------------------------------------------------
    function Na__LiveChip__Name(actor) {
        return String(actor || '').replace(/^agent:/, '') || 'Agent';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Shorten an Act for the Chip
    // ------------------------------------------------------------
    function Na__LiveChip__Short(text) {
        const words = String(text || '').trim();
        return (words.length > Na__LiveChip__ACT_MAX_CHARS) ? words.slice(0, Na__LiveChip__ACT_MAX_CHARS - 1) + '…' : words;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Measure the Header Title so Live Sits Just to Its Left
    // ------------------------------------------------------------
    function Na__LiveChip__SyncHeaderOffset() {
        const bar = Na__LiveChip__State.Bar;
        if (!bar) return;
        const rightBox = document.querySelector('.app-header__logo-container--right');
        const rect     = rightBox ? rightBox.getBoundingClientRect() : null;
        if (rect && rect.width > 0 && rect.left > 0) {
            const offsetPx = Math.max(16, Math.round(window.innerWidth - rect.left + 16));
            bar.style.setProperty('--na-livecollab-header-right', offsetPx + 'px');
        } else {
            bar.style.setProperty('--na-livecollab-header-right', '16px');
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Build the Chip Bar and the Notice Stack (once)
    // ------------------------------------------------------------
    function Na__LiveChip__Mount() {
        if (Na__LiveChip__State.Bar) return true;
        if (typeof document === 'undefined' || !document.body) return false;
        const bar = Na__LiveChip__El('div', 'na-livecollab');
        bar.id = 'naLiveCollab';
        bar.setAttribute('aria-live', 'polite');
        const live = Na__LiveChip__El('span', 'na-livecollab__live', '');
        live.hidden = true;
        const agents = Na__LiveChip__El('span', 'na-livecollab__agents');
        bar.appendChild(agents);                                                // <-- Agents first: Live keeps the right end, agents fill to its left
        bar.appendChild(live);
        const notices = Na__LiveChip__El('div', 'na-livecollab__notices');
        notices.id = 'naLiveCollabNotices';
        document.body.appendChild(bar);
        document.body.appendChild(notices);
        Object.assign(Na__LiveChip__State, { Bar : bar, Live : live, Agents : agents, Notices : notices });
        Na__LiveChip__SyncHeaderOffset();
        window.addEventListener('resize', Na__LiveChip__SyncHeaderOffset);
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(Na__LiveChip__SyncHeaderOffset).catch(() => {});
        }
        Na__LiveChip__State.Timer = window.setInterval(Na__LiveChip__Draw, Na__LiveChip__REDRAW_MS);
        Na__LiveChip__Draw();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Feed's Status Beside the Agents
    // ------------------------------------------------------------
    function Na__LiveChip__SetStatus(status) {
        const live = Na__LiveChip__State.Live;
        if (!live) return;
        const words = Na__LiveChip__STATUS_WORDS[status];
        live.hidden = !words;
        live.textContent = words || '';
        live.dataset.naStatus = status || 'Off';
        live.title = (status === 'Live')
            ? 'Changes agents save to this project appear here as they are saved.'
            : 'The live feed from the local server dropped; it is reconnecting by itself.';
        Na__LiveChip__Draw();
    }
    // ------------------------------------------------------------


    // FUNCTION | Remember an Agent's Latest Act (Presence or a Change)
    // ------------------------------------------------------------
    // actor: 'agent:<name>' (a person's own acts are not shown). act: a few words, such as
    // 'changed sheet D02'. note: the agent's own words from its presence call. heardMs: when
    // the act happened (the event's time), when it was not just now; an act older than an
    // agent's 2 minutes is not shown, and never moves an agent's last act back.
    // ------------------------------------------------------------
    function Na__LiveChip__Touch(actor, act, note, heardMs) {
        if (!String(actor || '').startsWith('agent:')) return;
        const now   = Date.now();
        const heard = (Number.isFinite(heardMs) && heardMs < now) ? heardMs : now;
        if (now - heard > Na__LiveChip__AGENT_LINGER_MS) return;
        const name  = Na__LiveChip__Name(actor);
        const entry = Na__LiveChip__State.People.get(name) || { last : 0, act : '', note : '' };
        if (heard < entry.last) return;                                         // <-- Already heard something newer from this agent
        entry.last = heard;
        if (act)  entry.act  = act;
        if (note) entry.note = note;
        Na__LiveChip__State.People.set(name, entry);
        Na__LiveChip__Draw();
        window.clearTimeout(Na__LiveChip__State.Calm);
        Na__LiveChip__State.Calm = window.setTimeout(Na__LiveChip__Draw, Na__LiveChip__AGENT_ACTIVE_MS - (now - heard) + 250);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Agent's Chip
    // ------------------------------------------------------------
    function Na__LiveChip__AgentChip(name, entry, now) {
        const active = (now - entry.last) <= Na__LiveChip__AGENT_ACTIVE_MS;
        const chip   = Na__LiveChip__El('span', 'na-livecollab__agent' + (active ? ' na-livecollab__agent--active' : ''));
        chip.dataset.naAgent = name;
        chip.appendChild(Na__LiveChip__El('span', 'na-livecollab__agent-dot'));
        chip.appendChild(Na__LiveChip__El('span', 'na-livecollab__agent-name', name));
        if (entry.act) chip.appendChild(Na__LiveChip__El('span', 'na-livecollab__agent-act', Na__LiveChip__Short(entry.act)));
        const heard = 'Last heard at ' + new Date(entry.last).toLocaleTimeString('en-GB');
        chip.title = [ name + ' is working on this project', entry.act, (entry.note && entry.note !== entry.act) ? entry.note : '', heard ].filter(Boolean).join('\n');
        return chip;
    }
    // ------------------------------------------------------------


    // FUNCTION | Redraw the Agents (an Agent Shows for 2 Minutes After Its Last Act)
    // ------------------------------------------------------------
    // In the order they were first heard, so a chip does not jump about; the three heard most
    // recently show, the rest are named on a +N chip.
    // ------------------------------------------------------------
    function Na__LiveChip__Draw() {
        const host = Na__LiveChip__State.Agents;
        if (!host) return;
        const now  = Date.now();
        const rows = [];
        host.textContent = '';
        Na__LiveChip__State.People.forEach((entry, name) => {
            if (now - entry.last > Na__LiveChip__AGENT_LINGER_MS) { Na__LiveChip__State.People.delete(name); return; }
            rows.push([ name, entry ]);
        });
        const shown = new Set(rows.slice().sort((a, b) => b[1].last - a[1].last).slice(0, Na__LiveChip__AGENT_MAX_CHIPS).map(([ name ]) => name));
        const rest  = rows.filter(([ name ]) => !shown.has(name));
        rows.filter(([ name ]) => shown.has(name)).forEach(([ name, entry ]) => host.appendChild(Na__LiveChip__AgentChip(name, entry, now)));
        if (rest.length) {
            const more = Na__LiveChip__El('span', 'na-livecollab__agent na-livecollab__agent--more', '+' + rest.length);
            more.title = rest.map(([ name, entry ]) => name + (entry.act ? ': ' + entry.act : '')).join('\n');
            host.appendChild(more);
        }
        const bar = Na__LiveChip__State.Bar;
        if (bar) bar.hidden = Na__LiveChip__State.Live.hidden && !host.childElementCount;
    }
    // ------------------------------------------------------------


    // FUNCTION | Show a Notice Under the Header
    // ------------------------------------------------------------
    // notice: { id, text, detail, tone ('info' | 'warn'), actions : [{ label, primary, run }] }.
    // Every notice has Dismiss; an action that answers true (or a promise of true) closes it.
    // A notice of the same id replaces the last. Answers the id.
    // ------------------------------------------------------------
    function Na__LiveChip__Notice(notice) {
        if (!Na__LiveChip__State.Notices && !Na__LiveChip__Mount()) return null;
        const id = notice.id || ('notice-' + Date.now());
        Na__LiveChip__Remove(id);
        const card = Na__LiveChip__El('div', 'na-livecollab__notice' + (notice.tone === 'warn' ? ' na-livecollab__notice--warn' : ''));
        card.dataset.naNotice = id;
        card.appendChild(Na__LiveChip__El('div', 'na-livecollab__notice-text', notice.text || ''));
        if (notice.detail) card.appendChild(Na__LiveChip__El('div', 'na-livecollab__notice-detail', notice.detail));
        const row = Na__LiveChip__El('div', 'na-livecollab__notice-actions');
        (notice.actions || []).forEach((action) => {
            const button = Na__LiveChip__El('button', 'na-livecollab__button' + (action.primary ? ' na-livecollab__button--primary' : ''), action.label);
            button.type = 'button';
            button.addEventListener('click', async () => {
                button.disabled = true;
                let close = false;
                try { close = await action.run(); } catch (error) { console.warn('[TrueVision3D] Live collaboration: ' + action.label + ' failed.', error); }
                if (close === true) Na__LiveChip__Remove(id);
                else button.disabled = false;
            });
            row.appendChild(button);
        });
        const dismiss = Na__LiveChip__El('button', 'na-livecollab__button', 'Dismiss');
        dismiss.type = 'button';
        dismiss.addEventListener('click', () => Na__LiveChip__Remove(id));
        row.appendChild(dismiss);
        card.appendChild(row);
        Na__LiveChip__State.Notices.appendChild(card);
        Na__LiveChip__State.Cards.set(id, card);
        return id;
    }
    // ------------------------------------------------------------


    // FUNCTION | Take a Notice Away
    // ------------------------------------------------------------
    function Na__LiveChip__Remove(id) {
        const card = Na__LiveChip__State.Cards.get(id);
        if (card && card.parentNode) card.parentNode.removeChild(card);
        Na__LiveChip__State.Cards.delete(id);
    }
    // ------------------------------------------------------------


    // FUNCTION | What the Chip Shows Now (for checks and the MCP)
    // ------------------------------------------------------------
    function Na__LiveChip__Read() {
        const live = Na__LiveChip__State.Live;
        const host = Na__LiveChip__State.Agents;
        return {
            status  : live ? (live.dataset.naStatus || 'Off') : 'Off',
            agents  : [ ...Na__LiveChip__State.People.entries() ].map(([ name, entry ]) => ({ name, act : entry.act, note : entry.note, last : entry.last })),
            shown   : host ? [ ...host.children ].map((chip) => chip.dataset.naAgent || chip.textContent) : [],
            notices : [ ...Na__LiveChip__State.Cards.keys() ]
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | The Chip at the Top
    // ------------------------------------------------------------
    export {
        Na__LiveChip__Mount,
        Na__LiveChip__SetStatus,
        Na__LiveChip__Touch,
        Na__LiveChip__Draw,
        Na__LiveChip__Notice,
        Na__LiveChip__Remove,
        Na__LiveChip__Read
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
