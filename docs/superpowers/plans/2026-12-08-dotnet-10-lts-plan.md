# .NET 10 LTS Implementation Plan

> **For agentic workers:** Execute inline with the executing-plans skill and test-driven changes; obtain one independent whole-branch review. The user has approved implementation; do not infer publication or further shared-main changes.

**Goal:** Move maintained backend and packaged runtime paths to serviced .NET 10 LTS without changing scoring or execution authority.

**Architecture:** Retarget existing projects and deployment paths, preserving their boundaries. Keep security framework validation explicit and preserve release-target shape.

**Tech stack:** .NET SDK 10.0.405/runtime 10.0.16, xUnit 2.x, Node 24/npm 12.2.3, TypeScript/React, esbuild/Vite and VSCE.

**Spec:** ../specs/2026-12-08-dotnet-10-lts-design.md

## Global constraints

- Preserve protocol schemas, scoring goldens, mutation/rollback controls and all high/critical security gates and expiry policy.
- Retain VS Code ^1.93.0, node18 emitted extension code, five platform targets and self-contained Windows ARM64.
- Retain historical evidence; edit current requirements and operational guides only.
- Preserve original checkout notes; use ~/.worktrees/pbir-design-analyzer/chore-dotnet-10-lts.

## Review focus

- Windows integration discovery must require the .NET 10 host; do not activate the dormant unsafe containment runner. Defer containment proof while retaining the separate Windows packaged-backend acceptance gate.
- NuGet scanner must validate exact new frameworks and reject obsolete/wrong-framework/error reports.
- Native acceptance must wait for owned backend shutdown before removing extracted Windows executables.
- Final VSIX runtimeconfig/deps must prove .NET 10 identity for framework-dependent and self-contained targets.
- User-facing prerequisite instructions must identify .NET 10 without altering Node/VS Code host requirements.

## Task 1 — Baseline and framework/toolchain migration

- [ ] Run baseline backend and extension tests using current .NET 8 configuration; capture characterization/packaged scoring reference from the prior validation record.
- [ ] Add/adjust regression fixtures to require net10.0/net10.0-windows scan targets and .NET 10 startup guidance; observe the expected failures before production edits.
- [ ] Update global.json, all maintained csproj files, workflows and current harness/output-path guards to .NET 10. Keep worker proof schema and authority unchanged.
- [ ] Run targeted tests, complete backend suite and repeated characterization. Verify NuGet JSON version/shape with actual .NET 10 CLI and adjust parsing only if real compatibility evidence requires it.

## Task 2 — Packaging and native acceptance

- [ ] Reproduce that the acceptance close helper fails to wait for backend close; add a deterministic regression before repairing ownership-bound shutdown.
- [ ] Await graceful/bounded owned-process shutdown and preserve cleanup failure reporting. Never bypass Windows tests or add arbitrary sleep/retry-only cleanup.
- [ ] Add runtimeconfig/deps checks to package verification, with tests rejecting .NET 8 artifacts and mismatched self-contained settings.
- [ ] Package and verify all five targets; execute native macOS scoring/mutation/rollback/export and compare the prior normalized scoring fingerprint. Keep Windows/Linux native proof pending real matching-host runs.

## Task 3 — Documentation, full validation and review

- [ ] Update current READMEs, usage/runtime troubleshooting, security policy and Windows integration guide for the intentional .NET 10 prerequisite; retain historical evidence files.
- [ ] Run full backend and extension/webview suites, lint, security tests/live scans, generated/protocol/document/release contracts, frozen install and characterization.
- [ ] Smoke-test minimum VS Code 1.93 and installed stable host; record package hashes, runtime versions and any platform limits in a new migration evidence record.
- [ ] Obtain one independent code review and fix material findings with regression coverage. Exclude generated tracked binaries from the source change. Commit a reviewable local branch with no publication.
