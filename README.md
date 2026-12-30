# task-kit

English · [Русский](README.ru.md)

**Your tasks from every project on one board, for you and your AI agents.** Tell an agent what has to be done: it finds the project, records the task as a GitHub Issue and puts a card on your board. You see what waits for you, and give a task to an agent with one press.

Open the task board in the BB sidebar with the [local plugin](bb/README.md).

![The Tasks tab in Herdr](docs/images/tab.png)

## Why

- **One board for all projects.** A task lives in the Issues of its project, its card on a board of GitHub Projects. What waits for you comes first.
- **Agents do the paperwork.** They record, move and close tasks with the skill `work-tasks`. You can move, close and delete a task by hand too. The BB panel also offers optional forms for creating, editing and commenting.
- **From a task to a working agent.** In [Herdr](https://github.com/KirillSachkov/herdr-kit) you choose the agent, its model and effort in the same menu as in the chat, and a thread opens in the folder of the project with the task in it.
- **The state is a label in the project.** `idea`, `todo`, `in-progress`, `waiting`: an agent with nothing but `gh` sees it and changes it, and the card on the board follows. Drag the card on GitHub, and the label follows. Changing state leaves other labels and boards alone. In BB you can explicitly link subtasks and dependencies.
- **The rules lie in the project.** The skill only finds the project and works by what is written there: the same rules in all of them, or an order of its own in one. `task-kit rules put` copies the common text into the projects, `task-kit check` names a copy that has gone apart.
- **Nothing between you and GitHub.** One small program in Rust. It asks GitHub through `gh`, so it holds no keys; there is no server, account or telemetry of ours.

## Start

You need [gh](https://cli.github.com), the program of GitHub. **With your agent**, send it this:

```text
Read https://github.com/KirillSachkov/task-kit/blob/main/INSTALL.md and set up my tasks.
```

**By hand:**

```sh
curl -fsSL https://raw.githubusercontent.com/KirillSachkov/task-kit/main/install.sh | sh     # macOS, Linux
gh auth login -s project
task-kit board new                                  # or the address of a board you have
task-kit project ~/shop --what "the shop itself"    # for every project
task-kit label on                                   # the state of a task as a label in its project
task-kit skill                                      # your agents learn to use it
```

On Windows the first line is `irm https://raw.githubusercontent.com/KirillSachkov/task-kit/main/install.ps1 | iex`.

## Use

**Say it to your agent, in any project:**

- “Record a task: the basket forgets the goods after signing in.”
- “Write down an idea: a game about tea.”
- “What waits for me?”
- “Take the next task.”
- “I accept it, close the task.”

**In Herdr:** `task-kit herdr` puts a “Tasks” tab beside Files and Changes, ⌘⇧J (Alt+Shift+J on Linux and Windows). It shows the board and every open Issue of the project whose thread is on screen. Ideas stand on a tab of their own. The row of counts keeps one column, closed tasks among them; the progress of a task unfolds its subtasks in place. In a task the subtasks come first, and its parts stay in sight at the top. A task is given to an agent from there, and leads to its thread while the agent works.

One button spreads the board over the whole window, with the columns side by side and the task you press on the right:

![The board over the whole window](docs/images/board.png)

**By hand:** point at a task, and over its row stand Done, the menu and Delete; a task closed by mistake comes back with Undo. The menu, also under the sign before a task and the right button, holds the columns and three ways to put a task away: “Will not do” closes it, “Take off the board” leaves it open in its project, “Delete” is for good. On the wide board a card can be dragged. Deleting asks once more, for GitHub does not give a task back.

**In the browser:** `task-kit open`, the same with the columns side by side. The page answers only this computer and ends by itself.

![The board in the browser](docs/images/web.en.png)

**In the terminal:** `task-kit` prints the board, `task-kit help` lists everything.

## How it works

A task is an ordinary Issue of its project, and the board an ordinary board of GitHub Projects: use both right there, from a phone too. The program only gathers the projects in one place and makes a step one command. A project may keep a board of its own beside yours.

Five meanings are enough for the board: idea, to do, doing, waiting for you, done. An idea is a card nobody has decided on yet: it waits apart, and one step makes a task of it, with everything said about it before. The upper card of what is to do is the next. Your columns keep their own names; `task-kit column` shows what each means and changes it. A repository everybody can read takes a task only after a plain yes, and an Issue written by a stranger goes to an agent only when you have read it.

The board and the projects are written in one file. Keep it in a repository of your own with `task-kit use <file>`, and your other computers and agents read the same.

Without Herdr `task-kit text <task>` prints the words for an agent, and `config.json` may name a program of your own that starts one: [setup](skill/work-tasks/setup.md#change-and-remove). Without the program the skill works through `gh`, and [without GitHub](skill/work-tasks/setup.md#without-github) in a file or another tracker.

## Update, remove

`task-kit upgrade` updates the program, the tab and the skill. `task-kit uninstall` removes them; the tasks and the board stay on GitHub.

## Development

[AGENTS.md](AGENTS.md) says where things are and how they are checked, [docs/decisions.md](docs/decisions.md) why they are so. License: [MIT](LICENSE).
