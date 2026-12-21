# Local verification · 21 December 2026

Windows 10.0.26300, PowerShell 5.1, Node 24.12.0, npm 11.6.2, Git 2.50.0.windows.1.

| Command | Result |
|---|---|
| npm install --no-fund | Installed, audit reported zero vulnerabilities. ESLint 9 deprecated. |
| npm ci --dry-run --offline --no-audit --no-fund | Lockfile accepted, no clean reinstall performed |
| npm run dataset | 2,000 events and 300 samples valid |
| npm run typecheck | Next type generation and strict tsc passed |
| npm run lint | Passed cleanly after naming PostCSS config |
| npm test | 14 unit and 2 route tests passed |
| npm run build | Next production build passed |
| BROWSER_CHANNEL=msedge with npm run e2e | 2 passed, 375 and 1280 px, no horizontal overflow |

Playwright ran npm run dev -- --hostname 127.0.0.1 --port 3210. GET /api/health returned HTTP 200 with application ok at both widths. Invalid foundation flag produced a generic 503 in the route test. Color environment warnings had no test failures.

TMS DNS failed outside and inside sandbox. See [contract](tms-contract.md). No database, AI, evaluator, delivery or deployment tests. Sandbox process startup failed during work, so local verification used approved owner commands. Git operations used command-scoped safe.directory for the workspace because Git and workspace owners differed.
