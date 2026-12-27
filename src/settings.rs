//! What this computer knows: the board, its columns, the projects. The board and the projects may lie in a file of the person's own, kept in Git with their other notes.
use crate::system::{self, short, whole};
use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use std::{fs, path::{Path, PathBuf}, process::Command};

/// Only this computer: the language, the agent chosen last, where the shared file lies.
#[derive(Serialize, Deserialize, Default, Clone)]
pub struct Local {
    #[serde(default, skip_serializing_if = "Option::is_none")] pub lang: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")] pub file: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")] pub agent: Option<String>,
    /// How an agent is started, instead of Herdr: a program and its words, `{folder}`, `{agent}`, `{title}`; the text comes to its input.
    #[serde(default, skip_serializing_if = "Option::is_none")] pub start: Option<Vec<String>>,
    /// The text of the skill this program has put for the agents: an edited one is somebody's work.
    #[serde(default, skip_serializing_if = "Option::is_none")] pub skill: Option<String>,
}

#[derive(Serialize, Deserialize, Default, Clone, Debug)]
pub struct Settings {
    #[serde(default, skip_serializing_if = "Option::is_none")] pub board: Option<Board>,
    /// A document for agents beside this file: what is a task here and where it goes.
    #[serde(default, skip_serializing_if = "Option::is_none")] pub rules: Option<String>,
    /// The labels that say where a task stands, by what they mean. None: only the board knows it.
    #[serde(default, skip_serializing_if = "Columns::is_empty")] pub labels: Columns,
    #[serde(default)] pub projects: Vec<Project>,
    /// Lines of the person's own stay in the file.
    #[serde(flatten)] pub more: serde_json::Map<String, serde_json::Value>,
}
#[derive(Serialize, Deserialize, Default, Clone, Debug)]
pub struct Board { pub url: String, #[serde(default)] pub columns: Columns, #[serde(flatten)] pub more: serde_json::Map<String, serde_json::Value> }
/// The columns, or the labels, by what they mean; they may be called anything.
#[derive(Serialize, Deserialize, Default, Clone, Debug, PartialEq)]
pub struct Columns {
    #[serde(default, skip_serializing_if = "Option::is_none")] pub idea: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")] pub todo: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")] pub doing: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")] pub waiting: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")] pub done: Option<String>,
}
#[derive(Serialize, Deserialize, Default, Clone, Debug)]
pub struct Project {
    pub name: String,
    /// `owner/name` on GitHub.
    pub repo: String,
    #[serde(default, skip_serializing_if = "Option::is_none")] pub path: Option<String>,
    /// Which tasks belong here, in a few words: agents choose the place by it.
    #[serde(default, skip_serializing_if = "Option::is_none")] pub what: Option<String>,
    /// The board of the project itself, when it has one.
    #[serde(default, skip_serializing_if = "Option::is_none")] pub board: Option<String>,
    /// Its own words for some of the labels.
    #[serde(default, skip_serializing_if = "Columns::is_empty")] pub labels: Columns,
    #[serde(flatten)] pub more: serde_json::Map<String, serde_json::Value>,
}
impl Project {
    pub fn folder(&self) -> Option<PathBuf> { self.path.as_deref().and_then(|p| whole(p).ok()).filter(|p| p.is_dir()) }
}

pub const ROLES: [&str; 5] = ["idea", "todo", "doing", "waiting", "done"];
/// The labels as they are made: what they mean, the name, the color, the words GitHub shows. Closed needs none.
pub const LABELS: [(&str, &str, &str, &str); 4] = [("idea", "idea", "d4c5f9", "Written down, not decided yet"), ("todo", "todo", "1d76db", "Decided and described: an agent may take it"), ("doing", "in-progress", "fbca04", "An agent is at work"), ("waiting", "waiting", "d93f0b", "A person is needed: to answer, to do or to look")];
impl Columns {
    fn slot(&mut self, role: &str) -> Option<&mut Option<String>> {
        Some(match role { "idea" => &mut self.idea, "todo" => &mut self.todo, "doing" => &mut self.doing, "waiting" => &mut self.waiting, "done" => &mut self.done, _ => return None })
    }
    pub fn get(&self, role: &str) -> Option<&str> {
        match role { "idea" => &self.idea, "todo" => &self.todo, "doing" => &self.doing, "waiting" => &self.waiting, "done" => &self.done, _ => return None }.as_deref()
    }
    /// A column means one thing: the last word on it counts.
    pub fn set(&mut self, role: &str, name: &str) -> Result<()> {
        *self.slot(role).with_context(|| { let all = ROLES.join(", "); l!("A column means one of: {all}", "Колонка означает одно из: {all}") })? = Some(name.to_owned());
        for other in ROLES { if other != role && self.get(other) == Some(name) { self.forget(other); } }
        Ok(())
    }
    pub fn forget(&mut self, role: &str) { if let Some(s) = self.slot(role) { *s = None; } }
    pub fn is_empty(&self) -> bool { self == &Columns::default() }
    /// The states an issue says it is in: one, when all is well. GitHub takes labels in any case for the same.
    pub fn said(&self, labels: &[(String, String)]) -> Vec<&'static str> { ROLES.into_iter().filter(|r| self.get(r).is_some_and(|n| labels.iter().any(|l| l.0.to_lowercase() == n.to_lowercase()))).collect() }
    /// What a column means, by its name.
    pub fn role(&self, name: &str) -> Option<&'static str> { ROLES.into_iter().find(|r| self.get(r) == Some(name)) }
    /// The columns of a board somebody has made before: known names tell what they mean.
    pub fn guess(names: &[String]) -> Columns {
        const KNOWN: [(&str, &[&str]); 5] = [
            ("waiting", &["waiting for me", "waiting", "in review", "review", "needs me", "ждёт меня", "ждет меня", "на проверке", "проверка"]),
            ("doing", &["in progress", "doing", "in work", "в работе", "делается"]),
            ("todo", &["to do", "todo", "next", "ready", "сделать", "надо сделать", "дальше", "готово к работе", "к выполнению", "later", "backlog", "потом", "бэклог"]),
            // What is left beside a queue of its own holds what nobody has decided on.
            ("idea", &["ideas", "idea", "идеи", "задумки", "backlog", "бэклог", "later", "потом"]),
            ("done", &["done", "готово", "сделано", "closed"]),
        ];
        let mut c = Columns::default();
        for (role, words) in KNOWN {
            let free = |n: &&String| c.role(n).is_none();
            let hit = words.iter().find_map(|w| names.iter().filter(free).find(|n| n.trim().to_lowercase() == *w)).cloned();
            if let (Some(h), Some(s)) = (hit, c.slot(role)) { *s = Some(h); }
        }
        c
    }
}

fn read<T: DeserializeOwned + Default>(at: &Path) -> Result<T> {
    match fs::read_to_string(at) {
        Ok(s) => serde_json::from_str(&s).with_context(|| at.display().to_string()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(T::default()),
        Err(e) => Err(e).with_context(|| at.display().to_string()),
    }
}
fn save(at: &Path, what: &impl Serialize) -> Result<()> { system::write(at, format!("{}\n", serde_json::to_string_pretty(what)?).as_bytes()) }
fn local() -> PathBuf { system::config_dir().join("config.json") }

impl Local {
    pub fn read() -> Result<Local> { read(&local()) }
    pub fn save(&self) -> Result<()> { save(&local(), self) }
}
/// Where the board and the projects are written.
pub fn file() -> Result<PathBuf> {
    Ok(match Local::read()?.file { Some(f) => match f.strip_prefix("~/") { Some(r) => system::home().join(r), None => f.into() }, None => system::config_dir().join("tasks.json") })
}
/// Takes a file of the person's own; one that isn't there yet is made of what is known now.
pub fn take(word: &str) -> Result<PathBuf> {
    let at = match word.strip_prefix("~/") { Some(r) => system::home().join(r), None => std::path::absolute(word)? };
    let at = if at.is_dir() { at.join("tasks.json") } else { at };
    if at.exists() {
        let (v, name) = (read::<serde_json::Value>(&at)?, short(&at));
        if v.get("board").is_none() && v.get("projects").is_none() { bail!(l!("{name} is a file of another program. Name one of your own: task-kit use <folder>/my-tasks.json", "{name} – файл другой программы. Назови свой: task-kit use <папка>/my-tasks.json")) }
        read::<Settings>(&at)?;
    } else {
        // The file named before may be gone: that is why another is named.
        save(&at, &if file()?.exists() { Settings::read()? } else { Settings::default() })?;
    }
    let at = whole(&at.to_string_lossy())?;
    let mut l = Local::read()?;
    l.file = Some(short(&at));
    l.save()?;
    Ok(at)
}

impl Settings {
    pub fn read() -> Result<Settings> {
        let at = file()?;
        // A file that was named and is gone is a mistake, not an empty list.
        if Local::read()?.file.is_some() && !at.exists() { let at = short(&at); bail!(l!("The file with the board and the projects is gone: {at}", "Файла с доской и проектами больше нет: {at}")) }
        read(&at)
    }
    /// Changes the file as it is at this moment: another agent may have written there since it was read.
    pub fn change<T>(what: impl FnOnce(&mut Settings) -> Result<T>) -> Result<T> {
        let _held = system::hold(&system::config_dir())?;
        let mut s = Settings::read()?;
        let out = what(&mut s)?;
        save(&file()?, &s)?;
        Ok(out)
    }
    /// GitHub leads an old name to the new one, but its answers hold only the new one.
    pub fn renamed(was: &str, now: &str) -> Result<()> {
        Settings::change(|s| { if !s.projects.iter().any(|p| p.repo == now) { for p in s.projects.iter_mut().filter(|p| p.repo == was) { p.repo = now.to_owned(); } } Ok(()) })
    }
    pub fn rules(&self) -> Result<Option<PathBuf>> {
        Ok(self.rules.as_ref().and_then(|r| file().ok()?.parent().map(|d| d.join(r))).filter(|p| p.is_file()))
    }
    /// The labels of a project: its own words over those for all. Empty for a repository that is not in the list.
    pub fn labels(&self, repo: &str) -> Columns {
        let Some(p) = self.of_repo(repo) else { return Columns::default() };
        let mut all = self.labels.clone();
        for (r, ..) in LABELS { if let Some(n) = p.labels.get(r) { let _ = all.set(r, n); } }
        all
    }
    pub fn of_repo(&self, repo: &str) -> Option<&Project> { self.projects.iter().find(|p| p.repo.eq_ignore_ascii_case(repo)) }
    pub fn project(&self, word: &str) -> Result<&Project> {
        self.projects.iter().find(|p| p.name.eq_ignore_ascii_case(word)).or_else(|| self.of_repo(word)).with_context(|| {
            let names = if self.projects.is_empty() { "–".into() } else { self.projects.iter().map(|p| p.name.as_str()).collect::<Vec<_>>().join(", ") };
            l!("There is no project “{word}”. Known: {names}. Add one: task-kit project <folder or owner/name>", "Проекта «{word}» нет. Известны: {names}. Добавить: task-kit project <папка или owner/name>")
        })
    }
    /// A folder with a clone, or `owner/name`. What is known already is kept.
    pub fn add(&mut self, word: &str, name: Option<&str>, what: Option<&str>) -> Result<Project> {
        let folder = whole(word).ok().filter(|p| p.is_dir());
        let (repo, path) = match &folder {
            Some(f) => {
                let (root, repo) = repo_of(f).with_context(|| { let at = short(f); l!("{at} is no clone of a GitHub repository", "{at} – не клон репозитория GitHub") })?;
                (repo, Some(short(&root)))
            }
            None if word.split('/').count() == 2 && !word.starts_with(['.', '~', '/']) => (word.to_owned(), None),
            None => bail!(l!("Neither a folder nor owner/name: {word}", "Это не папка и не owner/name: {word}")),
        };
        let own = repo.split('/').next_back().unwrap_or(&repo).to_owned();
        if let Some(n) = name && self.projects.iter().any(|p| p.name.eq_ignore_ascii_case(n) && !p.repo.eq_ignore_ascii_case(&repo)) { bail!(l!("The name “{n}” is taken", "Имя «{n}» занято")) }
        if !self.projects.iter().any(|p| p.repo.eq_ignore_ascii_case(&repo)) {
            let taken = self.projects.iter().any(|p| p.name.eq_ignore_ascii_case(&own));
            self.projects.push(Project { name: if taken { repo.clone() } else { own }, repo: repo.clone(), ..Default::default() });
        }
        let p = self.projects.iter_mut().find(|p| p.repo.eq_ignore_ascii_case(&repo)).expect("just put");
        if path.is_some() { p.path = path; }
        if let Some(n) = name { p.name = n.to_owned(); }
        if let Some(w) = what { p.what = Some(w.to_owned()).filter(|w| !w.is_empty()); }
        Ok(p.clone())
    }
    pub fn drop(&mut self, word: &str) -> Result<Project> {
        let p = self.project(word)?.clone();
        self.projects.retain(|x| x.repo != p.repo);
        Ok(p)
    }
}

/// `owner/name` out of an address of GitHub, by https or ssh.
pub fn repo_in(url: &str) -> Option<String> {
    let rest = url.trim().split_once("github.com")?.1.trim_start_matches([':', '/']);
    let rest = rest.strip_prefix("443/").unwrap_or(rest);
    let mut parts = rest.trim_end_matches('/').split('/');
    let (owner, name) = (parts.next()?, parts.next()?);
    let name = name.strip_suffix(".git").unwrap_or(name);
    (!owner.is_empty() && !name.is_empty()).then(|| format!("{owner}/{name}"))
}
/// The clone a folder stands in: its root and the repository. A worktree belongs to the same one.
pub fn repo_of(folder: &Path) -> Option<(PathBuf, String)> {
    let git = |args: &[&str]| {
        let out = Command::new("git").arg("-C").arg(folder).args(args).stdin(std::process::Stdio::null()).stderr(std::process::Stdio::null()).output().ok()?;
        out.status.success().then(|| String::from_utf8_lossy(&out.stdout).trim().to_owned()).filter(|s| !s.is_empty())
    };
    let url = git(&["remote", "get-url", "origin"]).or_else(|| git(&["remote", "get-url", git(&["remote"])?.lines().next()?]))?;
    Some((git(&["rev-parse", "--show-toplevel"])?.into(), repo_in(&url)?))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn an_address_names_its_repository() {
        for u in ["https://github.com/ann/shop.git", "git@github.com:ann/shop.git", "ssh://git@github.com/ann/shop", "https://github.com/ann/shop/", "https://token@github.com/ann/shop"] { assert_eq!(repo_in(u).as_deref(), Some("ann/shop"), "{u}"); }
        assert_eq!(repo_in("https://gitlab.com/ann/shop"), None);
    }
    #[test]
    fn known_names_tell_what_a_column_means() {
        let c = |n: &[&str]| Columns::guess(&n.iter().map(|s| (*s).to_owned()).collect::<Vec<_>>());
        let github = c(&["Todo", "In Progress", "Done"]);
        assert_eq!((github.todo.as_deref(), github.idea, github.doing.as_deref(), github.waiting, github.done.as_deref()), (Some("Todo"), None, Some("In Progress"), None, Some("Done")));
        let full = c(&["Backlog", "Ready", "In progress", "In review", "Done"]);
        assert_eq!((full.idea.as_deref(), full.todo.as_deref(), full.waiting.as_deref()), (Some("Backlog"), Some("Ready"), Some("In review")));
        assert_eq!(c(&["Идеи", "Сделать", "В работе", "Ждёт меня", "Готово"]).idea.as_deref(), Some("Идеи"));
    }
}
