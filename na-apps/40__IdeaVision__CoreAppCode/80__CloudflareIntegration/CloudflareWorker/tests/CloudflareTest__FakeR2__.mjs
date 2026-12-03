// =============================================================================
// NOBLE ARCHITECTURE - IDEAVISION WORKER TESTS - FAKE R2 BUCKET AND HELPERS
// =============================================================================
//
// FILE       : CloudflareTest__FakeR2__.mjs
// NAMESPACE  : CloudflareWorker.Test.FakeR2
// MODULE     : FakeR2
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : An in-memory R2 bucket and small test helpers, shared by the
//              tests of na-ideavision-api, na-truevision-api and na-projectadmin-api
// CREATED    : 03-Dec-2026
//
// DESCRIPTION:
// - Node 20+ only, no npm packages: Request, Response, Headers and WebCrypto
//   (with Ed25519) are built in.
// - The bucket keeps every call in .calls, so a test can prove that a refused
//   request never reached R2.
//
// -----
//
// DEVELOPMENT LOG:
// 03-Dec-2026 - Version 0.0.3
// - put: a sha256 mismatch throws R2's own wording ("The SHA-256 checksum you
//   specified did not match what we received.") and writes nothing; a
//   failPutWith message makes every put fail, for the WriteFailed test.
//
// 03-Dec-2026 - Version 0.0.2
// - list: the delimiter option (delimitedPrefixes), as na-projectadmin-api's
//   findProjectFolder uses it.
// - The cursor is the last key returned, as R2's opaque cursor behaves, so a
//   caller that deletes while it pages (the admin purge) is modelled truly.
//
// 03-Dec-2026 - Version 0.0.1
// - Initial release.
//
// =============================================================================

// #Region ---
// REGION | Fake R2 Bucket
// -----

    export class FakeR2Bucket {
        constructor() {
            this.objects         = new Map();
            this.calls           = [];
        }

        seed(key, text, contentType = 'application/json') {
            this.objects.set(key, { bytes: new TextEncoder().encode(text), httpMetadata: { contentType }, customMetadata: {} });
        }

        async put(key, value, options = {}) {
            this.calls.push({ op: 'put', key });
            if (this.failPutWith) {
                throw new Error(this.failPutWith);
            }
            let bytes;
            if (value instanceof Uint8Array) {
                bytes            = value;
            } else if (typeof value === 'string') {
                bytes            = new TextEncoder().encode(value);
            } else if (value && typeof value.getReader === 'function') {
                bytes            = new Uint8Array(await new Response(value).arrayBuffer());
            } else if (value instanceof ArrayBuffer) {
                bytes            = new Uint8Array(value);
            } else {
                bytes            = new Uint8Array(0);
            }
            if (options.sha256) {
                const digest     = await crypto.subtle.digest('SHA-256', bytes);
                const hex        = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
                if (hex !== options.sha256) {
                    throw new Error('put: The SHA-256 checksum you specified did not match what we received.');
                }
            }
            this.objects.set(key, { bytes, httpMetadata: options.httpMetadata || {}, customMetadata: options.customMetadata || {} });
            return { key, size: bytes.byteLength, etag: 'etag-' + bytes.byteLength };
        }

        async get(key) {
            this.calls.push({ op: 'get', key });
            const o              = this.objects.get(key);
            if (!o) {
                return null;
            }
            return {
                key,
                httpMetadata     : o.httpMetadata,
                customMetadata   : o.customMetadata,
                body             : new Response(o.bytes).body,
                json             : async () => JSON.parse(new TextDecoder().decode(o.bytes)),
                text             : async () => new TextDecoder().decode(o.bytes),
                arrayBuffer      : async () => o.bytes.slice().buffer
            };
        }

        async delete(keys) {
            const list           = Array.isArray(keys) ? keys : [keys];
            for (const k of list) {
                this.calls.push({ op: 'delete', key: k });
                this.objects.delete(k);
            }
        }

        async list(options = {}) {
            this.calls.push({ op: 'list', key: options.prefix || '' });
            const prefix         = options.prefix || '';
            const limit          = options.limit || 1000;
            let all              = [...this.objects.keys()].filter(k => k.startsWith(prefix)).sort();
            const folders        = new Set();
            if (options.delimiter) {
                all              = all.filter(k => {
                    const at     = k.indexOf(options.delimiter, prefix.length);
                    if (at < 0) {
                        return true;
                    }
                    folders.add(k.slice(0, at + options.delimiter.length));
                    return false;
                });
            }
            const start          = options.cursor ? all.filter(k => k <= options.cursor).length : 0;
            const page           = all.slice(start, start + limit);
            const truncated      = start + limit < all.length;
            return {
                objects          : page.map(k => ({ key: k, size: this.objects.get(k).bytes.byteLength, uploaded: new Date(0), etag: 'e' })),
                truncated,
                cursor           : truncated ? page[page.length - 1] : undefined,
                delimitedPrefixes: [...folders].sort()
            };
        }

        touches(fragment) {
            return this.calls.filter(c => String(c.key).toLowerCase().includes(fragment.toLowerCase()));
        }

        writesTo(fragment) {
            return this.calls.filter(c => c.op !== 'get' && c.op !== 'list' && c.key.toLowerCase().includes(fragment.toLowerCase()));
        }
    }

// endregion ----

// #Region ---
// REGION | Test Runner Helpers
// -----

    export function makeSuite(title) {
        const results            = [];
        return {
            async check(name, fn) {
                try {
                    await fn();
                    results.push({ name, ok: true });
                } catch (error) {
                    results.push({ name, ok: false, why: error && error.message });
                }
            },
            report() {
                const failed     = results.filter(r => !r.ok);
                console.log(`\n== ${title}: ${results.length - failed.length}/${results.length} passed`);
                for (const r of results) {
                    console.log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : '  -> ' + r.why}`);
                }
                return failed.length;
            }
        };
    }

    export function expect(condition, message) {
        if (!condition) {
            throw new Error(message || 'expectation failed');
        }
    }

    export async function readJson(response) {
        const text               = await response.text();
        try {
            return JSON.parse(text);
        } catch (error) {
            return { __raw: text };
        }
    }

// endregion ----
