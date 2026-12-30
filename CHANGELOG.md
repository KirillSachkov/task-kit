# Changelog

English · [Русский](CHANGELOG.ru.md)

What changes for the people who use task-kit. The versions are [SemVer](https://semver.org): before 1.0 a minor version may change how things work.

## [0.3.1] - 2026-12-30

- The BB panel follows the task-kit language setting. Assign a task directly from its card and find secondary actions under More.

## [0.3.0] - 2026-12-30

- Manage GitHub issues, dependencies and linked threads in BB. Reply privately, attach files and reuse launch profiles.

- Open the task board in the BB sidebar with the [local plugin](bb/README.md).

## [0.2.1] - 2026-12-27

- The setup of the skill `work-tasks` begins with what you have: a table of how tasks are kept in each project now, then the proposed labels on a task of yours. A project without an order gets the model; for one that has its own you see both side by side and choose, keep yours or move to the model. Until you choose, such a project stays untouched.

## [0.2.0] - 2026-12-27

- The state of a task is a label in its project: `idea`, `todo`, `in-progress`, `waiting`. `task-kit label on` makes the labels in every project and gives them to the tasks that stand on the board. After that label and card move together, whoever moves them: an agent with nothing but `gh`, you on GitHub, a window, a command. A new Issue with such a label comes onto the board by itself. `task-kit label <meaning> <name>` takes other words, with `--project` for one project. Without `label on` everything stays as it was.
- Common rules of tasks for all projects: `task-kit rules` shows which projects have them, `rules put` copies them, `check` names a copy that has gone apart and open Issues without a state.
- The skill `work-tasks` is shorter and only leads the way: find the project by your list, read its rules, work by them. The rules stand in the project; `tasks.md` with rules for all is no longer needed. The setup brings a text of rules to start from. Keeping a board by hand, without the program, is no longer described: the label is enough.
- The skill in Russian, for people: [docs/work-tasks.ru.md](docs/work-tasks.ru.md).

## [0.1.1] - 2026-12-27

- The skill says plainly whose rules decide what: your one `tasks.md` for where tasks go and their states, the project's own rules for how its Issues are written and how work goes there. Nothing is set up inside a project.
- Before a record the skill reads what the project says of its Issues – the form, labels, what is not to be named – also when you speak from another folder.
- The line about tasks in your general instructions is written in the language of that file.

## [0.1.0] - 2026-12-26

- One board of GitHub Projects for the tasks of all your projects, with commands for agents: record, move, close, give to an agent.
- A tab in Herdr and a page in the browser: the board, every open Issue of a project, a task with its subtasks and comments, an agent, its model and effort chosen in the menu of the chat (herdr-kit 0.13 or newer). Ideas wait on the board in a column of their own and become tasks by one step. A task is moved, closed, opened again or deleted by hand from its menu, or dragged to another column. The board spreads over the whole window as columns. One column or one project can be chosen, subtasks unfold in the list and stand first in a task, whose parts and headings are one press away.
- The skill `work-tasks`. It is set up for you once: your own rules stand in `tasks.md` and win over the skill. It works without the program too, and without GitHub, in a file.
