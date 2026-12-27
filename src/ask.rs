//! What the windows ask, the tab in Herdr and the page in the browser alike: one question in JSON, one answer.
//! A window shows the tasks, gives one to an agent and lets the person move, close and delete it. Recording a task and writing under it is for agents, with the commands (main.rs).
//! Answers hold facts, the window finds the words for them.
use crate::{github, settings::{Local, ROLES, Settings, repo_of}, start, system, tasks::{self, Snapshot, Task}};
use anyhow::{Context, Result, bail};
use pulldown_cmark::{Event, LinkType, Options, Parser, Tag, TagEnd};
use serde_json::{Value, json};
use std::path::Path;

fn word<'a>(q: &'a Value, name: &str) -> Option<&'a str> { q[name].as_str().filter(|s| !s.is_empty()) }

pub fn answer(q: &Value) -> Result<Value> {
    let what = word(q, "ask").context("ask")?;
    let s = Settings::read()?;
    let task = || -> Result<(String, u64)> { tasks::address(&Settings::read()?, word(q, "url").context("url")?, Path::new(".")) };
    match what {
        "look" => return look(&s, q["have"].as_i64()),
        // `older`: what is younger than so many milliseconds is good enough, another window may have asked just now.
        "sync" => { if s.board.is_some() && Snapshot::kept(&s).is_none_or(|k| !k.fresh(&s, q["older"].as_i64().unwrap_or(0))) { Snapshot::fetch(&s)?; } return look(&Settings::read()?, q["have"].as_i64()) }
        "here" => {
            let repo = word(q, "cwd").and_then(|c| repo_of(Path::new(c)));
            return Ok(json!({ "repo": repo.as_ref().map(|r| r.1.as_str()), "folder": repo.as_ref().map(|r| system::short(&r.0)), "project": repo.and_then(|r| s.of_repo(&r.1).map(|p| p.name.clone())) }))
        }
        "threads" => return Ok(json!(start::threads())),
        _ => {}
    }
    let mut k = tasks::known(&s)?;
    let k = &mut k;
    match what {
        "task" => { let (repo, n) = task()?; whole(k, &repo, n, q["html"] == true) }
        "text" => { let (repo, n) = task()?; let (t, public) = tasks::fresh(k, &repo, n)?; Ok(json!({ "text": start::text(&t, public) })) }
        // To a column by its name; the one of the closed closes it.
        "move" => {
            let (repo, n) = task()?;
            let to = k.column(word(q, "to").context("to")?)?;
            if k.columns.role(&to) == Some("done") { tasks::done(k, &repo, n, &SILENT, false)?; } else { tasks::mv(k, &repo, n, &to, &SILENT)?; }
            look(&s, None)
        }
        "done" => { let (repo, n) = task()?; tasks::done(k, &repo, n, &SILENT, q["dropped"] == true)?; look(&s, None) }
        "first" => { let (repo, n) = task()?; tasks::first(k, &repo, n)?; look(&s, None) }
        "reopen" => { let (repo, n) = task()?; tasks::reopen(k, &repo, n)?; look(&s, None) }
        "off" => { let (repo, n) = task()?; tasks::off(k, &repo, n)?; look(&s, None) }
        "delete" => { let (repo, n) = task()?; tasks::delete(k, &repo, n)?; look(&s, None) }
        "start" => {
            let (repo, n) = task()?;
            let (_, thread) = begin(k, &repo, n, &start::Ask { agent: word(q, "agent"), model: word(q, "model"), effort: word(q, "effort"), worktree: q["worktree"] == true, again: q["again"] == true, stranger: q["stranger"] == true })?;
            let mut v = look(&s, None)?;
            v["thread"] = json!(thread);
            Ok(v)
        }
        _ => bail!("ask: {what}"),
    }
}

/// A press says no words, so there is nothing to keep from strangers.
const SILENT: tasks::Note = tasks::Note { text: None, public: false };
/// The agent goes to work, and the card of the person's task goes to “doing”. A subtask is the project's own: it gets no card.
pub fn begin(k: &mut Snapshot, repo: &str, n: u64, a: &start::Ask) -> Result<(Task, Option<String>)> {
    let (t, public) = tasks::fresh(k, repo, n)?;
    let thread = start::start(&Settings::read()?, &Local::read()?, &t, public, a)?;
    if t.parent.is_none() || t.card.is_some() { tasks::mv(k, &t.repo, t.number, "doing", &tasks::Note { text: None, public }).with_context(|| l!("The agent is at work, but the card has not moved", "Агент работает, но карточка не сдвинулась"))?; }
    Ok((t, thread))
}
pub fn new_board(title: Option<&str>) -> Result<String> {
    let (usual, columns) = if crate::lang::russian() { ("Мои задачи", ["Идеи", "Сделать", "В работе", "Ждёт меня", "Готово"]) } else { ("My tasks", ["Ideas", "To do", "In progress", "Waiting for me", "Done"]) };
    github::new_board(title.unwrap_or(usual), columns)
}
pub fn choose(url: &str) -> Result<()> {
    let (owner, n) = github::board_in(url)?;
    let kind = if url.contains("/orgs/") { "orgs" } else { "users" };
    // Another board has other columns; the same one keeps what was said of them.
    Settings::change(|s| { if s.board.as_ref().and_then(|b| github::board_in(&b.url).ok()) != Some((owner.clone(), n)) { s.board = Some(crate::settings::Board { url: format!("https://github.com/{kind}/{owner}/projects/{n}"), ..Default::default() }); } Ok(()) })
}

fn look(s: &Settings, have: Option<i64>) -> Result<Value> {
    let l = Local::read()?;
    let projects: Vec<Value> = s.projects.iter().map(|p| json!({ "name": p.name, "repo": p.repo, "path": p.path, "here": p.folder().is_some(), "what": p.what, "board": p.board })).collect();
    let mut v = json!({ "version": env!("CARGO_PKG_VERSION"), "projects": projects, "start": start::how(&l), "agent": l.agent, "agents": start::agents() });
    if s.board.is_none() { v["none"] = "board".into(); return Ok(v) }
    let Some(k) = Snapshot::kept(s) else { v["none"] = "tasks".into(); v["board"] = json!({ "url": s.board.as_ref().map(|b| b.url.as_str()) }); return Ok(v) };
    // Any change of the tasks here is later than the answer it was made to.
    let stamp = k.touched.values().copied().max().unwrap_or(0).max(k.at);
    if have == Some(stamp) { return Ok(json!({ "same": true })) }
    v["stamp"] = stamp.into();
    v["at"] = k.at.into();
    v["me"] = k.me.as_str().into();
    v["board"] = json!({ "title": k.board.title, "url": k.board.url, "columns": k.board.options.iter().map(|o| json!({ "name": o.name, "color": o.color, "role": k.columns.role(&o.name) })).collect::<Vec<_>>() });
    v["missing"] = json!(ROLES.iter().filter(|r| ["doing", "waiting", "done"].contains(r) && k.columns.get(r).is_none()).collect::<Vec<_>>());
    v["failed"] = json!(k.failed);
    v["public"] = json!(k.public);
    v["tasks"] = k.tasks.iter().map(|t| json!(kinds(s, t.clone()))).collect::<Vec<_>>().into();
    Ok(v)
}

/// The labels without the one of the state: the column beside them says the same.
fn kinds(s: &Settings, mut t: Task) -> Task { let w = s.labels(&t.repo); t.labels.retain(|l| w.said(std::slice::from_ref(l)).is_empty()); t }
fn whole(k: &Snapshot, repo: &str, n: u64, html: bool) -> Result<Value> {
    let v = github::issue(repo, n, Some(&k.board.id))?;
    let mut t = Task::of(&v).context("GitHub")?;
    if let Some(id) = v["card"]["id"].as_str() { t.card = Some(id.into()); t.column = v["card"]["fieldValueByName"]["name"].as_str().map(str::to_owned); }
    let said = |b: &Value| { let b = b.as_str().unwrap_or(""); if html { draw(b) } else { plain(b) } };
    Ok(json!({
        "task": kinds(&Settings::read()?, t), "public": v["public"], "body": said(&v["body"]),
        "comments": v["said"]["nodes"].as_array().into_iter().flatten().map(|c| json!({ "author": c["author"]["login"].as_str().unwrap_or("ghost"), "at": c["createdAt"], "url": c["url"], "stranger": !matches!(c["authorAssociation"].as_str(), Some("OWNER" | "MEMBER" | "COLLABORATOR")), "text": said(&c["body"]) })).collect::<Vec<_>>(),
        "earlier": v["said"]["totalCount"].as_u64().unwrap_or(0).saturating_sub(30),
        "under": v["subIssues"]["nodes"].as_array().into_iter().flatten().filter_map(Task::of).collect::<Vec<_>>(),
    }))
}

fn options() -> Options { Options::ENABLE_TABLES | Options::ENABLE_STRIKETHROUGH | Options::ENABLE_TASKLISTS | Options::ENABLE_GFM }
fn safe(to: &str) -> String {
    let low = to.trim().to_lowercase();
    if ["http://", "https://", "mailto:"].iter().any(|p| low.starts_with(p)) { to.to_owned() } else { "none:".into() }
}
/// The text as HTML of our own: tags in it are shown as letters, so a task can run nothing. A picture is a link: GitHub gives it only to who is signed in.
fn draw(text: &str) -> String {
    let events = Parser::new_ext(text, options()).map(|e| match e {
        Event::Html(t) | Event::InlineHtml(t) => Event::Text(t),
        Event::Start(Tag::Link { link_type, dest_url, title, id } | Tag::Image { link_type, dest_url, title, id }) => {
            let mail = matches!(link_type, LinkType::Email);
            Event::Start(Tag::Link { link_type: if mail { link_type } else { LinkType::Inline }, dest_url: if mail { dest_url } else { safe(&dest_url).into() }, title, id })
        }
        Event::End(TagEnd::Image) => Event::End(TagEnd::Link),
        e => e,
    });
    let mut out = String::with_capacity(text.len() * 3 / 2);
    pulldown_cmark::html::push_html(&mut out, events);
    out
}
/// For a window that draws Markdown itself: pictures become links here too.
fn plain(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut from = 0;
    for (e, at) in Parser::new_ext(text, options()).into_offset_iter() {
        if let Event::Start(Tag::Image { .. }) = e && at.start >= from && text[at.start..].starts_with('!') { out.push_str(&text[from..at.start]); from = at.start + 1; }
    }
    out.push_str(&text[from..]);
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_text_can_run_nothing() {
        let h = draw("<script>alert(1)</script>\n\n[a](javascript:alert(1)) ![p](https://x.y/a.png) <img src=x onerror=alert(1)>");
        assert!(!h.contains("<script") && !h.contains("<img") && !h.contains("javascript:"), "{h}");
        assert!(h.contains("href=\"https://x.y/a.png\""), "{h}");
    }
    #[test]
    fn a_picture_is_a_link() { assert_eq!(plain("a ![p](https://x.y/a.png) b\n\n`![c](d)`"), "a [p](https://x.y/a.png) b\n\n`![c](d)`"); }
}
