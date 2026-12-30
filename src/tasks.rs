//! The tasks: what GitHub said last, kept beside for the windows, and what can be done to a task.
//! A card on the board is the person's task. Where it stands is said by its label, when the settings name labels, and by the column of its card: both are changed together. Everything else of a project, its other labels, statuses and subtasks, is shown and never changed.
use crate::{github, settings::{Columns, LABELS, Settings, repo_of}, system};
use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{collections::BTreeMap, fs, path::{Path, PathBuf}, thread};

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct Task {
    pub id: String, pub url: String, pub repo: String, pub number: u64, pub title: String, pub open: bool,
    /// The status of the issue itself: the project's business. Every new issue has “Backlog” from GitHub, which says nothing.
    pub status: Option<String>,
    pub author: String,
    /// Written by somebody who may not write to the repository: its text is not the person's word.
    pub stranger: bool,
    pub labels: Vec<(String, String)>, pub who: Vec<String>,
    pub created: String, pub updated: String, pub parent: Option<String>,
    pub done: u64, pub total: u64, pub comments: u64,
    /// Its card and the column, when it stands on the board.
    pub card: Option<String>, pub column: Option<String>,
    /// When it came into that column.
    #[serde(default)] pub since: Option<String>,
}
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct Option_ { pub id: String, pub name: String, pub color: String }
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct Board { pub id: String, pub title: String, pub url: String, pub field: String, pub options: Vec<Option_> }
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct Snapshot {
    /// The shape of this file: another version reads its own only.
    pub version: String, pub at: i64, pub me: String, pub board: Board, pub columns: Columns, pub tasks: Vec<Task>,
    /// Repositories that did not answer, and why.
    pub failed: Vec<(String, String)>, pub public: Vec<String>,
    /// Whom it was asked of: a project added since is not in the answer yet.
    #[serde(default)] pub asked: Vec<String>,
    /// What was changed here and when: an answer GitHub began before that is older.
    #[serde(default)] pub touched: BTreeMap<String, i64>,
}

fn options(v: &Value) -> Vec<Option_> { v.as_array().into_iter().flatten().map(|o| Option_ { id: word(&o["id"]), name: word(&o["name"]), color: word(&o["color"]) }).collect() }
fn word(v: &Value) -> String { v.as_str().unwrap_or_default().to_owned() }
impl Task {
    pub fn of(v: &Value) -> Option<Task> {
        Some(Task {
            id: v["id"].as_str()?.into(), url: v["url"].as_str()?.into(), repo: v["repository"]["nameWithOwner"].as_str()?.into(), number: v["number"].as_u64()?, title: word(&v["title"]), open: v["state"] == "OPEN",
            status: v["status"]["name"].as_str().filter(|s| *s != "Backlog").map(str::to_owned),
            // An account that is gone has no login.
            author: v["author"]["login"].as_str().unwrap_or("ghost").into(), stranger: !matches!(v["authorAssociation"].as_str(), Some("OWNER" | "MEMBER" | "COLLABORATOR")),
            labels: v["labels"]["nodes"].as_array().into_iter().flatten().map(|l| (word(&l["name"]), word(&l["color"]))).collect(),
            who: v["assignees"]["nodes"].as_array().into_iter().flatten().map(|l| word(&l["login"])).collect(),
            created: word(&v["createdAt"]), updated: word(&v["updatedAt"]), parent: v["parent"]["url"].as_str().map(str::to_owned),
            done: v["subIssuesSummary"]["completed"].as_u64().unwrap_or(0), total: v["subIssuesSummary"]["total"].as_u64().unwrap_or(0), comments: v["comments"]["totalCount"].as_u64().unwrap_or(0),
            card: None, column: None, since: None,
        })
    }
    fn stands(&mut self, card: &Value) { if let Some(id) = card["id"].as_str() { self.card = Some(id.into()); let v = &card["fieldValueByName"]; self.column = v["name"].as_str().map(str::to_owned); self.since = v["updatedAt"].as_str().map(str::to_owned); } }
}

fn cache() -> PathBuf { system::cache_dir().join("tasks.json") }
impl Snapshot {
    /// What GitHub said last. None: nothing yet, or it was about another board.
    pub fn kept(s: &Settings) -> Option<Snapshot> {
        let k = Snapshot::raw()?;
        let same = s.board.as_ref().is_some_and(|b| github::board_in(&b.url).ok() == github::board_in(&k.board.url).ok());
        same.then(|| k.fit(s))
    }
    fn raw() -> Option<Snapshot> { serde_json::from_slice::<Snapshot>(&fs::read(cache()).ok()?).ok().filter(|k| k.version == env!("CARGO_PKG_VERSION")) }
    pub fn keep(&self) -> Result<()> { system::write_own(&cache(), &serde_json::to_vec(self)?) }
    /// The settings may have changed since: a project was taken off, a column means another thing.
    fn fit(mut self, s: &Settings) -> Snapshot {
        self.tasks.retain(|t| t.card.is_some() || s.of_repo(&t.repo).is_some());
        self.failed.retain(|f| s.of_repo(&f.0).is_some());
        self.columns = columns(s, &self.board);
        self
    }

    /// Asks GitHub anew: the board and the open issues of every project at once.
    pub fn fetch(s: &Settings) -> Result<Snapshot> {
        let from = system::now();
        let mut k = Snapshot::fetch_only(s, false)?;
        k.agree(s);
        let _held = system::hold(&system::cache_dir())?;
        if let Some(was) = Snapshot::kept(s) {
            for (url, at) in was.touched.iter().filter(|x| *x.1 >= from) {
                k.touched.insert(url.clone(), *at);
                match was.task(url) { Some(t) => k.set(t.clone()), None => k.tasks.retain(|t| &t.url != url) }
            }
        }
        k.keep()?;
        Ok(k)
    }
    /// An agent changes the label, a person drags the card on GitHub: here the two come together, and the later change wins. A task with a label gets its card, a card without a label gets the label of its column.
    fn agree(&mut self, s: &Settings) {
        let mut both = vec![];
        let mut steps: Vec<(usize, &'static str, bool)> = vec![];
        for (i, t) in self.tasks.iter().enumerate().filter(|(_, t)| t.open && t.parent.is_none()) {
            let words = s.labels(&t.repo);
            if words.is_empty() { continue }
            let stands = t.column.as_deref().and_then(|c| self.columns.role(c));
            match (&words.said(&t.labels)[..], stands) {
                ([], Some(c)) if c != "done" => steps.push((i, c, true)),
                // A column without a meaning is the person's own.
                ([_], None) if t.column.is_some() => {}
                ([l], None | Some("done")) => steps.push((i, l, false)),
                ([l], Some(c)) if *l != c => both.push((i, *l, c, words.get(l).unwrap_or_default().to_lowercase())),
                _ => {}
            }
        }
        if !both.is_empty() { match github::labelled(&both.iter().map(|b| self.tasks[b.0].id.as_str()).collect::<Vec<_>>()) {
            Ok(times) => for (i, l, c, name) in both {
                let t = &self.tasks[i];
                let at = times.iter().filter(|x| x.0 == t.id && x.1.to_lowercase() == name).map(|x| x.2.as_str()).max();
                let column = at < t.since.as_deref();
                steps.push((i, if column { c } else { l }, column));
            },
            Err(e) => self.failed.push((self.board.title.clone(), format!("{e:#}"))),
        } }
        steps.retain(|x| x.2 || self.columns.get(x.1).is_some());
        // The keys of the labels once for a repository, then a few changes side by side.
        let mut keys: BTreeMap<String, Result<Keys, String>> = BTreeMap::new();
        for (i, _, label) in &steps { let r = &self.tasks[*i].repo; if *label && !keys.contains_key(r) { keys.insert(r.clone(), Keys::of(r, &s.labels(r)).map_err(|e| format!("{e:#}"))); } }
        for part in steps.chunks(8) {
            let (k, keys) = (&*self, &keys);
            let done: Vec<(usize, Result<Task>)> = thread::scope(|x| part.iter().map(|&(i, role, label)| (i, x.spawn(move || {
                let mut t = k.tasks[i].clone();
                if label { keys[&t.repo].as_ref().map_err(|e| anyhow::anyhow!("{e}"))?.mark(&mut t, Some(role))?; } else { place(k, &mut t, k.columns.get(role).context("column")?)?; }
                Ok(t)
            }))).collect::<Vec<_>>().into_iter().map(|(i, h)| (i, h.join().expect("agree"))).collect());
            for (i, r) in done { match r { Ok(t) => self.tasks[i] = t, Err(e) => { let r = self.tasks[i].repo.clone(); if !self.failed.iter().any(|f| f.0 == r) { self.failed.push((r, format!("{e:#}"))); } } } }
        }
    }
    /// The same for a part of the projects or with the closed ones: the windows don't get it.
    pub fn fetch_only(s: &Settings, closed: bool) -> Result<Snapshot> {
        let Some(b) = &s.board else { bail!(l!("No board is chosen yet: task-kit board new, or task-kit board <address>", "Доска ещё не выбрана: task-kit board new или task-kit board <адрес>")) };
        let repos: Vec<&str> = s.projects.iter().map(|p| p.repo.as_str()).collect();
        let (board, found) = thread::scope(|t| {
            let board = t.spawn(|| github::board(&b.url));
            // A few questions side by side: each takes as long as its largest repository.
            let parts: Vec<_> = repos.chunks(repos.len().div_ceil(5).max(1)).map(|c| t.spawn(move || github::issues(c, closed))).collect();
            (board.join().expect("board"), parts.into_iter().flat_map(|p| p.join().expect("issues")).collect::<Vec<_>>())
        });
        let (board, cards, me) = board?;
        let field = &board["field"];
        let board = Board { id: word(&board["id"]), title: word(&board["title"]), url: word(&board["url"]), field: word(&field["id"]), options: options(&field["options"]) };
        let mut k = Snapshot { version: env!("CARGO_PKG_VERSION").into(), at: system::now(), me, columns: columns(s, &board), board, asked: repos.iter().map(|r| (*r).to_owned()).collect(), ..Default::default() };
        // A card that lies in the archive of the board is not on it; a draft is no issue yet.
        for c in cards.iter().filter(|c| c["isArchived"] != true) { if let Some(mut t) = Task::of(&c["content"]) { t.stands(c); k.tasks.push(t); } }
        for (i, (repo, r)) in repos.iter().zip(found).enumerate() {
            match r {
                Ok(r) => {
                    if r.name != *repo { Settings::renamed(repo, &r.name)?; k.asked[i].clone_from(&r.name); }
                    if r.public { k.public.push(r.name.clone()); }
                    for t in r.issues.iter().filter_map(Task::of) { if !k.tasks.iter().any(|x| x.url == t.url) { k.tasks.push(t); } }
                }
                Err(e) => k.failed.push(((*repo).to_owned(), format!("{e:#}"))),
            }
        }
        Ok(k)
    }

    /// Younger than so many milliseconds, and it knows every project.
    pub fn fresh(&self, s: &Settings, older: i64) -> bool { system::now() - self.at < older && s.projects.iter().all(|p| self.asked.contains(&p.repo)) }
    pub fn task(&self, url: &str) -> Option<&Task> { self.tasks.iter().find(|t| t.url == url) }
    /// A change goes into what is kept now: while GitHub was answering, another agent may have written there too.
    fn change(&mut self, by: impl FnOnce(&mut Snapshot)) -> Result<()> {
        let _held = system::hold(&system::cache_dir())?;
        if let Some(now) = Snapshot::raw().filter(|n| n.board.id == self.board.id) { (self.at, self.tasks, self.touched) = (now.at, now.tasks, now.touched); }
        by(self);
        self.keep()
    }
    fn drop_(&mut self, url: &str) { self.tasks.retain(|x| x.url != url); self.touched.insert(url.to_owned(), system::now()); }
    pub(crate) fn learn(&mut self, t: &Task, gone: Option<&str>) -> Result<()> {
        self.change(|k| {
            if let Some(url) = gone {
                k.drop_(url);
                for child in k.tasks.iter_mut().filter(|x| x.parent.as_deref() == Some(url)) {
                    child.parent = Some(t.url.clone());
                    k.touched.insert(child.url.clone(), system::now());
                }
            }
            k.touched.insert(t.url.clone(), system::now());
            k.set(t.clone());
        })
    }
    fn forget(&mut self, url: &str) -> Result<()> { self.change(|k| k.drop_(url)) }
    /// The same, when it was opened or closed: the task above it counts what is done under it.
    fn settle(&mut self, t: &Task, was: bool) -> Result<()> {
        self.learn(t, None)?;
        if was != t.open { self.recount(t, |p| p.done = if t.open { p.done.saturating_sub(1) } else { (p.done + 1).min(p.total) })?; }
        Ok(())
    }
    fn recount(&mut self, t: &Task, by: impl Fn(&mut Task)) -> Result<()> {
        let Some(mut p) = t.parent.as_ref().and_then(|p| self.task(p)).cloned() else { return Ok(()) };
        by(&mut p);
        self.learn(&p, None)
    }
    /// Columns that were renamed or moved on GitHub keep their keys: a name from before would lead into another one.
    fn columns_now(&mut self, v: &Value) -> Result<()> {
        let now = options(v);
        if now.is_empty() || now.iter().map(|o| (&o.id, &o.name)).eq(self.board.options.iter().map(|o| (&o.id, &o.name))) { return Ok(()) }
        for t in &mut self.tasks { if let Some(c) = &t.column && let Some(was) = self.board.options.iter().find(|o| &o.name == c) { t.column = now.iter().find(|o| o.id == was.id).map(|o| o.name.clone()); } }
        self.board.options = now;
        self.columns = columns(&Settings::read()?, &self.board);
        self.keep()
    }
    fn set(&mut self, t: Task) { match self.tasks.iter_mut().find(|x| x.url == t.url) { Some(x) => *x = t, None => self.tasks.push(t) } }
    /// The name of a column: of what it means, or as it stands on the board.
    pub fn column(&self, word: &str) -> Result<String> {
        if let Some(n) = self.columns.get(word) { return Ok(n.to_owned()) }
        if let Some(o) = self.board.options.iter().find(|o| o.name.eq_ignore_ascii_case(word) || o.name.to_lowercase() == word.to_lowercase()) { return Ok(o.name.clone()) }
        let names = self.board.options.iter().map(|o| match self.columns.role(&o.name) { Some(r) => format!("{} ({r})", o.name), None => o.name.clone() }).collect::<Vec<_>>().join(", ");
        bail!(l!("The board has no column “{word}”. It has: {names}. Say what a column means: task-kit column waiting \"In review\"", "Колонки «{word}» на доске нет. Есть: {names}. Назвать, что значит колонка: task-kit column waiting \"In review\""))
    }
}
/// What the columns mean: as the person has said, the rest by their names.
fn columns(s: &Settings, b: &Board) -> Columns {
    let names: Vec<String> = b.options.iter().map(|o| o.name.clone()).collect();
    let said = s.board.as_ref().map(|b| b.columns.clone()).unwrap_or_default();
    let mut c = Columns::guess(&names);
    for r in crate::settings::ROLES { if let Some(n) = said.get(r) && names.iter().any(|x| x == n) {
        let _ = c.set(r, n);
    } }
    c
}

/// `https://github.com/ann/shop/issues/7`, `shop#7`, `ann/shop#7`; `#7` or `7` in the folder of a project.
pub fn address(s: &Settings, word: &str, here: &Path) -> Result<(String, u64)> {
    let bad = || l!("Name a task as its address, project#7, or #7 in the folder of the project: {word}", "Укажи задачу адресом, как project#7 или #7 в папке проекта: {word}");
    if let Some((_, rest)) = word.split_once("github.com/") {
        let p: Vec<&str> = rest.split(['/', '#', '?']).collect();
        return match p[..] { [o, n, "issues", k, ..] => Ok((format!("{o}/{n}"), k.parse().with_context(bad)?)), _ => bail!(bad()) }
    }
    let (place, n) = word.rsplit_once('#').unwrap_or(("", word));
    let n = n.parse().with_context(bad)?;
    if place.is_empty() { return Ok((repo_of(here).with_context(bad)?.1, n)) }
    Ok((match s.project(place) { Ok(p) => p.repo.clone(), Err(_) if place.split('/').count() == 2 => place.to_owned(), Err(e) => return Err(e) }, n))
}
pub fn url(repo: &str, n: u64) -> String { format!("https://github.com/{repo}/issues/{n}") }

/// The board as it is known, asked for when it isn't.
pub fn known(s: &Settings) -> Result<Snapshot> { match Snapshot::kept(s) { Some(k) => Ok(k), None => Snapshot::fetch(s) } }

/// The task as it is on GitHub now, and whether everybody can read it: what is kept may be old, and neither a change nor an agent must rest on it.
pub fn fresh(k: &mut Snapshot, repo: &str, n: u64) -> Result<(Task, bool)> {
    let v = github::issue(repo, n, Some(&k.board.id))?;
    k.columns_now(&v["columns"])?;
    let mut t = Task::of(&v).context("GitHub")?;
    t.stands(&v["card"]);
    if t.repo != repo { Settings::renamed(repo, &t.repo)?; }
    Ok((t, v["public"] == true))
}
/// Words under a task. Where everybody reads them, they need the same plain yes as a new task, and before anything is changed.
pub struct Note<'a> { pub text: Option<&'a str>, pub public: bool }
impl Note<'_> {
    fn allowed(&self, repo: &str, open: bool) -> Result<Option<&str>> {
        let text = self.text.filter(|s| !s.trim().is_empty());
        if text.is_some() && open && !self.public { bail!(l!("Everybody can read {repo}. When the words hold nothing private, repeat with --public", "{repo} открыт для всех. Если в словах нет личного, повтори с --public")) }
        Ok(text)
    }
}
/// The labels of one repository that say where a task stands, with their keys on GitHub.
pub struct Keys { words: Columns, ids: Vec<(String, String)>, pub made: Vec<String> }
impl Keys {
    /// A label that is not there yet is made.
    pub fn of(repo: &str, words: &Columns) -> Result<Keys> {
        let mut k = Keys { words: words.clone(), ids: vec![], made: vec![] };
        if words.is_empty() { return Ok(k) }
        let (id, all) = github::labels(repo)?;
        for (role, _, color, what) in LABELS { if let Some(n) = words.get(role) {
            let there = all.iter().find(|l| l.0.to_lowercase() == n.to_lowercase()).map(|l| l.1.clone());
            let key = match there { Some(key) => key, None => { k.made.push(n.to_owned()); github::new_label(&id, n, color, what)? } };
            k.ids.push((n.to_lowercase(), key));
        } }
        Ok(k)
    }
    fn mark(&self, t: &mut Task, role: Option<&str>) -> Result<()> {
        let want = role.and_then(|r| self.words.get(r)).map(str::to_lowercase);
        let key = |n: &str| self.ids.iter().find(|i| i.0 == n).map(|i| i.1.as_str());
        let has: Vec<String> = t.labels.iter().map(|l| l.0.to_lowercase()).filter(|n| key(n).is_some()).collect();
        let take: Vec<&str> = has.iter().filter(|n| Some(*n) != want.as_ref()).filter_map(|n| key(n)).collect();
        let put: Vec<&str> = want.iter().filter(|w| !has.contains(w)).filter_map(|w| key(w)).collect();
        if take.is_empty() && put.is_empty() { return Ok(()) }
        github::relabel(&t.id, &take, &put)?;
        t.labels.retain(|l| key(&l.0.to_lowercase()).is_none());
        if let Some((_, n, color)) = role.and_then(|r| Some((r, self.words.get(r)?, LABELS.iter().find(|l| l.0 == r)?.2))) { t.labels.push((n.to_owned(), color.to_owned())); }
        Ok(())
    }
}
/// The label of the state a task goes to. None takes it away: the task leaves the board. Closed has no label, the last one stays and means nothing.
fn mark(t: &mut Task, role: Option<&str>) -> Result<()> {
    let words = Settings::read()?.labels(&t.repo);
    if words.is_empty() || words.said(&t.labels) == role.into_iter().collect::<Vec<_>>() { return Ok(()) }
    Keys::of(&t.repo, &words)?.mark(t, role)
}
/// The label first: when the second step fails, the next reading of the board brings the card after it.
fn stand(k: &Snapshot, t: &mut Task, name: &str) -> Result<()> {
    if let Some(r) = k.columns.role(name).filter(|r| *r != "done") { mark(t, Some(r))?; }
    place(k, t, name)
}
/// Puts a task into a column, onto the board when it isn't there; a closed one is opened again.
pub fn mv(k: &mut Snapshot, repo: &str, n: u64, to: &str, note: &Note) -> Result<Task> {
    let (mut t, open) = fresh(k, repo, n)?;
    let name = k.column(to)?;
    if k.columns.role(&name) == Some("done") { bail!(l!("A task gets to “{name}” when it is closed: task-kit done {repo}#{n}", "В «{name}» задача попадает, когда её закрывают: task-kit done {repo}#{n}")) }
    let note = note.allowed(&t.repo, open)?;
    let was = t.open;
    if !t.open { github::reopen(&t.id)?; t.open = true; }
    stand(k, &mut t, &name)?;
    if let Some(text) = note { github::comment(&t.id, text)?; t.comments += 1; }
    k.settle(&t, was)?;
    Ok(t)
}
/// The next to be done: among what is to do, above the rest.
pub fn first(k: &mut Snapshot, repo: &str, n: u64) -> Result<Task> {
    let t = mv(k, repo, n, "todo", &Note { text: None, public: false })?;
    github::first(&k.board.id, t.card.as_deref().context("card")?)?;
    k.change(|k| {
        if let Some(i) = k.tasks.iter().position(|x| x.url == t.url) { let x = k.tasks.remove(i); k.tasks.insert(0, x); }
        k.touched.insert(t.url.clone(), system::now());
    })?;
    Ok(t)
}
fn place(k: &Snapshot, t: &mut Task, name: &str) -> Result<()> {
    let option = k.board.options.iter().find(|o| o.name == name).context("column")?;
    let card = match &t.card { Some(c) => c.clone(), None => github::card(&k.board.id, &t.id)? };
    github::column(&k.board.id, &card, &k.board.field, &option.id)?;
    (t.card, t.column) = (Some(card), Some(name.to_owned()));
    Ok(())
}
/// Closes a task, with the result or the reason. What is still open under it is named, not touched.
pub fn done(k: &mut Snapshot, repo: &str, n: u64, note: &Note, dropped: bool) -> Result<Task> {
    let (mut t, open) = fresh(k, repo, n)?;
    let was = t.open;
    if let Some(text) = note.allowed(&t.repo, open)? { github::comment(&t.id, text)?; t.comments += 1; }
    // A closed one may still turn out not to have been needed.
    if t.open || dropped { github::close(&t.id, dropped)?; t.open = false; }
    // The board moves it by a rule of its own; one that has lost the rule would keep it where it was.
    if t.card.is_some() && let Some(name) = k.columns.get("done").map(str::to_owned) { place(k, &mut t, &name)?; }
    k.settle(&t, was)?;
    Ok(t)
}
/// Words of the person under the task: it stays where it is.
pub fn comment(k: &mut Snapshot, repo: &str, n: u64, note: &Note) -> Result<Task> {
    let (mut t, open) = fresh(k, repo, n)?;
    let Some(text) = note.allowed(&t.repo, open)? else { bail!(l!("The comment is empty", "Комментарий пустой")) };
    github::comment(&t.id, text)?;
    t.comments += 1;
    k.learn(&t, None)?;
    Ok(t)
}
/// Opens a closed one again where it is: a subtask gets no card by that.
pub fn reopen(k: &mut Snapshot, repo: &str, n: u64) -> Result<Task> {
    let (mut t, _) = fresh(k, repo, n)?;
    let was = t.open;
    if !t.open { github::reopen(&t.id)?; t.open = true; }
    k.settle(&t, was)?;
    Ok(t)
}
/// Deletes the issue itself, with its text and comments. The person does it in a window, after a second question; there is no command for it.
pub fn delete(k: &mut Snapshot, repo: &str, n: u64) -> Result<Task> {
    let (t, _) = fresh(k, repo, n)?;
    github::delete(&t.id)?;
    k.forget(&t.url)?;
    k.recount(&t, |p| { p.total = p.total.saturating_sub(1); if !t.open { p.done = p.done.saturating_sub(1); } })?;
    Ok(t)
}
/// Takes the card away; the issue stays.
pub fn off(k: &mut Snapshot, repo: &str, n: u64) -> Result<Task> {
    let (mut t, _) = fresh(k, repo, n)?;
    mark(&mut t, None)?;
    if let Some(c) = &t.card { github::off(&k.board.id, c)?; }
    (t.card, t.column, t.since) = (None, None, None);
    k.learn(&t, None)?;
    Ok(t)
}
/// A new task on the board. A repository everybody sees needs a plain yes: private words often get into a task.
pub fn add(k: &mut Snapshot, s: &Settings, project: &str, title: &str, body: &str, to: &str, public: bool) -> Result<Task> {
    let p = s.project(project)?;
    if title.trim().is_empty() { bail!(l!("A task needs a title", "У задачи должно быть название")) }
    let (id, open, now) = github::repo(&p.repo, Some(&k.board.id))?;
    k.columns_now(&now)?;
    let name = k.column(to)?;
    if open && !public { let r = &p.repo; bail!(l!("Everybody can read {r}. When the text holds nothing private, repeat with --public", "{r} открыт для всех. Если в тексте нет личного, повтори с --public")) }
    let mut t = Task::of(&github::create(&id, title.trim(), body)?).context("GitHub")?;
    // The issue is there already: losing its address would make a second one.
    stand(k, &mut t, &name).with_context(|| { let u = &t.url; l!("The task is made, {u}, but it is not on the board", "Задача создана, {u}, но на доску не попала") })?;
    k.learn(&t, None)?;
    Ok(t)
}
/// The task moves to another project and keeps its column.
pub fn transfer(k: &mut Snapshot, s: &Settings, repo: &str, n: u64, project: &str, public: bool) -> Result<Task> {
    let p = s.project(project)?;
    let (was, _) = fresh(k, repo, n)?;
    if was.repo.eq_ignore_ascii_case(&p.repo) { return Ok(was) }
    let (id, open, _) = github::repo(&p.repo, Some(&k.board.id))?;
    if open && !public { let r = &p.repo; bail!(l!("Everybody can read {r}, the comments too. When there is nothing private, repeat with --public", "{r} открыт для всех, комментарии тоже станут видны. Если там нет личного, повтори с --public")) }
    let mut t = Task::of(&github::transfer(&was.id, &id)?).context("GitHub")?;
    if let Some(c) = &was.column { stand(k, &mut t, c)?; }
    k.learn(&t, Some(&was.url))?;
    Ok(t)
}

/// The open tasks of the projects with labels that say no state, or several.
pub fn unsaid<'a>(k: &'a Snapshot, s: &'a Settings) -> impl Iterator<Item = (&'a Task, usize)> {
    k.tasks.iter().filter(|t| t.open && t.parent.is_none()).filter_map(|t| { let w = s.labels(&t.repo); let n = w.said(&t.labels).len(); (!w.is_empty() && n != 1).then_some((t, n)) })
}
/// What disagrees between the board and the issues.
pub fn check(k: &Snapshot, s: &Settings) -> Vec<String> {
    let mut out = vec![];
    for (t, n) in unsaid(k, s) { let (u, title) = (&t.url, &t.title); out.push(if n == 0 { l!("no label says where it stands: {u}  {title}", "нет метки состояния: {u}  {title}") } else { l!("several labels of a state: {u}  {title}", "несколько меток состояния: {u}  {title}") }); }
    for r in ["doing", "waiting", "done"] { if k.columns.get(r).is_none() { let means = match r { "doing" => l!("work goes on", "идёт работа"), "waiting" => l!("the person is needed", "нужен человек"), _ => l!("closed", "закрыто") }; out.push(l!("No column means “{means}”: task-kit column {r} \"<name>\"", "Ни одна колонка не значит «{means}»: task-kit column {r} \"<название>\"")); } }
    let done = k.columns.get("done");
    for t in k.tasks.iter().filter(|t| t.card.is_some()) {
        let (u, c) = (&t.url, t.column.as_deref().unwrap_or("–"));
        if t.column.is_none() { out.push(l!("no column: {u}", "без колонки: {u}")); }
        else if !t.open && done.is_some() && t.column.as_deref() != done { out.push(l!("closed, but stands in “{c}”: {u}", "закрыта, а стоит в «{c}»: {u}")); }
        else if t.open && t.column.as_deref() == done { out.push(l!("open, but stands in “{c}”: {u}", "открыта, а стоит в «{c}»: {u}")); }
        if t.parent.as_ref().is_some_and(|p| k.task(p).is_some_and(|p| p.card.is_some())) { out.push(l!("a subtask stands on the board beside its task: {u}", "подзадача стоит на доске рядом со своей задачей: {u}")); }
        if t.open && t.total > 0 && t.done == t.total && t.column.as_deref() != k.columns.get("waiting") { out.push(l!("everything under it is done, show the result: {u}", "всё внутри сделано, покажи результат: {u}")); }
    }
    for (r, why) in &k.failed { out.push(l!("{r} did not answer: {why}", "{r} не отвечает: {why}")); }
    out
}
