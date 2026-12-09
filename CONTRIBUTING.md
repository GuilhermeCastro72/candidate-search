# Contributing

## Branches

- `main` is protected: no direct commits. A git hook in `.githooks/pre-commit` blocks them.
- Every feature gets its own branch named `CS-<NN>-<short-name>`, where `NN` is the task number from the plan (`docs/superpowers/plans/2026-12-08-candidate-search.md`).
  - `CS-01-monorepo-scaffold`, `CS-02-database-schema`, `CS-08-hybrid-search`
  - Fixes outside the plan use the next free number above 18, e.g. `CS-19-fix-upload-limit`.
- A branch merges into `main` only after lint, type check and tests pass on it:
  ```sh
  npm run lint && npm run typecheck && npm test
  git switch main
  git merge --no-ff CS-01-monorepo-scaffold
  ```

## Enable the hook after cloning

```sh
git config core.hooksPath .githooks
```

Once the repo is on GitHub, `main` should also get a branch protection rule (require a pull request and passing CI), so the rule holds even without the local hook.
