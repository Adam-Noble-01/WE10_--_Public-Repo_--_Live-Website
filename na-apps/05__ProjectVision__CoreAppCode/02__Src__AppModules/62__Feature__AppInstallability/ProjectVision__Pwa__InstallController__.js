// =============================================================================
// PROJECTVISION - PWA INSTALL CONTROLLER (ORCHESTRATOR)
// =============================================================================
//
// FILE       : ProjectVision__Pwa__InstallController__.js
// NAMESPACE  : ProjectVision
// MODULE     : ProjectVision__Pwa__InstallController
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Pick the right platform handler and govern when to offer install
// CREATED    : 05-Dec-2026
//
// DESCRIPTION:
// - Reads the platform descriptor from ProjectVision__Pwa__PlatformDetector and
//   activates the matching handler, falling back to the generic manual handler
//   wherever no native install route exists.
// - RUNS ONLY WHERE AN INSTALL MAKES SENSE: on the web, with a project in the
//   address, outside a frame. On localhost and inside the Studio's frame it
//   does nothing unless the test switch is on (?pwa-test=on); the rule lives
//   in ProjectVision__Pwa__Url__Constructor__.js.
// - Honours the per-project snooze and the installed flag, and reacts live to
//   the display mode changing to standalone.
// - TIMING IS DELIBERATE. The install offer comes before the invoice reminder.
//   Adam, 05-Dec-2026: "Do the install app first, and then, if it's cleared,
//   bring the invoice reminder up. Otherwise, it just feels a bit aggressive".
//   Two cards stacked on top of each other would be awful, so the offer:
//       1. waits for the hub's ready event (pv-hub-ready, sent once the cards
//          are on screen and the invoice check has run); a hub with no
//          project, or a project not in the index, never sends it,
//       2. waits a further settle delay, then shows, while the invoice
//          reminder waits for it (whenOfferDone),
//       3. frees the reminder (pv-install-offer-done) once the card is
//          cleared, or at once when no card is coming: installed, snoozed,
//          no automatic route here, or no card on screen within
//          CONTROLLER_REMINDER_HOLD_MS of the hub being ready,
//       4. if the reminder is open after all, waits until it closes,
//       5. gives up for the visit while the overdue notice is up: that notice
//          restricts the project and shows at once, and an install card on
//          top of it would read as a way round it.
// - Wires the hub's "Install this app" button: shown wherever an install is
//   possible and the hub is not already running as the app. A deliberate
//   click always shows the prompt, whatever the snooze state says.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 05-Dec-2026 - Version 1.0.0 (ProjectVision v0.5.7)
// - From TrueVision3D's TrueVision__Pwa__InstallController__.js (version
//   1.0.0): gated on the run policy and a project, timed on the hub's ready
//   event and its invoice notices instead of the model and the full screen
//   card, and wired to the hub's "Install this app" button.
//
// 05-Dec-2026 - Version 1.0.1 (ProjectVision v0.5.7)
// - The install offer comes first and the invoice reminder after (Adam, the
//   same day): whenOfferDone() and the pv-install-offer-done event free the
//   reminder once the card is cleared or once no card is coming. A fault in
//   start-up frees it too, so the reminder can never be lost.
//
// 05-Dec-2026 - Version 1.0.2 (ProjectVision v0.5.9)
// - Shows almost at once: a 0.5 s settle instead of 3.5 s, and retries every
//   0.5 s (same 30 s and 3 min budgets). Adam: "There is too much of a delay
//   before it appears. It should almost pop up straight away."
//
// 05-Dec-2026 - Version 1.0.3 (ProjectVision v0.5.10)
// - On Chromium a stored install no longer ends the offer: it outlives an
//   uninstall, which left the live hub silent. The browser's install event
//   decides; with none, the reminder follows after the usual hold.
//
// =============================================================================

(function () {

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Display Timing
    // ------------------------------------------------------------
    const CONTROLLER_HUB_READY_EVENT        = 'pv-hub-ready';                                                                       // <-- Sent by the hub once its cards are on screen
    const CONTROLLER_HUB_READY_FLAG         = 'pvHubReady';                                                                         // <-- body data flag, for a controller that arms late
    const CONTROLLER_SETTLE_DELAY_MS        = 500;                                                                                  // <-- v1.0.2: almost at once (Adam: "It should almost pop up straight away")
    const CONTROLLER_RETRY_INTERVAL_MS      = 500;                                                                                  // <-- Retry cadence: shows as soon as Chromium is ready
    const CONTROLLER_MAX_RETRY_ATTEMPTS     = 60;                                                                                   // <-- Real attempts, i.e. 30 s of warm-up grace
    const CONTROLLER_MAX_BLOCKED_POLLS      = 360;                                                                                  // <-- Extra polls while the invoice reminder is open (3 min)
    const CONTROLLER_REMINDER_HOLD_MS       = 10000;                                                                                // <-- Longest the reminder waits for a card that has not appeared
    const CONTROLLER_CLEARED_WATCH_MS       = 300;                                                                                  // <-- How often an open card is checked for being cleared
    // ------------------------------------------------------------


    // MODULE CONSTANTS | The Offer Is Done (the Invoice Reminder May Show)
    // ------------------------------------------------------------
    const CONTROLLER_OFFER_DONE_EVENT       = 'pv-install-offer-done';                                                              // <-- Sent once, with detail.reason
    const CONTROLLER_OFFER_DONE_FLAG        = 'pvInstallOfferDone';                                                                 // <-- body data flag holding the reason, for late readers
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Hub Elements
    // ------------------------------------------------------------
    const CONTROLLER_INVOICE_REMINDER       = '#pvInvoiceToast';                                                                    // <-- Pre-due invoice reminder (dismissible)
    const CONTROLLER_INVOICE_OVERDUE        = '#pvInvoiceOverdue';                                                                  // <-- Overdue notice (not dismissible)
    const CONTROLLER_INSTALL_ROW_ID         = 'pvInstallRow';                                                                       // <-- Row holding the hub's install button
    const CONTROLLER_INSTALL_BUTTON_ID      = 'pvInstallAppButton';                                                                 // <-- The hub's "Install this app" button
    // ------------------------------------------------------------


    // MODULE VARIABLES | Internal State
    // ------------------------------------------------------------
    let ProjectVision__Pwa__InstallController__ActiveDescriptor = null;                                                             // <-- Current platform descriptor
    let ProjectVision__Pwa__InstallController__ActiveHandler    = null;                                                             // <-- Selected handler reference
    let ProjectVision__Pwa__InstallController__StandaloneUnsub  = null;                                                             // <-- Disposer for the standalone listener
    let ProjectVision__Pwa__InstallController__InitDone         = false;                                                            // <-- Idempotent init flag
    let ProjectVision__Pwa__InstallController__AutoShowArmed    = false;                                                            // <-- Guard against double scheduling
    let ProjectVision__Pwa__InstallController__ClearedWatch     = null;                                                             // <-- Interval watching an open card
    let ProjectVision__Pwa__InstallController__OfferDoneReason  = '';                                                               // <-- Why the offer is done; '' until then
    let ProjectVision__Pwa__InstallController__OfferDoneResolve = null;                                                             // <-- Settles the promise below
    const ProjectVision__Pwa__InstallController__OfferDone      = new Promise((resolveOfferDone) => {                               // <-- What the invoice reminder waits on
        ProjectVision__Pwa__InstallController__OfferDoneResolve = resolveOfferDone;
    });
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Run Policy and Handler Resolution
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Is an Install Allowed on This Page at All
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__InstallController__IsAllowedHere() {
        const urlHelper     = window.ProjectVision__Pwa__Url || null;                                                               // <-- Run policy owner
        const contextModule = window.ProjectVision__Pwa__ProjectContext || null;                                                    // <-- Project context helper
        if (!urlHelper || !contextModule) return false;                                                                             // <-- Modules missing, stay out of the way
        if (!urlHelper.isInstallerAllowedHere()) return false;                                                                      // <-- Localhost or framed, switch off
        return Boolean(contextModule.get().hasProject);                                                                             // <-- Nothing to install without a project
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Resolve the Handler for a Platform Identifier
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__InstallController__ResolveHandler(platformId) {
        const platformIds   = (window.ProjectVision__Pwa__PlatformDetector || {}).PlatformIds || {};                                // <-- Token map

        if (platformId === platformIds.InstalledStandalone) {
            return window.ProjectVision__Pwa__Handler__InstalledStandalone || null;                                                 // <-- Already installed
        }

        if (platformId === platformIds.IosSafariIphone || platformId === platformIds.IosSafariIpad) {
            return window.ProjectVision__Pwa__Handler__IosSafari || null;                                                           // <-- iPhone / iPad Safari
        }

        if (platformId === platformIds.IosNonSafari) {
            return window.ProjectVision__Pwa__Handler__IosNonSafari || null;                                                        // <-- iOS Chrome / Edge / Firefox
        }

        if (platformId === platformIds.MacSafari) {
            return window.ProjectVision__Pwa__Handler__MacSafari || null;                                                           // <-- macOS Safari
        }

        if (platformId === platformIds.ChromiumDesktopWindows
            || platformId === platformIds.ChromiumDesktopMac
            || platformId === platformIds.ChromiumDesktopLinux
            || platformId === platformIds.ChromiumAndroid) {
            return window.ProjectVision__Pwa__Handler__Chromium || null;                                                            // <-- Chromium family
        }

        return window.ProjectVision__Pwa__Handler__GenericManual || null;                                                           // <-- Firefox and anything unclassified
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Decide Whether to Offer Install Without Being Asked
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__InstallController__ShouldAutoOffer(platformId) {
        const platformIds   = (window.ProjectVision__Pwa__PlatformDetector || {}).PlatformIds || {};                                // <-- Token map

        if (platformId === platformIds.InstalledStandalone) return false;                                                           // <-- Nothing to offer
        if (platformId === platformIds.FirefoxDesktop)      return false;                                                           // <-- Firefox desktop has no install route for this app
        if (platformId === platformIds.Unknown)             return false;                                                           // <-- Do not guess at unknown browsers

        return true;                                                                                                                // <-- Everything else gets the offer
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Suppression Options for the Active Handler
    // ---------------------------------------------------------------
    // Chromium fires its install event only when the app is not installed,
    // so there the stored install (which outlives an uninstall) is ignored.
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__InstallController__SuppressOptions() {
        const chromiumHandler = window.ProjectVision__Pwa__Handler__Chromium || null;                                               // <-- Chromium handler, when present
        const onChromium      = Boolean(chromiumHandler) && ProjectVision__Pwa__InstallController__ActiveHandler === chromiumHandler;
        return { ignoreInstalled: onChromium };                                                                                     // <-- The browser decides there
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Probe the Related Installed Apps API
    // ---------------------------------------------------------------
    async function ProjectVision__Pwa__InstallController__IsRelatedAppInstalled() {
        try {
            if (!navigator.getInstalledRelatedApps) return false;                                                                   // <-- API unavailable
            const relatedAppList = await navigator.getInstalledRelatedApps();                                                       // <-- Fetch the list
            return Array.isArray(relatedAppList) && relatedAppList.length > 0;                                                      // <-- Any entry implies installed
        } catch (error) {
            return false;                                                                                                           // <-- Treat errors as "not installed"
        }
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Hub's Install Button
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Show or Hide the Hub's Install Button Row
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__InstallController__SetInstallButtonVisible(isVisible) {
        const rowElement    = document.getElementById(CONTROLLER_INSTALL_ROW_ID);                                                   // <-- Row in the hub page
        if (rowElement) rowElement.hidden = !isVisible;                                                                             // <-- hidden attribute, no inline style
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Wire the Hub's Install Button Once
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__InstallController__WireInstallButton() {
        const buttonElement = document.getElementById(CONTROLLER_INSTALL_BUTTON_ID);                                                // <-- The button itself
        if (!buttonElement) return;                                                                                                 // <-- Page without the button
        if (!ProjectVision__Pwa__InstallController__IsInstallOfferRelevant()) return;                                               // <-- Already the app, keep it hidden

        if (buttonElement.dataset.pvInstallWired !== 'true') {
            buttonElement.dataset.pvInstallWired = 'true';                                                                          // <-- Guard against double binding
            buttonElement.addEventListener('click', ProjectVision__Pwa__InstallController__RequestShow);                            // <-- A click always gets a prompt
        }

        ProjectVision__Pwa__InstallController__SetInstallButtonVisible(true);                                                       // <-- Reveal it
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Show Scheduling
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Is the Invoice Reminder Holding the Screen
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__InstallController__IsBlockedByOtherUi() {
        if (typeof document === 'undefined') return false;                                                                          // <-- Guard non-DOM contexts
        return Boolean(document.querySelector(CONTROLLER_INVOICE_REMINDER));                                                        // <-- Reminder open: wait for it
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Is the Overdue Notice Up (Give Up for This Visit)
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__InstallController__IsOverdueNoticeUp() {
        if (typeof document === 'undefined') return false;                                                                          // <-- Guard non-DOM contexts
        return Boolean(document.querySelector(CONTROLLER_INVOICE_OVERDUE));                                                         // <-- Overdue notice present
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Has the Hub Already Said It Is Ready
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__InstallController__IsHubReady() {
        return Boolean(document.body && document.body.dataset[CONTROLLER_HUB_READY_FLAG] === 'true');                               // <-- Set beside the ready event
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Mark the Offer Done, Freeing the Invoice Reminder
    // ---------------------------------------------------------------
    // Only the first outcome counts. The reason is for tests and the console:
    // not-here, no-detector, manual-only, installed, snoozed, overdue,
    // no-handler, no-card, cleared or error.
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__InstallController__MarkOfferDone(reasonToken) {
        if (ProjectVision__Pwa__InstallController__OfferDoneReason) return;                                                         // <-- Already done
        ProjectVision__Pwa__InstallController__OfferDoneReason = reasonToken || 'done';                                             // <-- Remember why

        if (document.body) {
            document.body.dataset[CONTROLLER_OFFER_DONE_FLAG] = ProjectVision__Pwa__InstallController__OfferDoneReason;             // <-- For readers that arrive late
        }
        window.dispatchEvent(new CustomEvent(CONTROLLER_OFFER_DONE_EVENT, {                                                         // <-- For listeners
            detail: { reason: ProjectVision__Pwa__InstallController__OfferDoneReason }
        }));
        ProjectVision__Pwa__InstallController__OfferDoneResolve(ProjectVision__Pwa__InstallController__OfferDoneReason);            // <-- For the invoice reminder
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Watch an Open Card Until It Is Cleared
    // ---------------------------------------------------------------
    // Every way out removes the card: Got It, Not Now, the close button, the
    // backdrop, Escape, an install, the app opening standalone. Watching for
    // its absence catches them all without touching the handlers.
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__InstallController__WatchCardUntilCleared() {
        if (ProjectVision__Pwa__InstallController__ClearedWatch) return;                                                            // <-- One watch at a time

        ProjectVision__Pwa__InstallController__ClearedWatch = setInterval(() => {
            const promptUi  = window.ProjectVision__Pwa__PromptUi || null;                                                          // <-- The card's module
            if (promptUi && promptUi.isVisible()) return;                                                                           // <-- Still open
            clearInterval(ProjectVision__Pwa__InstallController__ClearedWatch);                                                     // <-- Cleared: stop watching
            ProjectVision__Pwa__InstallController__ClearedWatch = null;
            ProjectVision__Pwa__InstallController__MarkOfferDone('cleared');                                                        // <-- Now the reminder may show
        }, CONTROLLER_CLEARED_WATCH_MS);
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Attempt to Trigger the Handler, Retrying if Blocked
    // ---------------------------------------------------------------
    // Two separate budgets, because the two reasons for retrying are not the
    // same thing:
    //   remainingAttempts - real tries. Chromium may not have fired
    //                       beforeinstallprompt yet, so a few goes are needed.
    //   remainingBlocked  - polls burned purely waiting for the invoice
    //                       reminder to close. A client reading it must not
    //                       lose the install offer just because they took
    //                       their time, so these do not eat the real
    //                       attempts. Still capped, so this can never poll on
    //                       forever.
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__InstallController__AttemptShow(remainingAttempts, remainingBlockedPolls) {
        const activeHandler = ProjectVision__Pwa__InstallController__ActiveHandler;                                                 // <-- Snapshot the active handler
        if (!activeHandler) {
            ProjectVision__Pwa__InstallController__MarkOfferDone('no-handler');                                                     // <-- No card can come: free the reminder
            return;
        }

        const platformId    = (ProjectVision__Pwa__InstallController__ActiveDescriptor || {}).platformId || '';                     // <-- Descriptor platform id

        if (window.ProjectVision__Pwa__SessionState
            && window.ProjectVision__Pwa__SessionState.isSuppressed(platformId, ProjectVision__Pwa__InstallController__SuppressOptions())) {
            ProjectVision__Pwa__InstallController__MarkOfferDone('snoozed');                                                        // <-- Snoozed or installed: free the reminder
            return;
        }

        if (ProjectVision__Pwa__InstallController__IsOverdueNoticeUp()) {
            ProjectVision__Pwa__InstallController__MarkOfferDone('overdue');                                                        // <-- Never offer over the overdue notice
            return;
        }

        if (ProjectVision__Pwa__InstallController__IsBlockedByOtherUi()) {                                                          // <-- The reminder is open after all: wait for it
            if (remainingBlockedPolls <= 0) return;                                                                                 // <-- Waited long enough, give up quietly
            setTimeout(
                () => ProjectVision__Pwa__InstallController__AttemptShow(remainingAttempts, remainingBlockedPolls - 1),              // <-- Poll again, real budget untouched
                CONTROLLER_RETRY_INTERVAL_MS
            );
            return;
        }

        if (typeof activeHandler.requestShow === 'function') {
            activeHandler.requestShow();                                                                                            // <-- Ask the handler to render
        }

        const promptVisible = window.ProjectVision__Pwa__PromptUi && window.ProjectVision__Pwa__PromptUi.isVisible();               // <-- Did anything actually appear
        if (promptVisible) {
            ProjectVision__Pwa__InstallController__WatchCardUntilCleared();                                                         // <-- The reminder waits until it is cleared
            return;
        }

        if (remainingAttempts <= 0) {
            ProjectVision__Pwa__InstallController__MarkOfferDone('no-card');                                                        // <-- Out of real attempts: free the reminder
            return;
        }

        setTimeout(                                                                                                                 // <-- Retry: the browser may still be warming
            () => ProjectVision__Pwa__InstallController__AttemptShow(remainingAttempts - 1, remainingBlockedPolls),                     //     up towards beforeinstallprompt
            CONTROLLER_RETRY_INTERVAL_MS
        );
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Schedule the First Automatic Offer
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__InstallController__ScheduleAutoShow() {
        if (ProjectVision__Pwa__InstallController__AutoShowArmed) return;                                                           // <-- Only ever schedule once
        ProjectVision__Pwa__InstallController__AutoShowArmed = true;

        let hasStarted      = false;                                                                                                // <-- Guard: start the countdown once

        const startCountdown = () => {
            if (hasStarted) return;                                                                                                 // <-- Already started
            hasStarted = true;
            setTimeout(
                () => ProjectVision__Pwa__InstallController__AttemptShow(CONTROLLER_MAX_RETRY_ATTEMPTS, CONTROLLER_MAX_BLOCKED_POLLS), // <-- Begin attempting after the settle delay
                CONTROLLER_SETTLE_DELAY_MS
            );
            setTimeout(() => {                                                                                                      // <-- Chromium may never offer (installed, or
                const promptUi  = window.ProjectVision__Pwa__PromptUi || null;                                                      //     no install event yet): the reminder
                if (promptUi && promptUi.isVisible()) return;                                                                       //     never waits long for a card that is
                ProjectVision__Pwa__InstallController__MarkOfferDone('no-card');                                                    //     not on screen
            }, CONTROLLER_REMINDER_HOLD_MS);
        };

        if (ProjectVision__Pwa__InstallController__IsHubReady()) {
            startCountdown();                                                                                                       // <-- The hub was ready before we armed
            return;
        }

        window.addEventListener(CONTROLLER_HUB_READY_EVENT, startCountdown, { once: true });                                         // <-- Normal path: wait for the cards
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | React to the Display Mode Becoming Standalone
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__InstallController__OnStandaloneChange(isStandaloneNow) {
        if (!isStandaloneNow) return;                                                                                               // <-- Only act when entering standalone

        if (window.ProjectVision__Pwa__SessionState) {
            window.ProjectVision__Pwa__SessionState.markInstalled();                                                                // <-- Persist install state for this project
        }

        if (ProjectVision__Pwa__InstallController__ActiveHandler
            && typeof ProjectVision__Pwa__InstallController__ActiveHandler.setSuppressed === 'function') {
            ProjectVision__Pwa__InstallController__ActiveHandler.setSuppressed(true);                                               // <-- Suppress the active handler
        }

        if (window.ProjectVision__Pwa__PromptUi) {
            window.ProjectVision__Pwa__PromptUi.hide();                                                                             // <-- Tear down any prompt
        }

        ProjectVision__Pwa__InstallController__SetInstallButtonVisible(false);                                                      // <-- The app needs no install button
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Initialize the Controller and Activate the Platform Handler
    // ------------------------------------------------------------
    async function ProjectVision__Pwa__InstallController__Initialize() {
        if (ProjectVision__Pwa__InstallController__InitDone) return;                                                                // <-- Idempotent guard
        ProjectVision__Pwa__InstallController__InitDone = true;

        try {
            const noOfferReason = await ProjectVision__Pwa__InstallController__StartUp();                                           // <-- '' once the automatic offer is armed
            if (noOfferReason) ProjectVision__Pwa__InstallController__MarkOfferDone(noOfferReason);                                 // <-- No card is coming: free the reminder
        } catch (error) {
            console.warn('[ProjectVision PWA] Install controller failed to start:', error);
            ProjectVision__Pwa__InstallController__MarkOfferDone('error');                                                          // <-- A fault must never hide the reminder
        }
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Start Up: Activate the Handler and Arm the Offer
    // ---------------------------------------------------------------
    // Returns '' once the automatic offer is armed, or why it never will be.
    // ---------------------------------------------------------------
    async function ProjectVision__Pwa__InstallController__StartUp() {
        if (!ProjectVision__Pwa__InstallController__IsAllowedHere()) return 'not-here';                                             // <-- Localhost, framed or no project

        const platformDetector  = window.ProjectVision__Pwa__PlatformDetector;                                                      // <-- Resolve the detector
        if (!platformDetector || !platformDetector.getPlatformDescriptor) return 'no-detector';                                     // <-- No detector, bail safely

        const descriptor        = platformDetector.getPlatformDescriptor();                                                         // <-- Build the descriptor snapshot
        ProjectVision__Pwa__InstallController__ActiveDescriptor = descriptor;                                                       // <-- Persist the descriptor

        const handlerInstance   = ProjectVision__Pwa__InstallController__ResolveHandler(descriptor.platformId);                     // <-- Pick the handler
        ProjectVision__Pwa__InstallController__ActiveHandler = handlerInstance;                                                     // <-- Persist the handler reference

        if (handlerInstance && typeof handlerInstance.activate === 'function') {
            handlerInstance.activate(descriptor);                                                                                   // <-- Wire the handler to the descriptor
        }

        ProjectVision__Pwa__InstallController__StandaloneUnsub = platformDetector.subscribeStandaloneChanges                         // <-- Watch live display mode changes
            ? platformDetector.subscribeStandaloneChanges(ProjectVision__Pwa__InstallController__OnStandaloneChange)
            : null;

        window.addEventListener('appinstalled', () => {
            ProjectVision__Pwa__InstallController__SetInstallButtonVisible(false);                                                  // <-- Installed from this tab: button done
        });

        ProjectVision__Pwa__InstallController__WireInstallButton();                                                                 // <-- Offer the hub's own button

        if (!ProjectVision__Pwa__InstallController__ShouldAutoOffer(descriptor.platformId)) {
            return 'manual-only';                                                                                                   // <-- Manual route only, or already the app
        }

        const isRelatedAppInstalled = await ProjectVision__Pwa__InstallController__IsRelatedAppInstalled();                          // <-- Check the related apps API
        if (isRelatedAppInstalled) {
            if (handlerInstance && typeof handlerInstance.setSuppressed === 'function') {
                handlerInstance.setSuppressed(true);                                                                                // <-- Suppress when a related app is installed
            }
            return 'installed';
        }

        if (window.ProjectVision__Pwa__SessionState
            && window.ProjectVision__Pwa__SessionState.isSuppressed(descriptor.platformId, ProjectVision__Pwa__InstallController__SuppressOptions())) {
            return 'snoozed';                                                                                                       // <-- Snoozed on this PC, or installed before
        }

        ProjectVision__Pwa__InstallController__ScheduleAutoShow();                                                                  // <-- Arm the first automatic offer
        return '';
    }
    // ---------------------------------------------------------------


    // FUNCTION | A Promise for the Invoice Reminder: Settles Once the Offer Is Done
    // ------------------------------------------------------------
    // Resolves with the reason (see MarkOfferDone). Never rejects.
    // ------------------------------------------------------------
    function ProjectVision__Pwa__InstallController__WhenOfferDone() {
        return ProjectVision__Pwa__InstallController__OfferDone;                                                                    // <-- The same promise for every caller
    }
    // ---------------------------------------------------------------


    // FUNCTION | Show the Prompt on Demand (the Hub's Install Button)
    // ------------------------------------------------------------
    // A deliberate click always gets a prompt. Snooze state is bypassed, and
    // where Chromium has no captured install event to hand, the generic
    // instruction card is shown rather than nothing at all.
    // ------------------------------------------------------------
    function ProjectVision__Pwa__InstallController__RequestShow() {
        const sessionState  = window.ProjectVision__Pwa__SessionState || null;                                                      // <-- Session state module
        const chromiumHandler = window.ProjectVision__Pwa__Handler__Chromium || null;                                               // <-- Chromium handler, when present

        let handlerToUse    = ProjectVision__Pwa__InstallController__ActiveHandler;                                                 // <-- Start with the active handler

        const chromiumHasNoEvent = handlerToUse === chromiumHandler                                                                 // <-- Chromium selected...
                                && chromiumHandler
                                && typeof chromiumHandler.canInstallNow === 'function'
                                && !chromiumHandler.canInstallNow();                                                                 // <-- ...but no install event captured

        if (chromiumHasNoEvent && window.ProjectVision__Pwa__Handler__GenericManual) {
            handlerToUse    = window.ProjectVision__Pwa__Handler__GenericManual;                                                    // <-- Explain the manual route instead
            handlerToUse.activate(ProjectVision__Pwa__InstallController__ActiveDescriptor);                                         // <-- Give it the descriptor
        }

        if (!handlerToUse || typeof handlerToUse.requestShow !== 'function') return;                                                // <-- Nothing available

        if (sessionState) sessionState.setManualOverride(true);                                                                     // <-- Bypass the snooze for this call
        try {
            handlerToUse.requestShow();                                                                                             // <-- Render synchronously
        } finally {
            if (sessionState) sessionState.setManualOverride(false);                                                                // <-- Always lower the flag again
        }
    }
    // ---------------------------------------------------------------


    // FUNCTION | Dismiss Any Active Prompt
    // ------------------------------------------------------------
    function ProjectVision__Pwa__InstallController__DismissNow() {
        if (window.ProjectVision__Pwa__PromptUi) {
            window.ProjectVision__Pwa__PromptUi.hide();                                                                             // <-- Tear down the DOM
        }
    }
    // ---------------------------------------------------------------


    // FUNCTION | Report Whether the Install Offer Is Relevant Here
    // ------------------------------------------------------------
    // False on localhost, in a frame, without a project, and inside an
    // already installed app, where the offer would be meaningless.
    // ------------------------------------------------------------
    function ProjectVision__Pwa__InstallController__IsInstallOfferRelevant() {
        if (!ProjectVision__Pwa__InstallController__IsAllowedHere()) return false;                                                  // <-- Run policy says no
        const platformDetector  = window.ProjectVision__Pwa__PlatformDetector;                                                      // <-- Resolve the detector
        if (!platformDetector) return false;                                                                                        // <-- No detector, hide the button
        return !platformDetector.isStandaloneDisplay();                                                                             // <-- Irrelevant once running installed
    }
    // ---------------------------------------------------------------


    // FUNCTION | Get the Active Platform Descriptor (Diagnostic)
    // ------------------------------------------------------------
    function ProjectVision__Pwa__InstallController__GetActiveDescriptor() {
        return ProjectVision__Pwa__InstallController__ActiveDescriptor;                                                             // <-- Expose for console inspection
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Bootstrap
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Bootstrap Controller Initialization
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__InstallController__Bootstrap() {
        if (typeof window === 'undefined') return;                                                                                  // <-- Guard non-window contexts

        window.ProjectVision__Pwa__InstallController = {                                                                            // <-- Public API surface
            initialize              : ProjectVision__Pwa__InstallController__Initialize,
            requestShow             : ProjectVision__Pwa__InstallController__RequestShow,
            dismissNow              : ProjectVision__Pwa__InstallController__DismissNow,
            isInstallOfferRelevant  : ProjectVision__Pwa__InstallController__IsInstallOfferRelevant,
            isAllowedHere           : ProjectVision__Pwa__InstallController__IsAllowedHere,
            getActiveDescriptor     : ProjectVision__Pwa__InstallController__GetActiveDescriptor,
            whenOfferDone           : ProjectVision__Pwa__InstallController__WhenOfferDone
        };

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => ProjectVision__Pwa__InstallController__Initialize(), { once: true }); // <-- Defer until the DOM is ready
            return;
        }

        ProjectVision__Pwa__InstallController__Initialize();                                                                        // <-- DOM already ready, init immediately
    }
    // ---------------------------------------------------------------


    ProjectVision__Pwa__InstallController__Bootstrap();                                                                             // <-- Kick off bootstrap

// endregion -------------------------------------------------------------------

})();
