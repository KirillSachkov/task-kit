# Tasks without the program

The same steps with `gh`. The board and the projects are named in the person's `tasks.md`; when there is none, start from [setup.md](setup.md). OWNER and NUMBER below are in the address of the board. Tasks kept without a board need only the rows about Issues; for a project with a board of its own take that board's address.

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
| A subtask, when the person or the project's process asks for one | `gh issue create`, then under its task: `gh api graphql -f query='mutation{addSubIssue(input:{issueId:"ID OF THE TASK",subIssueUrl:"SUBTASK"}){clientMutationId}}'`; the id prints `gh issue view ISSUE --json id` |
| A comment, the end | `gh issue comment ISSUE --body "…"`, `gh issue close ISSUE --comment "…"`, with `--reason "not planned"` when it was dropped |

The states mean, in this order: idea, to do, doing, waiting for the person, done; `tasks.md` gives their names. A closed Issue goes to the last one by itself.

After a write read it back.

The order of the cards says what is next. To put one on top: `gh api graphql -f query='mutation{updateProjectV2ItemPosition(input:{projectId:"BOARD",itemId:"CARD"}){clientMutationId}}'`.

## Make the board

Once, after the person agreed to the plan in [setup.md](setup.md).

1. `gh project create --owner @me --title "My tasks"`, the title in their language. A new board is private.
2. **The columns**, the states they chose, in their language; here the default five. Take the ids of the field `Status` and of its three options and send all of them in one call. `Done` and the others keep their ids: the rules of GitHub, like “closed means Done”, hold on to them.

   ```
   gh api graphql -f query='mutation{updateProjectV2Field(input:{fieldId:"FIELD",singleSelectOptions:[
     {name:"Ideas",color:PURPLE,description:""},
     {id:"TODO_ID",name:"To do",color:BLUE,description:""},
     {id:"IN_PROGRESS_ID",name:"In progress",color:YELLOW,description:""},
     {name:"Waiting for me",color:RED,description:""},
     {id:"DONE_ID",name:"Done",color:GREEN,description:""}
   ]}){projectV2Field{... on ProjectV2SingleSelectField{options{id name}}}}}'
   ```
3. **The view and the subtasks.** In one query list the views and the rules of the board: `node(id:"BOARD"){... on ProjectV2{views(first:5){nodes{id}} workflows(first:20){nodes{id name}}}}`. Show the view as columns: `updateProjectV2View(input:{viewId:"…",name:"Board",layout:BOARD_LAYOUT}){clientMutationId}`. Keep subtasks off the board: delete the rule “Auto-add sub-issues to project” with `deleteProjectV2Workflow(input:{workflowId:"…"}){clientMutationId}`.

Done when the board reads back with those columns, the view as columns and no rule about sub-issues.
