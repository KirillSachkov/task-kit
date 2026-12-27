# task-kit

One person's tasks from all their projects on one board of GitHub: the program `task-kit` in Rust, a tab for Herdr in JavaScript, a page for the browser, and the skill `work-tasks` for agents.

This repository is written for everybody. Code, tests, pictures and commits use invented names: `ann`, `home`, `shop`, `site`. Commits and issues are in Russian, everything for agents in English. Tasks and ideas are Issues, their labels and rules: [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md).

## Where things are

| Task | Read |
| --- | --- |
| A question to GitHub | `src/github.rs`: GraphQL through `gh`, each question with a name |
| What a task and the board are, what can be done to them | `src/tasks.rs` |
| The board, the projects, what the columns and labels mean | `src/settings.rs` |
| The common rules of tasks and their copies in the projects | `src/rules.rs` |
| Giving a task to an agent, the words it gets | `src/start.rs` |
| A question of a window | `src/ask.rs`: one JSON question, one answer, the same for Herdr and the browser |
| The page in the browser, its key | `src/web.rs`, `web/` |
| The tab in Herdr | `src/herdr.rs`, `herdr/task-kit/`; the contract is “Tabs of other mods” in the `docs/architecture.md` of [herdr-kit](https://github.com/KirillSachkov/herdr-kit) |
| Installing, updating, the skill | `src/life.rs`, `install.sh`, `install.ps1` |
| What agents are told | `skill/work-tasks/`, with the `writing-for-agents` skill; in Russian for people `docs/work-tasks.ru.md`, changed in the same commit |
| Why it is so | [docs/decisions.md](docs/decisions.md) |

## Rules

- A window looks, starts an agent, copies, and lets the person move, close and delete a task. Recording one and writing under it are commands for agents; deleting is not among them.
- The program writes the card of a task, the label of its state when the settings name labels, a comment, and the end of a task. Other labels, statuses of issues, subtasks and boards of a project are shown as they are.
- The label and the column are changed together, the label first (`stand`). What was changed apart comes together at the next reading of the board (`Snapshot::agree`): the later change wins.
- Before a change the task is read from GitHub: what is kept may be old. The same answer brings the columns, for a name from before may belong to another one now. After it the kept answer is corrected in place, and an older answer still on its way does not undo it (`Snapshot::fetch`).
- A press is shown before GitHub knows it (`effect`, `changed` in `model.js`) and taken back when GitHub refuses. In Herdr the tab carries it out: what an overlay waits for ends with the overlay.
- A window draws what is kept at once and asks GitHub in the background.
- `herdr/task-kit/model.js` is run by the tab and by the page in the browser: logic without drawing goes there, with a test.
- Every text a person sees stands in both languages side by side: `l!("…", "…")` in Rust, `L('…', '…')` in JavaScript. Documents are pairs, `X.md` and `X.ru.md`.

## Work

1. `cargo test` and `node --test tests/*.test.mjs`. Tests run the real program against a made-up GitHub, `examples/fake-gh.rs`, in folders of their own; use the same variables (`Place::command` in `tests/cli.rs`) to try something by hand, so that no real board is touched.
2. After a change in `herdr/`: `bench/bench push`, then look with a mouse, in both themes. After one in `web/`: 390, 820 and 1280 pixels, both themes.
3. A new question to GitHub gets its answer in `examples/fake-gh.rs`, and is tried once on the real one, on a board made for it.
4. Change the document that describes it in the same commit, and `CHANGELOG.md` with `CHANGELOG.ru.md` when a person will notice.
5. Commit and push to `main`, check that CI is green. `./install.sh` puts the build on this computer.

Release: the version in `Cargo.toml`, `cargo build` for `Cargo.lock`, a section `## [x.y.z] - date` in both changelogs, one commit; with CI green `git tag vX.Y.Z && git push origin vX.Y.Z`. Done when the line from the README installs that version on a clean Linux.
