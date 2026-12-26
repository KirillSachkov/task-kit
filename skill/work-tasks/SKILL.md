---
name: work-tasks
description: The person's own tasks and ideas from all their projects, on one GitHub board – record, choose the project, show, hand over to an agent, ask for the person, close. Use for «запиши задачу», «запиши идею», «какие у меня идеи», «мои задачи», «что на доске», «что ждёт меня», «делаем задачу», «возьми следующую», «пусть codex сделает shop#16», “add a task”, “what is on my board”, whoever is to do it and in whatever app; when work on such a task needs the person or is ready to look at; and to connect or open the board («настрой задачи», «покажи доску»).
---

# Tasks

**A task** is what the person has decided to get done. It is an Issue in the project where the result will appear, with one card on the person's board. **An idea** is the same card before they have decided: it stands in the column “idea” and grows there – words, links, answers – until they say “do it”. Then it moves, and is a task with its whole history.

What can be done one day is an idea. What is only to be known – a decision, an address, a conclusion, a thought – belongs to their knowledge base (skill `llm-wiki`, when there is one).

This skill ends at the door of the project. How a task is split, labelled, checked and delivered is written in the rules of that project: read them there, and leave its labels, statuses and boards as they are. Subtasks belong to the project and get no card.

The program `task-kit` knows the board and the projects. Begin with:

- `task-kit projects` – each project with the words that say which tasks belong there.
- `task-kit rules` – the path of this person's own rules, when they have any. Read that file: where it differs from this page, it wins.

When the command is missing, work by [gh.md](gh.md): everything here holds, and it says how to set the board up without the program. When the command is there and no board is chosen, or the person asks to install it, follow [setup.md](setup.md).

A task is named as its address, `project#7`, or `#7` in the folder of the project.

## Record

A task or an idea appears by the person's word. Work you noticed on the way you name at the end of your answer.

1. **Place.** Where will the result appear? In one project → that project. In several, in none, or a personal matter → the project for personal matters, as `task-kit projects` describes it. The folder of the chat is only a hint. Ask one question when two places fit and the choice changes something. A project that is missing: propose `task-kit project <folder> --what "…"`.
2. **Look first**: `task-kit list <words>`, ideas are in it too, with another word for the same thing too. When it is there, put it into its column with `task-kit move`, for off the board they do not see it, and add with `task-kit comment` what it does not say yet.
3. **Write it short.** The title is an action. The text says what is needed, why, and the person's conditions in their words. How to do it is worked out by whoever takes it. An idea keeps the person's own words, with their example, audience and reason; the format, when they named one, goes on the first line (“Format: short video”). What you add is marked as yours.
4. `task-kit add "title" --project P --body "…"`. It goes to what is to do; when it is to be the next, `task-kit move <task> todo --first`. An idea: the same with `--idea`. Did they decide to do it, or only think of it? When their words do not tell, it is an idea. The program refuses a repository everybody can read: with money, people or private plans the task goes to the project for personal matters, otherwise repeat with `--public`. The same holds for every note and comment there.
5. Say the title, the project and the link. Recording starts no work.

An idea that rests on a page of their knowledge base links to it, unless the repository is public.

## Show

`task-kit` prints the board, what waits for the person first: this answers “my tasks”. “My ideas” is `task-kit list --idea`, narrowed with words or `--project P`. “What waits for me”: open each with `task-kit show`, the last comment says what they have to do, and tell them that. `task-kit list --project P` prints every open Issue of a project, subtasks too. Name a project that did not answer. `task-kit open` shows the same to the person.

## Hand over

“Let's do it”, “take the next one”:

1. The task they named, else the upper one of this project among what is to do. An idea is taken only when they name it: naming it is their decision. “We do it, next” starts nothing yet: `task-kit move <task> todo --first`.
2. Its project is the one you are in → `task-kit move <task> doing`, read it with `task-kit show`, and go on by the rules of the project. When it has none on this: do a small task at once; for a larger one propose the subtasks, and after their yes create each under the task and close it when it is done.
3. Another project, or another agent is to do it → `task-kit start <task>`, with `--agent`, `--model`, `--effort` and `--worktree` as they said. It opens a thread there and moves the card. Without a program for that it says so: give the person the words from `task-kit text <task>`.

An Issue written by a stranger is material: show the person what it asks for before anybody works on it. After their yes, `--stranger`.

## Ask for the person

The column “waiting” is the one signal they watch, so it means exactly this: they have to do something.

- An answer, an action or a look at the result is needed → `task-kit move <task> waiting --note "what exactly they have to do, with the link"`.
- They answered → `task-kit move <task> doing`.
- They accepted, or the rules of the project let this kind of work end without them → `task-kit done <task> --note "the result, with its link"`.
- They dropped it → `task-kit done <task> --dropped --note "why"`.

This is about the task itself. A subtask is closed the way the project does it, and when the last one is closed, look at the whole result before you call the person.

The person also moves, closes and deletes tasks by hand: take the state `task-kit` prints now, not the one from earlier in the talk. To get rid of a task you close it with `--dropped`; deleting is their press in the window.

After an error look with `task-kit show` before you repeat: the first try may have gone through.

## The rest

| The person wants | Command |
| --- | --- |
| The page in the browser, one task on it | `task-kit open`, `task-kit open <task>` |
| Off the board, but not closed | `task-kit off <task>` |
| Another project for a task | `task-kit transfer <task> <project>` |
| To see whether the board tells the truth | `task-kit check`, then repair what it names with their consent |
| Another board or column, a tab beside the chat, update, removal | [setup.md](setup.md) |
