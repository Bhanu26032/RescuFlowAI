# Release planning · 22 December 2026

These are planning estimates, not supplier quotes. No account, resource or deployment was created. Illustrations use INR 90/USD as a budgeting assumption, not a live exchange rate. Exclude taxes, transfers beyond allowances, build minutes, optional backups, domains and vendor-specific surcharges. Recheck at purchase and budget through 31 January 2027 including billing boundaries. No uptime guarantee is assumed.

## Selection

Prefer DigitalOcean App Platform with separate always-running web and worker components and a same-region managed PostgreSQL Standard database. Use the Node 24 Dockerfile, explicit worker command and migration job in [deployment](deployment.md). Require private networking, restricted trusted sources, a verified database hostname and the downloaded CA in DB_CA_PEM. Remove sslrootcert from the URL because databaseOptions accepts only sslmode=verify-full. Require a successful restricted-role test and measured 95-second request path before accepting the platform. If routing timeouts or memory are unsuitable, use a Linux Droplet plus managed PostgreSQL with an operator-maintained HTTPS proxy and supervisor. Do not loosen TLS verification.

Option | Monthly USD and INR example | Fit and limits
---|---|---
[App Platform](https://docs.digitalocean.com/products/app-platform/details/pricing/) with [managed PostgreSQL](https://www.digitalocean.com/pricing/managed-databases) | Two fixed 1 GiB components at $10 each plus $15.15 database example = $35.15 or ₹3,164 | Managed containers, HTTPS and worker. Keep paid replicas running. Static hosting is insufficient. Check [limits](https://docs.digitalocean.com/products/app-platform/details/limits/) and [verify-full](https://docs.digitalocean.com/products/databases/postgresql/how-to/connect/). Upload timeout does not establish evaluator response deadlines.
[Droplet](https://www.digitalocean.com/pricing/droplets) plus same database | 2 GiB VM $12 plus $15.15 = $27.15 or ₹2,444 | Paid persistent VM. Build separately to reduce RAM demand. Set proxy read timeout above 95s, e.g. 130s. Own patching, HTTPS, restarts and monitoring. Single VM outage affects both services.
[Railway](https://docs.railway.com/pricing) | Illustrative average 1.5 GB total RAM, 0.2 vCPU, 5 GB volume and 5 GB egress = $15 + $4 + $0.75 + $0.25 = $20 or ₹1,800 | Hobby $5 minimum included in usage. Free services can sleep. Disable sleeping, attach durable [Postgres](https://docs.railway.com/databases/postgresql) storage, check CA trust and backups. [HTTP](https://docs.railway.com/networking/public-networking/specs-and-limits) allows five minutes without data and up to 15 with transfer. Actual usage varies.
[Render web and worker](https://render.com/articles/production-rails-hosting-guide) plus [Postgres](https://render.com/hosting/postgresql) | $7 + $7 + $6 + $1.50 for 5 GB = $21.50 or ₹1,935 | Simple service split and [100-minute HTTP limit](https://render.com/docs/render-vs-heroku-comparison). [Free](https://render.com/docs/free) web sleeps after 15 minutes and free DB expires after 30 days. [Internal DB TLS](https://render.com/docs/postgresql-creating-connecting) lacks verify-full. Require a compatible trusted database path before selection. Different DB may change price.
[Vercel Pro](https://vercel.com/pricing) plus external worker and DB | $20 + $10 + $15.15 = $45.15 or ₹4,064 | Next web fits [Fluid Compute limits](https://vercel.com/docs/functions/limitations) of 300s default and 800s standard Pro maximum. Hobby cannot supply an always-running worker. External DB and worker, connection limits, secure networking and different build path require additional verification.

Size using memory and CPU measurements, including scrypt sign-in, concurrent workers and traffic bursts. Check total connection limits including rolling deployments. Ensure DNS and outbound access for the official TMS and OpenAI. Monitor health and queue age continuously. Verify proxy log redaction, cookie handling, request timeout, backups and restore before public access.

## Cost and optional voice

[GPT-5 mini pricing](https://developers.openai.com/api/docs/models/gpt-5-mini) provides an example only. At $0.25 per million uncached input and $2 per million output tokens, an assumed 1,000 input and 200 output tokens per call cost $0.00065. Three such calls per conversation across 300 conversations cost $0.585 or ₹52.65. This excludes retries, extra output including reasoning, tools and other services. Model compatibility with the exact SDK parameters, availability and quality require approved testing. No call was made. Use actual ai_usage, billed totals and exchange rates. At ₹3,164 monthly infrastructure alone, at least 317 confirmed rescues in the same period are needed to stay within ₹10 each before variable costs.

Voice is MISSING. A future pilot needs consent and opt-out review, authorized caller identity, provider onboarding, status callbacks, language coverage, human fallback and cost caps. [Twilio's India destination rates](https://www.twilio.com/en-us/voice/pricing/in) list $0.0496/minute for mobile, about ₹4.46 per minute before speech, number, recording, tax and retries. This does not establish route eligibility. Two minutes would consume most of the target per successful rescue and unanswered attempts can raise cost. Allow a planning estimate of one to two engineering weeks after provider and compliance clearance, then a separate measured pilot. No calling authorization is assumed.

## Windows container rehearsal

Docker Desktop, docker, docker-compose, nerdctl and Podman were unavailable here. No installation or settings were changed. After separate approval follow [Docker's Windows guide](https://docs.docker.com/desktop/setup/install/windows-install/). Check winver, Task Manager → Performance → CPU → Virtualization, and run `wsl --version` and `wsl --status`. Confirm supported 64-bit Windows, virtualization and WSL 2.1.5 or later. If required and authorized, use an administrator PowerShell to run `wsl --install --no-distribution` for missing WSL or `wsl --update` for an older version. Restart if prompted. Download Docker Desktop for the machine's architecture from the official guide, review licensing, select the WSL 2 backend and launch in Linux container mode.

From the project root run these only on the approved machine. Stop on any error. Check that port 3000 and the example project and image names are unused. Choose a unique project and image if occupied. Preserve the private validation file for its volume. Never print interpolated Compose output.

```powershell
docker version
docker compose version
docker compose ls
docker image ls rescueflow-validation
Get-NetTCPConnection -State Listen -LocalPort 3000 -ErrorAction SilentlyContinue
$env:COMPOSE_PROJECT_NAME='rescueflow9baudit'
node -e "require('fs').writeFileSync('.env.9b',['DB_PASSWORD','KEY','SESSION','TMS'].map(k=>'VALIDATION_'+k+'='+require('crypto').randomBytes(32).toString('hex')).join('\n'),{flag:'wx',mode:384})"
docker compose --env-file .env.9b config --quiet
docker compose --env-file .env.9b build web
docker compose --env-file .env.9b up -d --no-build
docker compose --env-file .env.9b ps -a
docker compose --env-file .env.9b exec web node -e "const f=require('fs');for(const p of ['private','pilot','tests','.env','.env.local','scripts/replay.mjs','scripts/demo.mjs'])if(f.existsSync(p))process.exit(1);console.log('path check passed')"
Invoke-RestMethod http://127.0.0.1:3000/api/health/live
Invoke-RestMethod http://127.0.0.1:3000/api/health/ready
docker compose --env-file .env.9b exec web node scripts/check-service.mjs web
docker compose --env-file .env.9b exec worker node scripts/check-service.mjs worker
docker compose --env-file .env.9b exec db psql -U rf_validation_owner -d rf_validation -c "select count(*),min(applied) from rescue.deployment_migrations"
docker compose --env-file .env.9b down
docker compose --env-file .env.9b up -d --no-build
docker compose --env-file .env.9b ps -a
docker compose --env-file .env.9b exec db psql -U rf_validation_owner -d rf_validation -c "select count(*),min(applied) from rescue.deployment_migrations"
docker compose --env-file .env.9b exec worker node scripts/check-service.mjs worker
docker compose --env-file .env.9b exec web node scripts/check-service.mjs web
docker compose --env-file .env.9b down
```

Wait for healthy services and migration exit 0 each time. Compare the six migration records and earliest timestamp. Inspect built layers privately for unapproved files as well. The default internal network needs actual loopback reachability testing. Do not expose PostgreSQL or remove volumes. This rehearsal deliberately expects AI unavailable.

## Separate judging gate

Generic health can succeed while AI is absent. For a future approved judging deployment set RF_RUNTIME=hosted, ENABLE_EVAL_API=true on web and configure both provider settings. Keep polling off until separately authorized. Run the following within the actual web service without echoing secrets. It fails on a missing flag, absent provider or failed readiness. Rehearse separately from validation mode.

```sh
node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health/ready',{signal:AbortSignal.timeout(10000)}).then(async r=>{const b=await r.json();if(r.status!==200||b.ready!==true||b.ai!=='configured'||process.env.ENABLE_EVAL_API!=='true')process.exit(1)}).catch(()=>process.exit(1))"
```

Check the worker separately. With approval, POST an empty JSON object to both exact paths on an isolated staging tenant using an invalid handle. Expect 400 invalid from enabled handlers, 404 disabled otherwise. Configuration alone cannot validate billing or inference. Require an approved provider smoke run and full synthetic evaluator exchange before declaring readiness. Review [external gates](external-verification.md).
