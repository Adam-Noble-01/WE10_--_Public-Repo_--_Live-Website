// =============================================================================
// NOBLE ARCHITECTURE - IDEAVISION WORKER TESTS - GUARDS IN THE OLD WORKERS
// =============================================================================
//
// FILE       : CloudflareTest__Guards__.mjs
// NAMESPACE  : CloudflareWorker.Test.Guards
// MODULE     : GuardsTest
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Proves the IdeaVision guard in na-truevision-api and
//              na-projectadmin-api (shared decisions section 5)
// CREATED    : 03-Dec-2026
//
// DESCRIPTION:
// - Runs each old Worker's real source (by relative path) against a fake R2.
// - Normal routes: the same answers as before the guard.
// - Every read, write, copy, delete and list that names
//   40__IdeaVision__AppContent (any case, or encoded once) is refused with
//   403 and never reaches R2; list results never show the folder.
// - na-projectadmin-api: with PROJECT_PURGE_ENABLED unset the purge route
//   answers exactly as an unknown route; set to "true" it skips the folder.
// - Run: node tests/CloudflareTest__Guards__.mjs (or tests/CloudflareTest__RunAll__.mjs)
//
// -----
//
// DEVELOPMENT LOG:
// 03-Dec-2026 - Version 0.0.2
// - VALIDATOR R4: /projectadmin/clientdata with a year or projectName that
//   points into 40__IdeaVision__AppContent/ (or holds a "/") stores nothing;
//   a normal new-project store is unchanged; both Mains wrap the binding.
//
// 03-Dec-2026 - Version 0.0.1
// - Initial release.
//
// =============================================================================

import TrueVisionWorker from '../../../../30__TrueVision__CoreAppCode/80__CloudflareIntegration/CloudflareWorker/src/CloudflareWorker__Main__.js';
import ProjectAdminWorker from '../../../../10__NaProjectAdmin__DocumentSystem__CoreAppCode/05__CloudflareWorkers/src/CloudflareWorker__Main__.js';
import { isIdeaVisionGuarded as guardTv } from '../../../../30__TrueVision__CoreAppCode/80__CloudflareIntegration/CloudflareWorker/src/helpers/CloudflareHelper__IdeaVisionGuard__.js';
import { FakeR2Bucket, makeSuite, expect, readJson } from './CloudflareTest__FakeR2__.mjs';
import { readFileSync } from 'node:fs';

// #Region ---
// REGION | Fixtures
// -----

    const FRAG                   = '40__IdeaVision__AppContent';
    const PROJECT                = 'NaProjectPortal/26-Projects/SK02__AscottGardens/';
    const IV                     = PROJECT + '40__IdeaVision__AppContent/';
    const IV_JSON                = IV + 'IdeaVision__PresentationData__.json';
    const IV_IMG                 = IV + '01__BoardAssets__Images/IMG_3f9a2c1b__Full__.jpg';
    const TV_JSON                = PROJECT + '30__TrueVision__AppContent/TrueVision__ProjectData__.json';
    const ADMIN_JSON             = PROJECT + '10__ProjectAdmin__AppContent/Notes.json';

    // The guarded folder spelt every way a caller might
    const IV_VARIANTS            = [
        IV_JSON,
        PROJECT + '40__ideavision__appcontent/IdeaVision__PresentationData__.json',
        PROJECT + '40__IDEAVISION__APPCONTENT/x.json',
        PROJECT + '40%5F%5FIdeaVision%5F%5FAppContent/IdeaVision__PresentationData__.json',
        PROJECT + '40__IdeaVision%5F%5FAppContent/x.json'
    ];

    function seed(bucket) {
        bucket.seed(IV_JSON, '{"live":true}');
        bucket.seed(IV_IMG, 'jpegbytes', 'image/jpeg');
        bucket.seed(TV_JSON, '{"tv":1}');
        bucket.seed(ADMIN_JSON, '{"a":1}');
        bucket.seed(PROJECT + 'ProjectConfig.json', '{"cfg":1}');
    }

    function env(bucket, extra = {}) {
        return Object.assign({
            R2_BUCKET            : bucket,
            R2_PREFIX            : 'NaProjectPortal/',
            CORS_ORIGIN          : 'https://www.noble-architecture.com',
            ENVIRONMENT          : 'development'
        }, extra);
    }

    function post(base, path, body, origin) {
        const headers            = { 'Content-Type': 'application/json' };
        if (origin) {
            headers.Origin       = origin;
        }
        return new Request(base + path, { method: 'POST', headers, body: JSON.stringify(body) });
    }

    function ivUntouched(bucket) {
        const t                  = bucket.touches(FRAG).concat(bucket.touches('40__ideavision'), bucket.touches('40%5F%5F'));
        return t.length === 0;
    }

    async function ivIntact(bucket) {
        const a                  = bucket.objects.get(IV_JSON);
        const b                  = bucket.objects.get(IV_IMG);
        return !!a && !!b && new TextDecoder().decode(a.bytes) === '{"live":true}';
    }

// endregion ----

// #Region ---
// REGION | Shared R2 Route Checks
// -----

    async function commonR2Checks(suite, label, worker, base, withUploadCopy) {
        const run                = (b, req, extra) => worker.fetch(req, env(b, extra), {});

        // ---- Normal routes unchanged
        await suite.check(`${label}: /health answers ok`, async () => {
            const r              = await run(new FakeR2Bucket(), new Request(base + '/health'));
            const j              = await readJson(r);
            expect(r.status === 200 && j.status === 'ok', 'health ' + r.status);
        });
        await suite.check(`${label}: unknown route 404 { error, path }`, async () => {
            const r              = await run(new FakeR2Bucket(), new Request(base + '/nope'));
            const j              = await readJson(r);
            expect(r.status === 404 && j.error === 'Not Found' && j.path === '/nope', JSON.stringify(j));
        });
        await suite.check(`${label}: write and read a normal key`, async () => {
            const b              = new FakeR2Bucket();
            const w              = await run(b, post(base, '/r2/write', { key: TV_JSON, data: { tv: 2 } }));
            const wj             = await readJson(w);
            expect(w.status === 200 && wj.success === true && wj.key === TV_JSON, 'write ' + w.status);
            const r              = await run(b, post(base, '/r2/read', { key: TV_JSON }));
            const rj             = await readJson(r);
            expect(r.status === 200 && rj.data && rj.data.tv === 2, 'read ' + JSON.stringify(rj));
        });
        await suite.check(`${label}: list a normal prefix`, async () => {
            const b              = new FakeR2Bucket();
            seed(b);
            const r              = await run(b, post(base, '/r2/list', { prefix: PROJECT + '30__TrueVision__AppContent/' }));
            const j              = await readJson(r);
            expect(r.status === 200 && j.objects.length === 1 && j.objects[0].key === TV_JSON, JSON.stringify(j));
        });
        await suite.check(`${label}: delete a normal key`, async () => {
            const b              = new FakeR2Bucket();
            seed(b);
            const r              = await run(b, post(base, '/r2/delete', { key: TV_JSON }));
            expect(r.status === 200 && !b.objects.has(TV_JSON), 'delete ' + r.status);
        });
        await suite.check(`${label}: a key outside NaProjectPortal/ still 403`, async () => {
            const r              = await run(new FakeR2Bucket(), post(base, '/r2/read', { key: 'Other/x.json' }));
            expect(r.status === 403, 'status ' + r.status);
        });
        await suite.check(`${label}: CORS headers still added`, async () => {
            const r              = await run(new FakeR2Bucket(), post(base, '/r2/read', { key: TV_JSON }, 'http://localhost:8090'));
            expect(r.headers.get('Access-Control-Allow-Origin') === 'http://localhost:8090', 'cors');
        });

        // ---- The guard
        for (const op of ['read', 'write', 'delete']) {
            for (const key of IV_VARIANTS) {
                await suite.check(`${label}: ${op} refused 403 for ${key.slice(PROJECT.length, PROJECT.length + 34)}`, async () => {
                    const b      = new FakeR2Bucket();
                    seed(b);
                    const body   = op === 'write' ? { key, data: { hacked: true } } : { key };
                    const r      = await run(b, post(base, '/r2/' + op, body));
                    const j      = await readJson(r);
                    expect(r.status === 403 && j.error === 'Access denied', op + ' ' + r.status + ' ' + JSON.stringify(j));
                    expect(ivUntouched(b), 'reached R2: ' + JSON.stringify(b.calls));
                    expect(await ivIntact(b), 'IdeaVision objects changed');
                });
            }
        }
        await suite.check(`${label}: list refused 403 for a prefix in the folder`, async () => {
            for (const p of [IV, IV.toLowerCase(), PROJECT + '40%5F%5FIdeaVision%5F%5FAppContent/', '26-Projects/SK02__AscottGardens/40__IdeaVision__AppContent/']) {
                const b          = new FakeR2Bucket();
                seed(b);
                const r          = await run(b, post(base, '/r2/list', { prefix: p }));
                expect(r.status === 403, p + ' -> ' + r.status);
                expect(ivUntouched(b), 'reached R2 for ' + p);
            }
        });
        await suite.check(`${label}: list of the project folder hides the IdeaVision folder`, async () => {
            const b              = new FakeR2Bucket();
            seed(b);
            const r              = await run(b, post(base, '/r2/list', { prefix: PROJECT }));
            const j              = await readJson(r);
            const keys           = j.objects.map(o => o.key);
            expect(r.status === 200, 'status ' + r.status);
            expect(keys.includes(TV_JSON) && keys.includes(ADMIN_JSON), 'normal keys missing ' + keys);
            expect(!keys.some(k => k.includes(FRAG)), 'IdeaVision key listed ' + keys);
        });
        await suite.check(`${label}: list of the whole portal hides the IdeaVision folder`, async () => {
            const b              = new FakeR2Bucket();
            seed(b);
            const r              = await run(b, post(base, '/r2/list', {}));
            const j              = await readJson(r);
            expect(r.status === 200 && j.objects.length === 3 && !j.objects.some(o => o.key.includes(FRAG)), JSON.stringify(j.objects.map(o => o.key)));
        });

        if (!withUploadCopy) {
            return;
        }

        await suite.check(`${label}: upload and copy a normal key`, async () => {
            const b              = new FakeR2Bucket();
            const u              = await run(b, new Request(base + '/r2/upload?key=' + encodeURIComponent(TV_JSON) + '&cacheControl=public', { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: 'png' }));
            const uj             = await readJson(u);
            expect(u.status === 200 && uj.size === 3, 'upload ' + JSON.stringify(uj));
            const c              = await run(b, post(base, '/r2/copy', { from: TV_JSON, to: TV_JSON + '.copy' }));
            expect(c.status === 200 && b.objects.has(TV_JSON + '.copy'), 'copy ' + c.status);
        });
        for (const method of ['PUT', 'POST']) {
            for (const key of IV_VARIANTS) {
                await suite.check(`${label}: upload ${method} refused 403 for ${key.slice(PROJECT.length, PROJECT.length + 34)}`, async () => {
                    const b      = new FakeR2Bucket();
                    seed(b);
                    const r      = await run(b, new Request(base + '/r2/upload?key=' + encodeURIComponent(key), { method, headers: { 'Content-Type': 'image/jpeg' }, body: 'evil' }));
                    expect(r.status === 403, 'status ' + r.status);
                    expect(ivUntouched(b) && await ivIntact(b), 'reached R2');
                });
            }
        }
        await suite.check(`${label}: upload refused when the key is sent raw (not encoded)`, async () => {
            const b              = new FakeR2Bucket();
            seed(b);
            const r              = await run(b, new Request(base + '/r2/upload?key=' + IV_JSON, { method: 'PUT', body: 'evil' }));
            expect(r.status === 403 && ivUntouched(b), 'status ' + r.status);
        });
        await suite.check(`${label}: copy refused 403 into the folder`, async () => {
            for (const to of IV_VARIANTS) {
                const b          = new FakeR2Bucket();
                seed(b);
                const r          = await run(b, post(base, '/r2/copy', { from: TV_JSON, to }));
                expect(r.status === 403, to + ' -> ' + r.status);
                expect(ivUntouched(b) && b.calls.length === 0, 'reached R2 ' + JSON.stringify(b.calls));
            }
        });
        await suite.check(`${label}: copy refused 403 out of the folder`, async () => {
            for (const from of IV_VARIANTS) {
                const b          = new FakeR2Bucket();
                seed(b);
                const r          = await run(b, post(base, '/r2/copy', { from, to: TV_JSON + '.stolen' }));
                expect(r.status === 403 && !b.objects.has(TV_JSON + '.stolen'), from + ' -> ' + r.status);
                expect(ivUntouched(b), 'reached R2');
            }
        });
    }

// endregion ----

// #Region ---
// REGION | na-truevision-api
// -----

    export async function runTrueVisionGuardTests() {
        const suite              = makeSuite('na-truevision-api guard');
        const base               = 'https://na-truevision-api.adam-fb3.workers.dev';
        await commonR2Checks(suite, 'tv', TrueVisionWorker, base, true);

        await suite.check('tv: guard helper copies are identical in both Workers', async () => {
            const tv             = readFileSync(new URL('../../../../30__TrueVision__CoreAppCode/80__CloudflareIntegration/CloudflareWorker/src/helpers/CloudflareHelper__IdeaVisionGuard__.js', import.meta.url), 'utf8');
            const pa             = readFileSync(new URL('../../../../10__NaProjectAdmin__DocumentSystem__CoreAppCode/05__CloudflareWorkers/src/helpers/CloudflareHelper__IdeaVisionGuard__.js', import.meta.url), 'utf8');
            expect(tv === pa, 'the two guard helpers differ');
            const main           = readFileSync(new URL('../../../../30__TrueVision__CoreAppCode/80__CloudflareIntegration/CloudflareWorker/src/CloudflareWorker__Main__.js', import.meta.url), 'utf8');
            expect(/R2_BUCKET: guardBucket\(rawEnv\.R2_BUCKET\)/.test(main) && !/fetch\(request, env, ctx\)/.test(main), 'Main does not wrap the binding for every handler');
        });
        await suite.check('tv: guard helper edge cases', async () => {
            expect(guardTv('a/40__IdeaVision__AppContent') && guardTv('a/40__IDEAVISION__appcontent/b'), 'case');
            expect(guardTv('a/40%5F%5FIdeaVision%5F%5FAppContent'), 'encoded once');
            expect(!guardTv('a/40__IdeaVision__AppContentX'.replace('40', '41')), 'other folder');
            expect(!guardTv('%E0%A4%A') && !guardTv(undefined) && !guardTv(null), 'undecodable or empty');
            expect(guardTv('%E0%A4%A/40__IdeaVision__AppContent'), 'undecodable but raw match');
        });
        return suite.report();
    }

// endregion ----

// #Region ---
// REGION | na-projectadmin-api
// -----

    export async function runProjectAdminGuardTests() {
        const suite              = makeSuite('na-projectadmin-api guard');
        const base               = 'https://na-projectadmin-api.adam-fb3.workers.dev';
        await commonR2Checks(suite, 'pa', ProjectAdminWorker, base, false);
        const run                = (b, req, extra) => ProjectAdminWorker.fetch(req, env(b, extra), {});
        const purgeBody          = { projectCode: 'SK02', confirmDelete: true };

        await suite.check('pa: delete of ProjectConfig still refused (unchanged)', async () => {
            const b              = new FakeR2Bucket();
            seed(b);
            const r              = await run(b, post(base, '/r2/delete', { key: PROJECT + 'ProjectConfig.json' }));
            const j              = await readJson(r);
            expect(r.status === 403 && j.error === 'Cannot delete protected files', JSON.stringify(j));
        });

        // ---- Purge off: the same answer as an unknown route, byte for byte
        async function snapshot(response) {
            const headers        = [...response.headers.entries()].sort();
            return { status: response.status, statusText: response.statusText, headers, body: await response.text() };
        }
        for (const flag of [undefined, '', 'false', 'TRUE', '1', 'yes', true]) {
            await suite.check(`pa: purge off when PROJECT_PURGE_ENABLED is ${JSON.stringify(flag)}`, async () => {
                for (const origin of [undefined, 'https://www.noble-architecture.com', 'http://localhost:5500']) {
                    for (const path of ['/projectadmin/project-purge', '/projectadmin/project-purge/SK02']) {
                        const b  = new FakeR2Bucket();
                        seed(b);
                        const extra = flag === undefined ? {} : { PROJECT_PURGE_ENABLED: flag };
                        const got  = await snapshot(await run(b, post(base, path, purgeBody, origin), extra));
                        // The unknown-route answer, from the same Worker, for the same path shape
                        const ref  = await snapshot(await run(new FakeR2Bucket(), post(base, path, purgeBody, origin), { PROJECT_PURGE_ENABLED: undefined }));
                        expect(got.status === 404, 'status ' + got.status);
                        expect(got.body === JSON.stringify({ error: 'Not Found', path }), 'body ' + got.body);
                        expect(JSON.stringify(got) === JSON.stringify(ref), 'differs from unknown route');
                        expect(b.calls.length === 0 && b.objects.size === 5, 'reached R2 ' + JSON.stringify(b.calls));
                    }
                }
            });
        }
        await suite.check('pa: purge-off answer equals an unrelated unknown route (status, headers, body shape)', async () => {
            const a              = await run(new FakeR2Bucket(), post(base, '/projectadmin/project-purge', purgeBody, 'https://www.noble-architecture.com'));
            const z              = await run(new FakeR2Bucket(), post(base, '/projectadmin/zz-unknown', purgeBody, 'https://www.noble-architecture.com'));
            const aj             = await readJson(a);
            const zj             = await readJson(z);
            expect(a.status === z.status && a.status === 404, 'status');
            expect(JSON.stringify([...a.headers.entries()].sort()) === JSON.stringify([...z.headers.entries()].sort()), 'headers differ');
            expect(JSON.stringify(Object.keys(aj)) === JSON.stringify(Object.keys(zj)) && aj.error === zj.error, 'body shape differs');
        });

        // ---- VALIDATOR R4: /projectadmin/clientdata builds its key from the body
        const fakeKey            = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');   // made here, never stored
        const tokenFor           = code => Buffer.from(`${code}:${Date.now()}:test`).toString('base64');
        const storeBody          = (year, projectName) => ({ projectCode: 'ZZ99', year, projectName, clientData: { name: 'Test' }, sessionToken: tokenFor('ZZ99') });
        for (const [year, projectName] of [
            ['26-Projects/ZZ99__GuardTest/40__IdeaVision__AppContent/x', 'y'],
            ['26', 'y/../../ZZ99__GuardTest/40__IdeaVision__AppContent'],
            ['26', 'x/40__ideavision__appcontent'],
            ['26-Projects/ZZ99__GuardTest/40%5F%5FIdeaVision%5F%5FAppContent/x', 'y'],
            ['2/6', 'Guard Test'],
            ['26', 'Guard/Test']
        ]) {
            await suite.check(`pa: clientdata store refused for year ${JSON.stringify(year).slice(0, 40)} name ${JSON.stringify(projectName).slice(0, 30)}`, async () => {
                const b          = new FakeR2Bucket();
                seed(b);
                const r          = await run(b, post(base, '/projectadmin/clientdata', storeBody(year, projectName)), { CLIENT_DATA_KEY: fakeKey });
                expect(r.status !== 200, 'stored: ' + r.status);
                expect(b.writesTo(FRAG).length === 0 && b.writesTo('40%5F').length === 0, 'IdeaVision write reached R2 ' + JSON.stringify(b.calls));
                expect(!b.calls.some(c => c.op === 'put' && c.key.includes('ClientData__Private__')), 'client data written somewhere ' + JSON.stringify(b.calls));
                expect(await ivIntact(b), 'IdeaVision objects changed');
            });
        }
        // ---- Every admin handler: a code or folder part from the body or query
        //      aimed at the IdeaVision folder finds nothing and writes nothing
        const HOSTILE_CODES      = [
            'SK02__AscottGardens/40__IdeaVision__AppContent',
            'SK02/../SK02__AscottGardens/40__IdeaVision__AppContent/x',
            'SK02%2F40__IdeaVision__AppContent',
            'SK02\\40__IdeaVision__AppContent',
            'SK02/40__ideavision__appcontent'
        ];
        const getReq             = path => new Request(base + path, { method: 'GET' });
        const delReq             = (path, body) => new Request(base + path, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const HANDLER_CASES      = {
            'auth POST'                  : c => post(base, '/projectadmin/auth', { action: 'validate', projectCode: c, pin: '0000' }),
            'clientdata GET'             : c => getReq('/projectadmin/clientdata?project=' + encodeURIComponent(c) + '&token=' + encodeURIComponent(tokenFor(c))),
            'clientdata POST'            : c => post(base, '/projectadmin/clientdata', { projectCode: c, year: '26', projectName: 'Guard Test', clientData: { a: 1 }, sessionToken: tokenFor(c) }),
            'clientdata DELETE'          : c => delReq('/projectadmin/clientdata', { projectCode: c, sessionToken: tokenFor(c), confirmDelete: true }),
            'signature POST'             : c => post(base, '/projectadmin/signature', { action: 'store', record: { projectCode: c, documentType: 'quotation', signerName: 'Test', quotationRef: '../40__IdeaVision__AppContent/x', signatureRef: 'R1', signedAt: new Date().toISOString() } }),
            'signature GET'              : c => getReq('/projectadmin/signature?projectCode=' + encodeURIComponent(c)),
            'signature DELETE'           : c => delReq('/projectadmin/signature', { projectCode: c }),
            'signature-initial-check GET': c => getReq('/projectadmin/signature-initial-check?projectCode=' + encodeURIComponent(c)),
            'project-purge POST (on)'    : c => post(base, '/projectadmin/project-purge', { projectCode: c, confirmDelete: true }),
            'r2 write POST'              : c => post(base, '/r2/write', { key: 'NaProjectPortal/26-Projects/' + c + '/x.json', data: { a: 1 } }),
            'r2 delete POST'             : c => post(base, '/r2/delete', { key: 'NaProjectPortal/26-Projects/' + c + '/IdeaVision__PresentationData__.json' })
        };
        for (const [label, build] of Object.entries(HANDLER_CASES)) {
            await suite.check(`pa: ${label} aimed at the IdeaVision folder finds nothing, writes nothing`, async () => {
                for (const c of HOSTILE_CODES) {
                    const b      = new FakeR2Bucket();
                    seed(b);
                    const r      = await run(b, build(c), { CLIENT_DATA_KEY: fakeKey, PROJECT_PURGE_ENABLED: 'true' });
                    const j      = await readJson(r);
                    expect(j.success !== true && j.valid !== true, `${c}: ${r.status} ${JSON.stringify(j).slice(0, 160)}`);
                    expect(ivUntouched(b), `${c}: a call named the folder ${JSON.stringify(b.calls)}`);
                    // Only an access log may be written, flat under Logs/<kind>/<date>/
                    const other  = b.calls.filter(x => !/^NaProjectPortal\/Logs\/(Auth|ClientDataAccess)\/\d{4}-\d{2}-\d{2}\/[A-Za-z0-9_]+\.json$/.test(x.key));
                    expect(other.length === 0, `${c}: the bucket was called ${JSON.stringify(other)}`);
                    expect(await ivIntact(b) && b.objects.has(TV_JSON) && b.objects.has(ADMIN_JSON), `${c}: objects changed`);
                }
            });
        }
        await suite.check('pa: a real code still works through the same handlers (signature-initial-check, auth)', async () => {
            const b              = new FakeR2Bucket();
            seed(b);
            b.seed(PROJECT + '10__ProjectAdmin__AppContent/ProjectAdmin__ProjectConfig__.json', '{"projectPin":null}');
            const r1             = await run(b, getReq('/projectadmin/signature-initial-check?projectCode=SK02'), {});
            expect(r1.status === 200, 'initial check ' + r1.status + ' ' + JSON.stringify(await readJson(r1)));
            const r2             = await run(b, post(base, '/projectadmin/auth', { action: 'validate', projectCode: 'SK02', pin: '' }), {});
            const j2             = await readJson(r2);
            expect(r2.status === 200 && j2.valid === true, 'auth ' + JSON.stringify(j2));
        });
        await suite.check('guard: the folder list is one constant, holding only 40__IdeaVision__AppContent', async () => {
            const mod            = await import('../../../../10__NaProjectAdmin__DocumentSystem__CoreAppCode/05__CloudflareWorkers/src/helpers/CloudflareHelper__IdeaVisionGuard__.js');
            expect(Array.isArray(mod.IdeaVisionGuard__Folders__Guarded) && mod.IdeaVisionGuard__Folders__Guarded.length === 1 && mod.IdeaVisionGuard__Folders__Guarded[0] === '40__IdeaVision__AppContent', JSON.stringify(mod.IdeaVisionGuard__Folders__Guarded));
            expect(Object.isFrozen(mod.IdeaVisionGuard__Folders__Guarded), 'not frozen');
        });

        await suite.check('pa: clientdata store for a new project still works (unchanged)', async () => {
            const b              = new FakeR2Bucket();
            const r              = await run(b, post(base, '/projectadmin/clientdata', storeBody('26', 'Guard Test')), { CLIENT_DATA_KEY: fakeKey });
            const j              = await readJson(r);
            expect(r.status === 200 && j.success === true, r.status + ' ' + JSON.stringify(j));
            expect(b.objects.has('NaProjectPortal/26-Projects/ZZ99__GuardTest/10__ProjectAdmin__AppContent/ClientData__Private__.json.enc'), 'not stored at the usual key');
            expect(!JSON.stringify([...b.objects.values()].map(o => new TextDecoder().decode(o.bytes))).includes(fakeKey), 'key material stored');
        });
        await suite.check('pa: every handler gets the guarded binding (guardBucket refuses on its own)', async () => {
            const { guardBucket } = await import('../../../../10__NaProjectAdmin__DocumentSystem__CoreAppCode/05__CloudflareWorkers/src/helpers/CloudflareHelper__IdeaVisionGuard__.js');
            const b              = new FakeR2Bucket();
            seed(b);
            const g              = guardBucket(b);
            for (const attempt of [() => g.put(IV_JSON, 'x'), () => g.get(IV_JSON), () => g.delete([TV_JSON, IV_IMG]), () => g.head(IV_JSON), () => g.list({ prefix: IV })]) {
                let refused      = false;
                try { await attempt(); } catch (error) { refused = error.name === 'IdeaVisionGuardError'; }
                expect(refused, 'not refused: ' + attempt);
            }
            expect(ivUntouched(b) && b.objects.has(TV_JSON), 'reached R2 ' + JSON.stringify(b.calls));
            const main           = readFileSync(new URL('../../../../10__NaProjectAdmin__DocumentSystem__CoreAppCode/05__CloudflareWorkers/src/CloudflareWorker__Main__.js', import.meta.url), 'utf8');
            expect(/R2_BUCKET: guardBucket\(rawEnv\.R2_BUCKET\)/.test(main) && !/fetch\(request, env, ctx\)/.test(main), 'Main does not wrap the binding for every handler');
        });

        // ---- Purge on: everything but the IdeaVision folder goes
        await suite.check('pa: purge on ("true") deletes the project but skips the IdeaVision folder', async () => {
            const b              = new FakeR2Bucket();
            seed(b);
            for (let i = 0; i < 1203; i++) {
                b.seed(PROJECT + `30__TrueVision__AppContent/Thumbs/t${String(i).padStart(4, '0')}.json`, '{}');
                if (i < 40) {
                    b.seed(IV + `01__BoardAssets__Images/IMG_${String(i).padStart(8, '0')}__Full__.jpg`, 'x', 'image/jpeg');
                }
            }
            b.seed('NaProjectPortal/26-Projects/SK03__Other/ProjectConfig.json', '{}');
            const r              = await run(b, post(base, '/projectadmin/project-purge', purgeBody), { PROJECT_PURGE_ENABLED: 'true' });
            const j              = await readJson(r);
            expect(r.status === 200 && j.success === true, 'status ' + r.status + ' ' + JSON.stringify(j).slice(0, 200));
            expect(j.deletedCount === 1203 + 3, 'deletedCount ' + j.deletedCount);
            expect(!j.deletedKeys.some(k => k.includes(FRAG)), 'deleted an IdeaVision key');
            expect(b.writesTo(FRAG).length === 0, 'an IdeaVision write or delete reached R2');
            expect(await ivIntact(b), 'IdeaVision objects gone');
            const left           = [...b.objects.keys()];
            expect(left.filter(k => k.includes(FRAG)).length === 42, 'IdeaVision objects left ' + left.filter(k => k.includes(FRAG)).length);
            expect(left.includes('NaProjectPortal/26-Projects/SK03__Other/ProjectConfig.json'), 'another project was touched');
            expect(left.length === 43, 'left ' + left.length);
        });

        return suite.report();
    }

// endregion ----

if (process.argv[1] && process.argv[1].endsWith('CloudflareTest__Guards__.mjs')) {
    Promise.all([runTrueVisionGuardTests()]).then(async ([a]) => {
        const b                  = await runProjectAdminGuardTests();
        process.exit(a + b ? 1 : 0);
    });
}
