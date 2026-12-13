# Custom Management Center builds

`patched` is upstream `main` plus the patches listed in `.fork-kit.toml`. Every
push to `patched` builds the single-file panel and publishes it as
`management.html` in a GitHub release `<version>-custom.<n>` marked latest
(`custom-release.yml`). `<version>` is the newest upstream release tag in the
merged history, without its `v`, so upstream's `release.yml` (which publishes
on `v*` tags) never runs for it.

BierDav/CLIProxyAPI downloads the panel from this repository's latest release
(its `internal/managementasset`), so a release reaches the gateway at its next
panel update check (at most three hours, or on restart).

## Keeping up with upstream

[fork-kit](https://github.com/BierDav/fork-kit), run by BierDav/fork-kit's
central `sync-forks.yml`, merges upstream `main` into `fork-kit/sync` every two
hours and keeps one pull request into `patched` open for it.

- **Clean merge, green checks, no upstream `.github/` changes:** the PR merges
  itself, and the push to `patched` releases.
- **Conflicts:** the PR is labelled `fork-kit:conflict` and lists the
  conflicting files with the patches they belong to. Resolve them on
  `fork-kit/sync` (`npx github:BierDav/fork-kit#v0.4.0 resolve`, or GitHub's
  conflict editor), then merge the PR yourself.
- **Upstream changed `.github/`:** nothing is pushed until a human has reviewed
  the change. Run `sync-forks.yml` in BierDav/fork-kit with this repository and
  `allow-workflow-changes` once you have.
- **Holding a PR:** add the label `fork-kit:hold` to any PR into `patched`.

Required checks on `patched`: `verify` (upstream's `ci.yml`: tests, lint and
build) and `fork-kit/hold`.

## Repository settings this relies on

- The fork-kit GitHub App is installed on all repositories; its key exists only
  in BierDav/fork-kit. `.github/workflows/fork-kit.yml` is only the guard.
- A ruleset on `patched`: a pull request and the required checks; no force
  pushes or deletion. Repository admins may bypass it.
- Auto-merge and merge commits are allowed.
