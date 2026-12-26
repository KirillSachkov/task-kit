# Установка task-kit с агентом

[English](INSTALL.md) · Русский

Для агента, который ставит, обновляет или удаляет программу.

1. **Посмотри.** `task-kit version` отвечает – программа уже есть, переходи к шагу 3.
2. **Поставь программу.** Один файл ложится в `~/.local/bin`, в Windows – в `%LOCALAPPDATA%\Programs\task-kit`.

   ```sh
   curl -fsSL https://raw.githubusercontent.com/KirillSachkov/task-kit/main/install.sh | sh     # macOS, Linux
   irm https://raw.githubusercontent.com/KirillSachkov/task-kit/main/install.ps1 | iex          # Windows, PowerShell
   ```

   Если этой папки нет в `PATH`, установщик скажет: добавь её для оболочки пользователя. Где скрипты из сети запрещены, возьми архив и `SHA256SUMS` из [последнего выпуска](https://github.com/KirillSachkov/task-kit/releases/latest), сверь сумму и запусти из архива `task-kit setup`. Если есть Rust: склонируй репозиторий и запусти `./install.sh`.
3. **Настрой** вместе с пользователем по [skill/work-tasks/setup.md](skill/work-tasks/setup.md): вход, доска, проекты, скилл, вкладка.

Обновить: `task-kit upgrade`. Удалить: `task-kit uninstall`, доска и задачи останутся на GitHub. Строка о задачах в личных инструкциях пользователя для агентов тоже останется: убери её, спросив.
