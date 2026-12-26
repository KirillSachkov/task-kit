# Tasks without the program

The same steps with `gh`. The board's address and the list of projects are in the file of tasks that the person's instructions name; when there is none, ask for the address, or look: `gh project list --owner @me`. OWNER and NUMBER below are in that address.

| Step | Command |
| --- | --- |
| The board | `gh project item-list NUMBER --owner OWNER --limit 500 --format json` |
| Open Issues of a project | `gh issue list -R REPO --limit 200 --json number,title,url,parent,labels` |
| A task with its comments | `gh issue view ISSUE --json title,body,author,comments`; `--comments` alone leaves the text out |
| Who can read it | `gh repo view REPO --json visibility`: into a `PUBLIC` one goes only what everybody may read |
| A new task | `gh issue create -R REPO --title "…" --body "…"` |
| Its card | `gh project item-add NUMBER --owner OWNER --url ISSUE --format json` prints the card, also when it was there already |
| The column | `gh project item-edit --id CARD --project-id BOARD --field-id FIELD --single-select-option-id OPTION` |
| The ids for it | `gh project view NUMBER --owner OWNER --format json` and `gh project field-list NUMBER --owner OWNER --format json`, the field `Status` |
| A comment, the end | `gh issue comment ISSUE --body "…"`, `gh issue close ISSUE --comment "…"`, with `--reason "not planned"` when it was dropped |

The columns mean, in this order: later, next, doing, waiting for the person, done. A closed Issue goes to the last one by itself.

After a write read it back.
