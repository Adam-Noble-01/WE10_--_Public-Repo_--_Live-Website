// =============================================================================
// NOBLE ARCHITECTURE - IDEAVISION WORKER TESTS - SIGNED R2 PUBLISH
// =============================================================================
//
// FILE       : CloudflareTest__R2Publish__.mjs
// NAMESPACE  : CloudflareWorker.Test.R2Publish
// MODULE     : R2PublishTest
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Proves na-ideavision-api against the shared decisions, section 4
// CREATED    : 03-Dec-2026
//
// DESCRIPTION:
// - Runs the real Worker module against a fake R2 bucket with a fresh Ed25519
//   test key (made here, never stored). Covers the good calls, every refusal
//   in the contract's order, and that no refused call ever reaches R2.
// - Look-alike keys are sent twice: through a real Request (whose URL the
//   runtime normalises) and as the raw URL string, as the edge may pass it on.
// - Run: node tests/CloudflareTest__R2Publish__.mjs (or tests/CloudflareTest__RunAll__.mjs)
//
// -----
//
// DEVELOPMENT LOG:
// 03-Dec-2026 - Version 0.0.3
// - The Publisher WORKER's two Ed25519 test vectors (its own code, both of its
//   backends agreeing), run through this Worker with the clock pinned to the
//   vectors' timestamp: the PUT and the prefix DELETE are accepted as sent,
//   and one changed byte in each is refused. The seed is the public test seed
//   0x00 to 0x1f: its key lives in this file only, never in a deployment.
//
// 03-Dec-2026 - Version 0.0.2
// - Shared decisions v4: every PUT sends Content-Length; 411 and 413 from the
//   headers alone; an unsigned or oversize body is never pulled; a body that
//   differs from the signed sha is refused by R2 (400, nothing stored); any
//   other write failure is 502; NotConfigured comes before the method.
//
// 03-Dec-2026 - Version 0.0.1
// - Initial release.
//
// =============================================================================

import Worker from '../src/CloudflareWorker__Main__.js';
import { FakeR2Bucket, makeSuite, expect, readJson } from './CloudflareTest__FakeR2__.mjs';

// #Region ---
// REGION | Keys and Signing
// -----

    const BASE                   = 'https://na-ideavision-api.adam-fb3.workers.dev';
    const PREFIX                 = 'NaProjectPortal/26-Projects/SK02__AscottGardens/40__IdeaVision__AppContent/';
    const KEY_JSON               = PREFIX + 'IdeaVision__PresentationData__.json';
    const KEY_FULL               = PREFIX + '01__BoardAssets__Images/IMG_3f9a2c1b__Full__.jpg';
    const KEY_LINK               = PREFIX + '01__BoardAssets__Images/LNK_0a1b2c3d__Full__.png';
    const KEY_PREVIEW            = PREFIX + '02__BoardAssets__ImagePreviews/IMG_3f9a2c1b__Preview__.webp';
    const EMPTY_SHA              = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

    function b64url(bytes) {
        return Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    async function sha256Hex(bytes) {
        const d                  = await crypto.subtle.digest('SHA-256', bytes);
        return Array.from(new Uint8Array(d), b => b.toString(16).padStart(2, '0')).join('');
    }

    async function makeKeyPair() {
        const pair               = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
        const raw                = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
        return { privateKey: pair.privateKey, publicText: b64url(raw) };
    }

    async function sign(privateKey, method, target, ts, sha) {
        const msg                = ['IdsPublish1', method, target, String(ts), sha].join('\n');
        const sig                = await crypto.subtle.sign({ name: 'Ed25519' }, privateKey, new TextEncoder().encode(msg));
        return b64url(new Uint8Array(sig));
    }

    const now                    = () => Math.floor(Date.now() / 1000);

// endregion ----

// #Region ---
// REGION | Request Builders
// -----

    /**
     * A signed call. opts overrides any part: ts, sha, sig, signTarget,
     * signMethod, contentType, body, rawUrl, useRaw, signer, contentLength
     * (a string, or null for none; default the body's length on a PUT),
     * extraHeaders, stream (a ReadableStream sent as the raw body, unread).
     */
    async function call(env, key, method, opts = {}) {
        const body               = opts.body !== undefined ? opts.body : (method === 'PUT' ? new TextEncoder().encode('{"a":1}') : new Uint8Array(0));
        const ts                 = opts.ts !== undefined ? opts.ts : now();
        const sha                = opts.sha !== undefined ? opts.sha : await sha256Hex(body);
        const signer             = opts.signer || env.__signer;
        const sig                = opts.sig !== undefined ? opts.sig
                                 : await sign(signer, opts.signMethod || method, opts.signTarget !== undefined ? opts.signTarget : key, ts, sha);
        const headers            = new Headers({ 'X-Ids-Timestamp': String(ts), 'X-Ids-Content-Sha256': sha, 'X-Ids-Signature': sig });
        const contentType        = opts.contentType !== undefined ? opts.contentType : contentTypeFor(key);
        if (method === 'PUT' && contentType) {
            headers.set('Content-Type', contentType);
        }
        const contentLength      = opts.contentLength !== undefined ? opts.contentLength
                                 : (method === 'PUT' || body.byteLength > 0 ? String(body.byteLength) : null);
        if (contentLength !== null) {
            headers.set('Content-Length', contentLength);
        }
        for (const [name, value] of Object.entries(opts.extraHeaders || {})) {
            headers.set(name, value);
        }
        if (opts.stream) {
            return Worker.fetch({ method, url: opts.rawUrl || (BASE + '/publish/' + key), headers, body: opts.stream }, env, {});
        }
        const url                = opts.rawUrl || (BASE + '/publish/' + key);
        const hasBody            = method === 'PUT' || (opts.body !== undefined && body.byteLength > 0);
        if (opts.useRaw) {
            const carrier        = new Request(BASE + '/carrier', { method: hasBody ? 'PUT' : 'GET', body: hasBody ? body : undefined });
            const raw            = { method, url, headers, body: hasBody ? carrier.body : null };
            return Worker.fetch(raw, env, {});
        }
        return Worker.fetch(new Request(url, { method, headers, body: hasBody ? body : undefined }), env, {});
    }

    function contentTypeFor(key) {
        const ext                = key.slice(key.lastIndexOf('.') + 1);
        return { json: 'application/json', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' }[ext] || 'application/octet-stream';
    }

    async function expectRefused(response, status, code, bucket, callsBefore) {
        const json               = await readJson(response);
        expect(response.status === status, `status ${response.status}, wanted ${status} (${JSON.stringify(json)})`);
        expect(json.IdsPublish__Reply__Ok === false, 'Ok should be false');
        expect(json.IdsPublish__Reply__Error === code, `error ${json.IdsPublish__Reply__Error}, wanted ${code}`);
        const writes             = bucket.calls.slice(callsBefore).filter(c => c.op !== 'list' && c.op !== 'get');
        expect(writes.length === 0, 'a refused call reached R2: ' + JSON.stringify(writes));
        expect(!/IdsPublish1|[A-Za-z0-9_-]{43}/.test(JSON.stringify(json)), 'reply echoes key material');
    }

// endregion ----

// #Region ---
// REGION | The Tests
// -----

    export async function runR2PublishTests() {
        const suite              = makeSuite('na-ideavision-api (signed R2 publish)');
        const pair               = await makeKeyPair();
        const other              = await makeKeyPair();
        const bucket             = new FakeR2Bucket();
        const env                = { R2_BUCKET: bucket, IDS_PUBLISHER_PUBLIC_KEY: pair.publicText, __signer: pair.privateKey };

        // ---- Good calls
        await suite.check('good PUT of the JSON: 200, stored with no-cache and JSON type', async () => {
            const r              = await call(env, KEY_JSON, 'PUT');
            const j              = await readJson(r);
            expect(r.status === 200 && j.IdsPublish__Reply__Ok === true, JSON.stringify(j));
            const o              = bucket.objects.get(KEY_JSON);
            expect(o && o.httpMetadata.cacheControl === 'no-cache', 'cacheControl');
            expect(o.httpMetadata.contentType.startsWith('application/json'), 'contentType');
        });
        await suite.check('good PUT of a full picture, a link-card picture and a preview: public, max-age=86400', async () => {
            for (const k of [KEY_FULL, KEY_LINK, KEY_PREVIEW]) {
                const r          = await call(env, k, 'PUT', { body: new Uint8Array([1, 2, 3, 4]) });
                expect(r.status === 200, k + ' ' + r.status);
                expect(bucket.objects.get(k).httpMetadata.cacheControl === 'public, max-age=86400', 'cache ' + k);
                expect(bucket.objects.get(k).httpMetadata.contentType === contentTypeFor(k), 'type ' + k);
            }
        });
        await suite.check('good DELETE of one object', async () => {
            const r              = await call(env, KEY_PREVIEW, 'DELETE');
            expect(r.status === 200 && !bucket.objects.has(KEY_PREVIEW), 'not deleted');
        });
        await suite.check('good prefix DELETE: deletes only its own 40__ folder and returns a count', async () => {
            const neighbour      = 'NaProjectPortal/26-Projects/SK02__AscottGardens/30__TrueVision__AppContent/TrueVision__ProjectData__.json';
            const otherProject   = 'NaProjectPortal/26-Projects/SK03__Other/40__IdeaVision__AppContent/IdeaVision__PresentationData__.json';
            const lookalike      = 'NaProjectPortal/26-Projects/SK02__AscottGardens/40__IdeaVision__AppContentX/keep.json';
            bucket.seed(neighbour, '{}');
            bucket.seed(otherProject, '{}');
            bucket.seed(lookalike, '{}');
            for (let i = 0; i < 1205; i++) {
                bucket.seed(PREFIX + '01__BoardAssets__Images/IMG_' + i.toString(16).padStart(8, '0') + '__Full__.jpg', 'x');
            }
            const r              = await call(env, PREFIX, 'DELETE');
            const j              = await readJson(r);
            expect(r.status === 200 && j.IdsPublish__Reply__Ok === true, JSON.stringify(j));
            expect(j.IdsPublish__Reply__Deleted === 1205 + 3, 'count ' + j.IdsPublish__Reply__Deleted);
            expect([...bucket.objects.keys()].every(k => !k.startsWith(PREFIX)), 'prefix not empty');
            expect(bucket.objects.has(neighbour) && bucket.objects.has(otherProject) && bucket.objects.has(lookalike), 'deleted outside its folder');
            expect(!/IMG_/.test(JSON.stringify(j)), 'reply lists keys');
        });
        await suite.check('older folder names are allowed (SB03_-_Patterdale-Close)', async () => {
            const k              = 'NaProjectPortal/25-Projects/SB03_-_Patterdale-Close/40__IdeaVision__AppContent/IdeaVision__PresentationData__.json';
            const r              = await call(env, k, 'PUT');
            expect(r.status === 200, 'status ' + r.status);
        });
        await suite.check('a second configured key (rotation or a test key) is accepted', async () => {
            const env2           = Object.assign({}, env, { IDS_PUBLISHER_PUBLIC_KEY: 'not-a-key, ' + other.publicText + ' , ' + pair.publicText });
            const r              = await call(env2, KEY_JSON, 'PUT', { signer: other.privateKey });
            expect(r.status === 200, 'status ' + r.status);
        });

        // ---- 1. Method and path
        for (const m of ['GET', 'HEAD', 'POST', 'OPTIONS', 'PATCH']) {
            await suite.check(`${m} is refused with 405 and no CORS headers`, async () => {
                const before     = bucket.calls.length;
                const r          = await Worker.fetch(new Request(BASE + '/publish/' + KEY_JSON, { method: m, headers: { Origin: 'https://evil.example' } }), env, {});
                expect(r.status === 405, 'status ' + r.status);
                expect(!r.headers.has('Access-Control-Allow-Origin'), 'CORS header present');
                expect(bucket.calls.length === before, 'reached R2');
            });
        }
        await suite.check('another path is 404 NotFound', async () => {
            const before         = bucket.calls.length;
            await expectRefused(await call(env, KEY_JSON, 'PUT', { rawUrl: BASE + '/r2/write' }), 404, 'NotFound', bucket, before);
            await expectRefused(await call(env, KEY_JSON, 'PUT', { rawUrl: BASE + '/' }), 404, 'NotFound', bucket, before);
        });
        await suite.check('PUT to a prefix is BadKey', async () => {
            const before         = bucket.calls.length;
            await expectRefused(await call(env, PREFIX, 'PUT'), 400, 'BadKey', bucket, before);
        });

        // ---- 2. Look-alike keys, signed for exactly what is sent
        const lookalikes         = {
            'a %2F in the key'                  : PREFIX.replace('40__', '%2F40__') + 'IdeaVision__PresentationData__.json',
            'an encoded slash inside the file'  : PREFIX + '01__BoardAssets__Images%2FIMG_3f9a2c1b__Full__.jpg',
            '.. in the key'                     : PREFIX + '../30__TrueVision__AppContent/TrueVision__ProjectData__.json',
            '.. hidden as %2E%2E'               : PREFIX + '%2E%2E/30__TrueVision__AppContent/x.json',
            '// in the key'                     : 'NaProjectPortal/26-Projects//SK02__AscottGardens/40__IdeaVision__AppContent/IdeaVision__PresentationData__.json',
            'a backslash'                       : PREFIX + '01__BoardAssets__Images\\IMG_3f9a2c1b__Full__.jpg',
            'upper-case hex in the id'          : PREFIX + '01__BoardAssets__Images/IMG_3F9A2C1B__Full__.jpg',
            'an extra segment'                  : PREFIX + '01__BoardAssets__Images/extra/IMG_3f9a2c1b__Full__.jpg',
            'the folder under a non-project path': 'NaProjectPortal/Logs/40__IdeaVision__AppContent/IdeaVision__PresentationData__.json',
            'the folder outside NaProjectPortal': 'NaApps/26-Projects/SK02__AscottGardens/40__IdeaVision__AppContent/IdeaVision__PresentationData__.json',
            'the folder one level too deep'     : 'NaProjectPortal/26-Projects/SK02__AscottGardens/x/40__IdeaVision__AppContent/IdeaVision__PresentationData__.json',
            'a wrong extension'                 : PREFIX + '01__BoardAssets__Images/IMG_3f9a2c1b__Full__.exe',
            'an SVG original (dropped in v2)'   : PREFIX + '01__BoardAssets__Images/IMG_3f9a2c1b__Full__.svg',
            'an HTML file'                      : PREFIX + 'index.html',
            'the JSON in a picture folder'      : PREFIX + '01__BoardAssets__Images/IdeaVision__PresentationData__.json',
            'a preview that is not webp'        : PREFIX + '02__BoardAssets__ImagePreviews/IMG_3f9a2c1b__Preview__.jpg',
            'a link-card preview'               : PREFIX + '02__BoardAssets__ImagePreviews/LNK_3f9a2c1b__Preview__.webp',
            'a seven-hex id'                    : PREFIX + '01__BoardAssets__Images/IMG_3f9a2c1__Full__.jpg',
            'the original file name kept'       : PREFIX + '01__BoardAssets__Images/IMG_3f9a2c1b__Kitchen__.jpg',
            'a lower-case project code'         : 'NaProjectPortal/26-Projects/sk02__AscottGardens/40__IdeaVision__AppContent/IdeaVision__PresentationData__.json',
            'a three-digit year'                : 'NaProjectPortal/226-Projects/SK02__AscottGardens/40__IdeaVision__AppContent/IdeaVision__PresentationData__.json',
            'a trailing slash on an object'     : KEY_JSON + '/',
            'the prefix without its slash'      : PREFIX.slice(0, -1),
            'a dot segment'                     : PREFIX + './IdeaVision__PresentationData__.json',
            'a unicode look-alike digit'        : 'NaProjectPortal/2٢-Projects/SK02__AscottGardens/40__IdeaVision__AppContent/IdeaVision__PresentationData__.json',
            'a query string'                    : null
        };
        for (const [label, key] of Object.entries(lookalikes)) {
            await suite.check(`look-alike refused (${label}), raw and through Request`, async () => {
                for (const useRaw of [true, false]) {
                    for (const method of ['PUT', 'DELETE']) {
                        const before = bucket.calls.length;
                        const target = key === null ? KEY_JSON + '?x=1' : key;
                        const r      = await call(env, target, method, { useRaw, rawUrl: BASE + '/publish/' + target });
                        const j      = await readJson(r);
                        expect(r.status >= 400 && j.IdsPublish__Reply__Ok === false, `${method} raw=${useRaw}: status ${r.status} ${JSON.stringify(j)}`);
                        expect(bucket.calls.slice(before).filter(c => c.op !== 'list').length === 0, `${method} raw=${useRaw} reached R2`);
                        if (useRaw) {
                            expect(j.IdsPublish__Reply__Error === 'BadKey' || j.IdsPublish__Reply__Error === 'NotFound', `${method} raw: ${j.IdsPublish__Reply__Error}`);
                        }
                    }
                }
            });
        }

        // ---- 3. Timestamps
        await suite.check('a stale timestamp (301 s old) is StaleTimestamp', async () => {
            const before         = bucket.calls.length;
            await expectRefused(await call(env, KEY_JSON, 'PUT', { ts: now() - 301 }), 401, 'StaleTimestamp', bucket, before);
        });
        await suite.check('a future timestamp (301 s ahead) is StaleTimestamp', async () => {
            const before         = bucket.calls.length;
            await expectRefused(await call(env, KEY_JSON, 'PUT', { ts: now() + 301 }), 401, 'StaleTimestamp', bucket, before);
        });
        await suite.check('a timestamp 290 s old is still accepted', async () => {
            const r              = await call(env, KEY_JSON, 'PUT', { ts: now() - 290 });
            expect(r.status === 200, 'status ' + r.status);
        });
        await suite.check('a malformed timestamp is BadTimestamp', async () => {
            const before         = bucket.calls.length;
            await expectRefused(await call(env, KEY_JSON, 'PUT', { ts: '1.7e9' }), 400, 'BadTimestamp', bucket, before);
            await expectRefused(await call(env, KEY_JSON, 'PUT', { ts: '' }), 400, 'BadTimestamp', bucket, before);
        });

        // ---- 4. Body hash and size
        await suite.check('a body that differs from the signed sha: R2 refuses it, 400 BadSha256, nothing stored', async () => {
            const b              = new FakeR2Bucket();
            const envB           = Object.assign({}, env, { R2_BUCKET: b });
            const body           = new TextEncoder().encode('{"tampered":true}');
            const signedSha      = await sha256Hex(new TextEncoder().encode('{"a":1}'));
            const r              = await call(envB, KEY_JSON, 'PUT', { body, sha: signedSha });
            const j              = await readJson(r);
            expect(r.status === 400 && j.IdsPublish__Reply__Error === 'BadSha256', r.status + ' ' + JSON.stringify(j));
            expect(b.objects.size === 0, 'stored anyway');
            expect(!/checksum|SHA-256/i.test(JSON.stringify(j)), 'R2 message echoed');
        });
        await suite.check('any other write failure is 502 WriteFailed, the message never echoed', async () => {
            const b              = new FakeR2Bucket();
            b.failPutWith        = 'internal storage error near NaProjectPortal/secret';
            const r              = await call(Object.assign({}, env, { R2_BUCKET: b }), KEY_JSON, 'PUT');
            const j              = await readJson(r);
            expect(r.status === 502 && j.IdsPublish__Reply__Error === 'WriteFailed', r.status + ' ' + JSON.stringify(j));
            expect(!/storage|NaProjectPortal/.test(JSON.stringify(j)), 'error echoed');
        });
        await suite.check('an upper-case or short sha is BadSha256', async () => {
            const before         = bucket.calls.length;
            const body           = new TextEncoder().encode('{"a":1}');
            await expectRefused(await call(env, KEY_JSON, 'PUT', { body, sha: (await sha256Hex(body)).toUpperCase() }), 400, 'BadSha256', bucket, before);
            await expectRefused(await call(env, KEY_JSON, 'PUT', { body, sha: 'abc' }), 400, 'BadSha256', bucket, before);
        });
        await suite.check('a DELETE carrying a body (signed over the empty sha) is 413 TooLarge', async () => {
            const before         = bucket.calls.length;
            await expectRefused(await call(env, KEY_FULL, 'DELETE', { body: new Uint8Array([1]), sha: EMPTY_SHA }), 413, 'TooLarge', bucket, before);
        });
        await suite.check('a DELETE with Content-Length 5, or any Transfer-Encoding, is 413 TooLarge', async () => {
            const before         = bucket.calls.length;
            await expectRefused(await call(env, KEY_FULL, 'DELETE', { contentLength: '5' }), 413, 'TooLarge', bucket, before);
            await expectRefused(await call(env, KEY_FULL, 'DELETE', { useRaw: true, extraHeaders: { 'Transfer-Encoding': 'chunked' } }), 413, 'TooLarge', bucket, before);
            const ok             = await call(env, KEY_FULL, 'DELETE', { contentLength: '0' });
            expect(ok.status === 200, 'Content-Length 0 refused: ' + ok.status);
        });
        await suite.check('a DELETE whose sha is not the empty-body hash is 400 BadSha256', async () => {
            const before         = bucket.calls.length;
            await expectRefused(await call(env, KEY_FULL, 'DELETE', { sha: await sha256Hex(new Uint8Array([1])) }), 400, 'BadSha256', bucket, before);
        });
        await suite.check('a PUT with no Content-Length, or a non-decimal one, is 411 LengthRequired', async () => {
            const before         = bucket.calls.length;
            await expectRefused(await call(env, KEY_JSON, 'PUT', { useRaw: true, contentLength: null }), 411, 'LengthRequired', bucket, before);
            for (const bad of ['1e3', '-1', '0x10', '7.0', '']) {
                await expectRefused(await call(env, KEY_JSON, 'PUT', { useRaw: true, contentLength: bad }), 411, 'LengthRequired', bucket, before);
            }
        });
        function watchedStream() {
            const state          = { pulled: false };
            state.stream         = new ReadableStream({ pull(controller) { state.pulled = true; controller.enqueue(new Uint8Array(4)); controller.close(); } }, { highWaterMark: 0 });
            return state;
        }
        await suite.check('an unsigned PUT is refused 401 and its body is never read', async () => {
            const before         = bucket.calls.length;
            const w              = watchedStream();
            await expectRefused(await call(env, KEY_FULL, 'PUT', { stream: w.stream, contentLength: '4', sig: 'A'.repeat(86) }), 401, 'BadSignature', bucket, before);
            expect(w.pulled === false, 'the body was read');
        });
        await suite.check('an oversize Content-Length is 413 from the header alone, the body never read', async () => {
            const before         = bucket.calls.length;
            for (const [k, size] of [[KEY_FULL, 30 * 1024 * 1024 + 1], [KEY_JSON, 8 * 1024 * 1024 + 1]]) {
                const w          = watchedStream();
                await expectRefused(await call(env, k, 'PUT', { stream: w.stream, contentLength: String(size) }), 413, 'TooLarge', bucket, before);
                expect(w.pulled === false, 'the body was read for ' + size);
            }
        });
        await suite.check('a signed PUT streams its body into R2 (no buffering in the Worker)', async () => {
            const b              = new FakeR2Bucket();
            const w              = watchedStream();
            const sha            = await sha256Hex(new Uint8Array(4));
            const r              = await call(Object.assign({}, env, { R2_BUCKET: b }), KEY_FULL, 'PUT', { stream: w.stream, contentLength: '4', sha });
            expect(r.status === 200 && w.pulled === true && b.objects.get(KEY_FULL).bytes.byteLength === 4, 'status ' + r.status);
        });
        await suite.check('NotConfigured comes first: a GET to an unconfigured Worker is 503', async () => {
            for (const v of [{ IDS_PUBLISHER_PUBLIC_KEY: '' }, { R2_BUCKET: undefined }]) {
                const r          = await Worker.fetch(new Request(BASE + '/publish/' + KEY_JSON, { method: 'GET' }), Object.assign({}, env, v), {});
                const j          = await readJson(r);
                expect(r.status === 503 && j.IdsPublish__Reply__Error === 'NotConfigured', r.status + ' ' + JSON.stringify(j));
            }
        });
        await suite.check('an oversize picture (30 MB + 1) is TooLarge', async () => {
            const before         = bucket.calls.length;
            await expectRefused(await call(env, KEY_FULL, 'PUT', { body: new Uint8Array(4), contentLength: String(30 * 1024 * 1024 + 1), useRaw: true }), 413, 'TooLarge', bucket, before);
        });
        await suite.check('an oversize JSON (8 MB + 1) is TooLarge, a 30 MB picture is fine', async () => {
            const before         = bucket.calls.length;
            await expectRefused(await call(env, KEY_JSON, 'PUT', { body: new Uint8Array(4), contentLength: String(8 * 1024 * 1024 + 1), useRaw: true }), 413, 'TooLarge', bucket, before);
            const r              = await call(env, KEY_FULL, 'PUT', { body: new Uint8Array(30 * 1024 * 1024) });
            expect(r.status === 200, 'a 30 MB picture: ' + r.status);
        });

        // ---- 5. Signatures
        await suite.check('a bad signature is BadSignature', async () => {
            const before         = bucket.calls.length;
            await expectRefused(await call(env, KEY_JSON, 'PUT', { sig: 'A'.repeat(86) }), 401, 'BadSignature', bucket, before);
            await expectRefused(await call(env, KEY_JSON, 'PUT', { sig: '' }), 401, 'BadSignature', bucket, before);
            await expectRefused(await call(env, KEY_JSON, 'PUT', { sig: 'not base64url!' }), 401, 'BadSignature', bucket, before);
        });
        await suite.check('a signature from another key is BadSignature', async () => {
            const before         = bucket.calls.length;
            await expectRefused(await call(env, KEY_JSON, 'PUT', { signer: other.privateKey }), 401, 'BadSignature', bucket, before);
        });
        await suite.check('a signature made for another method is BadSignature (a PUT signature cannot delete)', async () => {
            const before         = bucket.calls.length;
            await expectRefused(await call(env, KEY_JSON, 'DELETE', { signMethod: 'PUT' }), 401, 'BadSignature', bucket, before);
        });
        await suite.check('a signature made for another key or for the prefix is BadSignature', async () => {
            const before         = bucket.calls.length;
            await expectRefused(await call(env, KEY_FULL, 'PUT', { signTarget: KEY_PREVIEW }), 401, 'BadSignature', bucket, before);
            await expectRefused(await call(env, PREFIX, 'DELETE', { signTarget: KEY_JSON }), 401, 'BadSignature', bucket, before);
        });
        await suite.check('a signature made for another timestamp is BadSignature', async () => {
            const before         = bucket.calls.length;
            const ts             = now();
            const body           = new TextEncoder().encode('{"a":1}');
            const sha            = await sha256Hex(body);
            const sig            = await sign(pair.privateKey, 'PUT', KEY_JSON, ts - 1, sha);
            await expectRefused(await call(env, KEY_JSON, 'PUT', { body, ts, sha, sig }), 401, 'BadSignature', bucket, before);
        });
        await suite.check('no configured key is NotConfigured (503), never open', async () => {
            const before         = bucket.calls.length;
            for (const v of ['', undefined, 'garbage', 'AAAA']) {
                const env3       = Object.assign({}, env, { IDS_PUBLISHER_PUBLIC_KEY: v });
                await expectRefused(await call(env3, KEY_JSON, 'PUT'), 503, 'NotConfigured', bucket, before);
            }
        });

        // ---- 6. Content type
        await suite.check('a wrong content type is BadContentType', async () => {
            const before         = bucket.calls.length;
            await expectRefused(await call(env, KEY_FULL, 'PUT', { contentType: 'text/html' }), 415, 'BadContentType', bucket, before);
            await expectRefused(await call(env, KEY_JSON, 'PUT', { contentType: 'image/svg+xml' }), 415, 'BadContentType', bucket, before);
            await expectRefused(await call(env, KEY_PREVIEW, 'PUT', { contentType: 'image/png' }), 415, 'BadContentType', bucket, before);
            await expectRefused(await call(env, KEY_FULL, 'PUT', { contentType: '' }), 415, 'BadContentType', bucket, before);
        });
        await suite.check('a charset parameter on the JSON is accepted', async () => {
            const r              = await call(env, KEY_JSON, 'PUT', { contentType: 'application/json; charset=utf-8' });
            expect(r.status === 200, 'status ' + r.status);
        });

        // ---- The Publisher's own test vectors (TEST KEY ONLY: public seed 0x00..0x1f)
        const VECTOR             = {
            publicKey            : 'A6EHv_POEL4dcN0Y50vAmWfk1jCbpQ1fHdyGZBJVMbg',
            ts                   : '1764756000',
            body                 : '{"IdsTest":1}',
            sha                  : 'd382c021c377f92a54285a1df84ae25d3ad2bae8aaff63ceb10c77828df2e55f',
            putSig               : '5iGfmxRjwxLQNhQ4OToNkEf9qWlutA0cqlnZKZRJXzq3jP0oFSPkAoJhV6ZZdJ8Fp-I83GskFUIu_3B5D9SiAg',
            deleteSig            : 'Tw9YhzkSUmNkNOHEU5vY6QbSuj7oGDu_KcQ_0xa89PEUbwkVlVqRIhTtumCdsVWe3AFMj1d8-ACRVcOCVAS0BA'
        };
        async function withPinnedClock(fn) {
            const realNow        = Date.now;
            Date.now             = () => Number(VECTOR.ts) * 1000 + 5000;
            try { return await fn(); } finally { Date.now = realNow; }
        }
        function vectorRequest(method, key, sig, overrides = {}) {
            const headers        = { 'X-Ids-Timestamp': VECTOR.ts, 'X-Ids-Content-Sha256': overrides.sha || (method === 'PUT' ? VECTOR.sha : EMPTY_SHA), 'X-Ids-Signature': sig, 'User-Agent': 'IdeaSpace-IdeaVisionPublisher/0.0.1' };
            const body           = method === 'PUT' ? new TextEncoder().encode(overrides.body || VECTOR.body) : undefined;
            if (method === 'PUT') {
                headers['Content-Type']   = 'application/json';
                headers['Content-Length'] = String(body.byteLength);
            }
            return new Request(BASE + '/publish/' + key, { method, headers, body });
        }
        await suite.check('Publisher vector 1: the signed PUT is accepted and stored as sent', async () => {
            const b              = new FakeR2Bucket();
            const envV           = { R2_BUCKET: b, IDS_PUBLISHER_PUBLIC_KEY: VECTOR.publicKey };
            const r              = await withPinnedClock(() => Worker.fetch(vectorRequest('PUT', KEY_JSON, VECTOR.putSig), envV, {}));
            const j              = await readJson(r);
            expect(r.status === 200 && j.IdsPublish__Reply__Ok === true, r.status + ' ' + JSON.stringify(j));
            expect(new TextDecoder().decode(b.objects.get(KEY_JSON).bytes) === VECTOR.body, 'stored bytes differ');
        });
        await suite.check('Publisher vector 2: the signed prefix DELETE is accepted and returns its count', async () => {
            const b              = new FakeR2Bucket();
            b.seed(KEY_JSON, '{}');
            b.seed(KEY_FULL, 'x', 'image/jpeg');
            const envV           = { R2_BUCKET: b, IDS_PUBLISHER_PUBLIC_KEY: VECTOR.publicKey };
            const r              = await withPinnedClock(() => Worker.fetch(vectorRequest('DELETE', PREFIX, VECTOR.deleteSig), envV, {}));
            const j              = await readJson(r);
            expect(r.status === 200 && j.IdsPublish__Reply__Deleted === 2 && b.objects.size === 0, r.status + ' ' + JSON.stringify(j));
        });
        await suite.check('Publisher vectors: one changed byte (body, key, method or timestamp) is refused', async () => {
            const b              = new FakeR2Bucket();
            const envV           = { R2_BUCKET: b, IDS_PUBLISHER_PUBLIC_KEY: VECTOR.publicKey };
            await withPinnedClock(async () => {
                const tampered   = await Worker.fetch(vectorRequest('PUT', KEY_JSON, VECTOR.putSig, { body: '{"IdsTest":2}' }), envV, {});
                expect(tampered.status === 400 && (await readJson(tampered)).IdsPublish__Reply__Error === 'BadSha256', 'tampered body ' + tampered.status);
                const otherKey   = await Worker.fetch(vectorRequest('PUT', KEY_JSON.replace('SK02', 'SK03'), VECTOR.putSig), envV, {});
                expect(otherKey.status === 401, 'other key ' + otherKey.status);
                const asObject   = await Worker.fetch(vectorRequest('DELETE', KEY_JSON, VECTOR.deleteSig), envV, {});
                expect(asObject.status === 401, 'prefix signature on an object ' + asObject.status);
                const putAsDel   = await Worker.fetch(vectorRequest('DELETE', KEY_JSON, VECTOR.putSig), envV, {});
                expect(putAsDel.status === 401, 'PUT signature as DELETE ' + putAsDel.status);
            });
            const stale          = await Worker.fetch(vectorRequest('PUT', KEY_JSON, VECTOR.putSig), envV, {});
            expect(stale.status === 401 && (await readJson(stale)).IdsPublish__Reply__Error === 'StaleTimestamp', 'unpinned clock ' + stale.status);
            expect(b.objects.size === 0, 'something was stored');
        });

        // ---- Replies
        await suite.check('replies are JSON, no-store, nosniff, three-stage keys only', async () => {
            const r              = await call(env, KEY_JSON, 'PUT', { sig: 'A'.repeat(86) });
            const j              = await readJson(r);
            expect(r.headers.get('Cache-Control') === 'no-store', 'cache-control');
            expect(r.headers.get('X-Content-Type-Options') === 'nosniff', 'nosniff');
            expect(Object.keys(j).every(k => /^IdsPublish__Reply__[A-Za-z]+$/.test(k)), 'keys ' + Object.keys(j));
        });

        return suite.report();
    }

// endregion ----

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1].endsWith('CloudflareTest__R2Publish__.mjs')) {
    runR2PublishTests().then(failed => process.exit(failed ? 1 : 0));
}
