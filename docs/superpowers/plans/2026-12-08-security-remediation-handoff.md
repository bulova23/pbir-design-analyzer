# Security Remediation Investigation and Codex Implementation Plan

> **For agentic workers:** Use the executing-plans skill to implement this handoff task by task. Implementation was approved December 8, 2026. Publication and repository administration remain separate actions.

**Goal:** Restore a trustworthy Security pass, remediate vulnerable dependencies, and retire the December 31 exceptions without weakening existing controls.

**Architecture:** Keep dependency policy in the existing repository script and baseline configuration. Update the locked dependency graph and build toolchain independently of the shipped extension host contract. Use a small testable policy evaluator and scanner adapter, without introducing a security framework or changing scoring, RPC, mutation authority, or public product contracts.

**Tech stack:** npm lockfile v3, Node.js, TypeScript/React, esbuild/Vite, VSCE, .NET 8, xUnit, GitHub Actions/CodeQL.

**Spec:** The user's December 8 investigation request, existing AGENTS.md boundaries, and the evidence and requirements recorded below. This is a proposed implementation handoff, not a claim that fixes have shipped.

## Investigation outcome — December 8, 2026

The December 6 failure is a legitimate dependency-policy rejection. It is not a CodeQL failure or an npm installation failure. The audit database now identifies vulnerabilities that the lockfile and baseline do not cover. Dependency changes and Node engine drift in PR #8 compound the problem. There is no evidence here of exploitation.

- [PR #8](https://github.com/bulova23/pbir-design-analyzer/pull/8) merged December 6 at 20:05:07 UTC, producing **123a6c82c9b37a500040e7a484471e9a16081f44**. Its head was **323904618b696cfcf3acb3f88bb19d6a10044a58**.
- [Security run 47695390732, job 146227072073](https://github.com/bulova23/pbir-design-analyzer/actions/runs/47695390732/job/146227072073) checked out that merge commit. Node was **18.20.8**, npm **10.8.2**. Installation succeeded with engine warnings. The validator exited 1 for browserslist, cross-spawn, handlebars, markdown-it, and source-map-js. CodeQL C# and TypeScript succeeded.
- The [PR-head Security run](https://github.com/bulova23/pbir-design-analyzer/actions/runs/34394470038) had already failed September 9: its dependency job rejected browserslist. This was an existing unresolved failure before the December merge, not five findings first introduced on December 6. Current advisory publication dates differ; do not retroactively attribute all five to the September failure.
- GitHub's main branch and local clean main both remained at **123a6c82** when checked December 8. The branch inventory returned only main; the latest PR was #8; there were no subsequent commits, remediation PRs, or later runs in the returned recent history. No PR conversation comments were returned.
- [CI run 47695390669](https://github.com/bulova23/pbir-design-analyzer/actions/runs/47695390669) was **cancelled overall**, not fully green. All three build jobs, release gates, five target packages, and Linux/Windows packaged acceptance passed. macOS arm64 packaged acceptance was cancelled. Those passes do not override Security failure.
- Compared with the pre-PR main commit **4c56eaf3**, package.json adds a global glob override, ESLint 10/flat config, @eslint/js and globals, and newer Jest/ts-jest versions. The security workflow and validator did not receive corresponding Node/policy repairs. Prior successful August security evidence is historical, not evidence that current dependencies are safe.

Evidence sources: live GitHub PR/run/job/branch/commit APIs; local package manifests, lockfile, workflow files and validator at the above commit; a fresh npm audit; existing .NET restore assets and a fresh NuGet vulnerability listing. Second Brain search for this specific incident returned no matches, so no vault source was used.

## Dependency chains, exposure, and patch floors

All five named packages are transitive **devDependencies** in the lockfile. A read-only esbuild build with the production extension entrypoint and options examined 273 inputs and found none of these five. Installed versions matched the lockfile for the five and brace-expansion. Source search found no direct product imports of the five. The VSIX excludes node_modules, and its verifier already rejects that directory. Excluding node_modules alone does not prove a dependency is absent from bundled JavaScript.

| Finding | Locked path | Exposure and remediation floor |
| --- | --- | --- |
| cross-spawn **critical**, 7.0.6 | ESLint 10.10.0 → cross-spawn; Jest 30.5.1 → @jest/core → jest-changed-files → execa 5.1.1 → cross-spawn | Developer/CI process spawning, especially Windows batch commands with attacker-influenced commands or arguments. No product bundle input. Resolve every 7.x copy to **7.1.1 or later**, not merely 7.1.0: a later bypass affects versions below 7.1.1. [Windows command injection advisory](https://github.com/advisories/GHSA-w3gc-668g-rf8f). |
| handlebars **critical**, 4.7.9 | ts-jest 29.4.12 → handlebars | Test tooling; AST objects reaching compilation are a critical injection condition. No product renderer using it was found. The AST advisory explicitly distinguishes string templates from untrusted ASTs; do not claim ts-jest is demonstrably exploitable. Resolve to **4.7.10 or later**, rechecking all advisories. [AST confusion advisory](https://github.com/advisories/GHSA-8r5x-fm3f-whwj). |
| browserslist **high**, 4.28.1 | @vitejs/plugin-react 4.7.0 → @babel/core 7.28.6 → @babel/helper-compilation-targets → browserslist | Build configuration/custom stats can trigger crashes, prototype writes or memory exhaustion. No product bundle input. Resolve to **4.28.7 or later**. [Custom stats advisory](https://github.com/advisories/GHSA-73wf-gq98-2v4g). |
| markdown-it **high**, 14.2.0 | @vscode/vsce 3.9.2 → markdown-it | Packaging/document rendering; malicious or pathological Markdown can stall tooling. No runtime Markdown renderer using it was found. Resolve 14.x to **14.3.3 or later**, covering multiple parsing fixes. [Default-options parsing advisory](https://github.com/advisories/GHSA-gfr2-rv44-r23c). |
| source-map-js **high**, 1.2.1 | Vite 6.4.2 → PostCSS 8.5.14 → source-map-js | Build-time source maps; malicious indexed-map offsets can block the event loop. No product bundle input. Resolve to **1.2.2 or later**. [Indexed map advisory](https://github.com/advisories/GHSA-68fv-2mgg-jv7q). |

These are minimum versions addressing the retrieved advisories, not permission to ignore later advisories. Prefer compatible parent updates and normal lockfile re-resolution. All five currently report a fix available and their parents' declared ranges permit these floors. Do not add them as direct production dependencies or apply an indiscriminate force upgrade. Use a narrowly scoped, documented override only if parent resolution cannot otherwise select a safe compatible version.

### Higher runtime priority hidden by an existing exception

**brace-expansion 2.1.0 is in the production dependency graph and the extension bundle:** vscode-languageclient 9.0.1 → minimatch 5.1.9 → brace-expansion 2.1.0. The read-only esbuild metafile includes brace-expansion/index.js and languageclient's minimatch. Its existing exception says transitive dev tooling, which is inaccurate for this copy. Pattern expansion can create CPU/memory exhaustion; reachability from attacker-controlled patterns in this product has not been demonstrated. Package presence is proven; exploitability is not.

The fresh audit reports high findings for the installed 2.x copy and newer dev copies. For 2.x, the retrieved combined advisory ranges require **2.1.7 or later** to clear all listed advisories, including moderate ones; audit all resolved copies after refresh. Prefer a compatible languageclient/minimatch dependency update or a scoped 2.x override. Do not force the 2.x API onto other majors. Treat this as a runtime dependency repair, not an automatic exception renewal.

## Node 18 compatibility

The full locked development graph is **not Node 18 compatible**. The failing job's EBADENGINE warnings are evidence, even though npm ci returned success:

- ESLint 10.10.0 and @eslint/js require **^20.19.0 || ^22.13.0 || >=24**.
- VSCE 3.9.2 requires **>=20**; its Azure and secretlint dependencies also require newer Node. Cheerio/Undici require at least 20.18.1 in the locked graph.
- Glob 13.0.6 advertises Node 18 support, but its transitive lru-cache requires 20 or >=22. A top-level engine declaration is insufficient.
- Security uses Node 18; CI/release use Node 20. Both major lines are now EOL according to the [Node.js release table](https://nodejs.org/en/about/previous-releases).

**Recommendation:** use Node **24 LTS** consistently for build, test, security and packaging. Record an exact current 24.x patch and npm version in implementation evidence. First verify all selected dependencies support it. Preserve esbuild's **node18** extension target and the **VS Code ^1.93.0** engine contract. Build-tool Node and VS Code's embedded extension-host Node are separate contracts; a toolchain migration alone does not justify raising the minimum VS Code version or emitting newer runtime APIs. Exercise the oldest supported VS Code and current stable without credentials or publication.

The Vite exception's Node 18 rationale is stale for the whole toolchain. Try the patched compatible Vite 6 line first; choose a newer major only as a deliberate, tested compatibility change. Retaining a complete Node 18 build contract would instead require a much broader downgrade/pinning exercise across tooling and would keep an EOL build runtime; it is not recommended.

## December 31 exception risk and validator defects

There are **13 package exceptions**, all owned by release-owner and expiring **2026-12-31**, plus a policy baselineExpiry with the same date. The five newly rejected packages have no exceptions.

- npm exceptions: vite, brace-expansion, fast-uri, form-data, js-yaml, linkify-it, nanoid, postcss, tmp, undici, ws.
- NuGet exceptions: System.Net.Http and System.Text.RegularExpressions.
- Fresh npm audit reproduced **47** vulnerable package entries: **2 critical, 13 high, 31 moderate, 1 low**.

Precise accounting: the **13 high** entries are brace-expansion, browserslist, fast-uri, form-data, linkify-it, markdown-it, nanoid, postcss, source-map-js, tmp, undici, vite and ws. **10 high entries are currently excepted; 3 high and 2 critical are unapproved.** js-yaml does not appear as a current high/critical entry; classify it from fresh evidence before removing its exception.

The existing validator has consequential gaps:

1. It parses npm JSON but does not validate the audit schema or subprocess result. A JSON error object without vulnerabilities is treated as zero findings. Spawn errors, timeout/output truncation, and invalid responses must fail closed. npm audit exit 1 with a valid vulnerability report is normal and must still be evaluated.
2. It ignores NuGet process failure and searches plain text for only two hard-coded package names. Other vulnerable NuGet packages can be missed.
3. npm exceptions are matched only by package name and date. Declared severity, scope, owner, reason and baselineExpiry are not enforced. A high exception can cover a later critical finding.
4. NuGet exceptions are checked only for name presence: **expiry is never enforced**. The current npm date comparison permits exceptions through December 31 UTC and rejects on January 1; NuGet would continue accepting them indefinitely.

Four isolated probes, using a copy of the current validator and fake scanner executables outside the repo, confirmed exit **0** for: npm error JSON/exit 1; expired NuGet exception; failed NuGet scanner; high npm exception with a critical finding. No production files or security configuration were changed for these probes.

A fresh `dotnet list service-dotnet/tests/Tests.csproj package --vulnerable --include-transitive --format json` returned high findings for **System.Net.Http 4.3.0** ([advisory](https://github.com/advisories/GHSA-7jgj-8wvc-jh57)) and **System.Text.RegularExpressions 4.3.0** ([advisory](https://github.com/advisories/GHSA-cmhx-cq75-c4mj)). Existing restore assets trace xunit.extensibility.core/execution 2.6.2 → NETStandard.Library 1.6.1 → these packages, with an additional regex edge through System.Xml.ReaderWriter. This proves the test graph, not shipment in the backend. Verify the RpcHost publish graph independently before reasserting test-only scope.

## Priorities and delivery sequence

| Priority | Work | Acceptance deadline and rationale |
| --- | --- | --- |
| P0 | Restore fail-closed scanner/error and exception enforcement; repair runtime brace-expansion and both critical tooling dependencies | Before accepting any new security pass or publishing another artifact. False passes and bundled vulnerable code carry the greatest long-term risk. |
| P1 | Align build tooling on Node 24; repair the three other unapproved high packages and related graph findings | Same remediation branch, before hosted validation. Engine warnings are not proof of supported execution. |
| P1 | Reassess and retire all December 31 exceptions, including NuGet graph remediation and dev-server/build dependencies | Target December 23 for review, leaving time before December 31. Do not silently extend any expiry or reinterpret a runtime package as tooling. |
| P2 | Keep scanner outputs as bounded CI evidence, document toolchain/exception policy and schedule expiry detection | Before remediation closure. Existing Security only runs on push/PR, so expiry alone cannot trigger a new run. A daily scan detects expiry without a commit. |

## Global constraints

- Preserve full-graph npm auditing, high/critical rejection, owner/reason/scope/expiry exceptions, NuGet transitive auditing, CodeQL C# and TypeScript, secret scanning and packaging checks.
- Do not use --omit=dev as the authoritative audit, continue-on-error, || true, a higher audit threshold, blanket allowlists, auto-extended dates, disabled secret checks, or force fixes to obtain green status.
- Preserve trusted-workspace behavior, protocol validation, deterministic preview/apply/rollback, advisory-only AI, and the score-panel message-router try/catch.
- Preserve VS Code ^1.93.0 and node18 output until a separately approved runtime compatibility change. No release, Marketplace, credentials, branch-protection changes or external messages are authorized by this handoff.
- Keep changes bounded to dependency/toolchain/security support plus their tests and documentation. No scoring or architecture decomposition work.

## Review focus

- Scanner error JSON and empty successful-looking output must not become an empty audit.
- A package-level high exception must not exempt critical findings or a runtime copy outside its declared scope.
- Expiry must work identically across ecosystems, with deterministic UTC boundary tests.
- Bundled dependencies must be assessed through actual build inputs, including libraries declared as devDependencies but imported by runtime code.
- Updated tooling must package the same supported targets and load in the minimum supported extension host.

## Task 1 — Characterize and close policy bypasses

**Files:** modify scripts/validate-security.mjs and config/security-baseline.json; create scripts/validate-security.test.mjs. Add a small adjacent evaluator module only if needed to keep import and CLI side effects separate.

**Interfaces:** preserve the CLI command and exit convention: 0 means valid reports and policy pass; nonzero means vulnerability/policy/scanner failure. Test seam: evaluateSecurity({ npmAudit, nugetReport, policy, today, npmPackages }) returns { failures: string[] }; runSecurity({ runScanner, today }) returns an integer exit code. today is an injected UTC YYYY-MM-DD string, never a production bypass environment variable. npmPackages maps lockfile paths to version/dev metadata for scope checks.

- [ ] Write deterministic failing tests before changing behavior; run `node --test scripts/validate-security.test.mjs` from root.
- [ ] Scanner tests: valid audit v2 with metadata and empty vulnerabilities/exit 0 passes; valid audit v2 with findings/exit 1 evaluates findings; error JSON, `{}`, missing/malformed fields, invalid JSON, unexpected exit >1, spawn error, signal/timeout, and output truncation all fail. A scanner failure must print a diagnostic and never print the success message.
- [ ] Keep npm invocation `npm audit --audit-level=high --json`, with no omitted dependency class. Retain all high/critical entries regardless of direct/transitive status. Read the lockfile for declared scope validation; unknown scope fails.
- [ ] Parse NuGet JSON, checking report version, error logs, requested project/framework coverage, and top-level/transitive vulnerability arrays. Pin the .NET SDK in Security with actions/setup-dotnet and restore explicitly. Scan the existing test graph plus RpcHost's production graph, with project-specific exceptions. NuGet exit 0 with vulnerability entries still requires evaluation; nonzero or incomplete reports fail.
- [ ] Validate baseline schema, supported policy values, real ISO dates, nonempty owner/reason/scope, package/severity, duplicate exceptions and baselineExpiry. Add ecosystem/project/version bounds to exceptions where needed; reject ambiguous matching. Permit existing high exceptions to cover high only, not critical; cover critical only with a separately approved explicit critical exception. Do not create any such exception in this change.
- [ ] Expiry contract: dates remain inclusive UTC. With expires=2026-12-31 and an otherwise valid baseline, a matching high entry is accepted on 2026-12-30 and 2026-12-31 and rejected on 2027-01-01 in both npm and NuGet. Expired records fail validation even if the scanner no longer reports the package, requiring retirement. Test baselineExpiry independently with later-dated entries; it must not be ignored.
- [ ] Test high-without-exception and critical-without-exception failure; high exception versus critical failure; wrong ecosystem/project/version/scope failure; duplicate/malformed exception failure; unexpected new NuGet high package failure; production brace-expansion against a dev-only exception failure. Preserve owner diagnostics without printing credentials.
- [ ] Verify tests pass and the real current graph still fails until Task 2 repairs it. A stricter validator is expected to expose the mis-scoped brace-expansion exception; do not relax it.

## Task 2 — Update dependencies and toolchain without changing host compatibility

**Files:** vscode-extension/package.json, package-lock.json; .github/workflows/security.yml, ci.yml, release.yml; config/security-baseline.json; existing toolchain documentation. Inspect eslint.config.mjs and fix the lint invocation only if the Node/ESLint migration requires it.

**Interfaces:** frozen npm install on Node 24; unchanged npm build/test/package scripts and extension engine. Task 1 remains the authoritative pass/fail evaluator.

- [ ] Record baseline audit and `npm ls cross-spawn handlebars browserslist markdown-it source-map-js brace-expansion --all --package-lock-only` before changing the graph.
- [ ] Move every explicitly selected build/test/security/release Node version to 24. Add a documented development engine range bounded to the validated 24.x line; verify npm ci under engine-strict mode so unsupported transitive engines cannot hide behind warnings. Do not change the embedded extension output target.
- [ ] Refresh compatible resolutions to meet the five patch floors and repair production brace-expansion 2.x. Recheck all duplicate/nested copies, peer compatibility, and the global glob override; remove or narrow that override only after proving the affected parent APIs and security remain correct. Avoid unrelated major upgrades.
- [ ] Refresh Vite/PostCSS, VSCE/Azure/Undici, Jest/test utilities and other excepted dependency paths as needed. A raw audit should have zero critical and ideally zero high entries. Any remaining high requires an existing valid exception accurately covering advisory/version/ecosystem/scope, with explicit owner review; no new exception or expiry extension is authorized.
- [ ] For each exception, record path, versions, advisories, execution context, remediation or remaining constraint. Remove records only when the finding is absent or an approved policy replacement exists. Correcting brace-expansion to runtime scope is not a substitute for patching it.
- [ ] Run npm ci with `npm_config_engine_strict=true` on Node 24/npm chosen for CI; pass with no EBADENGINE or peer-invalid graph. A second frozen install must not change package-lock.json. `npm ls --all` must return 0.
- [ ] Run fresh full-graph audit and Task 1 CLI; all five names and vulnerable brace-expansion copies must be absent from the high/critical results. Add a test rejecting any reintroduction below the known patch floors while retaining live advisory evaluation.

## Task 3 — Retire NuGet exceptions and enforce December expiry

**Files:** service-dotnet/tests/Tests.csproj (and any actual dependency parent requiring a compatible update), config/security-baseline.json, scripts/validate-security.test.mjs, .github/workflows/security.yml.

**Interfaces:** NuGet JSON report consumed by Task 1; no new runtime dependency or public API.

- [ ] Refresh restore evidence and trace both legacy packages from their actual parent. Prefer a compatible supported xUnit 2.x/test-tooling update that removes the legacy graph; do not jump to xUnit 3 or pin legacy BCL packages as production dependencies merely to silence the scanner.
- [ ] Scan Tests.csproj and RpcHost/RpcHost.csproj separately after restore. Both legacy vulnerabilities must disappear from their respective scanned graphs before their exceptions are removed. Independently inspect publish deps/assets to prove whether legacy assemblies ship; do not infer runtime scope from a test project reference.
- [ ] Run full backend Release tests. Windows-only integration coverage must execute on Windows; report expected platform skips separately. Verify fixture tests remain opt-in.
- [ ] Reconcile all 13 records before December 31. If an exception cannot be retired, supply evidence and a proposed bounded approval request to the release owner; leave Security failing after expiry unless that owner explicitly approves a change. Never fabricate renewed approval.
- [ ] Add a daily Security schedule, preserving push and pull_request triggers and CodeQL languages. Its dependency job must use the same validator. Test the January 1 boundary through injected time in unit tests, not by changing system time or production dates.

## Task 4 — Runtime, packaging, and hosted acceptance

**Files:** add a focused bundle-dependency test alongside existing packaging tests; extend scripts/verify-vsix.mjs only where needed; retain existing package/acceptance commands and release target manifest. Add bounded scanner JSON upload with always() and no continue-on-error if evidence upload is implemented.

**Interfaces:** build metafiles are transient verification evidence; package commands and product output contracts stay unchanged. Tests must verify emitted graph inputs, not substring absence in minified code.

- [ ] Add an esbuild metafile assertion using the production extension options: none of cross-spawn, handlebars, browserslist, markdown-it or source-map-js is a runtime input. Assert that any runtime brace-expansion input resolves to a patched version; check production import closure and webview build inputs separately. DevDependency metadata alone is insufficient.
- [ ] Add CLI/CI policy tests to the Security workflow. Negative fixture tests must make the test harness pass by asserting rejection; they must not disable the real scan. A real scanner error must fail Dependency policy even when artifact upload succeeds.
- [ ] From vscode-extension on the selected Node 24 toolchain run: `npm run lint`, `npm run build`, `npm test`, `npm run validate:contract`, `npm run validate:protocol-contracts`, `npm run validate:docs`, and `npm run validate:release-contract`. Every command exits 0; report any pre-existing lint failure explicitly and repair only the migration-related cause.
- [ ] From root run `dotnet test service-dotnet/tests/Tests.csproj -c Release`, `node scripts/run-pbir-characterization.mjs`, `node --test scripts/validate-security.test.mjs`, `node scripts/validate-security.mjs`, and `git diff --check`. All exit 0, with any existing platform skips identified.
- [ ] Package and verify every target in vscode-extension/config/release-targets.json using `node scripts/package-vsix.mjs --target TARGET` and `node scripts/verify-vsix.mjs --target TARGET`: win32-x64, win32-arm64, linux-x64, darwin-x64, darwin-arm64. Keep node_modules/source exclusions, backend executable identity, version consistency, PDFKit assets and webview output checks.
- [ ] Run native package acceptance on Linux x64, Windows x64 and macOS arm64 using `node scripts/package-acceptance.mjs --target TARGET` on matching hosts. All three must complete; the earlier cancelled macOS job is not accepted as evidence. Do not claim native arm64 Windows/x64 macOS acceptance from cross-packaging alone.
- [ ] Smoke-load the packaged extension in VS Code 1.93.0 and current stable on supported hosts: activation, report scoring, all three webviews, PDF review export with standard fonts, and packaged backend startup succeed. No unsupported runtime APIs, unexpected external module loads, changed protocol payloads, credential use, or report mutation occurs. Preserve untrusted-workspace denial.
- [ ] On the resulting exact commit require hosted **Dependency policy**, **CodeQL C# and TypeScript**, and complete CI/package acceptance success. Record run URLs, commit SHA, Node/npm/.NET versions, audit counts, exception disposition and native acceptance evidence. Audit-only green or successful builds do not satisfy completion.

## Codex execution prompt

Read AGENTS.md, this handoff, and current repo memory. Recheck remote main and Security evidence before editing because the investigation snapshot can age. Create an isolated worktree from clean main under ~/.worktrees/pbir-design-analyzer/fix-security-dependency-policy when implementation is authorized. Preserve any user changes. Execute Tasks 1–4 with tests first for validator behavior; keep dependency, policy and compatibility changes reviewable. Do not publish, merge, change repository protections, handle credentials, communicate externally, add exceptions or extend December 31 expiries without explicit authorization. Do not weaken audits, CodeQL, secret checks, trust boundaries or packaging checks. Report exact commands, outcomes, remaining risk and evidence limitations. If any scanner cannot complete, report failure rather than an empty result.

## Investigation validation and limits

Verified live PR metadata, job logs/steps, current branch/commit/PR/run history; reproduced full npm audit totals and locked dependency paths; checked engines and installed versions; built the extension in memory with esbuild input metadata; enumerated NuGet vulnerabilities; reproduced four fail-open cases in isolated fixtures. No dependency changes, workflow edits, production implementation, full product regression run, new VSIX packaging, exploit execution, publication or repository-settings changes were performed. The bundle check covers the current installed graph and extension entrypoint, not historical Marketplace artifacts or a completed webview/VSIX audit. Installed targeted versions matched the lockfile, but a fresh clean install remains an implementation acceptance requirement.

## Implementation status — December 8, 2026

Local implementation and verification are complete; see [validation evidence](../../security/2026-12-08-remediation-validation.json). All 13 exceptions were retired without extending the baseline deadline. Hosted exact-commit CodeQL/Security and Linux/Windows native checks remain pending push authorization.
