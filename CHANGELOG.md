# Changelog

English · [Русский](CHANGELOG.ru.md)

What changes for the people who use task-kit. The versions are [SemVer](https://semver.org): before 1.0 a minor version may change how things work.

## [0.1.1] - 2026-12-27

- The skill says plainly whose rules decide what: your one `tasks.md` for where tasks go and their states, the project's own rules for how its Issues are written and how work goes there. Nothing is set up inside a project.
- Before a record the skill reads what the project says of its Issues – the form, labels, what is not to be named – also when you speak from another folder.
- The line about tasks in your general instructions is written in the language of that file.

## [0.1.0] - 2026-12-26

- One board of GitHub Projects for the tasks of all your projects, with commands for agents: record, move, close, give to an agent.
- A tab in Herdr and a page in the browser: the board, every open Issue of a project, a task with its subtasks and comments, an agent, its model and effort chosen in the menu of the chat (herdr-kit 0.13 or newer). Ideas wait on the board in a column of their own and become tasks by one step. A task is moved, closed, opened again or deleted by hand from its menu, or dragged to another column. The board spreads over the whole window as columns. One column or one project can be chosen, subtasks unfold in the list and stand first in a task, whose parts and headings are one press away.
- The skill `work-tasks`. It is set up for you once: your own rules stand in `tasks.md` and win over the skill. It works without the program too, and without GitHub, in a file.
