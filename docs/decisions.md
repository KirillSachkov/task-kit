# Decisions

English · [Русский](decisions.ru.md)

- **The person's level only (26.12.2026).** The program records a task, chooses its project, hands it to an agent and shows what waits for the person. How a project splits a task, its statuses, labels and boards belong to the project: they are shown and never changed. Projects work in different ways, and one program that manages them all would break each.
- **One board, not one per project (26.12.2026).** A person looks at one place; a filter shows one project. A project gets a board of its own when work goes on there without the person: other people, a flow of requests.
- **Ideas are cards too, in a column of their own (26.12.2026).** The owner kept them in a knowledge base, and of 16 ideas in work only 3 had a link to their task: two places drift apart. In one place an idea becomes a task by a move and keeps its history. A label would mix ideas with what is decided. They are many, so the list shows only their number until asked.
- **One queue, not “later” and “next” (26.12.2026).** Nobody could say how the two differ. The order of the cards says what is next.
- **Subtasks have no card (26.12.2026).** An agent may make twenty of them, and the person's board would drown. The rule of GitHub that adds them is taken off a new board.
- **Agents record, the person may change by hand too (26.12.2026).** The owner first wanted windows only for looking and starting, and after a day of use asked to mark tasks as done, delete them and move them. So a window moves a card, closes, opens again, takes off the board and deletes; recording a task and writing under it stays with agents, there are no forms.
- **Labels stay out of the lists (26.12.2026).** `ready-for-agent` or `enhancement` are words of a project for its agents, and the owner could not say what they meant. In the lists and on the board they only took attention; an opened task still shows them, and search finds by them.
- **Only the person deletes (26.12.2026).** GitHub does not give a deleted issue back. So it is asked twice in a window, and agents have no command for it: they close a task as not needed.
- **“Waiting” means one thing (26.12.2026).** The person has to do something. It is the only signal they watch, so an agent sends it with a comment that says what exactly.
- **GitHub keeps the tasks (26.12.2026).** Issues lie beside the code, agents know `gh`, the board opens from a phone. The program keeps only the last answer, to draw at once, and which thread does which task.
- **Through `gh` (26.12.2026).** It holds the login, so no key passes through the program. GitHub itself takes a second or two for an answer; starting `gh` adds nothing one could notice.
- **Rust (26.12.2026).** One file of about 2 MB that starts in 3 ms, so nothing runs in the background and nothing else has to be installed. The same choice as in wiki-kit.
- **A stranger's Issue is material (26.12.2026).** In a public repository anybody may write one. It goes to an agent only after the person says they have read it, its HTML is shown as letters, and the words for the agent name who wrote it.
- **Words for everybody need a yes (26.12.2026).** A task, a note and a comment in a public repository are refused until the command is repeated with `--public`: an agent easily takes money and names from the talk into them.
