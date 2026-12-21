# Foundation decisions

- Use Node 24, Next App Router, React 19, TypeScript 5.9 strict and Tailwind 4. Keep ESLint 9 for current plugin compatibility, review its deprecation before release. Native elements and Lucide suffice for this page. Defer service SDKs.
- Keep application health dynamic and limited to local foundation settings. Fail invalid settings without disclosing values. Parse service settings only when needed.
- Provisional contact-to-reminder interval 45 minutes, then 30 minutes to escalation, with 5-minute polling. Confirm with the desk and model page volume against quota.
- Count delivered rescues separately from initiated actions. Confirm cohort definitions and access to delivery events.
- Defer SQL until live identifiers and a PostgreSQL test environment are available. Supabase is intended. Hosting, worker and model remain undecided.
