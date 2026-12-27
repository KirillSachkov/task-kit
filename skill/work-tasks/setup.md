# Setting up

The skill brings the steps, the person decides how they keep tasks. Setting up means writing that down once, in one `tasks.md` for all projects, and making the place it describes. The projects get no file for this: how work goes there stands in their own rules.

Done when `tasks.md` holds every choice below, the person has seen it, and a new chat in another project answers “what are my tasks?”.

## 1. Look

What they have already: an earlier `tasks.md`, boards (`gh project list --owner @me`), open Issues, a list in a file or another app; the projects they work in and who can read each (`gh repo view REPO --json visibility`); whether `gh` is logged in (`gh auth status`) and `task-kit version` answers. Boards that belong to a project stay as they are.

## 2. Agree

Show the default as one short table, with what you found put into it, and ask what they want otherwise. One message, one answer: a plain yes takes the default.

| Choice | Default | Other ways |
| --- | --- | --- |
| Where a task lives | An Issue of the project where the result appears; a personal matter or work on several projects – one private repository, usually `home` | [A file](#a-file-instead-of-github), without GitHub |
| Where they are seen together | One private board for all projects | Only the lists of Issues; a board in each project; one board, while some projects keep their own beside it |
| States | Ideas, To do, In progress, Waiting for me, Done | Fewer, or their own names. “Waiting for me” is worth keeping: it shows where work stands because of them |
| Ideas | A column of the board | Pages of their knowledge base; not kept |
| Recorded unasked | Nothing: you propose at the end of the answer | What they name |
| Subtasks | Only by the person's word or the process of a project | What they name |
| Who ends a task | The person accepts | Kinds of work you may end yourself |

## 3. Write `tasks.md`

In their language, in the repository for personal matters or beside their notes. Only choices and facts, for the mechanics stand in the skill:

```markdown
# How I keep tasks

- Board: https://github.com/users/OWNER/projects/NUMBER, one for all projects.
- A task is an Issue of the project where the result appears. A personal matter, or several projects at once: home.
- States: Ideas – not decided yet. To do – decided, the upper one is next. In progress. Waiting for me – I have to answer or look. Done – I accepted.
- One request is one task. Subtasks only when I ask or the process of the project makes them.
- Record only when I ask. What you noticed, propose at the end of the answer.

| Project | Which tasks belong here | Its own way |
| --- | --- | --- |
| home | Personal matters, several projects at once | |
| shop | Changes of the shop | Everybody reads it: no money, no names |
| site | Texts and pages | Has a board of its own: ADDRESS |
```

With the program the board and which tasks belong where live in its settings. Leave these out of `tasks.md`, and keep what a project has of its own as a line: “site has a board of its own: ADDRESS”.

## 4. Make the place

- **By hand**, with nothing installed: the board from [gh.md](gh.md#make-the-board). The person can use it on GitHub, from a phone too.
- **With `task-kit`**, a program for one board over all projects: one command for each step, the page in the browser, a check of the board. Offer it, say what it adds, install after their yes: https://github.com/KirillSachkov/task-kit/blob/main/INSTALL.md. Then [connect it](#connect-task-kit).

Each step that changes something on GitHub needs their yes; one yes to the whole plan is enough. Without a login the person runs `gh auth login -s project`; when only the right `project` is missing, `gh auth refresh -s project`. Both open the browser, so it is their hand.

## 5. Lead the agents to it

One line in the instructions the person's agents read in every project (`~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`, or the one file these lead to), in the language of that file, with their yes: “My tasks and ideas: skill `work-tasks`, my rules are in PATH/tasks.md.” Without it a new chat finds neither. The rules themselves stay in `tasks.md`. The skill itself: `task-kit skill` puts it for all agents; when a library keeps their skills (`skl`), add it there instead.

Then the old tasks: list what is open, propose for each – onto the board, stays only in the project, close – and do what they confirm.

## A file instead of GitHub

`tasks-list.md` beside `tasks.md`: a heading for each state, a line for each task, `- **title** · project · why, conditions, links`. Moving a task is moving its line; one that waits says what for; a finished one goes under Done with the date and the result. Every step of the skill holds, with an edit of this file as its command.

## Connect task-kit

1. **The board.** `task-kit board <address>` takes the one they have, `task-kit board new` makes a private one with five columns.
2. **The columns.** `task-kit column` prints what each means. Correct a wrong guess, or name one it did not know: `task-kit column waiting "In review"`. The board keeps its own names. “waiting” must exist, and “idea” when they keep ideas here: propose to add a missing one on GitHub.
3. **The projects.** For each folder they work in `task-kit project <folder> --what "which tasks belong here"`: a few words that tell it from its neighbours. One is for personal matters and says so. When there is none, propose `gh repo create home --private --clone`.
4. **Their own file.** `task-kit use <folder or file>` keeps the board and the projects in their repository, so that other computers and agents read the same. `"rules": "tasks.md"` in that file leads `task-kit rules` to `tasks.md` beside it.
5. Show it: `task-kit open`.

## Change and remove

- Another rule: edit `tasks.md`, the next chat works by it.
- The tab in Herdr: `task-kit herdr`, away with `off`. The language: `task-kit lang ru`. The newest version: `task-kit upgrade`.
- A project off the list: `task-kit project drop <name>`. Its repository and tasks stay.
- `task-kit start` works through herdr-kit. Another program takes its place in `config.json`, in `~/.config/task-kit` or `%APPDATA%\task-kit`: `"start": ["my-program", "--in", "{folder}", "--agent", "{agent}"]`, also `{title}` and `{url}`; the words for the agent come to its input.
- `task-kit uninstall` takes away the program, its settings and the skill it has put. `tasks.md`, the board and the tasks stay.
