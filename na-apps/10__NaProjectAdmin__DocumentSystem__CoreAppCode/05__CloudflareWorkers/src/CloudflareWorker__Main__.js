// =============================================================================
// NOBLE ARCHITECTURE - CLOUDFLARE WORKER MAIN
// =============================================================================
//
// FILE       : CloudflareWorker__Main__.js
// NAMESPACE  : CloudflareWorker.Main
// MODULE     : Main
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Main Cloudflare Worker entry point and request router
// CREATED    : 31-Jan-2026
//
// DESCRIPTION:
// - Routes incoming requests to appropriate handlers
// - Handles CORS preflight requests
// - Provides authentication, signature storage, and R2 access
//
// ENDPOINTS:
// - GET    /health                  - Health check
// - GET    /ip                      - Get client IP address
// - POST   /projectadmin/auth       - Validate project PIN
// - POST   /projectadmin/clientdata - Store encrypted client PII (GDPR)
// - GET    /projectadmin/clientdata - Retrieve decrypted client PII
// - DELETE /projectadmin/clientdata - Delete client PII (GDPR erasure)
// - POST   /projectadmin/project-purge - Purge all project files (R2), ONLY when
//                                        the var PROJECT_PURGE_ENABLED is "true";
//                                        otherwise the unknown-route 404.
//   WARNING: never set PROJECT_PURGE_ENABLED until this Worker checks its
//   caller (the separate PortalSecurity job). Anyone who can reach the Worker
//   could otherwise delete a whole project.
// - GET    /projectadmin/signature-initial-check - Check signature status (session sync)
// - POST   /projectadmin/signature  - Store signature record
// - GET    /projectadmin/signature  - Retrieve signature record
// - DELETE /projectadmin/signature  - Purge signature records for a project
// - POST   /r2/read                 - Read file from R2
// - POST   /r2/write                - Write file to R2
// - POST   /r2/list                 - List files in R2
// - POST   /r2/delete               - Delete file from R2
//
// -----
//
// DEVELOPMENT LOG:
// 03-Dec-2026 - Version 1.3.2
// - Every handler now gets the R2 binding through the IdeaVision guard
//   (helpers/CloudflareHelper__IdeaVisionGuard__.js), not only /r2/ and the
//   purge: /projectadmin/clientdata built a key from the caller's year and
//   projectName and could write inside 40__IdeaVision__AppContent/ (VALIDATOR
//   R4, 03-Dec-2026). A guard refusal that reaches here answers 403.
//
// 03-Dec-2026 - Version 1.3.1
// - /projectadmin/project-purge is off unless PROJECT_PURGE_ENABLED is "true".
//   Unset (the deployed state), it answers exactly as an unknown route (404
//   { error: 'Not Found', path }), as the Worker live since 06-Feb-2026 does,
//   which never had the route (Adam's MANAGER decision, 03-Dec-2026).
// - WARNING: never set PROJECT_PURGE_ENABLED until this Worker checks its
//   caller (the separate PortalSecurity job). Anyone who can reach the Worker
//   could otherwise delete a whole project.
//
// 31-Jan-2026 - Version 1.3.0
// - Added /projectadmin/clientdata endpoint for GDPR-compliant PII storage
// - AES-256-GCM encryption for client personal data
// - Separate storage from public project files
//
// 31-Jan-2026 - Version 1.2.0
// - Fixed CORS to properly check request origin for localhost
// - addCorsHeaders now receives request to check origin
//
// 31-Jan-2026 - Version 1.1.0
// - Renamed from index.js to follow naming conventions
// - Added support for null origin (file:// protocol)
//
// 31-Jan-2026 - Version 1.0.0
// - Initial Stable Release
//   - Request routing
//   - CORS handling
//   - Handler imports
//
// =============================================================================

import { handleAuth } from './handlers/CloudflareHandler__Auth__.js';
import { handleClientData } from './handlers/CloudflareHandler__ClientData__.js';
import { handleSignature } from './handlers/CloudflareHandler__Signature__.js';
import { handleProjectPurge } from './handlers/CloudflareHandler__ProjectPurge__.js';
import { handleSignatureInitialCheck } from './handlers/CloudflareHandler__SignatureFile__InitialCheck__.js';
import { handleR2 } from './handlers/CloudflareHandler__R2__.js';
import { guardBucket } from './helpers/CloudflareHelper__IdeaVisionGuard__.js';

// #Region ---
// REGION | Main Worker Export
// -----

    export default {
        async fetch(request, rawEnv, ctx) {
            // Every handler gets the R2 binding through the IdeaVision guard, so
            // no route, whatever key it builds, can reach 40__IdeaVision__AppContent/
            const env                = Object.assign({}, rawEnv, { R2_BUCKET: guardBucket(rawEnv.R2_BUCKET) });
            // Handle CORS preflight
            if (request.method === 'OPTIONS') {
                return handleCors(request, env);
            }

            const url                = new URL(request.url);
            const path               = url.pathname;

            try {
                // Route requests
                let response;

                // Health check
                if (path === '/health' || path === '/') {
                    response = jsonResponse({ 
                        status           : 'ok', 
                        service          : 'na-projectadmin-api',
                        timestamp        : new Date().toISOString()
                    });
                }

                // Get client IP
                else if (path === '/ip') {
                    const ip         = request.headers.get('CF-Connecting-IP') || 
                                       request.headers.get('X-Real-IP') || 
                                       'Unknown';
                    response = jsonResponse({ ip });
                }

                // Authentication endpoint
                else if (path === '/projectadmin/auth') {
                    response = await handleAuth(request, env);
                }

                // Client data endpoint (GDPR-compliant encrypted PII storage)
                else if (path.startsWith('/projectadmin/clientdata')) {
                    response = await handleClientData(request, env);
                }

                // Project purge endpoint (full R2 delete), off unless enabled.
                // WARNING: never enable it until this Worker checks its caller
                // (the separate PortalSecurity job).
                else if (path.startsWith('/projectadmin/project-purge') && env.PROJECT_PURGE_ENABLED === 'true') {
                    response = await handleProjectPurge(request, env);
                }

                // Signature endpoint
                else if (path.startsWith('/projectadmin/signature-initial-check')) {
                    response = await handleSignatureInitialCheck(request, env);
                }

                // Signature endpoint
                else if (path.startsWith('/projectadmin/signature')) {
                    response = await handleSignature(request, env);
                }

                // R2 operations
                else if (path.startsWith('/r2/')) {
                    response = await handleR2(request, env, path);
                }

                // 404 for unknown routes
                else {
                    response = jsonResponse({ 
                        error            : 'Not Found',
                        path             : path 
                    }, 404);
                }

                // Add CORS headers to response (pass request for origin check)
                return addCorsHeaders(response, request, env);

            } catch (error) {
                if (error && error.name === 'IdeaVisionGuardError') {
                    return addCorsHeaders(jsonResponse({ error: 'Access denied' }, 403), request, env);
                }
                console.error('Worker error:', error);
                return addCorsHeaders(
                    jsonResponse({ 
                        error            : 'Internal Server Error',
                        message          : error.message 
                    }, 500),
                    request,
                    env
                );
            }
        }
    };

// endregion ----

// #Region ---
// REGION | Helper Functions
// -----

    /**
     * Create JSON response with proper headers
     * 
     * @param {Object} data - Response data
     * @param {number} status - HTTP status code (default: 200)
     * @returns {Response} JSON response
     */
    function jsonResponse(data, status = 200) {
        return new Response(JSON.stringify(data), {
            status               : status,
            headers              : { 'Content-Type': 'application/json' }
        });
    }

    /**
     * Handle CORS preflight requests
     * 
     * @param {Request} request - Incoming request
     * @param {Object} env - Environment bindings
     * @returns {Response} CORS preflight response
     */
    function handleCors(request, env) {
        const origin             = request.headers.get('Origin');
        const allowedOrigin      = getAllowedOrigin(origin, env);

        return new Response(null, {
            status               : 204,
            headers              : {
                'Access-Control-Allow-Origin'  : allowedOrigin,
                'Access-Control-Allow-Methods' : 'GET, POST, PUT, DELETE, OPTIONS',
                'Access-Control-Allow-Headers' : 'Content-Type, Authorization',
                'Access-Control-Max-Age'       : '86400'
            }
        });
    }

    /**
     * Add CORS headers to response
     * 
     * @param {Response} response - Response to add headers to
     * @param {Request} request - Original request (to check origin)
     * @param {Object} env - Environment bindings
     * @returns {Response} Response with CORS headers
     */
    function addCorsHeaders(response, request, env) {
        const origin             = request.headers.get('Origin');
        const allowedOrigin      = getAllowedOrigin(origin, env);
        const newHeaders         = new Headers(response.headers);

        newHeaders.set('Access-Control-Allow-Origin', allowedOrigin);
        newHeaders.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
        newHeaders.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');

        return new Response(response.body, {
            status               : response.status,
            statusText           : response.statusText,
            headers              : newHeaders
        });
    }

    /**
     * Get allowed origin based on request
     * Allows localhost for development, configured origin for production
     * 
     * @param {string} requestOrigin - Origin header from request
     * @param {Object} env - Environment bindings
     * @returns {string} Allowed origin value
     */
    function getAllowedOrigin(requestOrigin, env) {
        const configuredOrigin   = env.CORS_ORIGIN;

        // Handle null/missing origin (file:// protocol, same-origin, curl, etc.)
        if (!requestOrigin || requestOrigin === 'null') {
            return '*';
        }

        // Allow localhost for local development (any port)
        if (requestOrigin.includes('localhost') || 
            requestOrigin.includes('127.0.0.1')) {
            return requestOrigin;                                    // <-- Return actual origin
        }

        // In development environment, allow all
        if (env.ENVIRONMENT === 'development') {
            return requestOrigin;
        }

        // Match configured production origin
        if (configuredOrigin && requestOrigin === configuredOrigin) {
            return configuredOrigin;
        }

        // Default: return configured origin or wildcard
        return configuredOrigin || '*';
    }

// endregion ----
