# Manual sandbox evaluation

Use Node 24, npm 11 and PostgreSQL 17. Run PowerShell blocks from `D:\Inida AI Open Hackathon`. Use one authorized sandbox key and synthetic test shipments. The login-free desk requires the local development server and the dedicated loopback `rf_app` database. The separate offline simulation uses port 3211.

## Install, prepare PostgreSQL and configure the web process

```powershell
Set-Location -LiteralPath 'D:\Inida AI Open Hackathon'
Test-NetConnection -ComputerName 127.0.0.1 -Port 55472 -InformationLevel Quiet
# Fresh checkout only
npm.cmd ci
# Set this only if using a separate PostgreSQL 17 installation.
# $env:PG_BIN = 'C:\Program Files\PostgreSQL\17\bin'
npm.cmd run local:db -- --configure-app
Test-NetConnection -ComputerName 127.0.0.1 -Port 55472 -InformationLevel Quiet
```

Reuse the existing TMS sandbox key. If a distinct tenant is explicitly required and there is no existing key or recorded attempt, the optional command below performs the documented tenant creation and stores the resulting key privately.

```powershell
npm.cmd run tms:check -- --create-isolated-tenant
```

The setup applies the existing migrations and creates the ignored root .env.local from private/local-rescue-v1/app.env. It reuses the optional sandbox.env key if present. It preserves an existing .env.local. If that file is incomplete, open it privately with `notepad.exe .env.local` and use the values below. Keep the generated application database URL and independent secrets stable. Both services read the root file. Conflicting environment variables set in their PowerShell windows take precedence.

```dotenv
APP_BASE_URL=http://localhost:3000
DATABASE_URL=<generated app database URL>
APP_ENCRYPTION_KEY=<generated encryption key>
SESSION_SECRET=<generated session secret>
TMS_BASE_URL=https://d2fx6o52qv8n2b.cloudfront.net
TMS_API_KEY=<authorized sandbox key>
AI_PROVIDER=local
AI_MODEL=rescue-tfidf-knn-v1
ENABLE_EVAL_API=true
ENABLE_SANDBOX_DESK=true
WORKER_POLLING=false
```

Enable `ALLOW_UNBRANDED=true` only if the selected sandbox test uses unbranded records. Review the target brand's policy for the intended language and action. Evaluate with polling off, or set `WORKER_POLLING=true` after authorizing feed polling and reviewing queued work. An active worker may process already queued writes even with polling off.

Check settings and PostgreSQL without printing credentials. The first Ops request initializes the reserved operator in the configured sandbox tenant. No staff setup is required. The demo can take over cases, review assigned history, issue customer invitations for assigned conversations and release ownership. Review brand policies in the demo. Edits remain a protected administrator action outside this mode.

```powershell
@'
import pg from "pg";
const required = ["APP_BASE_URL","DATABASE_URL","APP_ENCRYPTION_KEY","SESSION_SECRET","TMS_BASE_URL","TMS_API_KEY","AI_PROVIDER","AI_MODEL","ENABLE_EVAL_API","ENABLE_SANDBOX_DESK"];
const missing = required.filter((name) => !process.env[name]?.trim());
if (missing.length) {
  console.error("Missing settings", missing.join(", "));
  process.exit(1);
}
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 3000 });
try {
  await db.connect();
  const result = await db.query("SELECT count(*)::int AS rescue_tables FROM information_schema.tables WHERE table_schema='rescue' AND table_type='BASE TABLE'");
  console.log(result.rows[0]);
  if (result.rows[0].rescue_tables < 23) process.exitCode = 1;
} catch (error) {
  console.error("Database check failed", error.code ?? "unavailable");
  process.exitCode = 1;
} finally {
  await db.end();
}
'@ | node --env-file=.env.local --input-type=module
```

## Start the worker and web app

Open two separate PowerShell windows. Next.js serves the frontend and all HTTP API routes. The worker has no HTTP port.

```powershell
Set-Location -LiteralPath 'D:\Inida AI Open Hackathon'
npm.cmd run worker
```

```powershell
Set-Location -LiteralPath 'D:\Inida AI Open Hackathon'
npm.cmd run dev -- --hostname localhost --port 3000
```

Local development loads the validation cohort from matching private `9d-*.json` journals when `ENABLE_SANDBOX_DESK=true`. The journal tenant key must match the configured TMS key. Set `OPS_SANDBOX_CHECK_IDS` privately to override the journal selection or configure the hosted sandbox. Use the Cohort filter to switch between operational records and recorded sandbox checks.

In a third window check health and open the console.

```powershell
Set-Location -LiteralPath 'D:\Inida AI Open Hackathon'
Invoke-RestMethod 'http://localhost:3000/api/health'
$ops = @{
    Method = 'Post'
    Uri = 'http://localhost:3000/api/ops'
    Headers = @{ Origin = 'http://localhost:3000'; 'x-rescue-ops' = '1' }
    ContentType = 'application/json'
    Body = '{"command":"view","screen":"overview","filters":{}}'
}
Invoke-RestMethod @ops | Select-Object sandbox, role, stats
Start-Process -FilePath 'http://localhost:3000/'
```

Expect `application = ok` and HTTP 200 from Ops with `sandbox=true`, `role=operator` and stored `stats`. A 503 includes an `error` and safe `reference` for the web log. `database_url_missing` means the Next process received no nonblank URL. `database_configuration` means the URL is invalid. `database_unavailable` indicates a database connection or availability failure. `database_credentials_rejected` means PostgreSQL rejected the configured credentials. `database_schema_incomplete` means required database objects are missing. For the local demo, rerun the local setup to apply pending migrations before restarting. A 403 with `sandbox_loopback_required` means the demo scope check failed.

Check **Shipments** for ingested NDRs after enabling polling and restarting the worker. Apply the reason and status filters, search by AWB, open a timeline and take over an eligible conversation. While assigned, open its private customer link in a separate profile. Test one staff reply, release ownership and then confirm a customer-originated action. The hosted readiness route requires managed configuration and migration records. Use `test:deploy` below for the managed rehearsal.

## Reconcile the shipment counts

```powershell
Set-Location -LiteralPath 'D:\Inida AI Open Hackathon'
npm.cmd run dataset
node --env-file=.env.local scripts/audit-ndr.mjs
npm.cmd run tms:check -- --authenticated
```

The read-only audit uses the configured TMS tenant and prints aggregates. `pilot_pack` matches the official event ID. `pilot_attributes_match` indicates a one-to-one match on AWB, failure reason and attempt timestamp despite a different ID. `pilot_awb_only` is shipment overlap and does not establish event provenance. Review `unclassified` before attributing count differences. The six journaled synthetic events remain separate. Multiple NDRs can share an AWB, and ingestion deduplicates by tenant and external event ID. The 300 JSONL conversations in `pilot/sample_conversations.jsonl` are replayed into the separate `rf_eval` database.

The official v1.1 README says the hosted seed has tenant-specific AWBs and NDR IDs and fresh attempt times. The final audit table compares stable brand, reason and language distributions after excluding journaled checks. Matching distributions support seeded-cohort provenance. They do not identify individual rekeyed events.

When reconciling the Ops overview with the audit, send an unfiltered overview request with `recordedChecks=false` from the same origin. Compare `stats.reports` with event count and `stats.shipments` with distinct shipments. If `hasRecordedChecks=true`, the operational overview excludes the configured check IDs. Compare `resolution_samples` and `mean_minutes` with the failure-to-resolution card, and `outreach_resolution_samples` and `outreach_mean_minutes` with the initial outreach measure using the same exclusions. The audit also prints the shortest and longest qualifying failure-to-resolution intervals. Match the web and worker environment to the same operational key and database, restart both after configuration changes, and check the audit's next page and last completed cycle.

## Browser walkthrough

1. Open `http://localhost:3000/`, go to **Shipments**, and search for an authorized sandbox AWB with a published initial message and an unsuppressed contact. Select the shipment.
2. Click **Open customer chat**. If the browser blocks the new tab, click **Continue to customer chat**. The entry URL is `http://localhost:3000/chat#<single-use-invitation>`. The chat consumes the fragment and stays at `http://localhost:3000/chat`. Keep the invitation private.
3. Read the initial NDR message. Request an eligible IST delivery date and slot. Review the proposal and confirm it explicitly. If the case is already escalated, take ownership and release it first to resume automation.
4. In Ops, check customer reply, confirmation, and the verified TMS reattempt in the shipment timeline. Verify a single booking for the confirmed slot. Contacted and resolved should reflect the qualifying events. Confirmed rescued requires later delivery evidence. Use the correct overview cohort for the AWB.
5. Use an independent authorized sandbox case for takeover. Send a customer message while it is owned by the desk, verify automation pauses, send a staff reply, release ownership and then send another customer message. Test STOP on a separate unsuppressed contact and check that subsequent outreach and reminders are blocked.
6. For address correction, use a documented serviceable sandbox pincode, house number, landmark and city. Review the updated address before confirming. Include one unserviceable pincode, persistent refusal or order denial with confirmed RTO, ambiguous input with no write, and replies in English, Hindi, Hinglish and Tamil.

For a physical delivery or return claim, obtain attributable downstream evidence. A successful sandbox write receipt records the TMS decision only.

### Submission walkthrough

- **Demonstrate one rescue.** Use the browser walkthrough above and the controlled TMS verification below on a fresh, authorized synthetic sandbox shipment. Show the failed delivery in the feed, the customer's IST slot and explicit confirmation, the single ledger action, and the external read-back in the shipment timeline. Show the Ops cohort and the two elapsed-time measurements. Keep keys, shipment identifiers and chat invitations out of the recording.
- **Handle a wrong reschedule.** Take ownership to pause automation. Check the customer confirmation, selected slot, persisted idempotency key and external booking evidence. Treat a discrepancy or uncertain write as a desk incident and escalate it to dispatch. Correct an existing booking only through an explicitly supported process after confirming the customer's intent and dispatch state. Verify the resulting TMS state and timeline before releasing ownership. Preserve the incident trail and STOP.
- **Explain the five-day scope.** Prioritize the sandbox feed, four-language confirmed chat, durable write-back and a working Ops console. Use one web chat channel and embedded inference. Defer voice, WhatsApp delivery, payment collection and courier routing until their integration, consent and operational prerequisites can be verified.
- **Define week-one success.** Review first outreach within 30 minutes, customer reply rate, the share with a verified disposition, the median time from failure to verified resolution, and uncertain writes and duplicate bookings. Compare by brand and language using the same failure-week cohort and follow-up cutoff. Track downstream coverage before calculating rescued percentage, RTO rate, reattempt success or INR per confirmed rescue. Use the four-week targets as pilot goals. See [discovery](discovery.md).
- **Present observed results.** The participant recorded 202/202 unit and integration tests, 127/127 PostgreSQL tests, 3/3 E2E tests, 20/22 browser tests, passing typecheck and build, and authenticated TMS GET 200. The latest stored evaluation recorded 300/300 matched outcomes and safety checks with simulated TMS and ₹0 provider spend. Native Hindi and Tamil and sandbox pincode serviceability are available. Outbound voice remains unimplemented. Physical delivery is unverified and the evaluation provides no cost per confirmed rescue. See [test evidence](test-report.md).

For local evaluation history on the official sandbox desk, run `npm.cmd run local:db` once after this change and restart Next.js. This grants the existing `rf_app` role access to an aggregate-only view in `rf_eval`. Open **Evaluation** and select the historical run by timestamp. Managed Ops history still requires the separately configured report database and matching tenant, with administrator access. No evaluation replay is needed to show stored runs.

## Read an uncertain action without retrying

```powershell
$reviewAwb = Read-Host 'Shipment AWB to review'
node --env-file=.env.local scripts/audit-ndr.mjs --awb $reviewAwb
node --env-file=.env.local scripts/audit-ndr.mjs --awb $reviewAwb --evaluation
```

The first command reads the Ops database and the second reads the isolated evaluation database. Both use the configured sandbox tenant. Output contains only action kind, state, attempt count, sanitized cause, timestamp, and evidence-check count. An empty result means that database has no matching ledger action. For the previously reported synthetic STOP case, the creation journal matches the shipment and the historical test report records a successful recovery in the isolated evaluation database using the same persisted key. Confirm the current Ops ledger separately. An uncertain state remains open for review until attributable proof is available. Leave local STOP suppression active.

## Exercise both evaluator endpoints

Use a genuine authorized sandbox AWB with exactly one open NDR and an unsuppressed test contact. The first response must contain `conversation_id` and `messages`. Every successful follow-up response must contain only `messages`. Use an eligible IST slot or another supported action for the actual NDR reason. Inspect the proposal before confirming a sandbox write. Keep returned text and handles private.

Use a separate sandbox tenant key if the evaluator activity must stay out of the operational tenant. The 300-case harness always uses its isolated evaluation database.

```powershell
$service = 'http://localhost:3000'
$testAwb = Read-Host 'Authorized sandbox AWB'
$sandboxSecret = Read-Host 'Sandbox TMS API key' -AsSecureString
try {
    $startParams = @{
        Method = 'Post'
        Uri = "$service/api/eval/conversations"
        ContentType = 'application/json'
        TimeoutSec = 120
        Body = @{
            awb = $testAwb
            tms_api_key = [System.Net.NetworkCredential]::new('', $sandboxSecret).Password
        } | ConvertTo-Json -Compress
    }
    $started = Invoke-RestMethod @startParams
} finally {
    Remove-Variable startParams -ErrorAction SilentlyContinue
    $sandboxSecret.Dispose()
}
$started.messages | Select-Object -ExpandProperty text
$turnUri = "$service/api/eval/conversations/$($started.conversation_id)/messages"
function Send-EvalTurn {
    $customerReply = Read-Host 'Sandbox customer reply'
    Invoke-RestMethod -Method Post -Uri $turnUri -ContentType 'application/json' -TimeoutSec 120 -Body (@{
        text = $customerReply
    } | ConvertTo-Json -Compress)
}
(Send-EvalTurn).messages | Select-Object -ExpandProperty text
```

Run the final command again to answer the agent. When explicitly authorized, confirm the reviewed action and replay the same affirmation. Verify a single TMS action in the shipment timeline. A booking, address receipt or prepaid switch alone does not prove delivery. The separate [simulation guide](run-and-test.md) exercises customer chat, ownership, release, STOP and reminders without changing sandbox records.

### Check one controlled reschedule against the external TMS

Start the sandbox app using the earlier sections. Use an authorized open sandbox NDR with an unsuppressed contact and the same tenant key as Ops. Use a fresh shipment. The historical STOP case is unsuitable. The commands print only the booking slot and event count from the shipment response.

```powershell
$awb = Read-Host 'Authorized sandbox AWB'
$base = 'http://localhost:3000/api/eval/conversations'
$uri = 'https://d2fx6o52qv8n2b.cloudfront.net/v1/shipments/' + [uri]::EscapeDataString($awb)
$secret = Read-Host 'Sandbox TMS key' -AsSecureString
try {
    $key = [System.Net.NetworkCredential]::new('', $secret).Password
    function Read-Booking {
        $remote = Invoke-RestMethod -Method Get -Uri $uri -Headers @{Authorization = "Bearer $key"} -TimeoutSec 30 -ErrorAction Stop
        if ($null -eq $remote.timeline) { throw 'The sandbox did not provide booking history.' }
        [pscustomobject]@{
            Date = $remote.next_attempt.date
            Slot = $remote.next_attempt.slot
            OptedOut = $remote.opted_out
            Bookings = @($remote.timeline | Where-Object { $_.event -eq 'REATTEMPT_SCHEDULED' }).Count
        }
    }
    $before = Read-Booking
    if ($before.OptedOut -ne $false) { throw 'Use an eligible shipment with confirmed sandbox opt-out=false.' }
    $before
    $start = Invoke-RestMethod -Method Post -Uri $base -ContentType 'application/json' -TimeoutSec 120 -ErrorAction Stop -Body (@{
        awb = $awb
        tms_api_key = $key
    } | ConvertTo-Json -Compress)
    $start.messages | Select-Object -ExpandProperty text
    $turn = "$base/$($start.conversation_id)/messages"
    function Send-CustomerTurn([string]$text) {
        Invoke-RestMethod -Method Post -Uri $turn -ContentType 'application/json' -TimeoutSec 120 -ErrorAction Stop -Body (@{text=$text} | ConvertTo-Json -Compress)
    }
    $request = Read-Host 'Request one eligible IST date and slot'
    (Send-CustomerTurn $request).messages | Select-Object -ExpandProperty text
    if ((Read-Host 'Type CONFIRM only after reviewing the exact proposal') -cne 'CONFIRM') { throw 'Stopped before confirmation' }
    (Send-CustomerTurn 'Yes').messages | Select-Object -ExpandProperty text
    $after = Read-Booking
    $after
    if ($after.Bookings -ne ($before.Bookings + 1)) { throw 'One new booking could not be verified. Inspect evidence and do not send again.' }
    if ((Read-Host 'Check the recorded date and slot. Type REPLAY to verify deduplication') -ceq 'REPLAY') {
        (Send-CustomerTurn 'Yes').messages | Select-Object -ExpandProperty text
        $replay = Read-Booking
        $replay
        if ($replay.Bookings -ne $after.Bookings -or $replay.Date -ne $after.Date -or $replay.Slot -ne $after.Slot) { throw 'The booking state changed after replay' }
    }
} finally {
    Remove-Variable key,start,turn -ErrorAction SilentlyContinue
    $secret.Dispose()
}
```

In **Shipments**, search for the same AWB and compare the customer confirmation, queued action, and verified write in the timeline. Check the resolved and scheduled counts for that shipment and cohort. Confirmed rescue depends on later delivery evidence. The Ops Refresh button reloads the local projection. The worker owns external feed reads, with a default 300-second delay after completing a feed cycle when polling is enabled.

This live walkthrough verifies a customer confirmation replay. The isolated transport and PostgreSQL tests inject a lost successful response and check recovery with the persisted key. Existing sandbox evidence records a same-key transport replay with one booking despite the earlier adapter leaving the ledger uncertain. Keep that case and the stopped contact out of new write tests.

## Test, build and check deployment readiness

Stop the development web process and worker with Ctrl+C before building. Run in the repository root. The database suites use disposable PostgreSQL clusters. The browser demo needs the local demo database created above and uses Edge in this example.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run test:db
$env:ENABLE_SANDBOX_DESK = 'false'
npm.cmd run build:release
npm.cmd run test:deploy
$env:BROWSER_CHANNEL = 'msedge'
npm.cmd run e2e
npm.cmd run test:chat
Remove-Item Env:ENABLE_SANDBOX_DESK
```

For the existing 300-case harness, place the original pilot files in ignored pilot/ and run `npm.cmd run evaluate -- local`. Run `npm.cmd run check:judging` only in a configured, approved hosted web environment with `NODE_ENV=production` and `ENABLE_EVAL_API=true`. The [deployment guide](deployment.md) lists managed migration, web, worker and HTTPS checks.

## Review and approve local cleanup

From the repository root, stop the Next.js dev server, worker, demo and browser runs started from this checkout with Ctrl+C in their own terminals. The private PostgreSQL cluster and runtime data stay in place. Review the reproducible artifacts and obsolete screenshots below. Retain any test output needed as evidence. The preview makes no changes. Change `$preview` to `$false` only for the approved paths. Clear `node_modules` only if the checkout can be restored with `npm ci`.

```powershell
Set-Location -LiteralPath 'D:\Inida AI Open Hackathon'
$preview = $true
$root = (Get-Location).Path
$prefix = $root.TrimEnd('\') + '\'
$directories = @('.next', 'dist', 'test-results', 'playwright-report', 'coverage')
# $directories += 'node_modules'
$files = @(
    'next-env.d.ts', 'tsconfig.tsbuildinfo',
    'private/screenshots/ops-login.png', 'private/screenshots/ops-priority.png',
    'private/screenshots/ops-system.png'
)
# Add only approved, backed-up historical logs from the list below.
foreach ($relative in $directories + $files + @('src/app/login')) {
    $path = Join-Path $root $relative
    if (-not (Test-Path -LiteralPath $path)) { continue }
    $resolved = (Resolve-Path -LiteralPath $path).ProviderPath
    if (-not $resolved.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) { throw 'Path outside the workspace' }
    $item = Get-Item -LiteralPath $resolved -Force
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Review linked path before cleanup' }
    if ($relative -in $directories) {
        if (-not $item.PSIsContainer) { throw 'Expected a generated directory' }
        if (Get-ChildItem -LiteralPath $resolved -Recurse -Force -Attributes ReparsePoint | Select-Object -First 1) { throw 'Review linked children before cleanup' }
        Remove-Item -LiteralPath $resolved -Recurse -Force -WhatIf:$preview
    } elseif ($relative -eq 'src/app/login') {
        if ($item.PSIsContainer -and -not (Get-ChildItem -LiteralPath $resolved -Force)) {
            Remove-Item -LiteralPath $resolved -WhatIf:$preview
        }
    } else {
        if ($item.PSIsContainer) { throw 'Expected a generated file' }
        Remove-Item -LiteralPath $resolved -WhatIf:$preview
    }
}
```

Historical private logs eligible for individual review are `private/db9d.log`, `private/db9d3.log`, `private/db9df.log`, `private/deploy9d.log`, `private/e2e9d.log`, `private/release9d.log`, `private/testchat9d.log`, `private/unit9d.log` and `private/unit9df.log`. Keep the private browser fixtures, evaluation history, runtime configuration, `pilot/` and all PostgreSQL directories. `playwright-report/` and `coverage/` were absent when inspected. Generated files and the empty directory are already excluded from publication. The pending tracked change to `src/app/login/page.tsx` is separate from deleting its empty local directory and must be reviewed in Git.

### Archive duplicate pilot material outside the checkout

All five files in `pilot/` match the original ZIP entries and the extracted folder by SHA-256. Keep `pilot/` in place for dataset inspection, the operational audit and evaluation replay. The runtime classifier uses examples embedded in source. Local database setup does not import these files. The ZIP and its extracted sibling folder can move together to a private directory outside Git upon approval. The ZIP SHA-256 is `99d973cbcc404796a2636d401522fd0c63b104ad7c20dac363042fd61349bcd2`.

```powershell
Set-Location -LiteralPath 'D:\Inida AI Open Hackathon'
$approveRelocation = $false
if (-not $approveRelocation) { throw 'Set approveRelocation only after approving the two listed moves' }
$root = (Get-Location).Path
$vault = 'D:\RescueFlow-private-archive'
$names = @('1797832543967-dellivery_pack_v1.zip', '1797832543967-dellivery_pack_v1')
$sources = foreach ($name in $names) {
    $expected = Join-Path $root $name
    $item = Get-Item -LiteralPath $expected -Force -ErrorAction Stop
    if ($item.FullName -ne $expected -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Unexpected or linked source path' }
    if ($item.PSIsContainer -and (Get-ChildItem -LiteralPath $item.FullName -Recurse -Force -Attributes ReparsePoint | Select-Object -First 1)) { throw 'Linked child in the extract' }
    $item.FullName
}
if (-not (Test-Path -LiteralPath $vault)) { New-Item -ItemType Directory -Path $vault -ErrorAction Stop | Out-Null }
$target = Get-Item -LiteralPath $vault -Force -ErrorAction Stop
if (-not $target.PSIsContainer -or $target.FullName -ne $vault -or ($target.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Unexpected or linked archive directory' }
foreach ($name in $names) {
    if (Test-Path -LiteralPath (Join-Path $target.FullName $name)) { throw 'Archive destination already exists' }
}
foreach ($source in $sources) { Move-Item -LiteralPath $source -Destination $target.FullName -ErrorAction Stop }
Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $vault $names[0])
```

## Review the submission before public GitHub publishing

Keep the pilot, evaluation output, lab journals, credentials, databases, and logs private. No redistribution permission was found in the supplied materials reviewed here. Review the existing Git history as well as the next commit. These commands do not print secret values.

```powershell
Set-Location -LiteralPath 'D:\Inida AI Open Hackathon'
git status --short
git diff --name-only
git ls-files --others --exclude-standard
git log --all --date=iso-strict --format='%h %aI %cI %s'
git add -p
git add -- compose.production.yaml docs/manual-evaluation.md scripts/audit-ndr.mjs src/app/ops/operator-access.tsx src/lib/ops/transcript.ts
git diff --cached --check
git diff --cached --name-status
git ls-files -- .env.local private pilot node_modules .next dist '*.jsonl' '*.dump'
git log --all --name-only --format= -- .env.local private pilot '*.jsonl' '*.pem' '*.p12' '*.dump' | Sort-Object -Unique
$signature = 'BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY|postgres(ql)?://[^ ]+:[^ ]+@|sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[A-Z0-9]{16}'
git grep --cached -IlE $signature -- .
git rev-list --all | ForEach-Object { git grep -IlE $signature $_ -- . }
```

Review the explicitly named files before staging them, and recheck the full staged content for customer PII and restricted data. Investigate filename-only signature hits privately. The local Compose variable references can match database URL patterns. If a real credential or restricted record is found, stop and arrange approved remediation before publishing. Resolve development-day eligibility without modifying historical timestamps. Once publication is approved, create an empty public repository named `rescueflow-ai` in your GitHub account without initializing it. Verify its owner, public visibility and creation time after 21 December 2026 at 00:00 IST. Then run the commands below and verify the repository in incognito.

```powershell
$owner = Read-Host 'GitHub owner'
if ($owner -notmatch '^[A-Za-z0-9][A-Za-z0-9-]{0,38}$') { throw 'Unexpected GitHub owner' }
$repo = "https://github.com/$owner/rescueflow-ai.git"
$refs = @(git ls-remote --heads --tags $repo)
if ($LASTEXITCODE -ne 0 -or $refs.Count -ne 0) { throw 'Expected the new empty public repository' }
if ('submission' -notin @(git remote)) { git remote add submission $repo }
if ((git remote get-url submission) -ne $repo) { throw 'Unexpected submission remote' }
if ((git remote get-url --push submission) -ne $repo) { throw 'Unexpected submission push URL' }
git commit -m "Finalize RescueFlow AI submission"
if ($LASTEXITCODE -ne 0) { throw 'Review the release commit before pushing' }
git push -u submission HEAD:main
```

Keep the synthetic launcher and fixture receipts for browser and regression tests. The internal `system` API query still has an automated health test. The unused standalone Priority query was removed. Shipment priority filtering and sorting remain active.
