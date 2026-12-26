# Setting up

Done when `task-kit` prints the board, every active project of the person is in `task-kit projects`, and they have seen both. Each step that changes something on GitHub needs their yes; one yes to the whole plan is enough.

## Start

1. **The program.** `task-kit version`. When it is missing: https://github.com/KirillSachkov/task-kit/blob/main/INSTALL.md.
2. **The login.** `gh auth status`. Without a login the person runs `gh auth login -s project`; when the right `project` is missing, `gh auth refresh -s project`. Both open the browser, so it is their hand.
3. **The board.** Look at what they have: `gh project list --owner @me`. One board of tasks → `task-kit board <address>`. None → `task-kit board new`, a private one with five columns.
4. **The columns.** `task-kit column` prints what each means. Correct a wrong guess, or name one it did not know: `task-kit column waiting "In review"`. The board keeps its own names. “waiting” must exist, for the person looks there first, and “idea” when they keep ideas here: when the board has nothing like it, propose to add such a column on GitHub.
5. **The projects.** Take the folders the person works in: `task-kit project <folder> --what "which tasks belong here"`. A few words that tell this project from its neighbours. One project is for personal matters and for work on several projects at once: usually a private repository with their notes. When there is none, propose `gh repo create home --private --clone`, and say in its `--what` that this is the place.
6. **For the agents.** `task-kit skill` puts this skill for all agents. When the person keeps skills in a library (`skl`), add it there instead.
7. Show it: `task-kit open`, and `task-kit herdr` when they have herdr-kit.

## Their own file

The board and the projects lie in a file on this computer. A person with a repository for notes keeps it there, and other computers and agents read the same: `task-kit use <folder or file>`. `"rules": "tasks.md"` in that file names a document beside it with what is special for this person; `task-kit rules` leads the agents to it. Write there only what this skill does not say.

## Old tasks

Open Issues from before are not put on the board by themselves. Print them with `task-kit list`, propose for each: onto the board, stays only in the project, or close. Do what the person confirms.

## Without Herdr

`task-kit start` works through herdr-kit. Another program can take its place in `config.json`, in `~/.config/task-kit` or `%APPDATA%\task-kit`: `"start": ["my-program", "--in", "{folder}", "--agent", "{agent}"]`, also `{title}` and `{url}`; the words for the agent come to its input. Without either, `task-kit text <task>` prints the words to paste.

## Change and remove

- The tab in Herdr: `task-kit herdr`, away with `off`. The language: `task-kit lang ru`. The newest version: `task-kit upgrade`.
- A project off the list: `task-kit project drop <name>`. Its repository and tasks stay.
- `task-kit uninstall` takes away the program, its settings, the tab and the skill it has put. The board and the tasks stay on GitHub.
