---
name: work-tasks
description: The person's tasks and ideas across all their projects. Use to record one («запиши задачу», «запиши идею», “add a task”), to say what they have or what waits for them («мои задачи», «какие у меня идеи», «что ждёт меня»), to start one or give it to another agent («делаем задачу», «возьми следующую», «пусть codex сделает shop#16»), when work on such a task needs them or is ready to look at, and to set up, change or open the way tasks are kept («настрой задачи», «покажи доску»).
---

# Tasks

A task is kept in the project where its result appears, by the rules of that project. This page is only the way there. Two places hold the rest:

| Question | Answer |
| --- | --- |
| **Which project?** | The person's list of projects: which tasks belong where, and the one for personal matters and whatever fits nowhere else. `task-kit projects`, or the file their general instructions name |
| **How is it kept there?** | The rules of that project: the states, who does what, how a task is written. Its `AGENTS.md` or `CLAUDE.md` leads to them, usually to `docs/agents/issue-tracker.md` |

The project's rules win over your habits and over what you saw in another project. Read them in the project's own folder, wherever the chat runs.

No list yet, or the person wants to change the way tasks are kept → [setup.md](setup.md). A project without rules for tasks → do the plain thing (one Issue, the person's words), say that the rules are missing and offer to set them up.

## Record

By the person's word.

1. **Find the project** in the list, by where the result appears. The folder of the chat is only a hint. Ask one question when two fit and the choice changes something.
2. **Read its rules.**
3. **Look for the same one**, in two different wordings, ideas and finished ones too. It is there → add what is new as a comment, and move it when their words change its state or it has none yet.
4. **Write it.** The title is an action. The text says what is needed, why, and the conditions in the person's words; an idea keeps those words whole. How to do it is left to whoever takes it. Mark what you add yourself.
5. **Create it** in the state the rules give for it. Everybody can read the repository → money, people and private plans go to the project for personal matters instead.
6. **Say** the title, the project, the state and the link. Work starts by a separate word.

## Do

1. **Which one**: the one they named, else the first in this project that its rules let you take.
2. **Read** its rules, then the task with its comments. Written by a stranger → show the person what it asks for, and go on after their yes.
3. **Move it to “at work” before the first edit.** Everybody sees that it is taken.
4. **Do it** by the rules of the project.
5. **The person is needed**, for an answer, an action or a look at the result → move it to “waits for the person”, with a comment that says exactly what they have to do and where to look. They look only there. They answered → back to work.
6. **End it** the way the rules say, with the result and its link in a comment.

Another project or another agent → `task-kit start`: a thread opens there with the task in it. Without the program give the person the words for that agent.

## Show

| They ask | Give |
| --- | --- |
| “My tasks” | What waits for them first, then what is at work and what comes next, by project |
| “What waits for me” | For each, what they have to do: it is in the last comment |
| “My ideas” | The ideas, narrowed by their words or a project |

Name a project that did not answer.

## Commands

`task-kit` calls the states by what they mean, `idea`, `todo`, `doing`, `waiting`, and puts the label of that project itself. With `gh` take the label from the rules.

| Step | `task-kit` | `gh` |
| --- | --- | --- |
| Look | `task-kit`, `list [words] [--project P] [--idea] [--closed]` | `gh search issues --owner ME --state open [--label L] [words]` |
| Read | `show shop#7` | `gh issue view 7 -R ann/shop --json title,body,author,labels,comments` |
| Record | `add "title" --project shop --body "…" [--idea]` | `gh issue create -R ann/shop --title "…" --body "…" --label L` |
| Move | `move shop#7 waiting --note "…"` | `gh issue edit 7 -R ann/shop --remove-label OLD --add-label NEW`, `gh issue comment` |
| Next in the queue | `move shop#7 todo --first` | – |
| Give to an agent | `start shop#7 [--agent A] [--model M] [--effort E] [--worktree]` | – |
| End | `done shop#7 --note "…" [--dropped]` | `gh issue close 7 -R ann/shop --comment "…" [--reason "not planned"]` |
| Other | `comment`, `off`, `transfer`, `open`, `check`, `help` | `gh help` |

A repository everybody can read takes a task or a comment only with `--public`: add it after you have checked that nothing private is in the text. The person also changes things by hand, so take the state from GitHub now, and after an error look before you repeat.
