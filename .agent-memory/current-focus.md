# Current Focus

Earlier detail: `.agent-memory/archive/current-focus-20261223.md`. Do not read it at session start.

## Active Branch

- Branch: `main`

## Current Objective

- Maintain the released v1.0.0. No product phase is active.
- Post-v1.0 work (architecture decomposition, new features) needs explicit approval first.

## In Progress

- Nothing active. Latest work: security fixes (`126ed658`) and the .NET 10 LTS migration (`9a0947e5`), both on `main` 2026-12-08.

## Blockers

- `main` CI is failing (checked 2026-12-23): `build-test (windows-latest)` fails an assertion, so packaging jobs are skipped.
- The daily Security workflow has failed since 2026-12-22: high advisories in `parse5-htmlparser2-tree-adapter` 7.1.0 and `parse5-parser-stream` 7.1.2 (`vscode-extension`).

## Validation Status

- 2026-12-08: local backend, extension, webview and packaging checks passed on macOS. Hosted Windows CI did not.

## Next Recommended Step

- Fix the Windows CI failure and the two npm advisories, then add both checks to the `main-protection` ruleset.
- Awaiting a user decision: review `docs/superpowers/plans/2026-08-21-post-v1-architecture-decomposition-plan.md` before Task 1.
- Deferred: the dormant Windows containment test harness is unsafe to activate and needs its own repair.

## Relevant Files

- `docs/security/2026-12-08-remediation-validation.json`
- `docs/superpowers/specs/2026-08-21-post-v1-architecture-decomposition-design.md`
- `.agent-memory/sessions/2026-12-08-2130-codex-dotnet10-main-merge.md`

## Last Updated

- Date: `2026-12-23`
- By: Claude (shortened from the archived file; older next steps were not re-verified)

## Protected Main Push Recovery

- Pushed fix/main-push-memory-archive with the two existing memory-only commits and opened PR #9.
- Archive preservation and diff whitespace checks passed.
- PR #9 has all five required hosted checks registered; next: inspect results and merge after explicit approval.
