# Dependency security policy

The dependency gate audits the complete npm graph, including development tooling, and both the .NET test graph and packaged RpcHost graph. High and critical findings fail unless an explicitly approved exception matches the package, ecosystem, project, exact resolved version, severity, execution scope and unexpired date. Development exceptions additionally require fresh build evidence that each affected package path stays out of all runtime bundles. Scanner failures are failures, never an empty audit.

## Toolchain and host compatibility

Use Node 24.22.1 and npm 12.2.3 for installation, security checks, builds and packaging. The repository .nvmrc selects Node; package.json development engines validate the Node 24 line and the selected npm version. CI explicitly selects the same versions. Install dependencies with engine checking:

```sh
cd vscode-extension
npm_config_engine_strict=true npm ci
```

This toolchain requirement applies to development. The shipped extension still supports VS Code 1.93 and emits JavaScript targeting Node 18. Do not change its host requirement as a side effect of upgrading build tooling.

The backend now targets .NET 10 LTS. The repository global.json selects SDK 10.0.405 with patch roll-forward; Security verifies that the selected SDK is in the 10.0 line. Security installs the .NET 10 SDK and restores the audited project graph before scanning. For local validation use a serviced .NET 10 SDK and runtime; a newer major SDK alone does not guarantee the test host can run. The December 8 security-remediation evidence records the earlier .NET 8 baseline and remains historical.

## Running the controls

From the repository root:

```sh
node --test scripts/validate-security.test.mjs scripts/security-runtime.test.mjs
node scripts/validate-security.mjs
```

From vscode-extension:

```sh
npm run validate:security-runtime
```

The runtime check examines the production extension build inputs and emitted module inputs from all three webviews. It rejects the five tooling libraries from the December incident if they enter a runtime bundle and checks patched brace-expansion versions. It also enforces known dependency version floors at every lockfile depth. A live audit remains necessary because fixed version floors cannot anticipate future advisories.

The Security workflow retains push and pull-request scans, CodeQL for C# and TypeScript, and adds a daily 06:23 UTC scan so expiry does not depend on another commit. Packaging secret checks, trust restrictions, protocol validation and report execution controls remain unchanged. Raw scanner output is not printed on scanner errors because it can contain registry details. Bounded public package/advisory evidence is retained for 14 days in the dependency-policy artifact, including failure status. Inherited npm omit settings cannot exclude development, optional or peer dependencies; NuGet audit-source warnings and incomplete framework reports fail closed.

## Exceptions and expiry

The December 8 remediation retires all 13 previous package exceptions. No package is currently allowlisted. The existing baseline review deadline remains December 31, 2026; the validator fails after that date even with an empty exception list, until the release owner explicitly approves a baseline review. No deadline was extended by the remediation.

Dates are inclusive in UTC: an exception expiring December 31 is valid through that day and fails January 1. Expired records fail even when the package no longer appears in the current report; remove retired records with supporting audit evidence.

A future approved exception must include:

- package, ecosystem (npm or nuget), project and exact versions;
- high or critical severity, with no automatic escalation coverage;
- scope, owner, reason and an expiration no later than the baseline deadline.

npm project scope is vscode-extension. Development scopes require a development package; transitive development scope additionally requires a transitive finding. Runtime dependencies require explicit runtime scope. NuGet exceptions are project-specific; transitive test scope cannot cover the RpcHost production graph. The package's actual build inputs must also support any claim that it is tooling-only.

The CLI accepts no environment variable to bypass expiry, omit tooling or turn scanner errors into success. Tests inject scanner results and dates through functions, without changing production time or policy.

## December 8 remediation evidence

Compatible npm resolution selected cross-spawn 7.1.2, handlebars 4.7.10, browserslist 4.29.6, markdown-it 14.3.3, source-map-js 1.3.0, brace-expansion 2.1.8, PostCSS 8.5.34 and Vite 6.4.6. All high and critical npm findings were removed. Moderate findings remain visible and are not exempted or hidden; the existing high/critical rejection threshold is unchanged.

Updating xUnit from 2.6.2 to 2.9.3 removed NETStandard.Library 1.6.1 and its vulnerable System.Net.Http and System.Text.RegularExpressions packages from the test graph. Both test and RpcHost vulnerability reports were clean. No legacy BCL package was added to the production graph.

See the [investigation and acceptance handoff](../superpowers/plans/2026-12-08-security-remediation-handoff.md) for the original incident evidence, priorities and remaining hosted/platform verification requirements. A local pass does not replace hosted CodeQL or native acceptance on another operating system.

The [per-exception disposition record](2026-12-08-exception-dispositions.json) records every former exception, old and current resolved paths/versions, available advisory identities, the corrected runtime scope, and retirement reason. The original current audit had no js-yaml entry; its historical advisory identity is intentionally not invented.

The [local remediation validation record](2026-12-08-remediation-validation.json) contains test counts, candidate package hashes, host probe details, review rulings and pending hosted/platform checks. These candidate packages are not a published release.
