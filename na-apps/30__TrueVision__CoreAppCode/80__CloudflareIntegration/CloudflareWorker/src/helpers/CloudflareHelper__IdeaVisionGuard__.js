// =============================================================================
// NOBLE ARCHITECTURE - CLOUDFLARE HELPER - IDEAVISION FOLDER GUARD
// =============================================================================
//
// FILE       : CloudflareHelper__IdeaVisionGuard__.js
// NAMESPACE  : CloudflareWorker.Helper.IdeaVisionGuard
// MODULE     : IdeaVisionGuard
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Bars this Worker from every project's 40__IdeaVision__AppContent/
// CREATED    : 03-Dec-2026
//
// DESCRIPTION:
// - That folder is the public copy of a client's IdeaVision board. Its only
//   writer is the signed na-ideavision-api Worker, for the publisher on
//   Na-Server. This Worker checks no caller, so it must never read, write,
//   copy, move, delete or list there (Adam, 03-Dec-2026: "2. yes").
// - IdeaVisionGuard__Folders__Guarded: the guarded folder names, one list, so
//   another folder is added in one line. Today only 40__IdeaVision__AppContent.
// - isIdeaVisionGuarded(): true for any key, prefix, source or destination
//   holding a guarded folder name, case-insensitively, as sent or after
//   decoding once.
// - guardBucket(): wraps the R2 binding so a call that slips past a route's
//   own check still throws, and list results never show the folder (so a
//   prefix delete built on a list skips it).
// - The same file is in na-truevision-api and na-projectadmin-api (each Worker
//   deploys on its own); keep the two copies identical.
//
// -----
//
// DEVELOPMENT LOG:
// 03-Dec-2026 - Version 0.0.2
// - The guarded folder names are one list constant,
//   IdeaVisionGuard__Folders__Guarded (MANAGER, 03-Dec-2026). No folder added.
//
// 03-Dec-2026 - Version 0.0.1
// - Initial release (IdeaVision public copy on R2, shared decisions section 5).
//
// =============================================================================

// #Region ---
// REGION | Guard Checks
// -----

    // Every folder this Worker must never reach. Add a folder here, in one line.
    export const IdeaVisionGuard__Folders__Guarded = Object.freeze([
        '40__IdeaVision__AppContent'
    ]);

    const IdeaVisionGuard__Folders__Lower = IdeaVisionGuard__Folders__Guarded.map(f => f.toLowerCase());

    function holdsGuardedFolder(text) {
        const lower              = text.toLowerCase();
        return IdeaVisionGuard__Folders__Lower.some(f => lower.includes(f));
    }

    export function isIdeaVisionGuarded(value) {
        if (value === undefined || value === null) {
            return false;
        }
        const text               = String(value);
        if (holdsGuardedFolder(text)) {
            return true;
        }
        try {
            return holdsGuardedFolder(decodeURIComponent(text));
        } catch (error) {
            // Undecodable text: judge it by its raw form only (already checked)
            return false;
        }
    }

    export function ideaVisionGuardResponse() {
        return new Response(JSON.stringify({ error: 'Access denied' }), {
            status               : 403,
            headers              : { 'Content-Type': 'application/json' }
        });
    }

// endregion ----

// #Region ---
// REGION | Guarded R2 Binding
// -----

    function refuse() {
        const error              = new Error('Access denied');
        error.name               = 'IdeaVisionGuardError';
        return error;
    }

    export function guardBucket(bucket) {
        if (!bucket) {
            return bucket;
        }
        return {
            async get(key, options) {
                if (isIdeaVisionGuarded(key)) { throw refuse(); }
                return bucket.get(key, options);
            },
            async head(key) {
                if (isIdeaVisionGuarded(key)) { throw refuse(); }
                return bucket.head(key);
            },
            async put(key, value, options) {
                if (isIdeaVisionGuarded(key)) { throw refuse(); }
                return bucket.put(key, value, options);
            },
            async delete(keys) {
                const list       = Array.isArray(keys) ? keys : [keys];
                if (list.some(isIdeaVisionGuarded)) { throw refuse(); }
                return bucket.delete(keys);
            },
            async list(options) {
                if (options && isIdeaVisionGuarded(options.prefix)) { throw refuse(); }
                const listed     = await bucket.list(options);
                if (!listed || !Array.isArray(listed.objects)) {
                    return listed;
                }
                return Object.assign({}, listed, {
                    objects           : listed.objects.filter(o => !isIdeaVisionGuarded(o.key)),
                    delimitedPrefixes : (listed.delimitedPrefixes || []).filter(p => !isIdeaVisionGuarded(p))
                });
            },
            async createMultipartUpload(key, options) {
                if (isIdeaVisionGuarded(key)) { throw refuse(); }
                return bucket.createMultipartUpload(key, options);
            },
            resumeMultipartUpload(key, uploadId) {
                if (isIdeaVisionGuarded(key)) { throw refuse(); }
                return bucket.resumeMultipartUpload(key, uploadId);
            }
        };
    }

// endregion ----
