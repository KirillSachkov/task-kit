//! Questions to GitHub through its own program `gh`: it holds the login, so no key passes through here.
//! Every question is GraphQL with a name; the stand-in of the tests answers by that name (examples/fake-gh.rs).
use crate::system;
use anyhow::{Context, Result, bail};
use serde_json::{Value, json};
use std::{io::Write, process::{Command, Stdio}};

/// What an issue looks like in a list.
const ISSUE: &str = "id number title url state updatedAt createdAt author{login} authorAssociation parent{url} subIssuesSummary{total completed} status{name} labels(first:12){nodes{name color}} assignees(first:5){nodes{login}} comments{totalCount} repository{nameWithOwner}";
const COLUMN: &str = "fieldValueByName(name:\"Status\"){... on ProjectV2ItemFieldSingleSelectValue{name updatedAt}}";
const BOARD: &str = "id title url public field(name:\"Status\"){... on ProjectV2SingleSelectField{id options{id name color}}}";

/// The answer, and what of it GitHub refused.
pub fn ask(name: &str, query: &str, values: Value) -> Result<(Value, Vec<Value>)> {
    let program = system::find(&std::env::var("TASK_KIT_GH").ok().filter(|v| !v.is_empty()).unwrap_or_else(|| "gh".into()))
        .with_context(|| l!("The program gh of GitHub is needed: https://cli.github.com, then gh auth login -s project", "Нужна программа gh от GitHub: https://cli.github.com, затем gh auth login -s project"))?;
    let body = json!({ "operationName": name, "query": query, "variables": values }).to_string();
    // A connection that was never made has changed nothing: one more try is safe.
    let mut again = true;
    loop {
        let (v, said) = send(&program, &body)?;
        let low = said.to_lowercase();
        if again && v.is_null() && ["error connecting", "no such host", "dial tcp", "connection refused", "network is unreachable", "tls handshake timeout"].iter().any(|w| low.contains(w)) { again = false; std::thread::sleep(std::time::Duration::from_millis(800)); continue }
        return told(v, said)
    }
}
fn send(program: &std::path::Path, body: &str) -> Result<(Value, String)> {
    let mut c = Command::new(program).args(["api", "graphql", "--input", "-"]).env("GH_PROMPT_DISABLED", "1").env("NO_COLOR", "1").stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().context("gh")?;
    c.stdin.take().context("gh")?.write_all(body.as_bytes())?;
    let out = c.wait_with_output()?;
    Ok((serde_json::from_slice(&out.stdout).unwrap_or_default(), String::from_utf8_lossy(&out.stderr).trim().to_owned()))
}
fn told(v: Value, said: String) -> Result<(Value, Vec<Value>)> {
    let errors = v["errors"].as_array().cloned().unwrap_or_default();
    // A part of the answer is worth having: one repository may be gone while the others are there.
    if v["data"].as_object().is_some_and(|d| d.values().any(|x| !x.is_null())) { return Ok((v["data"].clone(), errors)) }
    let why = errors.first().and_then(|e| e["message"].as_str()).map(str::to_owned).unwrap_or(said);
    let low = why.to_lowercase();
    if low.contains("gh auth login") || low.contains("bad credentials") || low.contains("http 401") { bail!(l!("GitHub does not know you here. Run: gh auth login -s project", "GitHub не узнаёт тебя на этом компьютере. Запусти: gh auth login -s project")) }
    if low.contains("required scopes") || low.contains("insufficient_scopes") { bail!(l!("gh may not see boards yet. Run: gh auth refresh -s project", "gh ещё не может работать с досками. Запусти: gh auth refresh -s project")) }
    if low.contains("error connecting") || low.contains("no such host") || low.contains("dial tcp") || low.contains("timeout") { bail!(l!("GitHub does not answer: {why}", "GitHub не отвечает: {why}")) }
    bail!("GitHub: {}", if why.is_empty() { "gh".into() } else { why })
}
/// A change either happens whole or is an error.
fn change(name: &str, query: &str, values: Value) -> Result<Value> {
    let (v, errors) = ask(name, query, values)?;
    if let Some(e) = errors.first() { bail!("GitHub: {}", e["message"].as_str().unwrap_or(name)) }
    Ok(v)
}
fn two(repo: &str) -> Result<(&str, &str)> { repo.split_once('/').with_context(|| format!("owner/name: {repo}")) }

/// The owner and the number in the address of a board.
pub fn board_in(url: &str) -> Result<(String, u64)> {
    let parts: Vec<&str> = url.trim().split("github.com/").nth(1).unwrap_or("").split(['/', '?', '#']).collect();
    match parts[..] {
        ["users" | "orgs", owner, "projects", n, ..] if n.parse::<u64>().is_ok() => Ok((owner.to_owned(), n.parse()?)),
        _ => bail!(l!("An address of a board looks like https://github.com/users/NAME/projects/1, not {url}", "Адрес доски выглядит так: https://github.com/users/NAME/projects/1, а не {url}")),
    }
}

/// The board with every card on it. Who asks is in `me`.
pub fn board(url: &str) -> Result<(Value, Vec<Value>, String)> {
    let (owner, number) = board_in(url)?;
    let q = format!("query Board($owner:String!,$number:Int!,$after:String){{viewer{{login}} repositoryOwner(login:$owner){{... on ProjectV2Owner{{projectV2(number:$number){{{BOARD} items(first:100,after:$after){{pageInfo{{hasNextPage endCursor}} nodes{{id isArchived {COLUMN} content{{... on Issue{{{ISSUE}}}}}}}}}}}}}}}}}");
    let (mut cards, mut after) = (vec![], Value::Null);
    loop {
        let (v, errors) = ask("Board", &q, json!({ "owner": owner, "number": number, "after": after }))?;
        let b = &v["repositoryOwner"]["projectV2"];
        if b.is_null() { let why = errors.first().and_then(|e| e["message"].as_str()).unwrap_or(url).to_owned(); bail!(l!("The board can't be read: {why}", "Доска не открывается: {why}")) }
        cards.extend(b["items"]["nodes"].as_array().into_iter().flatten().cloned());
        let page = &b["items"]["pageInfo"];
        if page["hasNextPage"] != true { return Ok((b.clone(), cards, v["viewer"]["login"].as_str().unwrap_or_default().to_owned())) }
        after = page["endCursor"].clone();
    }
}

pub struct Repo { pub name: String, pub public: bool, pub issues: Vec<Value> }
/// Issues of several repositories in one question: GitHub takes a second for each question, however small.
pub fn issues(repos: &[&str], closed: bool) -> Vec<Result<Repo>> {
    let states = if closed { "[OPEN,CLOSED]" } else { "[OPEN]" };
    let part = |after: &str| format!("nameWithOwner visibility issues(states:{states},first:100,after:{after},orderBy:{{field:UPDATED_AT,direction:DESC}}){{pageInfo{{hasNextPage endCursor}} nodes{{{ISSUE}}}}}");
    let quoted = |s: &str| Value::from(s).to_string();
    let q = repos.iter().enumerate().map(|(i, r)| { let (o, n) = two(r).unwrap_or((r, "")); format!("r{i}:repository(owner:{},name:{}){{{}}}", quoted(o), quoted(n), part("null")) }).collect::<Vec<_>>().join(" ");
    let (v, errors) = match ask("Issues", &format!("query Issues{{{q}}}"), json!({})) {
        Ok(a) => a,
        Err(e) => { let why = format!("{e:#}"); return repos.iter().map(|_| Err(anyhow::anyhow!("{why}"))).collect() }
    };
    repos.iter().enumerate().map(|(i, r)| {
        let mut now = v[format!("r{i}")].clone();
        if now.is_null() {
            let name = format!("r{i}");
            bail!("{}", errors.iter().find(|e| e["path"][0] == name.as_str()).and_then(|e| e["message"].as_str()).unwrap_or("GitHub"))
        }
        let public = now["visibility"] == "PUBLIC";
        let name = now["nameWithOwner"].as_str().unwrap_or(r).to_owned();
        let mut all: Vec<Value> = vec![];
        loop {
            all.extend(now["issues"]["nodes"].as_array().into_iter().flatten().cloned());
            let page = &now["issues"]["pageInfo"];
            if page["hasNextPage"] != true { return Ok(Repo { name, public, issues: all }) }
            let (o, n) = two(r)?;
            let after = page["endCursor"].to_string();
            now = ask("Issues", &format!("query Issues{{r0:repository(owner:{},name:{}){{{}}}}}", quoted(o), quoted(n), part(&after)), json!({}))?.0["r0"].clone();
            if now.is_null() { bail!("GitHub: {r}") }
        }
    }).collect()
}

/// One issue whole: its text, the last comments, what is under it.
pub fn issue(repo: &str, number: u64, board: Option<&str>) -> Result<Value> {
    detailed_issue(repo,number,board,false)
}
pub fn detailed_issue(repo: &str, number: u64, board: Option<&str>, detail: bool) -> Result<Value> {
    let extra = if detail { "blockedBy(first:100){totalCount nodes{url title state}} blocking(first:100){nodes{url title state}} closedByPullRequestsReferences(first:20,includeClosedPrs:true){nodes{url title state commits(last:1){nodes{commit{statusCheckRollup{state}}}}}}" } else { "" };
    let fields = if detail { r#"priority:fieldValueByName(name:"Priority"){... on ProjectV2ItemFieldSingleSelectValue{name}} due:fieldValueByName(name:"Due date"){... on ProjectV2ItemFieldDateValue{date}} target:fieldValueByName(name:"Target date"){... on ProjectV2ItemFieldDateValue{date}}"# } else { "" };
    let (owner, name) = two(repo)?;
    let q = format!("query Issue($owner:String!,$name:String!,$number:Int!,$board:ID!,$with:Boolean!){{board:node(id:$board)@include(if:$with){{... on ProjectV2{{{BOARD}}}}} repository(owner:$owner,name:$name){{visibility issue(number:$number){{{ISSUE} body stateReason {extra} subIssues(first:100){{nodes{{{ISSUE}}}}} said:comments(last:30){{totalCount nodes{{author{{login}} authorAssociation createdAt body url}}}} projectItems(first:20){{nodes{{id isArchived project{{id}} {COLUMN} {fields}}}}}}}}}}}");
    let (v, errors) = ask("Issue", &q, json!({ "owner": owner, "name": name, "number": number, "board": board.unwrap_or(""), "with": board.is_some() }))?;
    if detail && let Some(e) = errors.first() { bail!("GitHub: {}", e["message"]) }
    let mut i = v["repository"]["issue"].clone();
    if i.is_null() { bail!("GitHub: {}", errors.first().and_then(|e| e["message"].as_str()).unwrap_or(repo)) }
    i["public"] = (v["repository"]["visibility"] == "PUBLIC").into();
    let card = i["projectItems"]["nodes"].as_array().into_iter().flatten().find(|c| Some(c["project"]["id"].as_str().unwrap_or("")) == board && c["isArchived"] != true).cloned();
    i["card"] = card.unwrap_or_default();
    // The columns as they are now: one may have got another name since the board was read.
    i["columns"] = v["board"]["field"]["options"].clone();
    i.as_object_mut().map(|o| o.shift_remove("projectItems"));
    Ok(i)
}
/// Its key for new issues, whether everybody sees it, and the columns of the board as they are now.
pub fn repo(repo: &str, board: Option<&str>) -> Result<(String, bool, Value)> {
    let (owner, name) = two(repo)?;
    let (v, errors) = ask("Repo", &format!("query Repo($owner:String!,$name:String!,$board:ID!,$with:Boolean!){{board:node(id:$board)@include(if:$with){{... on ProjectV2{{{BOARD}}}}} repository(owner:$owner,name:$name){{id visibility hasIssuesEnabled}}}}"), json!({ "owner": owner, "name": name, "board": board.unwrap_or(""), "with": board.is_some() }))?;
    let r = &v["repository"];
    let Some(id) = r["id"].as_str() else { bail!("GitHub: {}", errors.first().and_then(|e| e["message"].as_str()).unwrap_or(repo)) };
    if r["hasIssuesEnabled"] == false { bail!(l!("Issues are turned off in {repo}", "В {repo} выключены Issues")) }
    Ok((id.to_owned(), r["visibility"] == "PUBLIC", v["board"]["field"]["options"].clone()))
}
/// The key of a repository and the labels it has, each with its key.
pub fn labels(repo: &str) -> Result<(String, Vec<(String, String)>)> {
    let (owner, name) = two(repo)?;
    let (mut all, mut after) = (vec![], Value::Null);
    loop {
        let (v, errors) = ask("Labels", "query Labels($owner:String!,$name:String!,$after:String){repository(owner:$owner,name:$name){id labels(first:100,after:$after){pageInfo{hasNextPage endCursor} nodes{id name}}}}", json!({ "owner": owner, "name": name, "after": after }))?;
        let r = &v["repository"];
        let Some(id) = r["id"].as_str() else { bail!("GitHub: {}", errors.first().and_then(|e| e["message"].as_str()).unwrap_or(repo)) };
        all.extend(r["labels"]["nodes"].as_array().into_iter().flatten().filter_map(|l| Some((l["name"].as_str()?.to_owned(), l["id"].as_str()?.to_owned()))));
        let page = &r["labels"]["pageInfo"];
        if page["hasNextPage"] != true { return Ok((id.to_owned(), all)) }
        after = page["endCursor"].clone();
    }
}
pub fn new_label(repo: &str, name: &str, color: &str, what: &str) -> Result<String> {
    let v = change("NewLabel", "mutation NewLabel($repo:ID!,$name:String!,$color:String!,$what:String!){createLabel(input:{repositoryId:$repo,name:$name,color:$color,description:$what}){label{id}}}", json!({ "repo": repo, "name": name, "color": color, "what": what }))?;
    v["createLabel"]["label"]["id"].as_str().map(str::to_owned).context("label")
}
pub fn relabel(issue: &str, take: &[&str], put: &[&str]) -> Result<()> {
    change("Relabel", "mutation Relabel($issue:ID!,$take:[ID!]!,$put:[ID!]!,$less:Boolean!,$more:Boolean!){less:removeLabelsFromLabelable(input:{labelableId:$issue,labelIds:$take})@include(if:$less){clientMutationId} more:addLabelsToLabelable(input:{labelableId:$issue,labelIds:$put})@include(if:$more){clientMutationId}}", json!({ "issue": issue, "take": take, "put": put, "less": !take.is_empty(), "more": !put.is_empty() })).map(drop)
}
/// When each of these issues got its labels: issue, label, time.
pub fn labelled(issues: &[&str]) -> Result<Vec<(String, String, String)>> {
    let mut all = vec![];
    for part in issues.chunks(50) {
        let (v, _) = ask("Labelled", "query Labelled($issues:[ID!]!){nodes(ids:$issues){... on Issue{id timelineItems(last:40,itemTypes:[LABELED_EVENT]){nodes{... on LabeledEvent{createdAt label{name}}}}}}}", json!({ "issues": part }))?;
        for i in v["nodes"].as_array().into_iter().flatten() { for e in i["timelineItems"]["nodes"].as_array().into_iter().flatten() {
            if let (Some(i), Some(l), Some(at)) = (i["id"].as_str(), e["label"]["name"].as_str(), e["createdAt"].as_str()) { all.push((i.to_owned(), l.to_owned(), at.to_owned())); }
        } }
    }
    Ok(all)
}
pub fn create(repo: &str, title: &str, body: &str) -> Result<Value> {
    Ok(change("Create", &format!("mutation Create($repo:ID!,$title:String!,$body:String!){{createIssue(input:{{repositoryId:$repo,title:$title,body:$body}}){{issue{{{ISSUE}}}}}}}"), json!({ "repo": repo, "title": title, "body": body }))?["createIssue"]["issue"].clone())
}
/// Its card, also when it is there already.
pub fn card(board: &str, issue: &str) -> Result<String> {
    let v = change("Card", "mutation Card($board:ID!,$issue:ID!){addProjectV2ItemById(input:{projectId:$board,contentId:$issue}){item{id}}}", json!({ "board": board, "issue": issue }))?;
    v["addProjectV2ItemById"]["item"]["id"].as_str().map(str::to_owned).context("card")
}
pub fn column(board: &str, card: &str, field: &str, option: &str) -> Result<()> {
    change("Column", "mutation Column($board:ID!,$card:ID!,$field:ID!,$option:String!){updateProjectV2ItemFieldValue(input:{projectId:$board,itemId:$card,fieldId:$field,value:{singleSelectOptionId:$option}}){clientMutationId}}", json!({ "board": board, "card": card, "field": field, "option": option })).map(drop)
}
/// To the top of the board, and so of its column.
pub fn first(board: &str, card: &str) -> Result<()> { change("First", "mutation First($board:ID!,$card:ID!){updateProjectV2ItemPosition(input:{projectId:$board,itemId:$card}){clientMutationId}}", json!({ "board": board, "card": card })).map(drop) }
pub fn off(board: &str, card: &str) -> Result<()> { change("Off", "mutation Off($board:ID!,$card:ID!){deleteProjectV2Item(input:{projectId:$board,itemId:$card}){deletedItemId}}", json!({ "board": board, "card": card })).map(drop) }
pub fn close(issue: &str, dropped: bool) -> Result<()> { change("Close", "mutation Close($issue:ID!,$why:IssueClosedStateReason!){closeIssue(input:{issueId:$issue,stateReason:$why}){clientMutationId}}", json!({ "issue": issue, "why": if dropped { "NOT_PLANNED" } else { "COMPLETED" } })).map(drop) }
pub fn reopen(issue: &str) -> Result<()> { change("Reopen", "mutation Reopen($issue:ID!){reopenIssue(input:{issueId:$issue}){clientMutationId}}", json!({ "issue": issue })).map(drop) }
/// For good: GitHub keeps nothing of it, and only who runs the repository may do it.
pub fn delete(issue: &str) -> Result<()> { change("Delete", "mutation Delete($issue:ID!){deleteIssue(input:{issueId:$issue}){clientMutationId}}", json!({ "issue": issue })).map(drop) }
pub fn relation(issue: &str, other: &str, child: bool, remove: bool) -> Result<()> {
    let (op, field) = match (child,remove) {
        (true,false) => ("addSubIssue","subIssueId"),
        (true,true) => ("removeSubIssue","subIssueId"),
        (false,false) => ("addBlockedBy","blockingIssueId"),
        (false,true) => ("removeBlockedBy","blockingIssueId"),
    };
    let q = format!("mutation {op}($issue:ID!,$other:ID!){{{op}(input:{{issueId:$issue,{field}:$other}}){{clientMutationId}}}}");
    change(op,&q,json!({"issue":issue,"other":other})).map(drop)
}
pub fn edit(issue: &str, title: &str, body: &str) -> Result<()> {
    change("Edit", "mutation Edit($issue:ID!,$title:String!,$body:String!){updateIssue(input:{id:$issue,title:$title,body:$body}){clientMutationId}}", json!({"issue":issue,"title":title,"body":body})).map(drop)
}
pub fn comment(issue: &str, body: &str) -> Result<()> { change("Comment", "mutation Comment($issue:ID!,$body:String!){addComment(input:{subjectId:$issue,body:$body}){clientMutationId}}", json!({ "issue": issue, "body": body })).map(drop) }
pub fn transfer(issue: &str, repo: &str) -> Result<Value> {
    Ok(change("Transfer", &format!("mutation Transfer($issue:ID!,$repo:ID!){{transferIssue(input:{{issueId:$issue,repositoryId:$repo,createLabelsIfMissing:false}}){{issue{{{ISSUE}}}}}}}"), json!({ "issue": issue, "repo": repo }))?["transferIssue"]["issue"].clone())
}

/// A private board with these columns; subtasks don't come to it by themselves.
pub fn new_board(title: &str, columns: [&str; 5]) -> Result<String> {
    let me = ask("Me", "query Me{viewer{id}}", json!({}))?.0["viewer"]["id"].clone();
    let b = change("NewBoard", "mutation NewBoard($owner:ID!,$title:String!){createProjectV2(input:{ownerId:$owner,title:$title}){projectV2{id url field(name:\"Status\"){... on ProjectV2SingleSelectField{id options{id name}}} views(first:5){nodes{id}} workflows(first:20){nodes{id name}}}}}", json!({ "owner": me, "title": title }))?["createProjectV2"]["projectV2"].clone();
    let url = b["url"].as_str().context("board")?.to_owned();
    let of = |name: &str| b["field"]["options"].as_array().into_iter().flatten().find(|o| o["name"].as_str().is_some_and(|n| n.eq_ignore_ascii_case(name))).map(|o| o["id"].clone());
    // The three columns GitHub makes keep their keys: its own rules, like “closed means Done”, hold on to them.
    let options: Vec<Value> = columns.iter().zip([("", "PURPLE"), ("Todo", "BLUE"), ("In Progress", "YELLOW"), ("", "RED"), ("Done", "GREEN")]).map(|(name, (was, color))| {
        let mut o = json!({ "name": name, "color": color, "description": "" });
        if let Some(id) = of(was) { o["id"] = id; }
        o
    }).collect();
    let finish = || -> Result<()> {
        change("Columns", "mutation Columns($field:ID!,$options:[ProjectV2SingleSelectFieldOptionInput!]){updateProjectV2Field(input:{fieldId:$field,singleSelectOptions:$options}){clientMutationId}}", json!({ "field": b["field"]["id"], "options": options }))?;
        if let Some(view) = b["views"]["nodes"][0]["id"].as_str() { change("View", "mutation View($view:ID!,$name:String!){updateProjectV2View(input:{viewId:$view,name:$name,layout:BOARD_LAYOUT}){clientMutationId}}", json!({ "view": view, "name": l!("Board", "Доска") }))?; }
        for w in b["workflows"]["nodes"].as_array().into_iter().flatten().filter(|w| w["name"].as_str().is_some_and(|n| n.starts_with("Auto-add sub-issues"))) {
            change("NoSubtasks", "mutation NoSubtasks($rule:ID!){deleteProjectV2Workflow(input:{workflowId:$rule}){clientMutationId}}", json!({ "rule": w["id"] }))?;
        }
        Ok(())
    };
    finish().with_context(|| l!("The board {url} is made, but not finished", "Доска {url} создана, но не настроена до конца"))?;
    Ok(url)
}

#[cfg(test)]
mod tests {
    #[test]
    fn an_address_names_its_board() {
        assert_eq!(super::board_in("https://github.com/users/ann/projects/12/views/3?x=1").unwrap(), ("ann".into(), 12));
        assert_eq!(super::board_in("https://github.com/orgs/shop/projects/4").unwrap(), ("shop".into(), 4));
        assert!(super::board_in("https://github.com/ann/shop").is_err());
    }
}
