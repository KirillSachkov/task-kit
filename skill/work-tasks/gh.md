# Tasks without the program

The same steps with `gh`. The board's address and the list of projects stand in the map, a file `tasks.md` that the person's instructions name. When there is none, [set it up](#set-up). OWNER and NUMBER below are in the address of the board.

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
| A subtask | `gh issue create`, then under its task: `gh api graphql -f query='mutation{addSubIssue(input:{issueId:"ID OF THE TASK",subIssueUrl:"SUBTASK"}){clientMutationId}}'`; the id prints `gh issue view ISSUE --json id` |
| A comment, the end | `gh issue comment ISSUE --body "…"`, `gh issue close ISSUE --comment "…"`, with `--reason "not planned"` when it was dropped |

The columns mean, in this order: idea, to do, doing, waiting for the person, done. A closed Issue goes to the last one by itself.

After a write read it back.

The order of the cards says what is next. To put one on top: `gh api graphql -f query='mutation{updateProjectV2ItemPosition(input:{projectId:"BOARD",itemId:"CARD"}){clientMutationId}}'`.

## Set up

Once, with the person's yes to the plan.

1. **The login.** `gh auth status`. When the right `project` is missing, the person runs `gh auth refresh -s project` and confirms in the browser.
2. **The board.** `gh project list --owner @me`: when a board of tasks is there, ask whether to use it. Otherwise `gh project create --owner @me --title "My tasks"`, the title in their language. A new board is private.
3. **The columns**, in the person's language: idea, to do, doing, waiting for the person, done. Take the ids of the field `Status` and of its three options and send all five in one call. `Done` and the others keep their ids: the rules of GitHub, like “closed means Done”, hold on to them.

   ```
   gh api graphql -f query='mutation{updateProjectV2Field(input:{fieldId:"FIELD",singleSelectOptions:[
     {name:"Ideas",color:PURPLE,description:""},
     {id:"TODO_ID",name:"To do",color:BLUE,description:""},
     {id:"IN_PROGRESS_ID",name:"In progress",color:YELLOW,description:""},
     {name:"Waiting for me",color:RED,description:""},
     {id:"DONE_ID",name:"Done",color:GREEN,description:""}
   ]}){projectV2Field{... on ProjectV2SingleSelectField{options{id name}}}}}'
   ```
4. **The view and the subtasks.** In one query list the views and the rules of the board: `node(id:"BOARD"){... on ProjectV2{views(first:5){nodes{id}} workflows(first:20){nodes{id name}}}}`. Show the view as columns: `updateProjectV2View(input:{viewId:"…",name:"Board",layout:BOARD_LAYOUT}){clientMutationId}`. Keep subtasks off the board: delete the rule “Auto-add sub-issues to project” with `deleteProjectV2Workflow(input:{workflowId:"…"}){clientMutationId}`.
5. **The map**, `tasks.md` in the project for personal matters: the address of the board, then a row for every project with what a task is there, how it is done and who can see it. Take the way of working from the instructions of each project, and who sees it from GitHub.

   ```
   # Tasks

   Board: https://github.com/users/OWNER/projects/NUMBER

   | Project | What is a task here | How it is done | Who sees it |
   | --- | --- | --- | --- |
   | home | A personal matter, work on several projects | Personal: without subtasks. Shared: subtasks in those projects | Only me |
   | shop | A change of the shop | A large one in subtasks | Everybody: no money, no names |
   ```
6. **The way to it.** One line in the person's general instructions, with their yes: “My tasks and ideas: skill `work-tasks`, the map is PATH/tasks.md. Record one only when I ask; propose what you have noticed at the end of the answer.” Without it the next chat does not find the board.

Done when the board reads back with five columns, the view as columns and no rule about sub-issues, and a new chat in another project answers “what is on my board?”.
