# 0019 — Error tracking: Sentry cloud (EU), API errors only

- **Status:** accepted
- **Date:** 2026-12-24
- **Affects:** [architecture.md](../architecture.md#errors-and-logs), [compliance.md](../compliance.md#error-tracking), README

## Context and problem

Until now a 500 was only a log line: nobody would notice it, and the logs have no storage yet (Q20). We want each unexpected error, with its stack trace and request id, in one place, also in development. It must not cost a server: there is no hosting budget before go-live. And an error report is a new place where personal data could leak, so it needs the same rules as the logs.

## Considered options

- **Sentry cloud, EU data region**: free Developer plan (one user, a monthly event quota), nothing to host. Data stored in Frankfurt. Needs a DPA before real users.
- **Self-hosted Sentry**: needs about 16 GB of RAM on its own, more than a small VPS or a development laptop can spare.
- **GlitchTip** (accepts the Sentry SDK) in Docker: light, free, all data stays local. A different interface, and one more service to run and later to host.
- **Logs only**, until hosting is chosen: nothing new, and nobody sees errors.

## Decision outcome

**Sentry cloud in the EU region, for API errors only.** Code: `src/observability/`.

- **Off without `SENTRY_DSN`.** Tests and CI never set it, so they send nothing. `instrument.ts` starts Sentry before the app (`node --import`, required in ESM); `pnpm sentry:check` sends one test error.
- **What is reported:** errors that end as a 5xx, from `HttpErrorFilter`, plus crashes (uncaught exceptions, unhandled rejections). A 4xx is the client's mistake and is never reported.
- **What an event holds:** the stack trace with five lines of code around each frame, the method and path (no query string), the `requestId` tag, the user's id when signed in, and the release (git commit).
- **What it never holds:** no headers, cookies, bodies, query strings, IP addresses, local variables or database query values. All `dataCollection` categories are switched off one by one, and the object is typed as `ExhaustiveDataCollection`, so an SDK update that adds a category fails the build until it is decided. `beforeSend` and `beforeBreadcrumb` drop the same fields again and replace emails in messages.
- **No tracing** for now. Request metrics are a separate step (TODO.md).
- **Source maps**: Node runs with `--enable-source-maps`, so stack traces already point at `.ts` lines; nothing is uploaded, and no Sentry auth token is needed.

### Consequences

- Good: errors are visible from today, at no cost, through the SDK most teams use.
- Good: the data sent is decided in one typed place and tested.
- Bad: a third-party processor. Before go-live: sign Sentry's DPA, keep the EU region, set retention as short as the plan allows (30 days or less) and use a separate production project and DSN. Listed in [compliance.md](../compliance.md#go-live-checklist).
- Bad: the free plan has a monthly event quota. A burst of one error (for example the public Photon server refusing requests, G10) can use it up; Sentry groups it as one issue, but every event counts.
- Bad: in the Docker image there is no source code, so events show `.ts` file names and lines but no code around them.
