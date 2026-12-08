# Developer Certificate of Origin

All contributions to **IsThisColourSimilar** must be accompanied by a Developer Certificate
of Origin (DCO) sign-off. The DCO is a lightweight way for contributors to certify that
they wrote, or otherwise have the right to submit, the code they are contributing.

## How to sign off

Add a `Signed-off-by` trailer to every commit by passing `-s` to `git commit`:

```bash
git commit -s -m "fix(deltaE00): handle hue angle wrap-around"
```

This appends a line to the commit message using your configured `user.name` and
`user.email`:

```text
Signed-off-by: Jane Doe <jane.doe@example.com>
```

The name and email in the trailer **must match the commit author**. Anonymous or
pseudonymous sign-offs (including GitHub `noreply` addresses that do not correspond to
the author) are not accepted.

### Forgot to sign off?

Amend the most recent commit:

```bash
git commit --amend -s --no-edit
```

Sign off a range of commits (e.g. everything on your branch since `master`):

```bash
git rebase --signoff master
```

Then force-push your branch: `git push --force-with-lease`.

### Making it automatic

This repository ships a `prepare-commit-msg` hook that adds the trailer for you. Enable
the repository hooks once after cloning:

```bash
git config core.hooksPath .githooks
```

## Enforcement

* The `commit-msg` hook rejects local commits that lack a sign-off matching the commit
  author (and headers that are not Conventional Commits).
* Pull requests whose commits lack a valid sign-off will not be merged.

---

## Developer Certificate of Origin, Version 1.1

```text
Developer Certificate of Origin
Version 1.1

Copyright (C) 2004, 2006 The Linux Foundation and its contributors.

Everyone is permitted to copy and distribute verbatim copies of this
license document, but changing it is not allowed.


Developer's Certificate of Origin 1.1

By making a contribution to this project, I certify that:

(a) The contribution was created in whole or in part by me and I
    have the right to submit it under the open source license
    indicated in the file; or

(b) The contribution is based upon previous work that, to the best
    of my knowledge, is covered under an appropriate open source
    license and I have the right under that license to submit that
    work with modifications, whether created in whole or in part
    by me, under the same open source license (unless I am
    permitted to submit under a different license), as indicated
    in the file; or

(c) The contribution was provided directly to me by some other
    person who certified (a), (b) or (c) and I have not modified
    it.

(d) I understand and agree that this project and the contribution
    are public and that a record of the contribution (including all
    personal information I submit with it, including my sign-off) is
    maintained indefinitely and may be redistributed consistent with
    this project or the open source license(s) involved.
```

<!-- markdownlint-disable-file MD043 -- no fixed heading outline applies to this document -->
