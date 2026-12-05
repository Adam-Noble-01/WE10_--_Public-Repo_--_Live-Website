// =============================================================================
// PROJECTVISION - PWA PER-PROJECT MANIFEST BUILDER
// =============================================================================
//
// FILE       : ProjectVision__Pwa__Manifest__Builder__.js
// NAMESPACE  : ProjectVision
// MODULE     : ProjectVision__Pwa__Manifest
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Inject the project app's manifest into the hub page
// CREATED    : 05-Dec-2026
//
// DESCRIPTION:
// - THIS IS WHAT MAKES THE HUB INSTALLABLE, ONE APP PER PROJECT.
//
//   The hub is one page serving every project, picked by the query string, so
//   a static .webmanifest would install one app for everybody. This module
//   builds the project's manifest in memory at boot and injects it as a data:
//   URL link. The manifest itself comes from ProjectVision__Pwa__ProjectApp,
//   the one home it shares with TrueVision:
//       id          -> .../05__ProjectVision__CoreAppCode/index.html?project=JW02
//       start_url   -> the project's hub, so the icon opens the project
//       scope       -> .../na-apps/, so every app the hub opens stays inside
//       name        -> "Juggles Joint - Project Vision"
//       short_name  -> "Juggles Joint"       (the Home Screen label)
//
// - SAFARI READS THE FIRST MANIFEST LINK AND NEVER LOOKS AGAIN (WebKit bug
//   229059, Safari 15.4 on). The hub's index.html carries NO static manifest
//   link; this module creates the link with its href already set, so the first
//   manifest WebKit meets is the project's.
//
// - NO MANIFEST UNTIL THE PROJECT FOLDER IS KNOWN. The app's name comes from
//   the folder (ProjectVision__Pwa__ProjectApp), and the invite email's link
//   carries only the code. So the link is injected at boot only when the
//   address names the folder; otherwise refresh() injects it once the master
//   index has supplied the folder and year. Safari then latches on to the
//   finished manifest, and Chromium never reads a code-only name that would
//   differ from the installed app's (a name change asks the client to approve
//   it). refresh() is safe to call every time: a rebuild that changes nothing
//   leaves the link alone.
//
// - RUN POLICY: nothing is injected on this PC's local server or inside the
//   Studio's frame unless the test switch is on (ProjectVision__Pwa__Url), and
//   nothing on a page with no valid project code: there is no app to offer.
//
// - Loaded as a BLOCKING classic script in <head>, after the project app, the
//   URL constructor and the project context.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 05-Dec-2026 - Version 1.0.0 (ProjectVision v0.5.7)
// - First build, from TrueVision3D's TrueVision__Pwa__Manifest__Builder__.js
//   (version 1.1.0): the same injection and fallback, the manifest from the
//   shared project app, and the run policy. Waits for the project folder
//   before the first injection.
//
// =============================================================================

(function () {

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Encoding and Injected Tags
    // ------------------------------------------------------------
    const MANIFEST_MIME_TYPE            = 'data:application/manifest+json,';                                                        // <-- Data URL prefix for an inline manifest
    const MANIFEST_APPLE_STATUS_BAR     = 'default';                                                                                // <-- Opaque status bar; the header must not slide under it
    const MANIFEST_ELEMENT_ID_PREFIX    = 'ProjectVision__Pwa__Manifest__';                                                         // <-- Prefix for every element this module owns
    // ------------------------------------------------------------


    // MODULE VARIABLES | Injection State
    // ------------------------------------------------------------
    let ProjectVision__Pwa__Manifest__LastBuiltObject   = null;                                                                     // <-- Last manifest object, kept for diagnostics
    let ProjectVision__Pwa__Manifest__UsingFallbackFile = false;                                                                    // <-- True once degraded to the static file
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Manifest Construction
// -----------------------------------------------------------------------------

    // FUNCTION | May a Manifest Be Injected on This Page?
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Manifest__IsWanted() {
        const urlHelper     = window.ProjectVision__Pwa__Url || null;                                                               // <-- Run policy
        const contextModule = window.ProjectVision__Pwa__ProjectContext || null;                                                    // <-- Project descriptor
        if (!urlHelper || !contextModule) return false;                                                                             // <-- Dependencies missing
        if (!urlHelper.isInstallerAllowedHere()) return false;                                                                      // <-- Local server or the Studio's frame
        return contextModule.get().hasProject;                                                                                      // <-- A real project to install
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Does the Address Already Name the Project Folder?
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Manifest__AddressHasFolder() {
        const projectApp    = window.ProjectVision__Pwa__ProjectApp || null;                                                        // <-- Reads project, project-folder, year
        if (!projectApp) return false;
        return Boolean(projectApp.readProjectFromLocation().projectFolder);                                                         // <-- The name is final at boot
    }
    // ---------------------------------------------------------------


    // FUNCTION | Build the Complete Manifest Object for the Current Project
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Manifest__BuildObject() {
        const projectApp    = window.ProjectVision__Pwa__ProjectApp || null;                                                        // <-- The manifest's one home
        const contextModule = window.ProjectVision__Pwa__ProjectContext || null;                                                    // <-- Project descriptor
        if (!projectApp || !contextModule) return null;                                                                             // <-- Dependencies missing

        const contextData   = contextModule.get();                                                                                  // <-- Code, folder, year, name
        return projectApp.buildManifest({
            projectCode     : contextData.projectCode,
            projectFolder   : contextData.projectFolder,
            yearCode        : contextData.yearCode,
            displayName     : contextData.displayName
        });                                                                                                                         // <-- Null with no valid project
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Encode a Manifest Object as a Data URL
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Manifest__EncodeAsDataUrl(manifestObject) {
        const jsonText      = JSON.stringify(manifestObject);                                                                       // <-- Serialise to JSON
        return `${MANIFEST_MIME_TYPE}${encodeURIComponent(jsonText)}`;                                                              // <-- Percent-encode into a data URL
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | DOM Injection
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Upsert a Meta Tag by Name
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Manifest__UpsertMetaTag(metaName, metaContent) {
        if (!metaContent) return;                                                                                                   // <-- Never write an empty tag

        let metaElement     = document.querySelector(`meta[name="${metaName}"]`);                                                   // <-- Look for an existing tag

        if (!metaElement) {
            metaElement     = document.createElement('meta');                                                                       // <-- Create when absent
            metaElement.setAttribute('name', metaName);
            document.head.appendChild(metaElement);
        }

        metaElement.setAttribute('content', metaContent);                                                                           // <-- Write or overwrite the value
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Upsert the Apple Touch Icon Link
    // ---------------------------------------------------------------
    // iOS ignores SVG apple-touch-icons. index.html already points at the 192
    // px PNG; this keeps it so if the markup ever changes.
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Manifest__UpsertAppleTouchIcon(iconUrl) {
        if (!iconUrl) return;                                                                                                       // <-- Nothing to point at

        let linkElement     = document.querySelector('link[rel="apple-touch-icon"]');                                               // <-- Look for an existing link

        if (!linkElement) {
            linkElement     = document.createElement('link');                                                                       // <-- Create when absent
            linkElement.setAttribute('rel', 'apple-touch-icon');
            document.head.appendChild(linkElement);
        }

        linkElement.setAttribute('sizes', '192x192');                                                                               // <-- Declare the size explicitly
        linkElement.setAttribute('href', iconUrl);                                                                                  // <-- PNG, not SVG
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Upsert the Manifest Link Element
    // ---------------------------------------------------------------
    // ORDER MATTERS HERE. WebKit fetches a manifest the instant a link with a
    // valid href joins the document, and keeps that one for the life of the
    // page. A new link therefore gets its href BEFORE it is appended, so the
    // only manifest Safari ever meets is the finished per-project one.
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Manifest__UpsertManifestLink(manifestHref) {
        const ownLinkId     = `${MANIFEST_ELEMENT_ID_PREFIX}Link`;                                                                  // <-- Id of the link this module owns
        let linkElement     = document.querySelector('link[rel="manifest"]');                                                       // <-- Look for an existing link

        if (linkElement && linkElement.id !== ownLinkId && linkElement.getAttribute('href')) {
            console.warn('[ProjectVision PWA] A manifest link was already in the page before the builder ran. '                     // <-- Somebody put a static link back
                       + 'Safari has latched on to it and will ignore the project app manifest - remove it from index.html.');
        }

        if (!linkElement) {
            linkElement     = document.createElement('link');                                                                       // <-- Create when absent
            linkElement.setAttribute('rel', 'manifest');
            linkElement.id  = ownLinkId;
            linkElement.setAttribute('href', manifestHref);                                                                         // <-- href first...
            document.head.appendChild(linkElement);                                                                                 // <-- ...then into the document, complete
            return linkElement;
        }

        linkElement.setAttribute('href', manifestHref);                                                                             // <-- Rebuild: Chromium re-reads, Safari does not
        return linkElement;
    }
    // ---------------------------------------------------------------


    // FUNCTION | Fall Back to the Static Manifest File
    // ------------------------------------------------------------
    // Used when the data: URL manifest is blocked by a Content Security Policy
    // manifest-src directive. The static file carries no start_url, so the
    // install opens the page it was installed from, query string and all: the
    // project's hub. Chromium raises no install offer of its own without a
    // start_url, so on this path the install is by the browser menu only.
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Manifest__UseFallbackFile() {
        if (ProjectVision__Pwa__Manifest__UsingFallbackFile) return;                                                                // <-- Already degraded

        const urlHelper     = window.ProjectVision__Pwa__Url || null;                                                               // <-- Absolute URL helper
        if (!urlHelper) return;                                                                                                     // <-- Cannot resolve the file path

        ProjectVision__Pwa__Manifest__UsingFallbackFile = true;                                                                     // <-- Latch, never bounce back
        ProjectVision__Pwa__Manifest__UpsertManifestLink(urlHelper.getFallbackManifestUrl());                                       // <-- Swap the link to the static file
        console.warn('[ProjectVision PWA] Inline manifest unavailable - using the static fallback manifest.');
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Watch for a CSP Block on the Inline Manifest
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Manifest__WatchForCspBlock() {
        if (typeof document === 'undefined' || !document.addEventListener) return;                                                  // <-- Guard non-DOM contexts

        document.addEventListener('securitypolicyviolation', (violationEvent) => {
            if (violationEvent.violatedDirective !== 'manifest-src') return;                                                        // <-- Only manifest blocks
            if (!ProjectVision__Pwa__Manifest__IsWanted()) return;                                                                  // <-- Not ours to replace
            ProjectVision__Pwa__Manifest__UseFallbackFile();                                                                        // <-- Degrade to the static file
        });
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Build and Inject the Project App's Manifest
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Manifest__Apply() {
        if (typeof document === 'undefined') return false;                                                                          // <-- Guard non-DOM contexts
        if (!ProjectVision__Pwa__Manifest__IsWanted()) return false;                                                                // <-- Policy says no, or no project

        try {
            if (ProjectVision__Pwa__Manifest__UsingFallbackFile) return false;                                                      // <-- Latched to the static file

            const manifestObject = ProjectVision__Pwa__Manifest__BuildObject();                                                     // <-- Build for the current project
            if (!manifestObject) return false;                                                                                      // <-- No valid project after all

            ProjectVision__Pwa__Manifest__LastBuiltObject = manifestObject;                                                         // <-- Retain for diagnostics
            const manifestHref  = ProjectVision__Pwa__Manifest__EncodeAsDataUrl(manifestObject);                                    // <-- The inline manifest
            const ownLink       = document.getElementById(`${MANIFEST_ELEMENT_ID_PREFIX}Link`);                                     // <-- The link this module owns, if any
            if (!ownLink || ownLink.getAttribute('href') !== manifestHref) {
                ProjectVision__Pwa__Manifest__UpsertManifestLink(manifestHref);                                                     // <-- Inject, or rebuild when it changed
            }

            const iconUrls      = window.ProjectVision__Pwa__Url.getIconUrls();                                                     // <-- Absolute icon URLs

            ProjectVision__Pwa__Manifest__UpsertAppleTouchIcon(iconUrls.icon192);                                                   // <-- iPhone and iPad Home Screen artwork
            ProjectVision__Pwa__Manifest__UpsertMetaTag('apple-mobile-web-app-capable', 'yes');                                     // <-- iOS standalone launch (older iOS)
            ProjectVision__Pwa__Manifest__UpsertMetaTag('mobile-web-app-capable', 'yes');                                           // <-- Modern equivalent
            ProjectVision__Pwa__Manifest__UpsertMetaTag('apple-mobile-web-app-status-bar-style', MANIFEST_APPLE_STATUS_BAR);
            ProjectVision__Pwa__Manifest__UpsertMetaTag('apple-mobile-web-app-title', manifestObject.short_name);                   // <-- PER-PROJECT iOS Home Screen label
            ProjectVision__Pwa__Manifest__UpsertMetaTag('application-name', manifestObject.short_name);                             // <-- PER-PROJECT Windows and Android label

            return true;                                                                                                            // <-- Inline manifest is live
        } catch (error) {
            console.warn('[ProjectVision PWA] Manifest injection failed:', error);                                                  // <-- Never break the hub's boot
            ProjectVision__Pwa__Manifest__UseFallbackFile();                                                                        // <-- Degrade to the static file
            return false;
        }
    }
    // ---------------------------------------------------------------


    // FUNCTION | Rebuild the Manifest After the Master Index Has Loaded
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Manifest__Refresh() {
        if (ProjectVision__Pwa__Manifest__UsingFallbackFile) return false;                                                          // <-- Static file in force
        return ProjectVision__Pwa__Manifest__Apply();                                                                               // <-- Rebuild with the current context
    }
    // ---------------------------------------------------------------


    // FUNCTION | Read the Last Built Manifest Object (Diagnostic)
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Manifest__GetLastBuilt() {
        return ProjectVision__Pwa__Manifest__LastBuiltObject;                                                                       // <-- For console inspection
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Global Exposure and Bootstrap
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Bootstrap Manifest Injection
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Manifest__Bootstrap() {
        if (typeof window === 'undefined') return;                                                                                  // <-- Guard non-window contexts

        window.ProjectVision__Pwa__Manifest = {                                                                                     // <-- Public API surface
            apply           : ProjectVision__Pwa__Manifest__Apply,
            refresh         : ProjectVision__Pwa__Manifest__Refresh,
            buildObject     : ProjectVision__Pwa__Manifest__BuildObject,
            getLastBuilt    : ProjectVision__Pwa__Manifest__GetLastBuilt,
            useFallbackFile : ProjectVision__Pwa__Manifest__UseFallbackFile,
            isWanted        : ProjectVision__Pwa__Manifest__IsWanted
        };

        ProjectVision__Pwa__Manifest__WatchForCspBlock();                                                                           // <-- Arm the CSP degrade path first

        if (!ProjectVision__Pwa__Manifest__AddressHasFolder()) return;                                                              // <-- Code only: refresh() injects it after the index

        if (document.head) {
            ProjectVision__Pwa__Manifest__Apply();                                                                                  // <-- Head already parsed, inject now
            return;
        }

        document.addEventListener('DOMContentLoaded', ProjectVision__Pwa__Manifest__Apply, { once: true });                         // <-- Otherwise wait for the DOM
    }
    // ---------------------------------------------------------------


    ProjectVision__Pwa__Manifest__Bootstrap();                                                                                      // <-- Kick off bootstrap

// endregion -------------------------------------------------------------------

})();
