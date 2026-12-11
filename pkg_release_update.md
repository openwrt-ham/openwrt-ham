# Automatic PKG_RELEASE maintenance

A git `pre-commit` hook, `bin/pre-commit-pkg_version`, gives every commit that
changes a package a new `PKG_RELEASE`, so two different states of a package
never share a version.

## Packages

- A package is a `ham/<pkg>/` directory whose `Makefile` has the lines
  `PKG_VERSION:=<version>` and `PKG_RELEASE:=<number>`.
- A commit *touches* a package if it changes any file under `ham/<pkg>/`.
  Files outside the package's directory, like `ham/tests.mk`, don't count.
- Packages that belong together, like `svxlink`, `svxlink-uci` and
  `luci-app-svxlink`, each have their own `PKG_VERSION`; keep them in sync by
  hand.

## The hook

For every package the staged changes touch, compared to `HEAD`:

- If `PKG_VERSION` changed, `PKG_RELEASE` becomes `1`.
- Otherwise it becomes `HEAD`'s `PKG_RELEASE` plus one, whatever it was set
  to in the working tree.

The hook writes the new value into the staged Makefile and into the Makefile
in the working tree. Only the `PKG_RELEASE` line changes; other staged or
unstaged changes in the Makefile stay as they are. It prints each change,
e.g. `luci-app-sa818: PKG_RELEASE 2 -> 3`.

Amending a commit (`git commit --amend`) bumps the release again, because the
hook can't tell an amend from a new commit. That leaves a gap in the release
numbers, which is harmless: they only need to increase. Use
`git commit --amend --no-verify` to keep the number.

A package that is new in the commit, or whose Makefile has no numeric
`PKG_RELEASE`, is left alone.

## When the hook does nothing

- While a rebase, cherry-pick, revert or merge is in progress
- For the first commit of a repository, which has no `HEAD`
- With `git commit --no-verify`
- When `OPENWRT_HAM_NO_RELEASE_BUMP=1` is set

## Consequences

- A build made before a commit has the previous release number. The commit
  records the next one, so rebuild after committing to get packages that match
  the commit.
- After a version change, test builds made before the commit (e.g. `0.2.0-r5`)
  are higher than the committed `0.2.0-r1`, and devices with such a build won't
  upgrade to it by themselves. Reinstall the package there.

## Tests

`bin/test-pre-commit-pkg_version` creates a temporary repository with fake
packages and checks:

- a commit touching a package bumps its release, others stay unchanged
- a release set by hand is replaced by `HEAD`'s + 1
- a version change sets the release to 1
- other changes in the Makefile, staged or not, are kept as they were
- amending bumps again, and `--amend --no-verify` doesn't
- changes outside the packages and new packages don't change any release
- the hook does nothing during a rebase, for the first commit, and with
  `OPENWRT_HAM_NO_RELEASE_BUMP=1`
