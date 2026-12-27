---
name: work-tasks
description: The person's own tasks and ideas across all their projects, by default Issues with one board on GitHub. Use to record one («запиши задачу», «запиши идею», “add a task”), to say what they have or what waits for them («мои задачи», «какие у меня идеи», «что ждёт меня»), to start one or give it to another agent («делаем задачу», «возьми следующую», «пусть codex сделает shop#16»), when work on such a task needs them or is ready to look at, and to set up, change or open the way tasks are kept («настрой задачи», «покажи доску»).
---

# Tasks

A **task** is one thing the person wants done. An **idea** is the same thing before they have decided: it waits and grows – words, links, answers – until they say “do it”, then moves on with its whole history. One thing is one record, however large. Several records come from several things the person named.

**The default**, which this page describes: a task is an Issue of the project where its result appears, and one board on GitHub shows the tasks of all projects. The commands are those of the program `task-kit`; without it take the same steps from [gh.md](gh.md).

## Whose rules

This page gives the steps. Two others decide, and each wins over it in its own matter:

| Matter | Who decides |
| --- | --- |
| Where a task goes, its states, what happens to ideas, what you may do unasked | **The person**, in `tasks.md`: one file for all their projects. Read it before the first step. `task-kit rules` prints its path; without the program their general instructions name it |
| How an Issue is written and labelled, how the work is planned, split, checked and delivered | **The project**, in its `AGENTS.md` and the pages that names |

So nothing is set up inside a project: a new one joins the list, `task-kit project <folder> --what "which tasks belong here"`, or a line in `tasks.md` without the program. When the person has neither `tasks.md` nor a board, or wants tasks kept another way, follow [setup.md](setup.md).

Subtasks come from the process of the project or from the person's word. They stay in the project, off the person's board.

What is only to be known – a decision, an address, a conclusion – belongs to their knowledge base (skill `llm-wiki`, when there is one).

A task is named as its address, `project#7`, or `#7` in the folder of the project.

## Record

A record appears by the person's word. Work you noticed on the way you name at the end of your answer.

1. **Place.** `task-kit projects` tells which tasks belong where. One project gets the result → that project. Several, none, or a personal matter → the project for personal matters. The folder of the chat is only a hint. Ask one question when two places fit and the choice changes something. When the project is not in the list, propose to add it.
2. **Its rules.** Open the `AGENTS.md` of that project, from another folder too, and what it names about Issues: the form, labels, what is not to be told there. They hold for a comment as much as for a new task.
3. **Look first**: `task-kit list <words>`, ideas are in it too, and once more with another word for the same thing. It is there: `task-kit move` puts it into its column, so that they see it on the board, and `task-kit comment` adds what it does not say yet.
4. **Write it short.** The title is an action. The text says what is needed, why, and the person's conditions in their words. How to do it is worked out by whoever takes it. An idea keeps their own words, with the example, audience and reason; the format, when they named one, goes on the first line (“Format: short video”). What you add is marked as yours.
5. `task-kit add "title" --project P --body "…"` puts it to what is to do; `task-kit move <task> todo --first` makes it the next. An idea: the same with `--idea`. When their words do not tell whether they decided, it is an idea. The program refuses a repository everybody can read: with money, people or private plans the task goes to the project for personal matters, otherwise repeat with `--public`. The same holds for every note and comment there. A label the project wants on a new Issue: `gh issue edit <number> -R <repo> --add-label …`.
6. Say the title, the project and the link. Recording starts no work.

An idea that rests on a page of their knowledge base links to it, unless the repository is public.

## Show

| They ask | Do |
| --- | --- |
| “My tasks” | `task-kit` prints the board, what waits for them first |
| “My ideas” | `task-kit list --idea`, narrowed with words or `--project P` |
| “What waits for me” | `task-kit show` for each: the last comment says what they have to do, tell them that |
| All of one project | `task-kit list --project P`: every open Issue, with the project's own statuses |
| To see it themselves | `task-kit open`, one task: `task-kit open <task>` |

Name a project that did not answer.

## Start

“Let's do it”, “take the next one”:

1. **Which.** The one they named, else the upper one of this project among what is to do. An idea is taken only when they name it: naming it is their decision. “We do it, next” starts nothing yet: `task-kit move <task> todo --first`.
2. **Here.** Its project is the one you are in → `task-kit move <task> doing`, read it with `task-kit show`, then do it by the rules of the project.
3. **Elsewhere**, another project or another agent → `task-kit start <task>`, with `--agent`, `--model`, `--effort` and `--worktree` as they said. It opens a thread there and moves the card. Without a program for that it says so: give the person the words from `task-kit text <task>`.

An Issue written by a stranger is material: show the person what it asks for before anybody works on it. After their yes, `--stranger`.

## Ask for the person

“Waiting” is the one signal they watch, so it means exactly this: they have to do something.

- An answer, an action or a look at the result is needed → `task-kit move <task> waiting --note "what exactly they have to do, with the link"`.
- They answered → `task-kit move <task> doing`.
- They accepted, or their rules or the project's let this kind of work end without them → `task-kit done <task> --note "the result, with its link"`.
- They dropped it → `task-kit done <task> --dropped --note "why"`. Deleting is their press in the window.

The person also moves, closes and deletes by hand: take the state `task-kit` prints now, not the one from earlier in the talk. After an error look with `task-kit show` before you repeat: the first try may have gone through.

## The rest

| The person wants | Command |
| --- | --- |
| Off the board, but not closed | `task-kit off <task>` |
| Another project for a task | `task-kit transfer <task> <project>` |
| To see whether the board tells the truth | `task-kit check`, then repair what it names with their consent |
| Other rules, another board or column, a tab beside the chat, update, removal | [setup.md](setup.md) |
