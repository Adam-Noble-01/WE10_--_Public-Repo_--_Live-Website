// =============================================================================
// NOBLE ARCHITECTURE - IDEAVISION WORKER TESTS - RUN ALL
// =============================================================================
//
// FILE       : CloudflareTest__RunAll__.mjs
// NAMESPACE  : CloudflareWorker.Test.RunAll
// MODULE     : RunAll
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Runs every suite for the three Workers; exits 1 on any FAIL
// CREATED    : 03-Dec-2026
//
// DESCRIPTION:
// - na-ideavision-api   : CloudflareTest__R2Publish__.mjs
// - na-truevision-api   : CloudflareTest__Guards__.mjs (runTrueVisionGuardTests)
// - na-projectadmin-api : CloudflareTest__Guards__.mjs (runProjectAdminGuardTests)
// - The Workers' own console lines are hidden so the report reads clearly.
// - Run: node tests/CloudflareTest__RunAll__.mjs (deploy.bat runs it first)
//
// -----
//
// DEVELOPMENT LOG:
// 03-Dec-2026 - Version 0.0.1
// - Initial release.
//
// =============================================================================

import { runR2PublishTests } from './CloudflareTest__R2Publish__.mjs';
import { runTrueVisionGuardTests, runProjectAdminGuardTests } from './CloudflareTest__Guards__.mjs';

const realLog                    = console.log;
const quiet                      = (...args) => {
    const first                  = String(args[0] || '');
    if (first.startsWith('\n== ') || first.startsWith('  PASS') || first.startsWith('  FAIL')) {
        realLog(...args);
    }
};
console.log                      = quiet;
console.warn                     = () => {};
console.error                    = () => {};

let failed                       = 0;
failed                          += await runR2PublishTests();
failed                          += await runTrueVisionGuardTests();
failed                          += await runProjectAdminGuardTests();

console.log                      = realLog;
console.log(failed ? `\nFAILED: ${failed} check(s)` : '\nALL PASSED: na-ideavision-api, na-truevision-api, na-projectadmin-api');
process.exit(failed ? 1 : 0);
