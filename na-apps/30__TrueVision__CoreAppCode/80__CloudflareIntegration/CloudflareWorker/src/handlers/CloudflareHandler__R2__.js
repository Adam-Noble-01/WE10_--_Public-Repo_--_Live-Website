// =============================================================================
// NOBLE ARCHITECTURE - TRUEVISION3D CLOUDFLARE HANDLER - R2 STORAGE
// =============================================================================
//
// FILE       : CloudflareHandler__R2__.js
// NAMESPACE  : CloudflareWorker.Handler.R2
// MODULE     : R2Handler
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Handles R2 bucket read/write/list/delete operations
// CREATED    : 21-Jun-2026
//
// DESCRIPTION:
// - Provides read/write access to project files in the shared R2 CDN bucket.
// - Used by the TrueVision3D Dev menu to persist TrueVision__ProjectData__.json
//   and Presentation Mode scene thumbnails in realtime.
// - All keys are validated against the NaProjectPortal/ prefix for safety.
// - Binary content (thumbnails) is transferred as base64.
//
// -----
//
// DEVELOPMENT LOG:
// 14-Dec-2026 - Version 1.2.0 (TrueVision3D v2.190.23)
// - Live collaboration: a read answers the object's etag and when it was
//   uploaded; a write takes an optional ifMatch (the etag the writer read)
//   and is then made only while R2 still holds that copy: otherwise nothing
//   is written and the answer is 412 { conflict : true, etag } with the etag
//   now there, so the writer reads again and merges. A write answers the
//   new etag. Its metadata keeps only short text values (who wrote, which
//   window, which keys), so a bad value can never fail the write. A write
//   without ifMatch is written as before. Deployed 14-Dec-2026 on Adam's
//   word ("You do both"), through the Cloudflare API as a new version.
//
// 03-Dec-2026 - Version 1.1.1
// - IdeaVision guard: every operation refuses with 403 a key, prefix, source
//   or destination holding 40__IdeaVision__AppContent (any case, also after
//   decoding once), and list results never show that folder. Only the signed
//   na-ideavision-api Worker writes there (shared decisions section 5). The
//   R2 binding is wrapped too (helpers/CloudflareHelper__IdeaVisionGuard__.js),
//   so a call that misses a route check still throws. Other keys unchanged.
//
// 21-Sep-2026 - Version 1.1.0
// - upload: raw bytes straight into a key (PUT /r2/upload?key=...), with the
//   request's Content-Type and an optional Cache-Control, for the pictures
//   placed on Layout Editor sheets. A base64 JSON body costs a third more on
//   the wire and the whole picture as a string in the Worker; this streams.
// - copy: one key to another inside the bucket, type and metadata kept - how
//   a renumbered drawing's pictures follow it to their new document folder
//   without going back up the wire.
// - write: an optional cacheControl is stored on the object, so a picture
//   written through the base64 route (a browser on an older client) is still
//   served as immutable.
//
// 21-Jun-2026 - Version 1.0.0
// - Initial release. Ported from na-projectadmin-api R2 handler.
//
// =============================================================================

    import { isIdeaVisionGuarded, guardBucket } from '../helpers/CloudflareHelper__IdeaVisionGuard__.js';

// #Region ---
// REGION | Main Handler
// -----

    export async function handleR2(request, rawEnv, path) {
        if (!rawEnv.R2_BUCKET) {
            return jsonResponse({ error: 'R2 bucket not configured' }, 500);
        }

        // Every bucket call below goes through the IdeaVision guard
        const env                = Object.assign({}, rawEnv, { R2_BUCKET: guardBucket(rawEnv.R2_BUCKET) });

        const operation          = path.replace('/r2/', '');

        switch (operation) {
            case 'read':
                return await readFromR2(request, env);

            case 'write':
                return await writeToR2(request, env);

            case 'list':
                return await listFromR2(request, env);

            case 'delete':
                return await deleteFromR2(request, env);

            case 'upload':
                return await uploadToR2(request, env);

            case 'copy':
                return await copyInR2(request, env);

            default:
                return jsonResponse({ error: 'Unknown R2 operation' }, 400);
        }
    }

// endregion ----

// #Region ---
// REGION | Read Operation
// -----

    async function readFromR2(request, env) {
        if (request.method !== 'POST') {
            return jsonResponse({ error: 'Method not allowed' }, 405);
        }

        try {
            const body           = await request.json();
            const { key }        = body;

            if (!key) {
                return jsonResponse({ error: 'Key required' }, 400);
            }

            const prefix         = env.R2_PREFIX || 'NaProjectPortal/';
            if (!key.startsWith(prefix) || isIdeaVisionGuarded(key)) {
                return jsonResponse({ error: 'Access denied' }, 403);
            }

            const object         = await env.R2_BUCKET.get(key);

            if (!object) {
                return jsonResponse({
                    error        : 'Not found',
                    key          : key
                }, 404);
            }

            const contentType    = object.httpMetadata?.contentType || 'application/octet-stream';

            const version        = {                                             // <-- Which copy this is: a write sends etag back as ifMatch
                etag             : object.etag || null,
                uploaded         : object.uploaded ? new Date(object.uploaded).toISOString() : null
            };

            if (contentType.includes('json')) {
                const data       = await object.json();
                return jsonResponse(Object.assign({
                    success      : true,
                    key          : key,
                    data         : data,
                    metadata     : object.customMetadata
                }, version));
            } else if (contentType.includes('text')) {
                const text       = await object.text();
                return jsonResponse(Object.assign({
                    success      : true,
                    key          : key,
                    data         : text,
                    metadata     : object.customMetadata
                }, version));
            } else {
                const arrayBuffer = await object.arrayBuffer();
                const base64     = btoa(String.fromCharCode(...new Uint8Array(arrayBuffer)));
                return jsonResponse({
                    success      : true,
                    key          : key,
                    data         : base64,
                    encoding     : 'base64',
                    contentType  : contentType,
                    metadata     : object.customMetadata
                });
            }

        } catch (error) {
            if (error && error.name === 'IdeaVisionGuardError') {
                return jsonResponse({ error: 'Access denied' }, 403);
            }
            console.error('R2 read error:', error);
            return jsonResponse({ error: 'Failed to read from R2' }, 500);
        }
    }

// endregion ----

// #Region ---
// REGION | Write Operation
// -----

    async function writeToR2(request, env) {
        if (request.method !== 'POST') {
            return jsonResponse({ error: 'Method not allowed' }, 405);
        }

        try {
            const body           = await request.json();
            const { key, data, contentType, metadata } = body;

            if (!key || data === undefined) {
                return jsonResponse({ error: 'Key and data required' }, 400);
            }

            const prefix         = env.R2_PREFIX || 'NaProjectPortal/';
            if (!key.startsWith(prefix) || isIdeaVisionGuarded(key)) {
                return jsonResponse({ error: 'Access denied' }, 403);
            }

            let content;
            let httpMetadata     = { contentType: contentType || 'application/json' };
            if (typeof body.cacheControl === 'string' && body.cacheControl) {
                httpMetadata.cacheControl = body.cacheControl.slice(0, 200);
            }

            if (typeof data === 'object') {
                content          = JSON.stringify(data, null, 2);
                httpMetadata.contentType = 'application/json';
            } else if (body.encoding === 'base64') {
                content          = Uint8Array.from(atob(data), c => c.charCodeAt(0));
            } else {
                content          = data;
            }

            const putOptions     = {
                httpMetadata     : httpMetadata,
                customMetadata   : cleanMetadata(metadata)
            };

            // ONLY OVER THE COPY THE WRITER READ | ifMatch is the etag its read answered
            const ifMatch        = (typeof body.ifMatch === 'string') ? body.ifMatch.trim().replace(/^W\//, '').replace(/"/g, '') : '';
            if (ifMatch) {
                putOptions.onlyIf = { etagMatches: ifMatch };
            }

            const written        = await env.R2_BUCKET.put(key, content, putOptions);

            if (written === null) {                                          // <-- R2's answer when onlyIf did not hold: nothing was written
                const current    = await env.R2_BUCKET.head(key);
                console.log('R2 write refused, changed since read:', key);
                return jsonResponse({
                    error        : 'Not written: the file changed on R2 since it was read. Read it again and merge.',
                    conflict     : true,
                    key          : key,
                    etag         : current ? current.etag : null
                }, 412);
            }

            console.log('R2 write:', key);

            return jsonResponse({
                success          : true,
                message          : 'File written successfully',
                key              : key,
                etag             : (written && written.etag) || null
            });

        } catch (error) {
            if (error && error.name === 'IdeaVisionGuardError') {
                return jsonResponse({ error: 'Access denied' }, 403);
            }
            console.error('R2 write error:', error);
            return jsonResponse({ error: 'Failed to write to R2' }, 500);
        }
    }

// endregion ----

// #Region ---
// REGION | Write Metadata
// -----

    // HELPER FUNCTION | Short Text Values Only, So a Bad Value Never Fails a Write
    // ------------------------------------------------------------
    // R2 keeps custom metadata as text, two kilobytes in all. Who wrote a copy
    // (actor), from which window (client) and which keys it changed travel
    // here; anything that is not a short string is left out.
    // ------------------------------------------------------------
    function cleanMetadata(metadata) {
        const out                = {};
        if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
            return out;
        }
        let total                = 0;
        Object.keys(metadata).slice(0, 12).forEach((name) => {
            const value          = metadata[name];
            if (typeof value !== 'string' || !/^[A-Za-z0-9_.-]{1,40}$/.test(name)) {
                return;
            }
            const text           = value.slice(0, 300);
            if (total + name.length + text.length > 1800) {
                return;
            }
            total               += name.length + text.length;
            out[name]            = text;
        });
        return out;
    }

// endregion ----

// #Region ---
// REGION | List Operation
// -----

    async function listFromR2(request, env) {
        if (request.method !== 'POST') {
            return jsonResponse({ error: 'Method not allowed' }, 405);
        }

        try {
            const body           = await request.json();
            const { prefix, limit, cursor } = body;

            const allowedPrefix  = env.R2_PREFIX || 'NaProjectPortal/';
            const searchPrefix   = prefix?.startsWith(allowedPrefix)
                ? prefix
                : `${allowedPrefix}${prefix || ''}`;

            if (isIdeaVisionGuarded(searchPrefix)) {
                return jsonResponse({ error: 'Access denied' }, 403);
            }

            const options        = {
                prefix           : searchPrefix,
                limit            : Math.min(limit || 100, 1000)
            };

            if (cursor) {
                options.cursor   = cursor;
            }

            const listed         = await env.R2_BUCKET.list(options);

            return jsonResponse({
                success          : true,
                objects          : listed.objects.map(obj => ({
                    key          : obj.key,
                    size         : obj.size,
                    uploaded     : obj.uploaded,
                    etag         : obj.etag
                })),
                truncated        : listed.truncated,
                cursor           : listed.cursor
            });

        } catch (error) {
            if (error && error.name === 'IdeaVisionGuardError') {
                return jsonResponse({ error: 'Access denied' }, 403);
            }
            console.error('R2 list error:', error);
            return jsonResponse({ error: 'Failed to list from R2' }, 500);
        }
    }

// endregion ----

// #Region ---
// REGION | Delete Operation
// -----

    async function deleteFromR2(request, env) {
        if (request.method !== 'POST') {
            return jsonResponse({ error: 'Method not allowed' }, 405);
        }

        try {
            const body           = await request.json();
            const { key }        = body;

            if (!key) {
                return jsonResponse({ error: 'Key required' }, 400);
            }

            const prefix         = env.R2_PREFIX || 'NaProjectPortal/';
            if (!key.startsWith(prefix) || isIdeaVisionGuarded(key)) {
                return jsonResponse({ error: 'Access denied' }, 403);
            }

            await env.R2_BUCKET.delete(key);

            console.log('R2 delete:', key);

            return jsonResponse({
                success          : true,
                message          : 'File deleted successfully',
                key              : key
            });

        } catch (error) {
            if (error && error.name === 'IdeaVisionGuardError') {
                return jsonResponse({ error: 'Access denied' }, 403);
            }
            console.error('R2 delete error:', error);
            return jsonResponse({ error: 'Failed to delete from R2' }, 500);
        }
    }

// endregion ----

// #Region ---
// REGION | Upload Operation (raw bytes)
// -----

    async function uploadToR2(request, env) {
        if (request.method !== 'PUT' && request.method !== 'POST') {
            return jsonResponse({ error: 'Method not allowed' }, 405);
        }

        try {
            const url            = new URL(request.url);
            const key            = url.searchParams.get('key');
            const cacheControl   = url.searchParams.get('cacheControl');

            if (!key) {
                return jsonResponse({ error: 'Key required' }, 400);
            }

            const prefix         = env.R2_PREFIX || 'NaProjectPortal/';
            if (!key.startsWith(prefix) || key.includes('..') || isIdeaVisionGuarded(key) || isIdeaVisionGuarded(url.search)) {
                return jsonResponse({ error: 'Access denied' }, 403);
            }
            if (!request.body) {
                return jsonResponse({ error: 'Body required' }, 400);
            }

            const httpMetadata   = { contentType: request.headers.get('Content-Type') || 'application/octet-stream' };
            if (cacheControl) {
                httpMetadata.cacheControl = cacheControl.slice(0, 200);
            }

            const stored         = await env.R2_BUCKET.put(key, request.body, { httpMetadata: httpMetadata });

            console.log('R2 upload:', key, stored ? stored.size : '?');

            return jsonResponse({
                success          : true,
                key              : key,
                size             : stored ? stored.size : null,
                etag             : stored ? stored.etag : null
            });

        } catch (error) {
            if (error && error.name === 'IdeaVisionGuardError') {
                return jsonResponse({ error: 'Access denied' }, 403);
            }
            console.error('R2 upload error:', error);
            return jsonResponse({ error: 'Failed to upload to R2' }, 500);
        }
    }

// endregion ----

// #Region ---
// REGION | Copy Operation (inside the bucket)
// -----

    async function copyInR2(request, env) {
        if (request.method !== 'POST') {
            return jsonResponse({ error: 'Method not allowed' }, 405);
        }

        try {
            const body           = await request.json();
            const { from, to, cacheControl } = body;

            if (!from || !to) {
                return jsonResponse({ error: 'From and to required' }, 400);
            }

            const prefix         = env.R2_PREFIX || 'NaProjectPortal/';
            if (!from.startsWith(prefix) || !to.startsWith(prefix) || from.includes('..') || to.includes('..') || isIdeaVisionGuarded(from) || isIdeaVisionGuarded(to)) {
                return jsonResponse({ error: 'Access denied' }, 403);
            }

            const object         = await env.R2_BUCKET.get(from);
            if (!object) {
                return jsonResponse({ error: 'Not found', key: from }, 404);
            }

            const httpMetadata   = Object.assign({}, object.httpMetadata || {});
            if (typeof cacheControl === 'string' && cacheControl) {
                httpMetadata.cacheControl = cacheControl.slice(0, 200);
            }

            await env.R2_BUCKET.put(to, object.body, {
                httpMetadata     : httpMetadata,
                customMetadata   : object.customMetadata || {}
            });

            console.log('R2 copy:', from, '->', to);

            return jsonResponse({
                success          : true,
                from             : from,
                key              : to
            });

        } catch (error) {
            if (error && error.name === 'IdeaVisionGuardError') {
                return jsonResponse({ error: 'Access denied' }, 403);
            }
            console.error('R2 copy error:', error);
            return jsonResponse({ error: 'Failed to copy in R2' }, 500);
        }
    }

// endregion ----

// #Region ---
// REGION | Helper Functions
// -----

    function jsonResponse(data, status = 200) {
        return new Response(JSON.stringify(data), {
            status               : status,
            headers              : { 'Content-Type': 'application/json' }
        });
    }

// endregion ----
