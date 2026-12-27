# Setting up

Three texts, each in its own place:

1. **Rules** in every project: the states of a task and who does what.
2. **The list of projects**: which tasks belong where.
3. **One line in the person's general instructions**, so that every chat finds the skill and the list.

Done when all three are there, the labels exist, and a new chat in another folder records a task into the right project.

## 1. Look

Change nothing yet. Find the projects the person works in, and for each one how its tasks are kept **now**:

- where they are: Issues, a file, another tracker, nowhere;
- which labels its open and lately closed Issues carry, and which rules are written: `docs/agents/issue-tracker.md`, `AGENTS.md`, `CONTRIBUTING.md`, skills that speak of labels;
- who can read it (`gh repo view REPO --json visibility`), or that the folder has no repository.

A project **has an order** when its rules, labels or file say at what stage a task is, written down or only seen in the tasks. Labels of kind, like GitHub's own `bug` and `enhancement`, are no order.

Look also for lists kept elsewhere, `gh auth status`, `task-kit version`.

## 2. Agree

The person may see all this for the first time: speak plainly, in tables, with their own projects as examples. One message, in this order:

1. **What is there now.** A table: project, where its tasks are, its stages, who closes, whether it is written down.
2. **The model**: the labels of [rules.md](rules.md) as a table, and one task of theirs going through it, with what the person says at each step: “write down an idea” → `idea`, “let's do it” → `in-progress`, the agent has finished or asks → `waiting`, “accepted” → closed. The idea of such labels comes from Matt Pocock's skills for engineering.
3. **Each project**:
   - No order → propose the model.
   - An order → put it beside the model, stage by stage, with what the model has and theirs has not, and the other way round. Give both ways with what each changes, and say which one you advise and why:

     | Way | What changes |
     | --- | --- |
     | **Keep theirs** | Labels, Issues and rules stay. What an agent needs and nobody wrote down is written from the way they work now |
     | **Move to the model** | The labels are renamed, so the Issues keep them; the common rules replace the old ones, and what the project has of its own stays below them |

4. **The rest**, a proposal for each row:

   | Choice | Propose | Or |
   | --- | --- | --- |
   | Which projects | Those they work in now | Fewer: the rest join later |
   | A project without a repository, or `gh` not logged in | GitHub: a private repository for it, and you give the command for `gh auth login`. Labels, the search over all projects and the phone need it | A file in the project, see [Without GitHub](#without-github) |
   | Where do personal matters go | A private repository `home`; make it when there is none | One of the projects |
   | The words for the states | `idea`, `todo`, `in-progress`, `waiting` | Any others |
   | One board over all projects | The program `task-kit`: it keeps the card where the label says, opens in the browser and shows what waits for them | Labels alone: GitHub shows them all under `https://github.com/issues?q=is:open+user:ME+label:waiting` |

5. **The plan**: which files and labels appear or change in which project, and what the person does themselves, `gh auth login` for example.

A plain yes takes the proposals and allows the steps below. A project with an order of its own stays untouched until the person has chosen for it by name or for all such projects.

## 3. Rules into the projects

In every project one line in `AGENTS.md` or `CLAUDE.md` leads to the rules: “Tasks and ideas are Issues, their labels and rules: `docs/agents/issue-tracker.md`.” Commit by the project's own way of delivery.

**The model.** The text from [rules.md](rules.md) with the agreed changes goes into `docs/agents/issue-tracker.md`; what the project has of its own stands below the second mark. Then the labels: `gh label create`, or `gh label edit OLD --name NEW` for one that means the same. Two old labels for one state → give their Issues the new one, and delete the old ones after a yes.

**Their own order.** Its rules may stand where they are, the line leads there. They must answer four questions: what an agent may take, how it says that it is at work, how it says that the person is needed, who closes. Add only the missing answers, in the words of the project, after showing them.

Skills in the project that speak of labels by other names get a line that says which is which. For Matt Pocock's: `needs-triage` is `idea`, `ready-for-agent` is `todo`, `needs-info` and `ready-for-human` are `waiting`, `wontfix` is closed as not planned.

## 4. The list of projects

- **With `task-kit`**: install it by https://github.com/KirillSachkov/task-kit/blob/main/INSTALL.md, then
  1. `task-kit board new`, or `task-kit board ADDRESS` for one they have. `task-kit column` shows what its columns mean; correct a wrong guess: `task-kit column waiting "In review"`.
  2. `task-kit project FOLDER --what "which tasks belong here"` for each, in a few words that tell it from its neighbours. The one for personal matters says that it takes whatever fits nowhere else.
  3. `task-kit label on` turns the labels on, makes the missing ones and gives each card the label of its column. Another word: `task-kit label todo ready`. For a project that keeps its own order name its labels first, with `--project P`. The board needs a label for each state: a missing one is added to that project, so say it in the plan; they refuse → the project stays off the board, and the line of step 5 names it.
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
