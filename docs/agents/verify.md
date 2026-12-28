# Verify here

Facts for `verify-app`. The stand is a build of the checkout with a made-up GitHub (`examples/fake-gh.rs`) and folders of its own, so no real board and no installed program is touched.

## Start

From the root of the checkout, at the SHA to verify:

```sh
cargo build --release --locked --bins --examples
S="$PWD/.evidence/stand"; rm -rf "$S"; mkdir -p "$S"
node tests/seed.mjs "$S/github.json" en    # or ru
for n in home shop site; do git init -q "$S/$n"; git -C "$S/$n" remote add origin "git@github.com:ann/$n.git"; done
cat > "$S/task-kit" <<END
#!/bin/sh
export HOME="$S" USERPROFILE="$S" LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 TASK_KIT_CONFIG_DIR="$S/config" TASK_KIT_CACHE_DIR="$S/cache" TASK_KIT_BIN="$S/bin" HERDR_KIT_STATE="$S/kit" HERDR_APP_HOME="$S/app" TASK_KIT_GH="$PWD/target/release/examples/fake-gh" FAKE_GH="$S/github.json"
exec "$PWD/target/release/task-kit" "\$@"
END
chmod +x "$S/task-kit"
"$S/task-kit" board https://github.com/users/ann/projects/1
for n in home shop site; do "$S/task-kit" project "$S/$n"; done
```

The revision is the checkout's: `git rev-parse HEAD`, with `git status --short` empty. `version` names only the number of the release.

Stop: `.evidence/stand/task-kit stop`, the page's process ends within five seconds; then `rm -rf .evidence/stand`.

## Drive

- **Command line**: `.evidence/stand/task-kit <command>`, such as `list`, `show shop#12`, `move shop#16 todo`. The bare `task-kit` is the installed one, with the real board.
- **Page**: `.evidence/stand/task-kit open --print` starts the server and prints the address with its key; open it with `agent-browser` in a session of your own. After a rebuild run `stop` first, or the old page answers. It ends by itself after half an hour without a question.

| The item needs | How to get it |
| --- | --- |
| Another state of tasks, a label, an old date | Edit `.evidence/stand/github.json`, then `list`, or “Ask GitHub” on the page |
| State labels in the projects | `.evidence/stand/task-kit label on` |
| GitHub that fails or is slow | `FAKE_GH_FAIL=<name of the question in src/github.rs>` or `FAKE_GH_SLOW=<ms>` before the command |
| The skill as people get it | `.evidence/stand/task-kit skill` puts it into `.agents/skills` and `.claude/skills` of the stand |
| The common rules in a project | Add `"rules": "<checkout>/skill/work-tasks/rules.md"` to `.evidence/stand/config/tasks.json`, then `rules put shop` |
| A task given to an agent | No agent starts on the stand; `text home#7` prints the words it would get. A made-up `kit` is in `tests/cli.rs` |
| Russian texts | `.evidence/stand/task-kit lang ru`, and `ru` for the seed |

## Look also at

- The page at 390, 820 and 1280 pixels, in both themes: `agent-browser set media dark` and `light`.
- Both languages of every changed text.
- `herdr/task-kit/model.js` is shared: a change there is seen on the page and in the tab.

## Cannot be shown here

- The tab in Herdr. It has a bench in a container, for a change in `herdr/`: `HERDR_KIT=<clone of herdr-kit> bench/bench up`, after an edit `push`, then steps with a mouse through `do`, in both themes. It needs Docker, builds for minutes, and leaves its pictures in `bench/shots/` of that clone. No clone or no Docker → «не проверено».
- Windows and Linux: CI runs the tests there.
- What the real GitHub answers. A new question to it is tried once on a board made for that.
