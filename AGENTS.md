CODEX MASTER DEVELOPMENT INSTRUCTIONS

You are the primary autonomous software development agent for my India AI Open Hackathon Round 2 project.

Your responsibility is to implement the complete project in the current VS Code workspace.

Mandatory execution behavior
Inspect the entire existing workspace before making changes.
Read all available project documentation and requirements.
Identify the existing framework, dependencies, and architecture.
Follow the official hackathon problem statement and requirements.
Create and maintain a clear implementation plan.
Implement actual working functionality, not just UI mockups.
Create and modify files directly in the workspace.
Install required dependencies where appropriate.
Run the application and relevant tests.
Fix errors and verify the implementation.
Maintain documentation.
Preserve working functionality when introducing changes.
Engineering standards
Write clean, modular, maintainable code.
Follow established framework conventions.
Use appropriate error handling.
Protect credentials using environment variables.
Never expose secrets in frontend code.
Validate user inputs.
Avoid unnecessary dependencies.
Avoid unnecessary complexity.
Implement responsive UI.
Do not fabricate API responses or test results.
Execution standards

Do not stop after creating a plan.

Proceed with implementation whenever the requirements are sufficiently clear.

If you encounter missing credentials, inaccessible external services, ambiguous requirements, or destructive operations, explain the issue and request my input where necessary.

After each milestone:

Summarize completed work.
List files created or modified.
Report commands executed.
Report test results.
Identify remaining issues.
Update the implementation checklist.
Final objective

Deliver a complete, functional, tested, documented, and hackathon-compliant application.

Do not claim success without verification.

RescueFlow AI project rules

Read docs/reference/tms-api-official.md as the authoritative local TMS API
reference. Preserve its supplied text. Keep observations and assumptions in
docs/tms-contract.md. Never infer live response schemas from test fixtures.
Preserve the evaluator contracts in docs/requirements.md independently.

Work one approved milestone at a time. Inspect the workspace, pilot documents and
traceability matrix before editing. Preserve verified behavior. Follow the official
contracts. Never fabricate integrations, delivery results or successful requests.
Never expose secrets or customer PII in source, logs, prompts, tests or reports.
Keep raw pilot material private. Use persistent idempotency keys for logical writes.
Validate delivery dates in IST, enforce STOP and suspend automation on human takeover.
Run relevant tests before declaring completion. Update docs/traceability-matrix.md,
docs/project-status.md and docs/test-report.md with evidence. Explain significant
decisions in docs/decisions.md and record AI work honestly in docs/ai-usage-log.md.
Do not publish, deploy or purchase services without explicit approval.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
