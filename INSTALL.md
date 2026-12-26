# Installing task-kit with an agent

English · [Русский](INSTALL.ru.md)

For the agent that installs, updates or removes it.

1. **Look.** `task-kit version` answers: the program is here, go to step 3.
2. **Put the program.** One file goes to `~/.local/bin`, in Windows to `%LOCALAPPDATA%\Programs\task-kit`.

   ```sh
   curl -fsSL https://raw.githubusercontent.com/KirillSachkov/task-kit/main/install.sh | sh     # macOS, Linux
   irm https://raw.githubusercontent.com/KirillSachkov/task-kit/main/install.ps1 | iex          # Windows, PowerShell
   ```

   It says when that folder is missing from `PATH`; add it for the user's shell. Where scripts from the network are forbidden, take the archive and `SHA256SUMS` from the [latest release](https://github.com/KirillSachkov/task-kit/releases/latest), check the sum and run `task-kit setup` from it. With Rust: clone the repository and run `./install.sh`.
3. **Set it up** with the user by [skill/work-tasks/setup.md](skill/work-tasks/setup.md): the login, the board, the projects, the skill, the tab.

Update: `task-kit upgrade`. Remove: `task-kit uninstall`; the board and the tasks stay on GitHub. A line about tasks in the user's own instructions for agents stays too: take it out after asking.
