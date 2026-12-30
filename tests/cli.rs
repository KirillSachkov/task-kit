//! The program as people and windows meet it, against a made-up GitHub (examples/fake-gh.rs) in folders of its own.
use serde_json::{Value, json};
use std::{fs, path::{Path, PathBuf}, process::{Command, Output}, sync::Once};

struct Place { dir: tempfile::TempDir }
fn fake() -> PathBuf {
    static ONCE: Once = Once::new();
    let at = Path::new(env!("CARGO_BIN_EXE_task-kit")).parent().unwrap().join("examples").join(if cfg!(windows) { "fake-gh.exe" } else { "fake-gh" });
    ONCE.call_once(|| assert!(at.is_file(), "{} – cargo test builds it", at.display()));
    at
}
impl Place {
    fn new() -> Place {
        let p = Place { dir: tempfile::tempdir().unwrap() };
        let seed = Command::new("node").arg(Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/seed.mjs")).arg(p.at("github.json")).status().unwrap();
        assert!(seed.success());
        for name in ["home", "shop", "site"] {
            let d = p.at(name);
            fs::create_dir(&d).unwrap();
            for a in [vec!["init", "-q"], vec!["remote", "add", "origin", &format!("git@github.com:ann/{name}.git")]] { assert!(Command::new("git").arg("-C").arg(&d).args(a).status().unwrap().success()); }
        }
        p
    }
    /// With the board and the three projects known.
    fn ready() -> Place {
        let p = Place::new();
        p.ok(&["board", "https://github.com/users/ann/projects/1"]);
        for n in ["home", "shop", "site"] { p.ok(&["project", &p.at(n).display().to_string()]); }
        p
    }
    fn at(&self, name: &str) -> PathBuf { self.dir.path().join(name) }
    fn command(&self, args: &[&str]) -> Command {
        let mut c = Command::new(env!("CARGO_BIN_EXE_task-kit"));
        c.args(args).current_dir(self.dir.path()).env("HOME", self.dir.path()).env("USERPROFILE", self.dir.path()).env("LANG", "en_US.UTF-8").env("LC_ALL", "en_US.UTF-8")
            .env("TASK_KIT_CONFIG_DIR", self.at("config")).env("TASK_KIT_CACHE_DIR", self.at("cache")).env("TASK_KIT_BIN", self.at("bin")).env("HERDR_KIT_STATE", self.at("kit")).env("HERDR_APP_HOME", self.at("app")).env("TASK_KIT_GH", fake()).env("FAKE_GH", self.at("github.json"));
        c
    }
    fn run(&self, args: &[&str]) -> Output { self.command(args).output().unwrap() }
    fn ok(&self, args: &[&str]) -> String { let o = self.run(args); assert!(o.status.success(), "{args:?}\n{}{}", text(&o.stdout), text(&o.stderr)); text(&o.stdout) }
    fn no(&self, args: &[&str]) -> String { let o = self.run(args); assert!(!o.status.success(), "{args:?} went through: {}", text(&o.stdout)); text(&o.stderr) }
    fn ask(&self, q: Value) -> Value { serde_json::from_str(&self.ok(&["ask", &q.to_string()])).unwrap() }
    fn github(&self, change: impl FnOnce(&mut Value)) { let at = self.at("github.json"); let mut g: Value = serde_json::from_slice(&fs::read(&at).unwrap()).unwrap(); change(&mut g); fs::write(at, g.to_string()).unwrap(); }
    /// The issue as GitHub has it.
    fn there(&self, repo: &str, n: u64) -> Value { let g: Value = serde_json::from_slice(&fs::read(self.at("github.json")).unwrap()).unwrap(); g["issues"].as_array().unwrap().iter().find(|i| i["repo"] == format!("ann/{repo}") && i["number"] == n).cloned().unwrap() }
    fn seen(&self, url: &str) -> Value { self.ask(json!({ "ask": "look" }))["tasks"].as_array().unwrap().iter().find(|t| t["url"] == url).cloned().unwrap_or_default() }
}
fn text(b: &[u8]) -> String { String::from_utf8_lossy(b).into_owned() }
fn url(repo: &str, n: u64) -> String { format!("https://github.com/ann/{repo}/issues/{n}") }

#[test]
fn the_first_steps_lead_to_a_board() {
    let p = Place::new();
    assert!(p.ok(&[]).contains("task-kit board new"));
    assert!(p.no(&["list"]).contains("task-kit board"));
    assert_eq!(p.ask(json!({ "ask": "look" }))["none"], "board");
    let out = p.ok(&["board", "https://github.com/users/ann/projects/1"]);
    assert!(out.contains("waiting  Waiting for me") && out.contains("doing    In progress"), "{out}");
    p.ok(&["project", &p.at("shop").display().to_string(), "--what", "the shop itself"]);
    assert!(p.ok(&["projects"]).contains("ann/shop") && p.ok(&["projects"]).contains("the shop itself"));
    assert!(p.no(&["project", "ann/nothing"]).contains("Could not resolve"));
    assert!(!p.ok(&["projects"]).contains("nothing"));
}
#[test]
fn a_new_board_has_columns_that_mean_something() {
    let p = Place::new();
    let mut g: Value = serde_json::from_slice(&fs::read(p.at("github.json")).unwrap()).unwrap();
    g["board"] = Value::Null;
    fs::write(p.at("github.json"), g.to_string()).unwrap();
    assert!(p.ok(&["board", "new", "Mine"]).contains("projects/2"));
    let roles = p.ok(&["column"]);
    for r in ["idea", "todo", "doing", "waiting", "done"] { assert!(roles.contains(r), "{roles}"); }
    // What GitHub does with a closed task holds on to the key of its own column.
    let g: Value = serde_json::from_slice(&fs::read(p.at("github.json")).unwrap()).unwrap();
    assert_eq!(g["board"]["options"][4]["id"], "o3");
    assert!(p.no(&["board", "new"]).contains("already"));
}
#[test]
fn the_board_begins_with_what_waits() {
    let p = Place::ready();
    let out = p.ok(&["board"]);
    let (w, d) = (out.find("Waiting for me  2").unwrap(), out.find("In progress  1").unwrap());
    assert!(w < d && out.contains("shop#12  Accept payments by card  1/3") && !out.contains("Move the site"), "{out}");
    assert!(!out.contains("The form of payment"), "a subtask is the project's own: {out}");
}
#[test]
fn a_list_finds_and_narrows() {
    let p = Place::ready();
    let shop = p.ok(&["list", "--project", "shop"]);
    assert!(shop.contains("shop#16") && shop.contains("shop#14") && !shop.contains("home#"), "{shop}");
    assert!(!p.ok(&["list", "refund"]).contains("shop#12") && p.ok(&["list", "refund"]).contains("shop#15"));
    assert!(p.ok(&["list", "--project", "shop", "--closed", "provider"]).contains("shop#13") && p.ok(&["list", "provider"]).contains("Nothing"));
    assert!(p.ok(&["list"]).contains("by guest42, a stranger"));
    // A narrowed list does not become what the windows see.
    assert!(p.seen(&url("home", 4))["title"].is_string());
}
#[test]
fn a_task_goes_through_its_life() {
    let p = Place::ready();
    let made = p.ok(&["add", "Count the goods", "--project", "shop", "--body", "All of them", "--column", "todo"]);
    assert!(made.contains("To do: Count the goods") && made.contains("/shop/issues/21"), "{made}");
    assert_eq!((p.there("shop", 21)["column"].clone(), p.there("shop", 21)["body"].clone()), (json!("To do"), json!("All of them")));
    p.ok(&["move", "shop#21", "waiting", "--note", "Look at the table"]);
    assert_eq!((p.there("shop", 21)["column"].clone(), p.there("shop", 21)["comments"][0][2].clone()), (json!("Waiting for me"), json!("Look at the table")));
    assert_eq!(p.seen(&url("shop", 21))["column"], "Waiting for me", "the windows know it without asking GitHub");
    p.ok(&["comment", "shop#21", "More", "words"]);
    assert_eq!(p.there("shop", 21)["comments"][1][2], "More words");
    p.ok(&["done", "shop#21", "--note", "Counted"]);
    assert_eq!((p.there("shop", 21)["state"].clone(), p.there("shop", 21)["column"].clone(), p.there("shop", 21)["why"].clone()), (json!("CLOSED"), json!("Done"), json!("COMPLETED")));
    p.ok(&["move", "shop#21", "doing"]);
    assert_eq!(p.there("shop", 21)["state"], "OPEN");
    p.ok(&["done", "shop#21", "--dropped"]);
    assert_eq!(p.there("shop", 21)["why"], "NOT_PLANNED");
    p.ok(&["off", "shop#20"]);
    assert_eq!((p.there("shop", 20)["card"].clone(), p.there("shop", 20)["state"].clone()), (json!(false), json!("OPEN")));
}
#[test]
fn an_idea_waits_apart_and_becomes_a_task() {
    let p = Place::ready();
    let out = p.ok(&["board"]);
    assert!(out.contains("Ideas  2: task-kit list --idea") && !out.contains("Plan the trip"), "{out}");
    p.ok(&["add", "A game about tea", "--project", "site", "--idea", "--public"]);
    assert_eq!(p.there("site", 7)["column"], "Ideas");
    let ideas = p.ok(&["list", "--idea"]);
    assert!(ideas.contains("site#7") && ideas.contains("home#9") && !ideas.contains("home#7"), "{ideas}");
    assert_eq!(p.ok(&["list", "--idea", "tea"]).lines().count(), 1);
    // Decided: the same card, now the next to be done.
    p.ok(&["move", "site#7", "todo", "--first"]);
    let todo = || { let v = p.ask(json!({ "ask": "look" })); v["tasks"].as_array().unwrap().iter().filter(|t| t["column"] == "To do").map(|t| t["number"].as_u64().unwrap()).collect::<Vec<_>>() };
    assert_eq!(todo(), [7, 7, 3], "site#7, home#7, site#3");
    p.ask(json!({ "ask": "first", "url": url("site", 3) }));
    let seen = todo();
    p.ask(json!({ "ask": "sync" }));
    assert_eq!((seen[0], todo()), (3, seen.clone()), "GitHub keeps the same order");
    assert!(p.no(&["move", "site#3", "doing", "--first"]).contains("--first"));
    // A plain task is decided on.
    p.ok(&["add", "Wash the cups", "--project", "home"]);
    assert_eq!(p.there("home", 10)["column"], "To do");
}
#[test]
fn a_column_renamed_on_github_is_known_before_a_change() {
    let p = Place::ready();
    p.ask(json!({ "ask": "sync" }));
    // Two columns change places: what was “To do” is now called “Ideas”.
    p.github(|g| { let o = g["board"]["options"].as_array_mut().unwrap(); o[0]["name"] = "To do".into(); o[1]["name"] = "Ideas".into(); for i in g["issues"].as_array_mut().unwrap() { if i["column"] == "To do" { i["column"] = "Ideas".into() } else if i["column"] == "Ideas" { i["column"] = "To do".into() } } });
    p.ok(&["move", "shop#20", "todo"]);
    assert_eq!((p.there("shop", 20)["column"].clone(), p.seen(&url("shop", 20))["column"].clone()), (json!("To do"), json!("To do")));
    assert_eq!(p.seen(&url("home", 7))["column"], "Ideas", "the cards that did not move are named anew too");
    p.ok(&["add", "New", "--project", "home", "--idea"]);
    assert_eq!(p.there("home", 10)["column"], "Ideas");
}
#[test]
fn what_is_done_with_the_status_of_a_project_is_its_own_business() {
    let p = Place::ready();
    p.ok(&["move", "shop#12", "waiting"]);
    p.ok(&["done", "shop#12"]);
    assert_eq!(p.there("shop", 12)["status"], "In progress");
    assert_eq!(p.there("shop", 14)["state"], "OPEN");
    assert!(p.no(&["move", "shop#20", "done"]).contains("task-kit done"));
}
#[test]
fn a_task_is_named_in_several_ways() {
    let p = Place::ready();
    for w in ["https://github.com/ann/shop/issues/12", "shop#12", "ann/shop#12"] { assert!(p.ok(&["show", w]).contains("Accept payments"), "{w}"); }
    let here = p.command(&["show", "#12"]).current_dir(p.at("shop")).output().unwrap();
    assert!(text(&here.stdout).contains("Accept payments"), "{}", text(&here.stderr));
    assert!(p.no(&["show", "nothing#1"]).contains("home, shop, site"));
    let out = p.ok(&["show", "shop#12"]);
    assert!(out.contains("status in the project: In progress") && out.contains("✓ shop#13") && out.contains("– shop#14"), "{out}");
}
#[test]
fn a_repository_everybody_sees_needs_a_yes() {
    let p = Place::ready();
    assert!(p.no(&["add", "Secret", "--project", "site"]).contains("--public"));
    assert!(p.no(&["transfer", "home#9", "site"]).contains("--public"));
    p.ok(&["add", "Plain", "--project", "site", "--public"]);
    let moved = p.ok(&["transfer", "home#9", "shop"]);
    assert!(moved.contains("/shop/issues/21") && p.there("shop", 21)["column"] == "Ideas", "{moved}");
    assert!(p.seen(&url("home", 9)).is_null());
}
#[test]
fn a_task_made_but_not_put_is_named() {
    let p = Place::ready();
    let o = p.command(&["add", "Half", "--project", "shop"]).env("FAKE_GH_FAIL", "Card").output().unwrap();
    assert!(!o.status.success() && text(&o.stderr).contains("/shop/issues/21"), "{}", text(&o.stderr));
}
#[test]
fn a_repository_that_does_not_answer_spoils_nothing() {
    let p = Place::ready();
    let mut g: Value = serde_json::from_slice(&fs::read(p.at("github.json")).unwrap()).unwrap();
    g["repos"].as_array_mut().unwrap().retain(|r| r["name"] != "ann/site");
    fs::write(p.at("github.json"), g.to_string()).unwrap();
    let o = p.run(&["board"]);
    assert!(o.status.success() && text(&o.stderr).contains("ann/site") && text(&o.stdout).contains("shop#12"));
}
#[test]
fn a_change_outlives_an_answer_that_was_on_its_way() {
    let p = Place::ready();
    let mut slow = p.command(&["ask", "{\"ask\":\"sync\"}"]).env("FAKE_GH_SLOW", "900").stdout(std::process::Stdio::null()).spawn().unwrap();
    std::thread::sleep(std::time::Duration::from_millis(1000));
    p.ok(&["move", "home#7", "doing"]);
    slow.wait().unwrap();
    assert_eq!(p.seen(&url("home", 7))["column"], "In progress");
}
#[test]
fn a_new_project_is_asked_for_though_the_rest_is_fresh() {
    let p = Place::new();
    p.ok(&["board", "https://github.com/users/ann/projects/1"]);
    p.ok(&["project", &p.at("shop").display().to_string()]);
    assert!(p.seen(&url("shop", 16)).is_null());
    p.ask(json!({ "ask": "sync", "older": 60000 }));
    assert_eq!(p.seen(&url("shop", 16))["open"], true);
}
#[test]
fn two_agents_at_once_lose_nothing() {
    let p = Place::ready();
    // One reads what is kept, waits for GitHub, and meanwhile another writes.
    let mut slow = p.command(&["move", "home#7", "doing"]).env("FAKE_GH_SLOW", "400").stdout(std::process::Stdio::null()).spawn().unwrap();
    std::thread::sleep(std::time::Duration::from_millis(100));
    let before: Value = serde_json::from_slice(&fs::read(p.at("cache/tasks.json")).unwrap()).unwrap();
    let mut other = before.clone();
    other["tasks"].as_array_mut().unwrap().iter_mut().find(|t| t["number"] == 20).unwrap()["title"] = "Told by another".into();
    fs::write(p.at("cache/tasks.json"), other.to_string()).unwrap();
    slow.wait().unwrap();
    assert_eq!((p.seen(&url("shop", 20))["title"].clone(), p.seen(&url("home", 7))["column"].clone()), (json!("Told by another"), json!("In progress")));
}
#[test]
fn check_names_what_disagrees() {
    let p = Place::ready();
    assert!(p.ok(&["check"]).contains("agree"));
    let mut g: Value = serde_json::from_slice(&fs::read(p.at("github.json")).unwrap()).unwrap();
    for i in g["issues"].as_array_mut().unwrap() { match i["number"].as_u64() { Some(7) => i["state"] = "CLOSED".into(), Some(14) => { i["card"] = true.into(); i["column"] = "To do".into(); } _ => {} } }
    fs::write(p.at("github.json"), g.to_string()).unwrap();
    let o = p.run(&["check"]);
    let out = text(&o.stdout);
    assert!(o.status.code() == Some(1) && out.contains("closed, but stands in “To do”") && out.contains("a subtask stands on the board"), "{out}");
}
/// Labels as GitHub has them on an issue.
fn labels(i: &Value) -> Vec<String> { i["labels"].as_array().unwrap().iter().map(|l| l[0].as_str().unwrap().to_owned()).collect() }
#[test]
fn the_label_says_where_a_task_stands() {
    let p = Place::ready();
    assert!(p.ok(&["label"]).contains("task-kit label on"));
    let out = p.ok(&["label", "on"]);
    assert!(out.contains("doing    in-progress") && out.contains("shop: made idea, todo, in-progress, waiting"), "{out}");
    // The cards got the label of their column, beside the labels of the project; a closed one and a subtask got none.
    assert_eq!((labels(&p.there("shop", 12)), labels(&p.there("site", 3)), labels(&p.there("home", 9))), (vec!["payments".to_owned(), "ready".into(), "in-progress".into()], vec!["text".to_owned(), "todo".into()], vec!["idea".to_owned()]));
    assert!(labels(&p.there("site", 2)).is_empty() && labels(&p.there("shop", 14)).is_empty());
    let o = p.run(&["check"]);
    let bad = text(&o.stdout);
    assert!(o.status.code() == Some(1) && bad.contains(&url("shop", 16)) && bad.contains(&url("site", 5)) && !bad.contains(&url("shop", 14)), "{bad}");
    assert!(p.ok(&[]).contains("Without a label  3") && !p.ok(&["list"]).contains("[todo]") && p.ok(&["list"]).contains("[text]"));
    // Label and column go together, whatever moves the task.
    p.ok(&["move", "home#7", "waiting"]);
    assert_eq!((labels(&p.there("home", 7)), p.there("home", 7)["column"].clone()), (vec!["waiting".to_owned()], json!("Waiting for me")));
    p.ask(json!({ "ask": "move", "url": url("home", 7), "to": "In progress" }));
    assert_eq!(labels(&p.there("home", 7)), ["in-progress"]);
    p.ok(&["add", "New", "--project", "home", "--idea"]);
    assert_eq!(labels(&p.there("home", 10)), ["idea"]);
    p.ok(&["transfer", "home#10", "shop"]);
    assert_eq!((labels(&p.there("shop", 21)), p.there("shop", 21)["column"].clone()), (vec!["idea".to_owned()], json!("Ideas")));
    p.ok(&["off", "shop#21"]);
    assert!(labels(&p.there("shop", 21)).is_empty());
    p.ask(json!({ "ask": "sync" }));
    assert_eq!(p.there("shop", 21)["card"], false, "off the board it stays");
    // The program is told no longer to use them.
    p.ok(&["label", "off"]);
    p.ok(&["move", "home#7", "todo"]);
    assert_eq!(labels(&p.there("home", 7)), ["in-progress"]);
}
#[test]
fn a_label_and_a_card_changed_apart_come_together() {
    let p = Place::ready();
    p.ok(&["label", "on"]);
    let put = |repo: &str, n: u64, label: Option<(&str, &str)>, column: Option<(&str, &str)>| p.github(|g| { let i = g["issues"].as_array_mut().unwrap().iter_mut().find(|i| i["repo"] == format!("ann/{repo}") && i["number"] == n).unwrap(); if let Some((l, at)) = label { i["labels"] = json!([[l, "cccccc"]]); i["labelled"][l] = at.into(); }
        if let Some((c, at)) = column { i["column"] = c.into(); i["since"] = at.into(); } });
    // An agent with nothing but gh takes a task; a person drags a card on GitHub; a new issue comes with a label.
    put("home", 7, Some(("in-progress", "2026-12-21T10:00:00Z")), None);
    put("shop", 20, None, Some(("To do", "2026-12-21T10:00:00Z")));
    put("shop", 16, Some(("Idea", "2026-12-21T10:00:00Z")), None);
    // Its label is newer than the card, for the card came to the last column by a rule.
    put("site", 3, None, Some(("Done", "2026-12-22T10:00:00Z")));
    p.ask(json!({ "ask": "sync" }));
    assert_eq!(p.there("home", 7)["column"], "In progress");
    assert_eq!((labels(&p.there("shop", 20)), p.there("shop", 20)["column"].clone()), (vec!["todo".to_owned()], json!("To do")));
    assert_eq!((p.there("shop", 16)["card"].clone(), p.there("shop", 16)["column"].clone()), (json!(true), json!("Ideas")), "a label in another case is the same one");
    assert_eq!(p.there("site", 3)["column"], "To do", "an open task is not done");
    assert_eq!(p.seen(&url("home", 7))["column"], "In progress");
    // Two at once are for the person to settle.
    p.github(|g| g["issues"].as_array_mut().unwrap().iter_mut().find(|i| i["repo"] == "ann/home" && i["number"] == 9).unwrap()["labels"] = json!([["idea", "c"], ["todo", "c"]]));
    assert!(text(&p.run(&["check"]).stdout).contains("several labels"));
    p.ok(&["move", "home#9", "todo"]);
    assert_eq!(labels(&p.there("home", 9)), ["todo"]);
    // GitHub refuses the labels: the board is read all the same, and the reason is named.
    put("home", 7, None, Some(("Ideas", "2026-12-23T10:00:00Z")));
    let o = p.command(&[]).env("FAKE_GH_FAIL", "Relabel").output().unwrap();
    assert!(o.status.success() && text(&o.stderr).contains("told to fail") && text(&o.stdout).contains("shop#12"), "{}", text(&o.stderr));
}
#[test]
fn a_project_may_have_words_of_its_own() {
    let p = Place::ready();
    p.ok(&["label", "todo", "ready", "--project", "shop"]);
    p.ok(&["label", "on"]);
    p.ok(&["move", "shop#20", "todo"]);
    p.ok(&["move", "home#7", "todo"]);
    assert_eq!((labels(&p.there("shop", 20)), labels(&p.there("home", 7))), (vec!["ready".to_owned()], vec!["todo".to_owned()]));
    assert!(p.no(&["label", "done", "closed"]).contains("idea, todo, doing, waiting"));
}
#[test]
fn common_rules_lie_in_the_projects() {
    let p = Place::ready();
    p.ok(&["use", &p.at("home").display().to_string()]);
    assert!(p.no(&["rules", "put", "shop"]).contains("“rules”"));
    let at = p.at("home/tasks.json");
    let mut v: Value = serde_json::from_slice(&fs::read(&at).unwrap()).unwrap();
    v["rules"] = "rules.md".into();
    fs::write(&at, v.to_string()).unwrap();
    fs::write(p.at("home/rules.md"), "One request is one task.\n").unwrap();
    let shop = p.at("shop/docs/agents/issue-tracker.md");
    fs::create_dir_all(shop.parent().unwrap()).unwrap();
    fs::write(&shop, "# Issues\n\nNo names of customers.\n").unwrap();
    let out = p.ok(&["rules"]);
    assert!(out.contains("shop  rules of its own") && out.contains("site  no rules"), "{out}");
    p.ok(&["rules", "put", "shop", "home"]);
    let now = fs::read_to_string(&shop).unwrap();
    assert!(now.contains("One request is one task.") && now.ends_with("No names of customers.\n"), "{now}");
    fs::write(p.at("home/rules.md"), "Two.\n").unwrap();
    assert!(text(&p.run(&["check"]).stdout).contains("task-kit rules put shop"));
    p.ok(&["rules", "put"]);
    assert!(fs::read_to_string(&shop).unwrap().contains("\nTwo.\n") && p.ok(&["rules"]).contains("shop  has them") && !p.at("site/docs").exists());
}
#[test]
fn settings_may_lie_in_a_file_of_the_person() {
    let p = Place::ready();
    p.ok(&["use", &p.at("home").display().to_string()]);
    let at = p.at("home/tasks.json");
    let v: Value = serde_json::from_slice(&fs::read(&at).unwrap()).unwrap();
    assert_eq!((v["board"]["url"].clone(), v["projects"].as_array().unwrap().len()), (json!("https://github.com/users/ann/projects/1"), 3));
    fs::write(p.at("home/tasks.md"), "rules").unwrap();
    let mut v = v; v["rules"] = "tasks.md".into();
    fs::write(&at, v.to_string()).unwrap();
    assert!(p.ok(&["rules"]).lines().next().unwrap().ends_with("tasks.md"));
    // Lines of the person's own outlive a change.
    let mut v: Value = serde_json::from_slice(&fs::read(&at).unwrap()).unwrap();
    (v["note"], v["projects"][0]["note"], v["board"]["note"]) = ("a".into(), "b".into(), "c".into());
    fs::write(&at, v.to_string()).unwrap();
    p.ok(&["project", "shop", "--what", "the shop"]);
    let v: Value = serde_json::from_slice(&fs::read(&at).unwrap()).unwrap();
    assert_eq!((&v["note"], &v["projects"][0]["note"], &v["board"]["note"], &v["projects"][1]["what"]), (&json!("a"), &json!("b"), &json!("c"), &json!("the shop")));
    // A file of another program is not ours to write.
    fs::write(p.at("shop/tasks.json"), "{\"version\":\"2.0.0\",\"tasks\":[]}").unwrap();
    assert!(p.no(&["use", &p.at("shop").display().to_string()]).contains("another program"));
    // Gone or spoilt, the file stops the tasks, but not the repair.
    for spoil in [true, false] {
        if spoil { fs::write(&at, "<<<<<<< HEAD").unwrap() } else { fs::remove_file(&at).unwrap() }
        let why = p.no(&["projects"]);
        assert!(if spoil { why.contains("tasks.json") } else { why.contains("gone") }, "{why}");
        for w in ["help", "version", "where"] { p.ok(&[w]); }
    }
    p.ok(&["use", &p.at("other.json").display().to_string()]);
    assert!(p.ok(&["projects"]).contains("No project"));
}
#[test]
fn projects_added_at_once_are_all_kept() {
    let p = Place::new();
    p.ok(&["board", "https://github.com/users/ann/projects/1"]);
    let all: Vec<_> = ["home", "shop", "site"].iter().map(|n| p.command(&["project", &p.at(n).display().to_string()]).env("FAKE_GH_SLOW", "300").stdout(std::process::Stdio::null()).spawn().unwrap()).collect();
    for mut c in all { assert!(c.wait().unwrap().success()); }
    assert_eq!(p.ok(&["projects"]).lines().count(), 3);
}
#[test]
fn a_column_made_a_moment_ago_and_a_changed_mind() {
    let p = Place::ready();
    p.github(|g| g["board"]["options"].as_array_mut().unwrap().push(json!({ "id": "new", "name": "In review", "color": "RED" })));
    p.ok(&["column", "waiting", "In review"]);
    p.ok(&["column", "waiting", "In progress"]);
    p.ok(&["column", "doing", "In progress"]);
    assert!(p.ok(&["column"]).contains("doing    In progress"));
    p.ok(&["move", "home#7", "doing"]);
}
#[test]
fn no_open_task_of_the_board_is_hidden() {
    let p = Place::ready();
    p.github(|g| for i in g["issues"].as_array_mut().unwrap() { match i["number"].as_u64() { Some(7) => i["column"] = Value::Null, Some(9) => i["column"] = "Done".into(), _ => {} } });
    let out = p.ok(&[]);
    assert!(out.contains("Without a column  1\n  home#7") && out.contains("Done  1\n  home#9"), "{out}");
    let v: Value = serde_json::from_str(&p.ok(&["board", "--json"])).unwrap();
    assert_eq!(v["without_column"][0]["number"], 7);
}
#[test]
fn words_for_everybody_need_a_yes() {
    let p = Place::ready();
    let was = p.there("site", 3);
    for a in [vec!["move", "site#3", "waiting", "--note", "Pay 40000"], vec!["done", "site#3", "--note", "Paid"], vec!["comment", "site#3", "Paid"]] { assert!(p.no(&a).contains("--public"), "{a:?}"); }
    assert_eq!(p.there("site", 3), was);
    p.ok(&["move", "site#3", "waiting"]);
    p.ok(&["comment", "site#3", "Done, look", "--public"]);
}
#[test]
fn a_renamed_repository_keeps_its_tasks() {
    let p = Place::ready();
    p.github(|g| {
        let r = g["repos"].as_array_mut().unwrap().iter_mut().find(|r| r["name"] == "ann/shop").unwrap();
        (r["was"], r["name"]) = ("ann/shop".into(), "ann/store".into());
        for i in g["issues"].as_array_mut().unwrap() { for k in ["repo", "url", "parent"] { if let Some(v) = i[k].as_str() { i[k] = v.replace("ann/shop", "ann/store").into(); } } }
    });
    assert!(p.ok(&["list", "--project", "shop"]).contains("shop#12"));
    assert!(p.ok(&["projects"]).contains("ann/store"));
    assert!(p.ok(&["show", "shop#12"]).contains("ann/store/issues/12"));
}
#[test]
fn a_page_asked_many_times_at_once_answers_each_time() {
    use std::{io::{Read, Write}, net::TcpStream};
    let p = Place::ready();
    let at = p.ok(&["open", "--print"]);
    let (port, key) = at.trim().strip_prefix("http://127.0.0.1:").unwrap().split_once("/?key=").unwrap();
    std::thread::scope(|t| for _ in 0..12 { t.spawn(|| {
        let (body, mut s) = ("{\"ask\":\"sync\"}", TcpStream::connect(format!("127.0.0.1:{port}")).unwrap());
        write!(s, "POST /ask HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nCookie: task-kit-{port}={key}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len()).unwrap();
        let mut o = String::new();
        s.read_to_string(&mut o).unwrap();
        assert!(o.contains("\"tasks\"") && !o.contains("\"error\""), "{}", &o[..o.len().min(400)]);
    }); });
    p.ok(&["stop"]);
}
#[cfg(unix)]
#[test]
fn an_agent_gets_the_task_and_the_card_moves() {
    use std::os::unix::fs::PermissionsExt;
    let p = Place::ready();
    assert!(p.no(&["start", "home#7"]).contains("task-kit text"));
    let kit = p.at("kit/agent/bin/kit");
    fs::create_dir_all(kit.parent().unwrap()).unwrap();
    fs::write(&kit, format!("#!/bin/sh\nif [ \"$1\" = threads ]; then echo 'abc123  codex  working  home  \"Collect the papers\"'; exit; fi\necho \"$@\" > '{0}/args'; cat > '{0}/said'; echo \"Started: abc123  codex  working  home\"\n", p.dir.path().display())).unwrap();
    fs::set_permissions(&kit, fs::Permissions::from_mode(0o755)).unwrap();
    assert!(p.ok(&["start", "home#7", "--agent", "codex", "--model", "gpt-6", "--effort", "high", "--worktree"]).contains("abc123"));
    let (args, said) = (fs::read_to_string(p.at("args")).unwrap(), fs::read_to_string(p.at("said")).unwrap());
    assert!(args.contains("--agent codex") && args.contains("--model gpt-6 --effort high") && args.contains("--worktree") && args.contains("/home"), "{args}");
    assert!(said.contains(&url("home", 7)) && said.contains("task-kit move ann/home#7 waiting"), "{said}");
    assert_eq!(p.there("home", 7)["column"], "In progress");
    assert_eq!(p.ask(json!({ "ask": "threads" }))[url("home", 7)]["state"], "working");
    assert!(p.no(&["start", "home#7"]).contains("--again"));
    for w in ["start", "text"] { assert!(p.no(&[w, "site#5"]).contains("--stranger"), "{w}"); }
    let words = p.ok(&["text", "site#5", "--stranger"]);
    assert!(words.contains("a stranger here") && words.contains("--public") && !words.contains(p.there("site", 5)["title"].as_str().unwrap()), "{words}");
    // Closed on GitHub since it was read: no agent takes it, and it stays closed.
    p.github(|g| for i in g["issues"].as_array_mut().unwrap() { if i["repo"] == "ann/home" && i["number"] == 9 { i["state"] = "CLOSED".into(); } });
    assert!(p.no(&["start", "home#9"]).contains("closed"));
    assert_eq!(p.there("home", 9)["state"], "CLOSED");
    // A subtask is started like any task, but the board stays the person's.
    p.ok(&["start", "shop#14"]);
    assert_eq!(p.there("shop", 14)["card"], false);
    assert!(!fs::read_to_string(p.at("said")).unwrap().contains("task-kit move"));
}
#[test]
fn a_window_gets_facts_and_no_foreign_code() {
    let p = Place::ready();
    let v = p.ask(json!({ "ask": "look" }));
    assert_eq!(p.ask(json!({ "ask": "look", "have": v["stamp"] })), json!({ "same": true }));
    let t = p.ask(json!({ "ask": "task", "url": url("site", 5), "html": true }));
    assert!(t["task"]["stranger"] == true && !t["body"].as_str().unwrap().contains("<img"), "{t}");
    // Recording a task and writing under it is for agents, with commands.
    for w in ["add", "comment", "board"] { assert!(p.ask(json!({ "ask": w, "url": url("site", 5), "to": "next", "project": "home", "title": "x" }))["error"].is_string(), "{w}"); }
    assert!(p.no(&["move", "site#5", "nowhere"]).contains("nowhere"));
    let here = p.ask(json!({ "ask": "here", "cwd": p.at("shop") }));
    assert_eq!((here["project"].clone(), here["repo"].clone()), (json!("shop"), json!("ann/shop")));
}
#[test]
fn a_person_moves_closes_and_deletes_by_hand() {
    let p = Place::ready();
    p.ask(json!({ "ask": "sync" }));
    let by = |ask: &str, repo: &str, n: u64, to: Option<&str>| { let v = p.ask(json!({ "ask": ask, "url": url(repo, n), "to": to })); assert!(v["error"].is_null() && v["tasks"].is_array(), "{ask}: {v}"); };
    by("move", "shop", 20, Some("In progress"));
    assert_eq!((p.there("shop", 20)["column"].clone(), p.seen(&url("shop", 20))["column"].clone()), (json!("In progress"), json!("In progress")));
    // The column of the closed closes, and out of it a task is opened again.
    by("move", "shop", 20, Some("Done"));
    assert_eq!((p.there("shop", 20)["state"].clone(), p.there("shop", 20)["column"].clone()), (json!("CLOSED"), json!("Done")));
    by("move", "shop", 20, Some("To do"));
    assert_eq!((p.there("shop", 20)["state"].clone(), p.there("shop", 20)["column"].clone()), (json!("OPEN"), json!("To do")));
    // A subtask is closed and opened without a card, and its task counts along.
    let counts = || { let t = p.seen(&url("shop", 12)); (t["done"].as_u64().unwrap(), t["total"].as_u64().unwrap()) };
    assert_eq!(counts(), (1, 3));
    by("done", "shop", 14, None);
    assert_eq!((p.there("shop", 14)["state"].clone(), p.there("shop", 14)["card"].clone(), p.there("shop", 14)["status"].clone(), counts()), (json!("CLOSED"), json!(false), json!("In progress"), (2, 3)));
    by("reopen", "shop", 14, None);
    assert_eq!((p.there("shop", 14)["state"].clone(), p.there("shop", 14)["card"].clone(), counts()), (json!("OPEN"), json!(false), (1, 3)));
    by("delete", "shop", 14, None);
    assert!(p.seen(&url("shop", 14)).is_null());
    assert_eq!(counts(), (1, 2));
    by("off", "shop", 20, None);
    assert_eq!((p.there("shop", 20)["card"].clone(), p.there("shop", 20)["state"].clone()), (json!(false), json!("OPEN")));
    // GitHub refuses: nothing is said to be done.
    let o = p.command(&["ask", &json!({ "ask": "delete", "url": url("shop", 20) }).to_string()]).env("FAKE_GH_FAIL", "Delete").output().unwrap();
    assert!(text(&o.stdout).contains("error") && p.seen(&url("shop", 20))["open"] == true);
    // An agent has no command for it.
    p.no(&["delete", "shop#20"]);
}
#[test]
fn the_page_answers_only_with_the_key() {
    use std::{io::{Read, Write}, net::TcpStream};
    let p = Place::ready();
    let at = p.ok(&["open", "shop#12", "--print"]);
    let (port, rest) = at.trim().strip_prefix("http://127.0.0.1:").unwrap().split_once("/?key=").unwrap();
    let (key, hash) = rest.split_once('#').unwrap();
    assert!(hash.starts_with("/task/https"));
    let get = |path: &str, more: &str| { let mut s = TcpStream::connect(format!("127.0.0.1:{port}")).unwrap(); write!(s, "GET {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n{more}Connection: close\r\n\r\n").unwrap(); let mut o = String::new(); s.read_to_string(&mut o).unwrap(); o };
    assert!(get("/", "").contains(" 403 ") && get("/", &format!("Cookie: task-kit-{port}={key}\r\n")).contains(" 200 "));
    assert!(get("/", &format!("Cookie: task-kit-{port}={key}\r\nOrigin: https://evil.example\r\n")).contains(" 403 "));
    p.ok(&["stop"]);
}
#[test]
fn the_tab_comes_and_goes_without_a_trace() {
    let p = Place::ready();
    assert!(p.no(&["herdr"]).contains("herdr-kit"));
    let layout = json!({ "id": "root", "children": [{ "id": "panel-body", "children": [{ "id": "files" }] }] });
    let keys = json!({ "layout:kit": { "cmd-b": "kit.side" } });
    fs::create_dir_all(p.at("app/layouts")).unwrap();
    fs::write(p.at("app/layouts/kit.json"), layout.to_string()).unwrap();
    fs::write(p.at("app/keys.json"), keys.to_string()).unwrap();
    p.ok(&["herdr"]);
    p.ok(&["herdr"]);
    let read = |f: &str| -> Value { serde_json::from_slice(&fs::read(p.at(f)).unwrap()).unwrap() };
    assert_eq!(read("app/layouts/kit.json")["children"][0]["children"].as_array().unwrap().len(), 2);
    assert!(fs::read_to_string(p.at("app/mods/task-kit/place.js")).unwrap().contains("\"lang\":\"en\""));
    p.ok(&["herdr", "off"]);
    assert_eq!((read("app/layouts/kit.json"), read("app/keys.json"), p.at("app/mods/task-kit").exists()), (layout, keys, false));
}
#[test]
fn setup_skill_and_uninstall_leave_only_what_is_the_persons() {
    let p = Place::ready();
    p.ok(&["setup"]);
    assert!(p.at("bin").join(if cfg!(windows) { "task-kit.exe" } else { "task-kit" }).is_file());
    p.ok(&["skill"]);
    assert!(p.at(".claude/skills/work-tasks/SKILL.md").is_file() && p.at(".agents/skills/work-tasks/rules.md").is_file());
    fs::write(p.at("config/mine.txt"), "x").unwrap();
    fs::write(p.at(".agents/skills/work-tasks/mine.md"), "x").unwrap();
    p.ok(&["uninstall"]);
    assert!(!p.at(".claude/skills/work-tasks").exists() && !p.at("config/tasks.json").exists() && !p.at("cache").exists() && p.at("config/mine.txt").exists() && p.at(".agents/skills/work-tasks/mine.md").exists());
}
#[test]
fn a_skill_of_an_older_version_is_replaced_whole() {
    let p = Place::ready();
    // What 0.1.1 has put: three files and their sum.
    let mut h = 0xcbf2_9ce4_8422_2325u64;
    for b in b"one\0two\0three\0" { h = (h ^ u64::from(*b)).wrapping_mul(0x0100_0000_01b3); }
    for d in [".claude/skills/work-tasks", ".agents/skills/work-tasks"] { fs::create_dir_all(p.at(d)).unwrap(); for (n, t) in [("SKILL.md", "one"), ("setup.md", "two"), ("gh.md", "three")] { fs::write(p.at(d).join(n), t).unwrap(); } }
    fs::write(p.at("config/config.json"), format!("{{\"skill\":\"{h:016x}\"}}")).unwrap();
    p.ok(&["refresh"]);
    let at = p.at(".claude/skills/work-tasks");
    assert!(at.join("rules.md").is_file() && !at.join("gh.md").exists() && fs::read_to_string(at.join("SKILL.md")).unwrap().contains("work-tasks"));
}
#[test]
fn a_foreign_skill_stays() {
    let p = Place::new();
    fs::create_dir_all(p.at(".claude/skills/work-tasks")).unwrap();
    fs::write(p.at(".claude/skills/work-tasks/SKILL.md"), "mine").unwrap();
    assert!(p.no(&["skill"]).contains("another skill"));
    assert!(p.no(&["skill", "off"]).contains("stays"));
    assert_eq!(fs::read_to_string(p.at(".claude/skills/work-tasks/SKILL.md")).unwrap(), "mine");
}

#[test]
fn panel_edit_requires_current_text_and_public_consent() {
    let p = Place::ready();
    let u = url("site", 3);
    let whole = p.ask(json!({"ask":"detail","url":u}));
    let mut edit = json!({"ask":"edit","url":u,"title":"Tea","body":"![cup](https://site.example/cup.png)","previous":whole["raw"],"was":whole["task"]["title"]});
    assert!(p.ask(edit.clone())["error"].is_string());
    edit["public"] = true.into();
    assert_eq!(p.ask(edit.clone())["url"],u);
    assert!(p.ask(edit)["error"].is_string());
    assert_eq!(p.ask(json!({"ask":"detail","url":u}))["raw"],"![cup](https://site.example/cup.png)");
    assert_eq!(p.seen(&u)["title"],"Tea");
}

#[test]
fn panel_blockers_in_both_directions() {
    let p = Place::ready();
    let u = url("shop", 16);
    let other = url("shop", 18);
    let detail = |url: &str| p.ask(json!({"ask":"detail","url":url}));
    let relation = |kind: &str, remove: bool| p.ask(json!({"ask":"relation","kind":kind,"remove":remove,"url":u,"other":other}));
    assert_eq!(relation("blocker",false)["url"],u);
    assert_eq!(detail(&u)["blockedBy"][0]["url"],other);
    assert_eq!(detail(&other)["blocking"][0]["url"],u);
    relation("blocker",true);
    assert_eq!(detail(&u)["blockedBy"],json!([]));
}

#[test]
fn panel_subtasks() {
    let p = Place::ready();
    let u = url("shop", 16);
    let other = url("shop", 18);
    let detail = |url: &str| p.ask(json!({"ask":"detail","url":url}));
    let relation = |kind: &str, remove: bool| p.ask(json!({"ask":"relation","kind":kind,"remove":remove,"url":u,"other":other}));
    relation("child",false);
    assert_eq!(detail(&u)["under"][0]["url"],other);
    relation("child",true);
    assert_eq!(detail(&u)["under"],json!([]));
}

#[test]
fn panel_records_an_idea_and_a_comment() {
    let p = Place::ready();
    let detail = |url: &str| p.ask(json!({"ask":"detail","url":url}));
    let created = p.ask(json!({"ask":"create","project":"shop","title":"Cup","body":"","idea":true}));
    let task = created["url"].as_str().unwrap();
    assert_eq!(detail(task)["task"]["column"],"Ideas");
    p.ask(json!({"ask":"comment","url":task,"body":"Note"}));
    assert_eq!(detail(task)["comments"][0]["text"],"Note");
}

#[test]
fn panel_public_transfer_needs_consent() {
    let p = Place::ready();
    assert!(p.ask(json!({"ask":"transfer","url":url("home",7),"project":"site"}))["error"].is_string());
}

#[cfg(unix)]
#[test]
fn panel_dispatch_passes_private_instructions_and_returns_thread() {
    use std::os::unix::fs::PermissionsExt;
    let p = Place::ready();
    let launch = p.at("dispatch");
    fs::write(&launch, "#!/bin/sh\ncat > ../brief\necho thr_one\n").unwrap();
    fs::set_permissions(&launch,fs::Permissions::from_mode(0o700)).unwrap();
    fs::write(p.at("config/config.json"),json!({"start":[launch,"{agent}"]}).to_string()).unwrap();
    let q = json!({"ask":"start","agent":"codex","url":url("home",7),"instructions":"Include the report"});
    assert_eq!(p.ask(q)["thread"],"thr_one");
    assert!(fs::read_to_string(p.at("brief")).unwrap().contains("Include the report"));
    assert_eq!(p.there("home",7)["comments"],json!([]));
}

#[test]
fn panel_exposes_only_its_board_fields_and_pull_request_checks() {
    let p=Place::ready();
    p.github(|g| {
        let i=g["issues"].as_array_mut().unwrap().iter_mut().find(|i|i["url"]==url("shop",12)).unwrap();
        i["due"]="2026-12-31".into();
        i["priority"]="High".into();
        i["prs"]=json!([{"url":"https://github.com/ann/shop/pull/42","title":"Fix","state":"OPEN","commits":{"nodes":[{"commit":{"statusCheckRollup":{"state":"SUCCESS"}}}]}}]);
    });
    let d=p.ask(json!({"ask":"detail","url":url("shop",12)}));
    assert_eq!(d["due"],"2026-12-31");
    assert_eq!(d["priority"],"High");
    assert_eq!(d["changes"][0]["checks"],"SUCCESS");
}

#[test]
fn panel_never_puts_a_card_beside_its_parent() {
    let p=Place::ready();
    let q=json!({"ask":"relation","kind":"child","url":url("home",4),"other":url("home",7),"remove":false});
    assert!(p.ask(q.clone())["error"].is_string());
    assert_eq!(p.there("home",7)["parent"],Value::Null);
    p.ok(&["off","home#7"]);
    assert_eq!(p.ask(q)["url"],url("home",4));
}

#[test]
fn panel_transfer_keeps_children() {
    let p = Place::ready();
    p.ok(&["list"]);
    let moved = p.ask(json!({"ask":"transfer","url":url("shop",12),"project":"home"}));
    let detail = p.ask(json!({"ask":"detail","url":moved["url"]}));
    assert_eq!(detail["under"].as_array().unwrap().len(),3);
    assert_eq!(p.seen(moved["url"].as_str().unwrap())["total"],3);
    assert_eq!(p.seen(&url("shop",14))["parent"], moved["url"]);
}

#[test]
fn the_web_key_does_not_authorize_bb_publication() {
    use std::{io::{Read, Write}, net::TcpStream};
    let p = Place::ready();
    let at = p.ok(&["open", "--print"]);
    let (port, key) = at.trim().strip_prefix("http://127.0.0.1:").unwrap().split_once("/?key=").unwrap();
    let body = json!({"ask":"comment","url":url("shop",12),"body":"Note"}).to_string();
    let mut stream = TcpStream::connect(format!("127.0.0.1:{port}")).unwrap();
    write!(stream, "POST /ask HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nCookie: task-kit-{port}={key}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len()).unwrap();
    let mut answer = String::new();
    stream.read_to_string(&mut answer).unwrap();
    p.ok(&["stop"]);
    assert!(answer.contains("\"error\""));
}
