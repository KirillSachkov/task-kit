# task-kit in BB

[Русский](README.ru.md)

The **Задачи** panel uses the web page from this checkout and calls the installed
`~/.local/bin/task-kit ask` on the BB server machine. It opens no port.
Set up task-kit first. For launches, configure `start` in task-kit's
`config.json` with a command that accepts `{agent}` and reads the prompt on stdin.
The panel offers detected Codex and Claude providers. Thread titles beginning
with `[job:ann/shop#7]` or `[home:ann/shop#7]` show progress on the matching task.

From the repository root with Node.js, npm and BB 0.52.1:

```sh
cd bb
npm ci && npm test && npm run build
bb plugin doctor .
bb plugin install "$PWD"
```

Keep this directory. To roll back, run `bb plugin disable task-kit` or install
the previous built directory with the same install command from there.
