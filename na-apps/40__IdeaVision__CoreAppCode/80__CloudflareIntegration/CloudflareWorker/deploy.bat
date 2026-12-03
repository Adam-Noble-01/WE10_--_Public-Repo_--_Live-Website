@echo off
REM =============================================================================
REM NOBLE ARCHITECTURE - IDEAVISION WORKER DEPLOY SCRIPT
REM =============================================================================
REM Deploys the na-ideavision-api Worker to Cloudflare.
REM Run from this folder. Requires `wrangler login` to have been completed once.
REM Set IDS_PUBLISHER_PUBLIC_KEY (the Pi publisher's PUBLIC key) after deploying,
REM or the Worker refuses every call with NotConfigured.
REM =============================================================================

echo Running the tests first...
call node tests\CloudflareTest__RunAll__.mjs
if errorlevel 1 (
    echo Tests failed: not deploying.
    pause
    exit /b 1
)
echo Deploying na-ideavision-api Worker...
call wrangler deploy
echo.
echo Done. Worker URL: https://na-ideavision-api.adam-fb3.workers.dev
pause
