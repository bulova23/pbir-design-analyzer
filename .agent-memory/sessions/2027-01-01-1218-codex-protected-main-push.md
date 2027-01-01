# Protected main push recovery

- Objective: resolve the rejected main push without weakening repository protections.
- Confirmed clean worktree at start, main one commit ahead of origin/main, and no open PR.
- Existing commit only archives the previous current-focus file and shortens its active copy.
- Validation: git diff --check passed; archive matches the origin/main current-focus file byte for byte.
- Required checks: release-contract, release-gates, build-test (ubuntu-latest), build-test (macos-latest), CodeQL C# and TypeScript. Both workflows trigger on pull requests.
- Prepared local branch fix/main-push-memory-archive at the existing commit; main and existing commit unchanged.
- Pending explicit user approval for external communication: push branch and create pull request. No remote writes or merge performed.
- Next: push the prepared branch, create PR, and inspect hosted checks after approval.
