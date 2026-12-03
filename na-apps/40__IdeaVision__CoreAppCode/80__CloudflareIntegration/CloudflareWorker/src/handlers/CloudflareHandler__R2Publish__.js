// =============================================================================
// NOBLE ARCHITECTURE - IDEAVISION CLOUDFLARE HANDLER - SIGNED R2 PUBLISH
// =============================================================================
//
// FILE       : CloudflareHandler__R2Publish__.js
// NAMESPACE  : CloudflareWorker.Handler.R2Publish
// MODULE     : R2PublishHandler
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Every check on a publish call, then the one R2 write or delete
// CREATED    : 03-Dec-2026
//
// DESCRIPTION:
// - The contract is Ids__JOB__PublicPresentationR2__SharedDecisions__.md,
//   section 4 (Na__IdeaVision 85__EarlyStage__DevPlanAndResearch). Change it
//   only together with the publisher, through the MANAGER.
// - Checks, in order (shared decisions v4), refusing at the first failure.
//   Nothing reads the body before step 8, so an unsigned caller costs no CPU:
//   1. a valid public key and the R2_BUCKET binding, else 503 NotConfigured;
//   2. the method (PUT or DELETE, 405) and the path (/publish/..., 404);
//   3. the key or prefix against the allow-list, with no %, .., //, \ or ?
//      (400 BadKey);
//   4. X-Ids-Timestamp well formed (400 BadTimestamp) and within 300 s of this
//      Worker's clock, either way (401 StaleTimestamp);
//   5. X-Ids-Content-Sha256 64 lowercase hex (400 BadSha256); a DELETE's must
//      be the empty-body hash;
//   6. the headers only: a PUT's Content-Length a plain decimal (411
//      LengthRequired) within 30 MB for a picture or 8 MB for the JSON (413
//      TooLarge); a DELETE with any Content-Length but 0, or any
//      Transfer-Encoding, 413 TooLarge; a PUT's Content-Type against its
//      extension (415 BadContentType);
//   7. the Ed25519 signature (X-Ids-Signature) with one of the public keys in
//      IDS_PUBLISHER_PUBLIC_KEY, over these five values joined by LF:
//      IdsPublish1, METHOD, key-or-prefix, timestamp, sha256hex (401);
//   8. a PUT streams request.body straight into R2 with sha256 set to the
//      signed header: R2 refuses a body whose hash differs (400 BadSha256) and
//      writes nothing; any other write failure is 502 WriteFailed. The Worker
//      never buffers or hashes a body.
// - Then one write (with contentType and cacheControl) or one delete; a prefix
//   delete lists only its own 40__IdeaVision__AppContent/ folder.
// - Replies carry three-stage keys only, and never echo a key, a signature,
//   a header value or a body.
//
// -----
//
// DEVELOPMENT LOG:
// 03-Dec-2026 - Version 0.0.2
// - Check order to shared decisions v4: configuration first; the size from
//   Content-Length (411 LengthRequired, 413 TooLarge) and the content type
//   from the headers; the signature before any body is read; the body then
//   streamed into R2 with sha256 set, so R2 checks the hash (400 BadSha256,
//   502 WriteFailed). readBodyCapped and sha256Hex removed: a 30 MB hash would
//   pass a Free plan's 10 ms of CPU, and any caller could cause it.
//
// 03-Dec-2026 - Version 0.0.1
// - Initial release.
//
// =============================================================================

// #Region ---
// REGION | Contract Constants
// -----

    export const IdsPublish__Path__Prefix        = '/publish/';
    export const IdsPublish__Signature__Domain   = 'IdsPublish1';
    export const IdsPublish__Clock__WindowSec    = 300;
    export const IdsPublish__Size__MaxPicture    = 30 * 1024 * 1024;
    export const IdsPublish__Size__MaxJson       = 8 * 1024 * 1024;
    export const IdsPublish__Key__MaxLength      = 400;
    export const IdsPublish__Sha256__EmptyBody   = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

    // The allow-list, exactly as the shared decisions write it (v2, 13:44: link-card
    // pictures added, SVG originals dropped, older folder names allowed)
    export const IdsPublish__Key__Pattern        = /^NaProjectPortal\/\d{2}-Projects\/[A-Z]{2}\d{2}[A-Za-z0-9_-]{1,80}\/40__IdeaVision__AppContent\/(IdeaVision__PresentationData__\.json|01__BoardAssets__Images\/(IMG|LNK)_[0-9a-f]{8}__Full__\.(jpg|jpeg|png|webp|gif)|02__BoardAssets__ImagePreviews\/IMG_[0-9a-f]{8}__Preview__\.webp)$/;

    // The prefix form: the same pattern, cut off after 40__IdeaVision__AppContent/
    export const IdsPublish__Prefix__Pattern     = /^NaProjectPortal\/\d{2}-Projects\/[A-Z]{2}\d{2}[A-Za-z0-9_-]{1,80}\/40__IdeaVision__AppContent\/$/;

    const IdsPublish__ContentType__ByExtension  = {
        json                     : 'application/json',
        jpg                      : 'image/jpeg',
        jpeg                     : 'image/jpeg',
        png                      : 'image/png',
        webp                     : 'image/webp',
        gif                      : 'image/gif'
    };

    const IdsPublish__CacheControl__Json        = 'no-cache';
    const IdsPublish__CacheControl__Picture     = 'public, max-age=86400';

// endregion ----

// #Region ---
// REGION | Main Handler
// -----

    export async function handlePublish(request, env) {
        const method             = request.method;

        // 1. Configured at all: a public key and the bucket, before anything else
        const publicKeys         = await loadPublicKeys(env);
        if (publicKeys.length === 0 || !env.R2_BUCKET) {
            return jsonReply(false, 'NotConfigured', 503);
        }

        // 2. The method, then the path
        if (method !== 'PUT' && method !== 'DELETE') {
            return jsonReply(false, 'MethodNotAllowed', 405, { 'Allow': 'PUT, DELETE' });
        }

        const raw                = readRawPath(request.url);
        if (raw === null || !raw.path.startsWith(IdsPublish__Path__Prefix)) {
            return jsonReply(false, 'NotFound', 404);
        }

        // 3. The key or prefix, exactly as it was sent (and as it was signed)
        const rawPath            = raw.path;
        const target             = rawPath.slice(IdsPublish__Path__Prefix.length);
        const kind               = raw.hasQuery ? null : classifyTarget(target, rawPath, request.url);
        if (kind === null || (method === 'PUT' && kind !== 'object')) {
            return jsonReply(false, 'BadKey', 400);
        }

        // 4. The timestamp
        const timestampText      = request.headers.get('X-Ids-Timestamp') || '';
        if (!/^[0-9]{1,12}$/.test(timestampText)) {
            return jsonReply(false, 'BadTimestamp', 400);
        }
        const nowSec             = Math.floor(Date.now() / 1000);
        if (Math.abs(nowSec - Number(timestampText)) > IdsPublish__Clock__WindowSec) {
            return jsonReply(false, 'StaleTimestamp', 401);
        }

        // 5. The sha header (a DELETE signs the empty body)
        const shaText            = request.headers.get('X-Ids-Content-Sha256') || '';
        if (!/^[0-9a-f]{64}$/.test(shaText)) {
            return jsonReply(false, 'BadSha256', 400);
        }
        if (method === 'DELETE' && shaText !== IdsPublish__Sha256__EmptyBody) {
            return jsonReply(false, 'BadSha256', 400);
        }

        // 6. What the headers say the body is, before a byte of it is read
        const lengthText         = request.headers.get('Content-Length');
        const extension          = target.slice(target.lastIndexOf('.') + 1);
        let expectedType         = null;
        if (method === 'PUT') {
            if (lengthText === null || !/^[0-9]{1,12}$/.test(lengthText)) {
                return jsonReply(false, 'LengthRequired', 411);
            }
            const maxBytes       = extension === 'json' ? IdsPublish__Size__MaxJson : IdsPublish__Size__MaxPicture;
            if (Number(lengthText) > maxBytes) {
                return jsonReply(false, 'TooLarge', 413);
            }
            expectedType         = IdsPublish__ContentType__ByExtension[extension];
            const sentType       = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
            if (!expectedType || sentType !== expectedType) {
                return jsonReply(false, 'BadContentType', 415);
            }
        } else if ((lengthText !== null && lengthText.trim() !== '0') || request.headers.get('Transfer-Encoding') !== null) {
            return jsonReply(false, 'TooLarge', 413);
        }

        // 7. The signature, over the five values
        const signatureText      = request.headers.get('X-Ids-Signature') || '';
        const message            = [IdsPublish__Signature__Domain, method, target, timestampText, shaText].join('\n');
        if (!await verifyWithAnyKey(publicKeys, signatureText, message)) {
            return jsonReply(false, 'BadSignature', 401);
        }

        // 8. Only now is the body touched: streamed straight into R2, which
        //    checks it against the signed sha256 and writes nothing on a mismatch
        if (method === 'PUT') {
            const isJson         = extension === 'json';
            try {
                await env.R2_BUCKET.put(target, request.body || new Uint8Array(0), {
                    httpMetadata     : {
                        contentType  : isJson ? 'application/json; charset=utf-8' : expectedType,
                        cacheControl : isJson ? IdsPublish__CacheControl__Json : IdsPublish__CacheControl__Picture
                    },
                    sha256           : shaText
                });
            } catch (error) {
                const text       = String(error && error.message || '');
                if (/checksum|digest|sha-?256|did not match/i.test(text)) {
                    return jsonReply(false, 'BadSha256', 400);
                }
                console.error('IdeaVision publish write failed:', error && error.name);
                return jsonReply(false, 'WriteFailed', 502);
            }
            return jsonReply(true, null, 200);
        }

        if (kind === 'object') {
            await env.R2_BUCKET.delete(target);
            return jsonReply(true, null, 200);
        }

        const deleted            = await deletePrefix(env.R2_BUCKET, target);
        return jsonReply(true, null, 200, null, { IdsPublish__Reply__Deleted: deleted });
    }

// endregion ----

// #Region ---
// REGION | Key Checks
// -----

    /**
     * The path exactly as sent (after the host, before any query or fragment),
     * and whether a query or fragment came with it (a publish call never has one).
     */
    function readRawPath(requestUrl) {
        const match              = /^https?:\/\/[^\/?#]+(\/[^?#]*)?([?#].*)?$/.exec(requestUrl || '');
        if (!match) {
            return null;
        }
        return { path: match[1] || '/', hasQuery: match[2] !== undefined };
    }

    /**
     * 'object' for an allow-listed object key, 'prefix' for one project's
     * 40__IdeaVision__AppContent/ prefix, null for anything else.
     */
    function classifyTarget(target, rawPath, requestUrl) {
        if (!target || target.length > IdsPublish__Key__MaxLength) {
            return null;
        }
        if (target.includes('%') || target.includes('..') || target.includes('//') || target.includes('\\')) {
            return null;
        }
        // The runtime's own reading of the path must agree with the raw one
        let parsedPath;
        try {
            parsedPath           = new URL(requestUrl).pathname;
        } catch (error) {
            return null;
        }
        if (parsedPath !== rawPath) {
            return null;
        }
        if (IdsPublish__Key__Pattern.test(target)) {
            return 'object';
        }
        if (IdsPublish__Prefix__Pattern.test(target)) {
            return 'prefix';
        }
        return null;
    }

// endregion ----

// #Region ---
// REGION | Ed25519 Signature
// -----

    const IdsPublish__KeyCache  = new Map();

    function base64UrlDecode(text) {
        if (!/^[A-Za-z0-9_-]*$/.test(text)) {
            return null;
        }
        const padded             = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4);
        try {
            return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
        } catch (error) {
            return null;
        }
    }

    async function importEd25519(raw) {
        try {
            return { key: await crypto.subtle.importKey('raw', raw, { name: 'Ed25519' }, false, ['verify']),
                     algorithm: { name: 'Ed25519' } };
        } catch (error) {
            // Older Workers runtimes name the algorithm NODE-ED25519
            const legacy         = { name: 'NODE-ED25519', namedCurve: 'NODE-ED25519' };
            return { key: await crypto.subtle.importKey('raw', raw, legacy, false, ['verify']), algorithm: legacy };
        }
    }

    /**
     * The configured public keys, imported once per isolate. A value that is
     * not a 32-byte base64url key is skipped, never reported.
     */
    async function loadPublicKeys(env) {
        const listText           = typeof env.IDS_PUBLISHER_PUBLIC_KEY === 'string' ? env.IDS_PUBLISHER_PUBLIC_KEY : '';
        const keys               = [];
        for (const entry of listText.split(',').map(s => s.trim()).filter(Boolean)) {
            if (!IdsPublish__KeyCache.has(entry)) {
                const raw        = base64UrlDecode(entry);
                let imported     = null;
                if (raw && raw.byteLength === 32) {
                    try { imported = await importEd25519(raw); } catch (error) { imported = null; }
                }
                IdsPublish__KeyCache.set(entry, imported);
            }
            const cached         = IdsPublish__KeyCache.get(entry);
            if (cached) {
                keys.push(cached);
            }
        }
        return keys;
    }

    async function verifyWithAnyKey(publicKeys, signatureText, message) {
        if (!/^[A-Za-z0-9_-]{86}$/.test(signatureText)) {
            return false;
        }
        const signature          = base64UrlDecode(signatureText);
        if (!signature || signature.byteLength !== 64) {
            return false;
        }
        const data               = new TextEncoder().encode(message);
        for (const entry of publicKeys) {
            try {
                if (await crypto.subtle.verify(entry.algorithm, entry.key, signature, data)) {
                    return true;
                }
            } catch (error) {
                // A key that cannot verify counts as no match
            }
        }
        return false;
    }

// endregion ----

// #Region ---
// REGION | Prefix Delete
// -----

    /**
     * Delete every object under one project's 40__IdeaVision__AppContent/.
     * The listing never leaves the prefix, and its keys are never returned.
     * Each page is listed afresh from the start (no cursor), because the page
     * before it has just been deleted; 100 pages is 100,000 objects at most.
     */
    async function deletePrefix(bucket, prefix) {
        let deleted              = 0;
        for (let page = 0; page < 100; page++) {
            const listed         = await bucket.list({ prefix: prefix, limit: 1000 });
            const keys           = listed.objects.map(o => o.key).filter(k => k.startsWith(prefix));
            if (keys.length === 0) {
                break;
            }
            await bucket.delete(keys);
            deleted             += keys.length;
            if (!listed.truncated) {
                break;
            }
        }
        return deleted;
    }

// endregion ----

// #Region ---
// REGION | Replies
// -----

    export function jsonReply(ok, errorCode, status, extraHeaders = null, extraFields = null) {
        const body               = { IdsPublish__Reply__Ok: ok === true };
        if (errorCode) {
            body.IdsPublish__Reply__Error = errorCode;
        }
        if (extraFields) {
            Object.assign(body, extraFields);
        }
        const headers            = {
            'Content-Type'           : 'application/json; charset=utf-8',
            'Cache-Control'          : 'no-store',
            'X-Content-Type-Options' : 'nosniff'
        };
        if (extraHeaders) {
            Object.assign(headers, extraHeaders);
        }
        return new Response(JSON.stringify(body), { status: status, headers: headers });
    }

// endregion ----
