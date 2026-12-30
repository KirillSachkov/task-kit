//! task-kit: the tasks of one person across all their projects, on one board of GitHub. This file reads the command and prints.
#[macro_use] mod lang;
mod ask;
mod github;
mod herdr;
mod life;
mod rules;
mod settings;
mod start;
mod system;
mod tasks;
mod web;

use anyhow::{Context, Result, bail};
use serde_json::{Value, json};
use settings::{LABELS, Local, ROLES, Settings};
use std::{io::{IsTerminal, Read, Write}, path::Path, process::ExitCode};
use tasks::{Keys, Note, Snapshot, Task};

fn main() -> ExitCode {
    lang::set(Local::read().ok().and_then(|b| b.lang).as_deref());
    match run(std::env::args().skip(1).collect()) {
        Ok(code) => code,
        Err(e) => { eprintln!("{e:#}"); ExitCode::from(2) }
    }
}
/// A reader like `head` may leave before the end.
fn say(s: impl AsRef<str>) { let _ = writeln!(std::io::stdout(), "{}", s.as_ref()); }
fn say_json(v: &Value) { say(serde_json::to_string_pretty(v).unwrap_or_default()) }

#[derive(Default)]
struct Line { words: Vec<String>, on: Vec<&'static str>, with: Vec<(&'static str, String)> }
/// What each option belongs to nobody has to remember: a wrong one is an error of its own.
const ON: [&str; 10] = ["--idea", "--first", "--json", "--closed", "--public", "--dropped", "--worktree", "--again", "--stranger", "--print"];
const WITH: [&str; 11] = ["--project", "--title", "--body", "--column", "--note", "--agent", "--model", "--effort", "--name", "--what", "--port"];
impl Line {
    fn read(args: Vec<String>) -> Result<Line> {
        let mut l = Line::default();
        let mut it = args.into_iter();
        while let Some(a) = it.next() {
            if let Some(n) = ON.iter().find(|n| **n == a) { l.on.push(n) }
            else if let Some(n) = WITH.iter().find(|n| **n == a) { let v = it.next().with_context(|| l!("{a} needs a value", "У {a} должно быть значение"))?; l.with.push((n, v)) }
            else if a == "--help" || a == "-h" { l.words.insert(0, "help".into()) }
            else if a == "--version" || a == "-V" { l.words.insert(0, "version".into()) }
            else if a.starts_with("--") { bail!(l!("Unknown option {a}. See task-kit help", "Нет такого параметра: {a}. Смотри task-kit help")) }
            else { l.words.push(a) }
        }
        Ok(l)
    }
    fn on(&self, name: &str) -> bool { self.on.contains(&name) }
    fn get(&self, name: &str) -> Option<&str> { self.with.iter().rev().find(|w| w.0 == name).map(|w| w.1.as_str()) }
    /// A long text comes from the input: `-` in place of the words.
    fn long(&self, name: &str) -> Result<Option<String>> {
        Ok(match self.get(name) { Some("-") => { let mut s = String::new(); std::io::stdin().read_to_string(&mut s)?; Some(s.trim_end().to_owned()) } w => w.map(str::to_owned) })
    }
}

fn run(args: Vec<String>) -> Result<ExitCode> {
    // What a window asks may hold any words.
    if args.first().is_some_and(|a| a == "ask") {
        let input = args.get(1).context("ask '<json>'")?;
        let q: Value = if input == "-" { serde_json::from_reader(std::io::stdin().take(2_000_000))? } else { serde_json::from_str(input)? };
        say(ask::answer(&q).unwrap_or_else(|e| json!({ "error": format!("{e:#}") })).to_string());
        return Ok(ExitCode::SUCCESS)
    }
    let o = Line::read(args)?;
    let rest = &o.words[o.words.len().min(1)..];
    let first = || rest.first().map(String::as_str);
    let need = |what: String| first().with_context(|| l!("Name {what}", "Укажи {what}"));
    // What repairs the settings, or needs none, must work when their file is gone or spoilt.
    let without = ["help", "version", "use", "where", "stop", "herdr", "skill", "lang", "setup", "refresh", "upgrade", "uninstall"];
    let s = if o.words.first().is_some_and(|w| without.contains(&w.as_str())) { Settings::default() } else { Settings::read()? };
    let task = |s: &Settings| -> Result<(String, u64)> { tasks::address(s, need(l!("a task: its address, project#7, or #7 in the folder of the project", "задачу: адрес, project#7 или #7 в папке проекта"))?, Path::new(".")) };
    match o.words.first().map_or("board", String::as_str) {
        "help" => say(help()),
        "version" => say(format!("task-kit {}", env!("CARGO_PKG_VERSION"))),
        "board" => board(&s, &o, rest)?,
        "column" => {
            // The column may have been made on GitHub a moment ago.
            let k = Snapshot::fetch(&s)?;
            let Some(role) = first() else { for c in &k.board.options { say(format!("{:8} {}", k.columns.role(&c.name).unwrap_or("–"), c.name)); } return Ok(ExitCode::SUCCESS) };
            let name = k.column(rest.get(1).with_context(|| l!("Name the column as it stands on the board", "Назови колонку так, как она стоит на доске"))?)?;
            Settings::change(|s| s.board.as_mut().context("board")?.columns.set(role, &name))?;
            say(format!("{role} = {name}"));
        }
        "label" | "labels" => label(&s, &o, rest)?,
        "list" => list(&s, &o, rest)?,
        "show" => { let (repo, n) = task(&s)?; show(&s, &repo, n, o.on("--json"))? }
        "add" => {
            let project = match o.get("--project") { Some(p) => p.to_owned(), None => settings::repo_of(Path::new(".")).and_then(|r| s.of_repo(&r.1).map(|p| p.name.clone())).with_context(|| { let all = s.projects.iter().map(|p| p.name.as_str()).collect::<Vec<_>>().join(", "); l!("Which project? --project, one of: {all}", "В какой проект? --project, один из: {all}") })? };
            let title = o.get("--title").map(str::to_owned).unwrap_or_else(|| rest.join(" "));
            let t = tasks::add(&mut tasks::known(&s)?, &s, &project, &title, &o.long("--body")?.unwrap_or_default(), o.get("--column").unwrap_or(if o.on("--idea") { "idea" } else { "todo" }), o.on("--public"))?;
            told(&t, &o);
        }
        "move" => {
            let (repo, n) = task(&s)?;
            let to = rest.get(1).cloned().with_context(|| { let all = ROLES[..4].join(", "); l!("Into which column? {all}, or its name", "В какую колонку? {all} или её название") })?;
            let mut k = tasks::known(&s)?;
            let mut t = tasks::mv(&mut k, &repo, n, &to, &Note { text: o.long("--note")?.as_deref(), public: o.on("--public") })?;
            if o.on("--first") { if k.columns.role(&k.column(&to)?) != Some("todo") { bail!(l!("--first goes with the column of what is to do", "--first работает с колонкой того, что нужно сделать")) } t = tasks::first(&mut k, &repo, n)?; }
            told(&t, &o);
        }
        "done" => {
            let (repo, n) = task(&s)?;
            let t = tasks::done(&mut tasks::known(&s)?, &repo, n, &Note { text: o.long("--note")?.as_deref(), public: o.on("--public") }, o.on("--dropped"))?;
            told(&t, &o);
            if t.total > t.done && !o.on("--json") { let left = t.total - t.done; say(l!("Still open under it: {left}", "Внутри ещё открыто: {left}")); }
        }
        "comment" => { let (repo, n) = task(&s)?; let text = match rest.get(1).map(String::as_str) { None | Some("-") => { let mut t = String::new(); std::io::stdin().read_to_string(&mut t)?; t } Some(_) => rest[1..].join(" ") }; told(&tasks::comment(&mut tasks::known(&s)?, &repo, n, &Note { text: Some(text.trim()), public: o.on("--public") })?, &o); }
        "off" => { let (repo, n) = task(&s)?; let t = tasks::off(&mut tasks::known(&s)?, &repo, n)?; let u = &t.url; say(l!("Off the board, the issue stays: {u}", "Снята с доски, сам Issue остался: {u}")) }
        "transfer" => {
            let (repo, n) = task(&s)?;
            told(&tasks::transfer(&mut tasks::known(&s)?, &s, &repo, n, rest.get(1).with_context(|| l!("To which project?", "В какой проект?"))?, o.on("--public"))?, &o);
        }
        "text" => { let (repo, n) = task(&s)?; let mut k = tasks::known(&s)?; let (t, public) = tasks::fresh(&mut k, &repo, n)?; if !o.on("--stranger") { start::known(&t)?; } say(start::text(&t, public)) }
        "start" => {
            let (repo, n) = task(&s)?;
            let mut k = tasks::known(&s)?;
            let (t, thread) = ask::begin(&mut k, &repo, n, &start::Ask { instructions: None, agent: o.get("--agent"), model: o.get("--model"), effort: o.get("--effort"), worktree: o.on("--worktree"), again: o.on("--again"), stranger: o.on("--stranger") })?;
            let title = &t.title;
            say(match thread { Some(id) => l!("The agent does “{title}”, thread {id}", "Агент делает «{title}», тред {id}"), None => l!("The agent does “{title}”", "Агент делает «{title}»") });
        }
        "check" => {
            let mut bad = tasks::check(&Snapshot::fetch(&s)?, &s);
            if let Ok(common) = rules::common(&s) { for p in s.projects.iter().filter(|p| rules::state(p, &common) == rules::State::Other) { let n = &p.name; bad.push(l!("the common rules differ in {n}: task-kit rules put {n}", "общие правила в {n} другие: task-kit rules put {n}")); } }
            for b in &bad { say(b); }
            if bad.is_empty() { say(l!("The board and the tasks agree", "Доска и задачи сходятся")); } else { return Ok(ExitCode::from(1)) }
        }
        "project" | "projects" => project(&s, &o, rest)?,
        "use" => { let at = system::short(&settings::take(need(l!("a file for the board and the projects", "файл для доски и проектов"))?)?); say(l!("The board and the projects are in {at}", "Доска и проекты записаны в {at}")) }
        "rules" => shared(&s, rest)?,
        "where" => say(settings::file()?.display().to_string()),
        "open" => {
            let url = match first() { Some(_) => { let (r, n) = task(&s)?; Some(tasks::url(&r, n)) } None => None };
            let at = web::address(url.as_deref())?;
            if o.on("--print") || !system::open(&at) { say(at) } else { say(l!("The tasks are open in the browser", "Задачи открыты в браузере")) }
        }
        "serve" => web::serve(o.get("--port").map(str::parse).transpose().context("--port")?)?,
        "stop" => { web::stop(); }
        "herdr" => tab(first())?,
        "skill" => skill(first())?,
        "lang" => {
            let mut l = Local::read()?;
            l.lang = match need(l!("en, ru or auto", "en, ru или auto"))? { "auto" => None, w @ ("en" | "ru") => Some(w.into()), w => bail!("en | ru | auto, {w}") };
            l.save()?;
            // The tab learns the language with its files, the page with a new start.
            web::stop();
            if herdr::state()? != herdr::State::None { std::process::Command::new(std::env::current_exe()?).arg("refresh").status()?; }
        }
        "setup" => life::setup()?,
        "refresh" => life::refresh()?,
        "upgrade" => life::upgrade()?,
        "uninstall" => { life::uninstall()?; say(l!("task-kit is removed. The tasks and the board stay on GitHub", "task-kit удалена. Задачи и доска остались на GitHub")) }
        w => bail!(l!("There is no command “{w}”. See task-kit help", "Команды «{w}» нет. Смотри task-kit help")),
    }
    Ok(ExitCode::SUCCESS)
}

fn told(t: &Task, o: &Line) {
    if o.on("--json") { return say_json(&json!(t)) }
    let at = match (&t.column, t.open) { (Some(c), _) => c.clone(), (None, true) => l!("not on the board", "не на доске"), (None, false) => l!("closed", "закрыта") };
    say(format!("{at}: {}\n{}", t.title, t.url));
}
/// `shop#7`: short, and every command takes it back.
fn name(s: &Settings, t: &Task) -> String { format!("{}#{}", s.of_repo(&t.repo).map_or(t.repo.as_str(), |p| p.name.as_str()), t.number) }
fn row(s: &Settings, t: &Task) -> String {
    // Where it stands is said by its column already.
    let words = s.labels(&t.repo);
    let kinds: Vec<&str> = t.labels.iter().filter(|l| words.said(std::slice::from_ref(l)).is_empty()).map(|l| l.0.as_str()).collect();
    let mut out = format!("  {}  {}", name(s, t), t.title);
    if t.total > 0 { out += &format!("  {}/{}", t.done, t.total); }
    if !kinds.is_empty() { out += &format!("  [{}]", kinds.join(", ")); }
    if t.stranger { let who = &t.author; out += &l!("  by {who}, a stranger", "  от {who}, посторонний"); }
    out
}
fn unanswered(k: &Snapshot) { for (r, why) in &k.failed { eprintln!("{}", l!("{r} did not answer: {why}", "{r} не отвечает: {why}")); } }

fn board(s: &Settings, o: &Line, words: &[String]) -> Result<()> {
    match words.first().map(String::as_str) {
        None => {
            if s.board.is_none() { say(l!("No board is chosen yet.\n  task-kit board new         a new private one on your GitHub\n  task-kit board <address>   one you have already\n  task-kit help              everything else", "Доска ещё не выбрана.\n  task-kit board new       новая закрытая доска на твоём GitHub\n  task-kit board <адрес>   та, что уже есть\n  task-kit help            все команды")); return Ok(()) }
            let k = Snapshot::fetch(s)?;
            let s = &Settings::read()?;
            let loose: Vec<&Task> = k.tasks.iter().filter(|t| t.open && t.card.is_some() && t.column.is_none()).collect();
            if o.on("--json") { say_json(&json!({ "board": k.board.url, "columns": k.board.options.iter().map(|c| json!({ "name": c.name, "means": k.columns.role(&c.name), "tasks": k.tasks.iter().filter(|t| t.card.is_some() && t.column.as_ref() == Some(&c.name) && t.open).collect::<Vec<_>>() })).collect::<Vec<_>>(), "without_column": loose })); return Ok(()) }
            let bright = std::io::stdout().is_terminal();
            say(format!("{}  {}", k.board.title, k.board.url));
            // What waits for the person comes first.
            let mut columns: Vec<&str> = k.board.options.iter().map(|c| c.name.as_str()).filter(|c| !matches!(k.columns.role(c), Some("done" | "idea"))).collect();
            columns.sort_by_key(|c| ["waiting", "doing", "todo"].iter().position(|r| k.columns.role(c) == Some(*r)).unwrap_or(9));
            let head = l!("Without a column", "Без колонки");
            let inside = |c: &str| k.tasks.iter().filter(|t| t.open && t.card.is_some() && t.column.as_deref() == Some(c)).collect::<Vec<_>>();
            let mut parts: Vec<(&str, Vec<&Task>)> = columns.into_iter().map(|c| (c, inside(c))).collect();
            let always = parts.len();
            // An open task nobody would look for: in “done”, or in no column at all.
            if let Some(c) = k.columns.get("done") { parts.push((c, inside(c))); }
            parts.push((&head, loose));
            for (_, (c, here)) in parts.into_iter().enumerate().filter(|(i, p)| *i < always || !p.1.is_empty()) {
                let n = here.len();
                say(if bright { format!("\n\x1b[1m{c}\x1b[0m  {n}") } else { format!("\n{c}  {n}") });
                for t in here { say(row(s, t)); }
            }
            // Ideas are many and nobody has decided on them: their number is enough here.
            if let Some(c) = k.columns.get("idea") { let n = inside(c).len(); if n > 0 { say(l!("\n{c}  {n}: task-kit list --idea", "\n{c}  {n}: task-kit list --idea")); } }
            let n = tasks::unsaid(&k, s).filter(|u| u.1 == 0).count();
            if n > 0 { say(l!("\nWithout a label  {n}: task-kit check", "\nБез метки  {n}: task-kit check")); }
            unanswered(&k);
        }
        Some("new") => {
            if let Some(b) = &s.board { let u = &b.url; bail!(l!("There is a board already: {u}. To take another, name its address: task-kit board <address>", "Доска уже есть: {u}. Чтобы взять другую, назови её адрес: task-kit board <адрес>")) }
            let title = words[1..].join(" ");
            let url = ask::new_board(Some(title.as_str()).filter(|t| !t.is_empty()))?;
            ask::choose(&url)?;
            say(l!("The board is made: {url}", "Доска создана: {url}"));
        }
        Some(url) => {
            let k = { github::board(url)?; ask::choose(url)?; Snapshot::fetch(&Settings::read()?)? };
            let (title, n) = (&k.board.title, k.tasks.iter().filter(|t| t.open && t.card.is_some()).count());
            say(l!("The board is “{title}”, {n} open tasks", "Доска – «{title}», открытых задач: {n}"));
            for c in &k.board.options { say(format!("  {:8} {}", k.columns.role(&c.name).unwrap_or("–"), c.name)); }
            for b in tasks::check(&k, s).iter().filter(|b| b.contains("task-kit column")) { say(b); }
        }
    }
    Ok(())
}

fn list(s: &Settings, o: &Line, words: &[String]) -> Result<()> {
    let only = o.get("--project").map(|p| s.project(p).map(|p| p.repo.clone())).transpose()?;
    // One project is asked alone: that is faster.
    let mut asked = s.clone();
    if let Some(r) = &only { asked.projects.retain(|p| &p.repo == r); }
    let whole = only.is_none() && !o.on("--closed");
    let k = if whole { Snapshot::fetch(s)? } else { Snapshot::fetch_only(&asked, o.on("--closed"))? };
    // A repository may have got another name on GitHub: the answer has corrected the list.
    let s = &Settings::read()?;
    let only = o.get("--project").map(|p| s.project(p).map(|p| p.repo.clone())).transpose()?.or(only);
    let words: Vec<String> = words.iter().flat_map(|w| w.split_whitespace()).map(str::to_lowercase).collect();
    let column = match (o.get("--column"), o.on("--idea")) { (Some(c), _) => Some(k.column(c)?), (_, true) => Some(k.column("idea")?), _ => None };
    let hit = |t: &&Task| column.as_ref().is_none_or(|c| t.card.is_some() && t.column.as_ref() == Some(c)) && only.as_ref().is_none_or(|r| r.eq_ignore_ascii_case(&t.repo)) && (t.open || o.on("--closed")) && { let all = format!("{} {} {}", t.title, name(s, t), t.labels.iter().map(|l| l.0.as_str()).collect::<Vec<_>>().join(" ")).to_lowercase(); words.iter().all(|w| all.contains(w)) };
    let found: Vec<&Task> = k.tasks.iter().filter(hit).collect();
    if o.on("--json") { say_json(&json!(found)); return Ok(()) }
    for t in &found { let at = match (&t.column, t.open) { (_, false) => l!("  · closed", "  · закрыта"), (Some(c), _) => format!("  · {c}"), _ => String::new() }; say(format!("{}{at}", row(s, t).trim_start())); }
    if found.is_empty() { say(l!("Nothing found", "Ничего не нашлось")); }
    unanswered(&k);
    Ok(())
}

fn show(s: &Settings, repo: &str, n: u64, as_json: bool) -> Result<()> {
    let v = ask::answer(&json!({ "ask": "task", "url": tasks::url(repo, n) }))?;
    if as_json { say_json(&v); return Ok(()) }
    let word = |v: &Value| v.as_str().unwrap_or("").to_owned();
    let t: Task = serde_json::from_value(v["task"].clone())?;
    say(format!("{}  {}\n{}", name(s, &t), t.title, t.url));
    let mut facts = vec![if t.open { t.column.clone().unwrap_or_else(|| l!("not on the board", "не на доске")) } else { l!("closed", "закрыта") }];
    if let Some(p) = &t.status { facts.push(l!("status in the project: {p}", "статус в проекте: {p}")); }
    facts.extend(t.labels.iter().map(|l| l.0.clone()));
    if t.stranger { let who = &t.author; facts.push(l!("by {who}, a stranger", "от {who}, посторонний")); }
    say(facts.join(" · "));
    if !word(&v["body"]).trim().is_empty() { say(format!("\n{}", word(&v["body"]))); }
    let under: Vec<Task> = serde_json::from_value(v["under"].clone())?;
    if !under.is_empty() { say(l!("\nUnder it:", "\nВнутри:")); for u in &under { say(format!("  {} {}  {}", if u.open { "–" } else { "✓" }, name(s, u), u.title)); } }
    for c in v["comments"].as_array().into_iter().flatten() { let mark = if c["stranger"] == true { l!(", a stranger", ", посторонний") } else { String::new() }; say(format!("\n--- {}{mark}, {}\n{}", word(&c["author"]), word(&c["at"]).get(..10).unwrap_or(""), word(&c["text"]))); }
    Ok(())
}

fn project(s: &Settings, o: &Line, words: &[String]) -> Result<()> {
    match words.first().map(String::as_str) {
        None => {
            if o.on("--json") { say_json(&json!(s.projects)); return Ok(()) }
            if s.projects.is_empty() { say(l!("No project yet: task-kit project <folder>", "Проектов пока нет: task-kit project <папка>")); }
            for p in &s.projects { say(format!("{}  {}  {}{}", p.name, p.repo, p.path.as_deref().unwrap_or("–"), p.what.as_ref().map(|w| format!("\n    {w}")).unwrap_or_default())); }
        }
        Some("drop") => { let w = words.get(1).with_context(|| l!("Name a project", "Назови проект"))?; let p = Settings::change(|s| s.drop(w))?; let n = &p.name; say(l!("“{n}” is off the list, the repository stays", "«{n}» убран из списка, репозиторий остался")) }
        Some(w) => {
            // The name of a known project is enough to say more of it.
            let known = s.project(w).ok().map(|p| p.repo.clone()).filter(|_| !Path::new(w).is_dir());
            let put = |s: &mut Settings| s.add(known.as_deref().unwrap_or(w), o.get("--name"), o.get("--what"));
            if known.is_none() { github::repo(&put(&mut s.clone())?.repo, None)?; }
            let p = Settings::change(put)?;
            Keys::of(&p.repo, &Settings::read()?.labels(&p.repo))?;
            say(format!("{}  {}  {}", p.name, p.repo, p.path.as_deref().unwrap_or("–")));
        }
    }
    Ok(())
}

/// The labels that say where a task stands: what they are called, and that every project has them.
fn label(s: &Settings, o: &Line, words: &[String]) -> Result<()> {
    let show = |s: &Settings| {
        for (r, ..) in LABELS { say(format!("{r:8} {}", s.labels.get(r).unwrap_or("–"))); }
        for p in s.projects.iter().filter(|p| !p.labels.is_empty()) { say(format!("{}: {}", p.name, LABELS.iter().filter_map(|l| Some(format!("{} = {}", l.0, p.labels.get(l.0)?))).collect::<Vec<_>>().join(", "))); }
    };
    match (words.first().map(String::as_str), words.get(1)) {
        (None, _) => {
            if s.projects.iter().all(|p| s.labels(&p.repo).is_empty()) { say(l!("Only the board knows where a task stands. To say it with labels in every project: task-kit label on", "Состояние задачи знает только доска. Чтобы его показывали метки в каждом проекте: task-kit label on")); return Ok(()) }
            show(s);
        }
        (Some("off"), _) => { Settings::change(|s| { s.labels = Default::default(); for p in &mut s.projects { p.labels = Default::default(); } Ok(()) })?; say(l!("The board alone knows the states again. The labels stay on GitHub", "Состояния снова знает только доска. Сами метки на GitHub остались")) }
        (Some("on"), _) => {
            let s = Settings::change(|s| { for (r, n, ..) in LABELS { if s.labels.get(r).is_none() { s.labels.set(r, n)?; } } Ok(s.clone()) })?;
            show(&s);
            // Four at once: each project is a question and up to four new labels.
            let made: Vec<Result<Vec<String>>> = std::thread::scope(|t| s.projects.chunks(s.projects.len().div_ceil(4).max(1)).map(|part| t.spawn(|| part.iter().map(|p| Ok(Keys::of(&p.repo, &s.labels(&p.repo)).with_context(|| p.name.clone())?.made)).collect::<Vec<_>>())).collect::<Vec<_>>().into_iter().flat_map(|h| h.join().expect("labels")).collect());
            for (p, made) in s.projects.iter().zip(made) { let made = made?; if !made.is_empty() { let (n, made) = (&p.name, made.join(", ")); say(l!("{n}: made {made}", "{n}: созданы {made}")); } }
            if s.board.is_none() { return Ok(()) }
            // The cards on the board get the label of their column with this reading.
            let k = Snapshot::fetch(&s)?;
            let (all, without) = (k.tasks.iter().filter(|t| t.open && t.parent.is_none()).count(), tasks::unsaid(&k, &s).count());
            let with = all - without;
            say(l!("{with} tasks have a label, {without} need one: task-kit check", "С меткой задач: {with}, без неё: {without}. Их покажет task-kit check"));
            unanswered(&k);
        }
        (Some(role), name) => {
            let name = name.with_context(|| l!("Name the label", "Назови метку"))?;
            if !LABELS.iter().any(|l| l.0 == role) { let all = ROLES[..4].join(", "); bail!(l!("A label means one of: {all}", "Метка означает одно из: {all}")) }
            let only = o.get("--project").map(|p| s.project(p).map(|p| p.repo.clone())).transpose()?;
            Settings::change(|s| match &only { Some(r) => s.projects.iter_mut().find(|p| &p.repo == r).context("project")?.labels.set(role, name), None => s.labels.set(role, name) })?;
            say(format!("{role} = {name}"));
        }
    }
    Ok(())
}
/// The common rules: where they lie, which projects have them, and a copy into those named, or into all that have an older one.
fn shared(s: &Settings, words: &[String]) -> Result<()> {
    use rules::State;
    match words.first().map(String::as_str) {
        None => {
            let Some(at) = s.rules()? else { return Ok(()) };
            say(at.display().to_string());
            let common = rules::common(s)?;
            for p in &s.projects { say(format!("  {}  {}", p.name, match rules::state(p, &common) { State::Same => l!("has them", "есть"), State::Other => l!("differs", "отличается"), State::Own => l!("rules of its own", "свои правила"), State::None => l!("no rules", "правил нет"), State::Away => l!("not on this computer", "нет на этом компьютере") })); }
        }
        Some("put") => {
            let common = rules::common(s)?;
            let to: Vec<_> = if words.len() > 1 { words[1..].iter().map(|w| s.project(w)).collect::<Result<_>>()? } else { s.projects.iter().filter(|p| rules::state(p, &common) == State::Other).collect() };
            for p in &to { say(rules::put(p, &common)?.display().to_string()); }
            if to.is_empty() { say(l!("Every copy is up to date. Into a project without one: task-kit rules put <project>", "Все копии свежие. В проект, где её нет: task-kit rules put <проект>")); }
        }
        Some(w) => bail!("task-kit rules [put <project>...], {w}"),
    }
    Ok(())
}

fn tab(word: Option<&str>) -> Result<()> {
    use herdr::State;
    let was = herdr::state()?;
    match word {
        Some("off") => { herdr::take()?; say(l!("The Tasks tab is gone from Herdr, the tasks stay", "Вкладки «Задачи» в Herdr больше нет, сами задачи остались")) }
        Some(w) => bail!("task-kit herdr [off], {w}"),
        None if was == State::None => bail!(l!("The tab stands in the window of herdr-kit, and it is not on this computer: https://github.com/KirillSachkov/herdr-kit", "Вкладка живёт в окне herdr-kit, а его на этом компьютере нет: https://github.com/KirillSachkov/herdr-kit")),
        None => { herdr::put()?; let key = if cfg!(target_os = "macos") { "⌘⇧J" } else { "Alt+Shift+J" }; say(l!("The Tasks tab stands in Herdr, at the top right, {key}", "Вкладка «Задачи» стоит в Herdr, справа вверху, {key}")) }
    }
    Ok(())
}

fn skill(word: Option<&str>) -> Result<()> {
    use life::Skill;
    let was = life::skill_state()?;
    let name = life::NAME;
    match (word, was) {
        (Some("off"), Skill::Theirs | Skill::Same) => bail!(l!("The skill {name} here is not the one this program has put, so it stays", "Скилл {name} здесь поставила не эта программа, поэтому он остаётся")),
        (Some("off"), _) => { life::skill_take()?; say(l!("The skill {name} is gone", "Скилла {name} больше нет")) }
        (Some(w), _) => bail!("task-kit skill [off], {w}"),
        (None, Skill::Theirs) => bail!(l!("Your agents already have another skill {name}, it is not replaced. The text of this one: https://github.com/KirillSachkov/task-kit/tree/main/skill/work-tasks", "У агентов уже есть другой скилл {name}, он не заменён. Текст этого: https://github.com/KirillSachkov/task-kit/tree/main/skill/work-tasks")),
        (None, Skill::Same) => say(l!("The agents already have this skill {name}, put by another program", "Этот скилл {name} у агентов уже есть, его поставила другая программа")),
        (None, _) => { life::skill_put()?; say(l!("Done: the agents have the skill {name}. It appears in a new chat", "Готово: скилл {name} у агентов есть. Он появится в новом чате")) }
    }
    Ok(())
}

fn help() -> String {
    l!("task-kit: your tasks from all projects on one board of GitHub

  task-kit                           the board, what waits for you first
  task-kit list [words]              every open issue: --project P, --column C, --idea, --closed
  task-kit show <task>               its text, subtasks, comments
  task-kit add \"title\"               --project P, --body T, --column C; --idea: only an idea
  task-kit move <task> <column>      --note \"what is needed\"; todo --first: it is the next
  task-kit done <task>               close: --note \"the result\", --dropped when it is not needed
  task-kit start <task>              an agent takes it: --agent A, --model M, --effort E, --worktree
  task-kit text <task>               the words for an agent, to copy
  task-kit comment <task> \"words\"    --public, when everybody can read the project
  task-kit off <task>                off the board, the issue stays
  task-kit transfer <task> <project>

  task-kit board new | <address>     a new board, or one you have
  task-kit column <meaning> <name>   idea, todo, doing, waiting, done
  task-kit label on | off            the state of a task as a label in its project
  task-kit label <meaning> <name>    another word for one: --project P
  task-kit project <folder>          add a project: --name N, --what \"which tasks\"
  task-kit projects, project drop P
  task-kit use <file>                keep the board and the projects in a file of yours
  task-kit rules [put P...]          the common rules, and their copy in the projects
  task-kit check, where

  task-kit open [task]               in the browser
  task-kit herdr [off]               the Tasks tab in Herdr
  task-kit skill [off]               the skill work-tasks for the agents
  task-kit lang en|ru|auto, upgrade, uninstall

  <task>: its address, project#7, or #7 in the folder of the project
  - in place of a text reads it from the input, --json is for programs", "task-kit: твои задачи из всех проектов на одной доске GitHub

  task-kit                           доска, сверху то, что ждёт тебя
  task-kit list [слова]              все открытые Issues: --project P, --column C, --idea, --closed
  task-kit show <задача>             текст, подзадачи, комментарии
  task-kit add \"название\"            --project P, --body T, --column C; --idea: пока только идея
  task-kit move <задача> <колонка>   --note \"что нужно\"; todo --first: станет следующей
  task-kit done <задача>             закрыть: --note \"результат\", --dropped, если не нужна
  task-kit start <задача>            отдать агенту: --agent A, --model M, --effort E, --worktree
  task-kit text <задача>             текст для агента, чтобы скопировать
  task-kit comment <задача> \"слова\"  --public, если проект открыт для всех
  task-kit off <задача>              снять с доски, Issue останется
  task-kit transfer <задача> <проект>

  task-kit board new | <адрес>       новая доска или та, что есть
  task-kit column <смысл> <название> idea, todo, doing, waiting, done
  task-kit label on | off            состояние задачи меткой в её проекте
  task-kit label <смысл> <название>  другое слово для метки: --project P
  task-kit project <папка>           добавить проект: --name N, --what \"какие задачи\"
  task-kit projects, project drop P
  task-kit use <файл>                хранить доску и проекты в своём файле
  task-kit rules [put P...]          общие правила и их копия в проектах
  task-kit check, where

  task-kit open [задача]             в браузере
  task-kit herdr [off]               вкладка «Задачи» в Herdr
  task-kit skill [off]               скилл work-tasks для агентов
  task-kit lang en|ru|auto, upgrade, uninstall

  <задача>: адрес, project#7 или #7 в папке проекта
  - вместо текста читает его со входа, --json для программ")
}
