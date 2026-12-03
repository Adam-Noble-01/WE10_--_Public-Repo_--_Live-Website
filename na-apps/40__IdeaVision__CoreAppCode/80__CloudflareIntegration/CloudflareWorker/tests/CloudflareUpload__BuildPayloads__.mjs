// =============================================================================
// NOBLE ARCHITECTURE - IDEAVISION WORKER - UPLOAD PAYLOAD BUILDER
// =============================================================================
//
// FILE       : CloudflareUpload__BuildPayloads__.mjs
// NAMESPACE  : CloudflareWorker.Test.UploadPayloads
// MODULE     : UploadPayloads
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Writes the exact Cloudflare upload for each of the three Workers,
//              with no wrangler and no bundler (multi-module upload)
// CREATED    : 03-Dec-2026
//
// DESCRIPTION:
// - Runs the full test suite first and writes nothing if any check fails.
// - For each Worker it writes, into the folder given as the first argument:
//   <name>__Metadata__.json      the metadata part (main module, date, flags,
//                                every current binding; the secret is kept
//                                by keep_bindings, never read or sent)
//   <name>__Manifest__.json      each module's served name, bytes and sha256
//   <name>__ConnectorCode__.js   an async arrow function for the Cloudflare
//                                connector's execute tool: it checks the live
//                                Worker still matches what was read on
//                                03-Dec-2026, stops if not, then uploads
// - It sends nothing itself. Uploading is the MANAGER's.
// - Run: node tests/CloudflareUpload__BuildPayloads__.mjs <output folder>
//
// -----
//
// DEVELOPMENT LOG:
// 03-Dec-2026 - Version 0.0.1
// - Initial release.
//
// =============================================================================

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here                       = path.dirname(fileURLToPath(import.meta.url));
const naApps                     = path.resolve(here, '../../../..');
const out                        = process.argv[2];
if (!out) {
    console.error('Give the output folder as the first argument.');
    process.exit(2);
}

// #Region ---
// REGION | Tests First
// -----

    try {
        execFileSync(process.execPath, [path.join(here, 'CloudflareTest__RunAll__.mjs')], { stdio: 'pipe' });
    } catch (error) {
        console.error('Tests failed: no payloads written.');
        console.error(String(error.stdout || ''));
        process.exit(1);
    }

// endregion ----

// #Region ---
// REGION | The Three Workers
// -----

    const PLAIN                  = (name, text) => ({ type: 'plain_text', name, text });
    const R2                     = { type: 'r2_bucket', name: 'R2_BUCKET', bucket_name: 'noble-architecture-cdn' };
    const OLD_VARS               = [
        PLAIN('CORS_ORIGIN', 'https://www.noble-architecture.com'),
        PLAIN('ENVIRONMENT', 'development'),
        PLAIN('R2_PREFIX', 'NaProjectPortal/')
    ];

    const WORKERS                = [
        {
            name                 : 'na-ideavision-api',
            srcDir               : '40__IdeaVision__CoreAppCode/80__CloudflareIntegration/CloudflareWorker/src',
            modules              : ['CloudflareWorker__Main__.js', 'handlers/CloudflareHandler__R2Publish__.js'],
            compatibility_date   : '2026-06-01',
            bindings             : [R2, PLAIN('IDS_PUBLISHER_PUBLIC_KEY', '')],
            keep                 : [],
            isNew                : true,
            // Nothing to compare: the Worker must not exist yet
            expectLive           : null
        },
        {
            name                 : 'na-truevision-api',
            srcDir               : '30__TrueVision__CoreAppCode/80__CloudflareIntegration/CloudflareWorker/src',
            modules              : ['CloudflareWorker__Main__.js', 'handlers/CloudflareHandler__R2__.js', 'helpers/CloudflareHelper__IdeaVisionGuard__.js'],
            compatibility_date   : '2024-01-01',
            bindings             : [...OLD_VARS, R2],
            keep                 : [],
            isNew                : false,
            expectLive           : ['plain_text:CORS_ORIGIN', 'plain_text:ENVIRONMENT', 'plain_text:R2_PREFIX', 'r2_bucket:R2_BUCKET']
        },
        {
            name                 : 'na-projectadmin-api',
            srcDir               : '10__NaProjectAdmin__DocumentSystem__CoreAppCode/05__CloudflareWorkers/src',
            modules              : [
                'CloudflareWorker__Main__.js',
                'handlers/CloudflareHandler__Auth__.js',
                'handlers/CloudflareHandler__ClientData__.js',
                'handlers/CloudflareHandler__ProjectPurge__.js',
                'handlers/CloudflareHandler__R2__.js',
                'handlers/CloudflareHandler__SignatureFile__InitialCheck__.js',
                'handlers/CloudflareHandler__Signature__.js',
                'helpers/CloudflareHelper__IdeaVisionGuard__.js',
                'helpers/CloudflareHelper__ProjectPath__.js'
            ],
            compatibility_date   : '2024-01-01',
            // CLIENT_DATA_KEY is a secret_text binding: kept, never sent.
            // PROJECT_PURGE_ENABLED is left unset on purpose (purge stays off).
            bindings             : [...OLD_VARS, R2],
            keep                 : ['secret_text'],
            isNew                : false,
            expectLive           : ['plain_text:CORS_ORIGIN', 'plain_text:ENVIRONMENT', 'plain_text:R2_PREFIX', 'r2_bucket:R2_BUCKET', 'secret_text:CLIENT_DATA_KEY']
        }
    ];

// endregion ----

// #Region ---
// REGION | Write the Payloads
// -----

    mkdirSync(out, { recursive: true });
    const summary                = [];

    for (const w of WORKERS) {
        const files              = w.modules.map(m => {
            const text           = readFileSync(path.join(naApps, w.srcDir, m), 'utf8');
            return { name: m, text, bytes: Buffer.byteLength(text), sha256: createHash('sha256').update(text).digest('hex') };
        });

        // Every relative import must name a module in the upload
        for (const f of files) {
            for (const match of f.text.matchAll(/from\s+'(\.[^']+)'/g)) {
                const resolved   = path.posix.normalize(path.posix.join(path.posix.dirname(f.name), match[1]));
                if (!w.modules.includes(resolved)) {
                    console.error(`${w.name}: ${f.name} imports ${match[1]}, not in the upload`);
                    process.exit(1);
                }
            }
        }

        const metadata           = {
            main_module          : 'CloudflareWorker__Main__.js',
            compatibility_date   : w.compatibility_date,
            compatibility_flags  : [],
            bindings             : w.bindings,
            logpush              : false
        };
        if (w.keep.length) {
            metadata.keep_bindings = w.keep;
        }

        const manifest           = files.map(({ name, bytes, sha256 }) => ({ name, bytes, sha256 }));
        const modulesLiteral     = JSON.stringify(Object.fromEntries(files.map(f => [f.name, f.text])));
        const shaLiteral         = JSON.stringify(Object.fromEntries(files.map(f => [f.name, f.sha256])));

        const code               = `async () => {
  // ${w.name}: upload built ${new Date().toISOString()} by CloudflareUpload__BuildPayloads__.mjs
  const name = ${JSON.stringify(w.name)};
  const base = \`/accounts/\${accountId}/workers/scripts/\${name}\`;
  const modules = ${modulesLiteral};
  const expectSha = ${shaLiteral};
  const metadata = ${JSON.stringify(metadata)};
  // 1. The module text is exactly what was tested
  for (const [m, text] of Object.entries(modules)) {
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    const hex = [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
    if (hex !== expectSha[m]) return { stopped: 'module text changed in transit: ' + m };
  }
  // 2. The live Worker is still as read on 03-Dec-2026
  ${w.isNew ? `let exists = true;
  try { await cloudflare.request({ method: 'GET', path: base + '/settings' }); } catch (e) { exists = !/404|10007|not found/i.test(String(e && e.message)); }
  if (exists) return { stopped: name + ' already exists: not overwritten' };` : `const live = (await cloudflare.request({ method: 'GET', path: base + '/settings' })).result;
  const have = (live.bindings || []).map(b => b.type + ':' + b.name).sort();
  const want = ${JSON.stringify([...(w.expectLive || [])].sort())};
  if (JSON.stringify(have) !== JSON.stringify(want)) return { stopped: 'live bindings differ', have, want };
  if (live.compatibility_date !== ${JSON.stringify(w.compatibility_date)} || (live.compatibility_flags || []).length) return { stopped: 'live compatibility differs', date: live.compatibility_date, flags: live.compatibility_flags };`}
  // 3. Upload
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  for (const [m, text] of Object.entries(modules)) form.append(m, new Blob([text], { type: 'application/javascript+module' }), m);
  const put = await cloudflare.request({ method: 'PUT', path: base, body: form });
  const result = { uploaded: put.success, etag: put.result && put.result.etag, modified_on: put.result && put.result.modified_on };
  ${w.isNew ? `// 4. Serve it on workers.dev
  const sub = await cloudflare.request({ method: 'POST', path: base + '/subdomain', body: { enabled: true, previews_enabled: false } });
  result.workers_dev = sub.result;` : `// 4. Read the bindings back
  const after = (await cloudflare.request({ method: 'GET', path: base + '/settings' })).result;
  result.bindings_after = (after.bindings || []).map(b => b.type + ':' + b.name).sort();`}
  return result;
}
`;
        writeFileSync(path.join(out, `${w.name}__Metadata__.json`), JSON.stringify(metadata, null, 4) + '\n');
        writeFileSync(path.join(out, `${w.name}__Manifest__.json`), JSON.stringify(manifest, null, 4) + '\n');
        writeFileSync(path.join(out, `${w.name}__ConnectorCode__.js`), code);
        summary.push(`${w.name}: ${files.length} modules, ${files.reduce((a, f) => a + f.bytes, 0)} bytes, connector code ${Buffer.byteLength(code)} bytes`);
    }

    console.log('Tests passed. Payloads written to ' + out);
    for (const s of summary) {
        console.log('  ' + s);
    }

// endregion ----
