# Security workflow investigation

- Objective: investigate PR #8 dependency-policy failure and provide remediation handoff; no production changes authorized.
- Plan: verify GitHub run and subsequent progress; trace locked dependencies, runtime exposure, engines and exception enforcement; write risk-ranked plan and precise acceptance tests.
- Baseline: clean main at 123a6c82; GitHub main matches, no subsequent PRs/commits visible.
- Evidence: Dependency policy failed; CodeQL passed; locked packages and Node engine warnings confirmed.
- Second Brain query completed without matches.
- Status: complete; implementation not performed.
- Deliverable: docs/superpowers/plans/2026-12-08-security-remediation-handoff.md.
- Verified: live repository/run history; fresh audit totals; locked and installed dependency paths/engines; in-memory extension bundle inputs; NuGet vulnerability listing; four isolated validator false-pass probes; handoff coverage and diff whitespace.
- Key risks: runtime brace-expansion under a dev-only exception; scanner errors and NuGet expiry accepted; Node 18/20 build drift; December 31 exception retirement.
- Next: implement the bounded handoff in an isolated worktree when authorized; retain all security controls.
