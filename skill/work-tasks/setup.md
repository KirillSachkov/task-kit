# Setting up

Three texts, each in its own place:

1. **Rules** in every project: the states of a task and who does what.
2. **The list of projects**: which tasks belong where.
3. **One line in the person's general instructions**, so that every chat finds the skill and the list.

Done when all three are there, the labels exist, and a new chat in another folder records a task into the right project.

## 1. Look

The projects the person works in, who can read each (`gh repo view REPO --json visibility`), the labels and rules for Issues they have already (`docs/agents/issue-tracker.md`, `AGENTS.md`), open Issues, lists kept elsewhere, `gh auth status`, `task-kit version`.

## 2. Agree

One message: what you found, your proposal for each row, one answer from the person.

| Choice | Propose | Or |
| --- | --- | --- |
| Which projects | Those they work in now | Fewer: the rest join later |
| Where do personal matters go | A private repository `home`; make it when there is none | One of the projects |
| Rules | The same in every project, from [rules.md](rules.md) | A project with an order of its own keeps it, and only the list knows it |
| The words for the states | `idea`, `todo`, `in-progress`, `waiting` | The labels they use already |
| One board over all projects | The program `task-kit`: it keeps the card where the label says, opens in the browser and shows what waits for them | Labels alone: GitHub shows them all under `https://github.com/issues?q=is:open+user:ME+label:waiting` |

A plain yes takes the proposals and allows the steps below.

## 3. Rules into the projects

For each project: the text from [rules.md](rules.md) with the agreed changes into `docs/agents/issue-tracker.md`, a file that is there keeps its own words below it, and one line in `AGENTS.md` or `CLAUDE.md`: “Tasks and ideas are Issues, their labels and rules: `docs/agents/issue-tracker.md`.” Skills in the project that speak of labels by other names get a line that says which is which. Then the labels: `gh label create`, or `gh label edit OLD --name NEW` for one that means the same, so that its Issues keep it. Commit by the project's own way of delivery.

## 4. The list of projects

- **With `task-kit`**: install it by https://github.com/KirillSachkov/task-kit/blob/main/INSTALL.md, then
  1. `task-kit board new`, or `task-kit board ADDRESS` for one they have. `task-kit column` shows what its columns mean; correct a wrong guess: `task-kit column waiting "In review"`.
  2. `task-kit project FOLDER --what "which tasks belong here"` for each, in a few words that tell it from its neighbours. The one for personal matters says that it takes whatever fits nowhere else.
  3. `task-kit label on` turns the labels on, makes the missing ones and gives each card the label of its column. Another word: `task-kit label todo ready`, with `--project P` for one project.
  4. `task-kit use FILE` keeps the board and the list in a file of their own repository. The common rules as a text beside it, `"rules": "task-rules.md"` in that file: then `task-kit rules put P…` copies them into the projects and `task-kit check` names a copy that differs.
- **Without it**: a file `tasks.md` in the repository for personal matters, a table with the project, its repository, its folder and which tasks belong there.

## 5. Lead the agents to it

One line in the instructions the agents read in every project (`~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`, or the file these lead to), in its language, shown to the person first: “My tasks and ideas: skill `work-tasks`; the projects are listed by `task-kit projects`”, or in the file from step 4. The skill for all agents: `task-kit skill`, or the library that keeps their skills.

## 6. What is there already

List the open Issues without a state and propose one for each: a label, or closing. Put the labels after their yes.

## Without GitHub

The skill needs only that the rules of a project say where its tasks are. A file: `docs/tasks.md` with a heading for each state and a line for each task; to move a task is to move its line. GitLab, Linear or another tracker: the rules name the place, the states and the commands. The board of `task-kit` shows GitHub only.

## Change and remove

- A rule for all projects: change the common text, then every copy; `task-kit rules put` does it. A rule of one project: below its second mark.
- A project off the list: `task-kit project drop P`. Its tasks and rules stay.
- The tab in Herdr: `task-kit herdr`, away with `off`. The language: `task-kit lang ru`. The newest version: `task-kit upgrade`.
- Agents are started through herdr-kit. Another program instead: `"start": ["my-program", "--in", "{folder}", "--agent", "{agent}"]` in `config.json`, in `~/.config/task-kit` or `%APPDATA%\task-kit`, also `{title}` and `{url}`; the words for the agent come to its input.
- `task-kit uninstall` takes away the program, its settings and the skill it has put. The rules, the board and the tasks stay.
