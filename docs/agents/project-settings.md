# Project settings

The `pipeline` skill holds the order of work. Here is what this project decides.

| Question | Here |
| --- | --- |
| Merge | Show the checked result and evidence by default («делай», «сделай», «реализуй»). Mark the Issue [waiting](issue-tracker.md) and keep the branch. «Сделай и влей» or «вливай» authorizes the merge after checks without another prompt. |
| After the merge | Follow `Test`. A manual [release](#release), installation or deployment requires an explicit request for that action. The [installers and setup guides](#routes) go live on push to `main`. Name that effect before pushing. For «влей без выпуска» stop before a push that changes them. |
| Delivery | Main: a task branch, then `git push origin HEAD:main` as a fast-forward. What a person will notice gets a line under `## [Unreleased]` in `CHANGELOG.md` and `CHANGELOG.ru.md` in the same change |
| Workplace | A worktree `~/Worktrees/task-kit/<task>` from fresh `origin/main` |
| Checks | `node --test tests/*.test.mjs && cargo test --release --locked && cargo clippy --release --locked --all-targets -- -D warnings && shellcheck install.sh .github/pack.sh bench/bench`: under a minute from a clean checkout |
| CI | `Test`, 2–5 minutes. A push to `main` runs `test (ubuntu-latest)`, which also installs and removes the packed program and tests the [BB bridge](testing.md), and `test (windows-latest)`. macOS is tested only by you: run the checks on this Mac before every push to `main` and [before the tag](#release), a contributor's PR included. Follow it: `gh run watch --exit-status $(gh run list --workflow Test --commit $(git rev-parse HEAD) --json databaseId -q '.[0].databaseId')` |
| Verification | `verify-app` with [verify.md](verify.md) |
| Tests | [testing.md](testing.md) |
| Shared between sessions | The installed `task-kit` with `~/.config/task-kit`, `~/.cache/task-kit` and the real board are the owner's: a task runs its own build by [verify.md](verify.md). The container `task-kit-bench` is one for all: `docker ps --filter name=task-kit-bench` shows whether somebody has it |

## Routes

Always full here, besides the common list:

- `install.sh`, `install.ps1`, `INSTALL.md`, `INSTALL.ru.md`, `skill/work-tasks/setup.md`: people, their agents and `task-kit upgrade` read them from `main`, so the push is their release;
- `src/life.rs`, `src/herdr.rs`, `src/rules.rs`: they write and delete files in a person's home and projects;
- whatever changes what the program writes to a person's GitHub: labels, cards, comments, the end of a task;
- the key and the host check of the page in `src/web.rs`.

Contracts of other programs are here the JSON of `ask` and `--json`, the files of settings, and the names of commands and options. The words of a printed line are not.

## Release

A tag `vX.Y.Z` runs `Release`: the tests on Linux and Windows, six archives, a GitHub release. The install line and `task-kit upgrade` take the latest one; an update also replaces the skill and the Herdr tab the program has put on that computer.

1. What will change: `git log --oneline $(gh release view --json tagName -q .tagName)..origin/main`
2. The commit of the version: `Cargo.toml`, `cargo build --release` for `Cargo.lock`, `## [Unreleased]` renamed to `## [X.Y.Z] - date` in both changelogs. A new ability raises the second number, the rest the third. As a commit of its own it goes the documents route.
3. The checks on this Mac, on the clean commit of the tag: no job of `Release` runs the tests on macOS. Passed on this very commit already → go on.
4. Release: `git tag vX.Y.Z <commit> && git push origin vX.Y.Z`, then `gh run watch --exit-status $(gh run list --workflow Release --branch vX.Y.Z --json databaseId -q '.[0].databaseId')`, 4–6 minutes. It failed → nothing is published: `gh run rerun <id> --failed` when the check was flaky, otherwise fix `main` and release the next number.
5. Check: `gh release view vX.Y.Z` lists six archives and `SHA256SUMS`, and a clean Linux gets that version:

   ```sh
   docker run --rm ubuntu:22.04 sh -c 'apt-get update -qq && apt-get install -yqq curl >/dev/null 2>&1; curl -fsSL https://raw.githubusercontent.com/KirillSachkov/task-kit/main/install.sh | sh && ~/.local/bin/task-kit version'
   ```

6. Previous version back: `gh release edit v<previous> --latest`. Whoever has updated keeps the new one until `task-kit upgrade`. Labels, cards and settings it has changed stay changed. A fault in `install.sh` needs a revert on `main` instead.

`./install.sh` in a clone puts an unreleased build in place of the installed program: only when the owner asks.

## Clean up

- The stand: “Stop” in [verify.md](verify.md). A bench you started: `bench/bench down`.
- From the main checkout: `git pull --ff-only`, `git worktree remove ~/Worktrees/task-kit/<task>`, `git branch -d <branch>`. The build folder and `.evidence/` go with the worktree.
