// =============================================================================
// NOBLE ARCHITECTURE - IDEAVISION CLOUDFLARE WORKER MAIN
// =============================================================================
//
// FILE       : CloudflareWorker__Main__.js
// NAMESPACE  : CloudflareWorker.Main
// MODULE     : Main
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : IdeaVision Worker entry point and request router (signed R2 publish)
// CREATED    : 03-Dec-2026
//
// DESCRIPTION:
// - The only writer of every project's 40__IdeaVision__AppContent/ folder in
//   the shared noble-architecture-cdn bucket, for the publisher on Na-Server.
// - Accepts signed PUT and DELETE under /publish/ and nothing else: no GET,
//   no HEAD, no list, no read, no CORS (the Pi is not a browser).
// - Every check lives in CloudflareHandler__R2Publish__.js.
//
// ENDPOINTS:
// - PUT    /publish/<key>     - Write one object (the body is its bytes)
// - DELETE /publish/<key>     - Delete one object
// - DELETE /publish/<prefix>  - Delete every object under one project's
//                               .../40__IdeaVision__AppContent/ (returns a count)
//
// -----
//
// DEVELOPMENT LOG:
// 03-Dec-2026 - Version 0.0.1
// - Initial release, to the contract in Ids__JOB__PublicPresentationR2__
//   SharedDecisions__.md section 4 (Na__IdeaVision 85__EarlyStage__...).
//
// =============================================================================

import { handlePublish, jsonReply } from './handlers/CloudflareHandler__R2Publish__.js';

// #Region ---
// REGION | Main Worker Export
// -----

    export default {
        async fetch(request, env, ctx) {
            try {
                return await handlePublish(request, env);
            } catch (error) {
                // Never echo request content, keys or signatures back
                console.error('IdeaVision Worker error:', error && error.name);
                return jsonReply(false, 'InternalError', 500);
            }
        }
    };

// endregion ----
