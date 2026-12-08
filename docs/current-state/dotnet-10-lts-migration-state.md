# .NET 10 LTS migration state

The maintained backend projects now target .NET 10 LTS using SDK 10.0.405 and the current 10.0.16 runtime servicing release. Microsoft logging packages are aligned to 10.0.16. The migration intentionally changes the backend runtime prerequisite while retaining the five package targets, self-contained Windows ARM64, VS Code 1.93 minimum, Node 18 extension output, protocol schemas, scoring outputs and execution authority.

Framework-dependent packages require a current .NET 10 runtime on a supported operating system. Windows ARM64 carries its runtime. The current macOS support floor is macOS 15; native workflows now select macos-15 and macos-15-intel. Previously published .NET 8 packages and their release evidence remain historical. Candidate package version has not been advanced or published; release administration must communicate the changed runtime/OS requirements.

Local validation passed 97 security/runtime/package/lifecycle tests, 1,067 backend tests, 533 extension tests and 140 webview tests. Eleven native Windows containment cases were skipped on macOS. Characterization goldens passed twice without modification, and the native packaged scoring fingerprint matches the .NET 8 baseline exactly. There are no new C# compiler warnings relative to the baseline (86 unique warnings remain).

All five VSIX candidates passed framework/RID/assembly/dependency-graph validation. Windows ARM64 bundles .NET 10.0.16. Native macOS scoring, mutation, rollback and export passed; the owned packaged process was observed loading the 10.0.16 runtime. Isolated VS Code 1.93 and installed 1.149 host probes activated the candidate, scored the fixture, opened all three panels and generated a PDF with standard fonts.

## Deferred Windows containment validation

Independent review found a pre-existing unbounded nested-child workload, an unowned child-launch test, and an inaccurate artifact assertion in the dormant containment harness. The migration does not enable those tests or claim containment certification. Their runtime guards and target paths are retargeted only. A separate bounded, Job-owned harness repair and real Windows proof are required before activation. This limitation is separate from the active normal Windows packaged-backend acceptance gate.

The packaged acceptance helper now observes close immediately after spawn and waits for closed handles, including the exit-before-stdio-close case. Shutdown remains bounded and limited to the owned process. The previous Windows cleanup failure is addressed by this lifecycle correction and must still be verified on a real Windows runner; cleanup failures are not suppressed.

## Remaining acceptance

Exact-commit hosted Security/CodeQL, Linux/Windows native package acceptance and the two macOS hosted gates remain pending integration/push authorization. Native Windows ARM64 execution has not been established by cross-packaging. No public release or Marketplace publication has been performed.

See the [validation record and package hashes](../release-evidence/2026-12-08-dotnet-10-lts-validation.json), [design](../superpowers/specs/2026-12-08-dotnet-10-lts-design.md) and [implementation plan](../superpowers/plans/2026-12-08-dotnet-10-lts-plan.md). The validation record includes source provenance, review dispositions, implementation rulings and remaining risks.
