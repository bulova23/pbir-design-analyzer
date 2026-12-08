# .NET 10 LTS migration

The user approved migrating the backend, SDK/CI, installation prerequisites and packaged runtimes to .NET 10 LTS after reviewing .NET 8's end of support. The change preserves scoring outputs, RPC/protocol contracts, trusted-workspace enforcement, advisory-only AI, deterministic mutation authority, release targets, and the existing security policy. It intentionally raises the backend runtime prerequisite to .NET 10; the VS Code engine and Node 18 emitted extension target stay unchanged.

## Approach

Use a direct .NET 10 retarget of all eight maintained C# projects, including test fixtures, rather than an SDK-only update (which leaves the unsupported runtime) or dual-targeting .NET 8 (which continues shipping an unsupported path and doubles validation). This follows the user's explicit upgrade instruction. Select the current serviced SDK 10.0.405/runtime 10.0.16 from Microsoft's December 8 metadata. Keep dependency changes limited to migration/security requirements; do not add new providers or public contracts.

Update current runtime guards, test assembly paths, NuGet scan framework parameters, CI SDK selection and user-facing installation/startup messages. Historical release evidence and old architecture evidence remain historical. Existing worker-profile wire schema stays unchanged; integration evidence must describe the actual .NET 10 worker instead of claiming .NET 8 or silently skipping Windows tests.

Keep the five release targets and self-contained Windows ARM64 policy. Verify runtimeconfig/deps identity, explicit .NET 10 requirements for framework-dependent packages, and all existing package exclusions and secret/security controls. The minimum supported operating systems follow .NET 10's supported OS policy; do not imply that installing a runtime makes an unsupported OS supported.

The previous commit's hosted Security/CodeQL passed; Linux native acceptance and all five package jobs passed. Windows native functional acceptance completed scoring/mutation/rollback/export but failed cleanup with EPERM, and macOS native CI was cancelled. The acceptance helper currently signals backend exit without awaiting close. Fix that bounded process ownership/cleanup race with a regression test as part of making migration acceptance meaningful; do not suppress cleanup failures or kill unrelated processes.

## Verification

Establish .NET 8 baseline, then run .NET 10 backend suites, existing read-only characterization goldens, extension/webview suites, lint/protocol/security gates and both NuGet project scans. Add focused regression coverage for .NET 10 launch instructions and test harness process shutdown. Package all five targets; assert runtimeconfig/deps identify .NET 10 with correct self-contained behavior; execute native macOS acceptance and minimum/current installed VS Code probes. Compare the normalized packaged scoring fingerprint with the recorded .NET 8 baseline. Hosted Linux/Windows/CodeQL checks remain required before claiming cross-platform certification.

Sources: https://dotnet.microsoft.com/en-us/platform/support/policy/dotnet-core ; https://builds.dotnet.microsoft.com/dotnet/release-metadata/10.0/releases.json ; https://learn.microsoft.com/en-us/dotnet/core/compatibility/10

## Windows containment deferral

Independent review found that building the previously dormant inert runner in CI would activate an unbounded recursive nested-child workload and an unowned child-launch test. Remove the proposed activation. Retarget its projects/guards for compatibility, retain the existing conditional gate, and do not recommend executing the unsafe cases. A bounded Job-owned containment harness repair is a separate task requiring real Windows validation. Windows packaged-backend native acceptance remains active and independent.
