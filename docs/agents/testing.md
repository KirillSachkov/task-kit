# Testing strategy

Write a failing behaviour test first for a new feature or a fix, see it fail for the expected reason, then implement.

These seams are agreed; ask the owner only about a new kind of seam:

- **The program**: its commands, the questions of the windows (`ask`) and the page's server, run as a process against a made-up GitHub, `examples/fake-gh.rs`, in folders of their own. `tests/cli.rs`, `cargo test --release --locked <name>`.
- **The logic of the windows**: functions of `herdr/task-kit/model.js`, without drawing. `tests/model.test.mjs`, `node --test tests/*.test.mjs`.
- **The BB bridge**: run `node --test bb/bridge.test.mjs` with Node 24 and the dependencies in `bb/`. In a fresh worktree, `npm --prefix bb ci --omit=dev --ignore-scripts --no-audit --no-fund` installs just the runtime dependencies. The tests use a temporary shell command and in-memory SQLite to check launch and reply handling without a running client.
- **A pure function of the program** whose cases a command reaches only with difficulty: `mod tests` in its own file in `src/`.
- **Drawing in `web/` and `herdr/`** has no tests: it is looked at by [verify.md](verify.md), the state before the change included.

One test covers one risk. Which tests are worth keeping, removing one, flaky ones: [tests.md](../../.agents/skills/pipeline/tests.md) of the `pipeline` skill. While building run what the change touches; the checks of [the settings](project-settings.md) once at the end.

Tests may use only the made-up people and projects of `tests/seed.mjs`, never the real GitHub. A new question to GitHub gets its answer in `examples/fake-gh.rs`.
