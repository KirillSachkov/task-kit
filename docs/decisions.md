# Decisions

English · [Русский](decisions.ru.md)

- **The person's level only (26.12.2026).** The program records a task, chooses its project, hands it to an agent and shows what waits for the person. How a project splits a task, its statuses, labels and boards belong to the project: they are shown and never changed. Projects work in different ways, and one program that manages them all would break each.
- **One board, not one per project (26.12.2026).** A person looks at one place; a filter shows one project. A project gets a board of its own when work goes on there without the person: other people, a flow of requests.
- **Subtasks have no card (26.12.2026).** An agent may make twenty of them, and the person's board would drown. The rule of GitHub that adds them is taken off a new board.
- **Agents change, windows show (26.12.2026).** The owner's words: tasks are created by the agent first, a manual interface is not needed; windows are for looking and for starting an agent. So a window has two actions that do something, starting and copying, and a wish about a task goes to the chat as words.
- **“Waiting” means one thing (26.12.2026).** The person has to do something. It is the only signal they watch, so an agent sends it with a comment that says what exactly.
- **GitHub keeps the tasks (26.12.2026).** Issues lie beside the code, agents know `gh`, the board opens from a phone. The program keeps only the last answer, to draw at once, and which thread does which task.
- **Through `gh` (26.12.2026).** It holds the login, so no key passes through the program. GitHub itself takes a second or two for an answer; starting `gh` adds nothing one could notice.
- **Rust (26.12.2026).** One file of about 2 MB that starts in 3 ms, so nothing runs in the background and nothing else has to be installed. The same choice as in wiki-kit.
- **A stranger's Issue is material (26.12.2026).** In a public repository anybody may write one. It goes to an agent only after the person says they have read it, its HTML is shown as letters, and the words for the agent name who wrote it.
- **Words for everybody need a yes (26.12.2026).** A task, a note and a comment in a public repository are refused until the command is repeated with `--public`: an agent easily takes money and names from the talk into them.
