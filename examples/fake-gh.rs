//! A stand-in for `gh api graphql`: a made-up GitHub in one JSON file named by FAKE_GH. The tests and the bench use it, so no real board is touched.
//! It answers by the name of the question (src/github.rs). FAKE_GH_FAIL names a question that fails.
use serde_json::{Value, json};
use std::{env, fs, io::Read};

fn issue(v: &Value, all: &[Value]) -> Value {
    let under: Vec<&Value> = all.iter().filter(|x| x["parent"] == v["url"]).collect();
    let labels: Vec<Value> = v["labels"].as_array().into_iter().flatten().map(|l| json!({ "name": l[0], "color": l[1] })).collect();
    json!({
        "id": v["id"], "number": v["number"], "title": v["title"], "url": v["url"], "state": v["state"], "updatedAt": v["updated"], "createdAt": v["created"],
        "author": { "login": v["author"] }, "authorAssociation": if v["author"] == "ann" { "OWNER" } else { "NONE" },
        "parent": if v["parent"].is_null() { Value::Null } else { json!({ "url": v["parent"] }) },
        "subIssuesSummary": { "total": under.len(), "completed": under.iter().filter(|x| x["state"] == "CLOSED").count() },
        "status": if v["status"].is_null() { Value::Null } else { json!({ "name": v["status"] }) },
        "labels": { "nodes": labels }, "assignees": { "nodes": [] }, "comments": { "totalCount": v["comments"].as_array().map_or(0, Vec::len) },
        "repository": { "nameWithOwner": v["repo"] },
    })
}
fn card(v: &Value) -> Value { json!({ "id": format!("card-{}", v["id"].as_str().unwrap()), "isArchived": false, "project": { "id": "board" }, "priority":{"name":v["priority"]}, "due":{"date":v["due"]}, "fieldValueByName": if v["column"].is_null() { Value::Null } else { json!({ "name": v["column"], "updatedAt": v["since"] }) } }) }
/// A repository by its name in any case, or by the one it had before.
fn repo<'a>(s: &'a Value, name: &str) -> Option<&'a Value> { s["repos"].as_array().unwrap().iter().find(|r| [&r["name"], &r["was"]].iter().any(|n| n.as_str().is_some_and(|n| n.eq_ignore_ascii_case(name)))) }
fn done(v: Value) { println!("{}", json!({ "data": v })) }
fn fail(why: &str) -> ! { println!("{}", json!({ "data": null, "errors": [{ "message": why }] })); eprintln!("gh: {why}"); std::process::exit(1) }

fn main() {
    let at = env::var("FAKE_GH").expect("FAKE_GH");
    let mut q = String::new();
    std::io::stdin().read_to_string(&mut q).unwrap();
    let q: Value = serde_json::from_str(&q).unwrap();
    let (name, v, text) = (q["operationName"].as_str().unwrap().to_owned(), q["variables"].clone(), q["query"].as_str().unwrap().to_owned());
    // GitHub refuses one field with different words in one place; so does this.
    if text.contains(" comments(") && text.contains("comments{") { fail("Field 'comments' has an argument conflict") }
    if env::var("FAKE_GH_FAIL").is_ok_and(|f| f == name) { fail("it was told to fail") }
    if let Some(ms) = env::var("FAKE_GH_SLOW").ok().and_then(|m| m.parse().ok()) { std::thread::sleep(std::time::Duration::from_millis(ms)); }
    // Changes come side by side, and GitHub loses none of them.
    struct Held(String);
    impl Drop for Held { fn drop(&mut self) { let _ = fs::remove_dir(&self.0); } }
    let _held = text.starts_with("mutation").then(|| { let lock = format!("{at}.lock"); while fs::create_dir(&lock).is_err() { std::thread::sleep(std::time::Duration::from_millis(3)); } Held(lock) });
    let mut s: Value = serde_json::from_str(&fs::read_to_string(&at).expect("FAKE_GH")).expect("json");
    let all = s["issues"].as_array().unwrap().clone();
    let board = |s: &Value| json!({ "id": "board", "title": s["board"]["title"], "url": s["board"]["url"], "public": false, "field": { "id": "field", "options": s["board"]["options"] } });
    let by = |id: &Value| all.iter().position(|x| &x["id"] == id);
    let now = "2026-12-20T12:00:00Z";
    match name.as_str() {
        "Me" => return done(json!({ "viewer": { "id": "me" } })),
        "Board" => {
            if s["board"].is_null() { fail("Could not resolve to a ProjectV2") }
            let mut b = board(&s);
            // Two pages, so the walk over them is seen to work.
            let cards: Vec<Value> = all.iter().filter(|x| x["card"] == true).map(|x| { let mut c = card(x); c["content"] = issue(x, &all); c }).collect();
            let half = cards.len().div_ceil(2);
            let (part, more) = if v["after"].is_null() { (&cards[..half], cards.len() > half) } else { (&cards[half..], false) };
            b["items"] = json!({ "pageInfo": { "hasNextPage": more, "endCursor": "half" }, "nodes": part });
            return done(json!({ "viewer": { "login": "ann" }, "repositoryOwner": { "projectV2": b } }))
        }
        "Issues" => {
            let closed = text.contains("CLOSED");
            let (mut data, mut errors) = (json!({}), vec![]);
            for part in text.split("repository(owner:\"").skip(1) {
                let i = data.as_object().unwrap().len();
                let (owner, rest) = part.split_once("\",name:\"").unwrap();
                let repo = format!("{owner}/{}", rest.split_once('"').unwrap().0);
                match crate::repo(&s, &repo) {
                    Some(r) => data[format!("r{i}")] = json!({ "nameWithOwner": r["name"], "visibility": if r["public"] == true { "PUBLIC" } else { "PRIVATE" }, "issues": { "pageInfo": { "hasNextPage": false, "endCursor": null }, "nodes": all.iter().filter(|x| x["repo"] == r["name"] && (closed || x["state"] == "OPEN")).map(|x| issue(x, &all)).collect::<Vec<_>>() } }),
                    None => { data[format!("r{i}")] = Value::Null; errors.push(json!({ "path": [format!("r{i}")], "message": format!("Could not resolve to a Repository with the name '{repo}'.") })); }
                }
            }
            println!("{}", json!({ "data": data, "errors": errors }));
            std::process::exit(i32::from(!errors.is_empty()))
        }
        "Issue" => {
            let repo = format!("{}/{}", v["owner"].as_str().unwrap(), v["name"].as_str().unwrap());
            let there = crate::repo(&s, &repo);
            let Some(x) = all.iter().find(|x| there.is_some_and(|r| x["repo"] == r["name"]) && x["number"] == v["number"]) else { fail("Could not resolve to an Issue") };
            let mut i = issue(x, &all);
            let blockers = |x: &Value, y: &Value| x["blockers"].as_array().is_some_and(|a| a.contains(&y["id"]));
            let before: Vec<_> = all.iter().filter(|y| blockers(x,y)).collect();
            i["closedByPullRequestsReferences"] = json!({"nodes":x["prs"]});
            i["blockedBy"] = json!({"nodes":before,"totalCount":before.len()});
            i["blocking"] = json!({"nodes":all.iter().filter(|y| blockers(y,x)).collect::<Vec<_>>()});
            i["body"] = x["body"].clone();
            i["subIssues"] = json!({ "nodes": all.iter().filter(|k| k["parent"] == x["url"]).map(|k| issue(k, &all)).collect::<Vec<_>>() });
            let said: Vec<Value> = x["comments"].as_array().into_iter().flatten().map(|c| json!({ "author": { "login": c[0] }, "authorAssociation": if c[0] == "ann" { "OWNER" } else { "NONE" }, "createdAt": c[1], "body": c[2], "url": x["url"] })).collect();
            i["said"] = json!({ "totalCount": said.len(), "nodes": said });
            i["projectItems"] = json!({ "nodes": if x["card"] == true { vec![card(x)] } else { vec![] } });
            let public = there.is_some_and(|r| r["public"] == true);
            return done(json!({ "board": board(&s), "repository": { "visibility": if public { "PUBLIC" } else { "PRIVATE" }, "issue": i } }))
        }
        "Repo" => {
            let repo = format!("{}/{}", v["owner"].as_str().unwrap(), v["name"].as_str().unwrap());
            let Some(r) = crate::repo(&s, &repo) else { fail(&format!("Could not resolve to a Repository with the name '{repo}'.")) };
            return done(json!({ "board": board(&s), "repository": { "id": r["name"], "visibility": if r["public"] == true { "PUBLIC" } else { "PRIVATE" }, "hasIssuesEnabled": true } }))
        }
        "Create" => {
            let repo = v["repo"].as_str().unwrap();
            let n = all.iter().filter(|x| x["repo"] == repo).filter_map(|x| x["number"].as_u64()).max().unwrap_or(0) + 1;
            let x = json!({ "id": format!("{repo}-{n}"), "repo": repo, "number": n, "url": format!("https://github.com/{repo}/issues/{n}"), "title": v["title"], "body": v["body"], "state": "OPEN", "author": "ann", "created": now, "updated": now, "labels": [], "comments": [], "card": false });
            s["issues"].as_array_mut().unwrap().push(x.clone());
            done(json!({ "createIssue": { "issue": issue(&x, &all) } }));
        }
        "Transfer" => {
            let i = by(&v["issue"]).unwrap();
            let repo = v["repo"].as_str().unwrap();
            let n = all.iter().filter(|x| x["repo"] == repo).filter_map(|x| x["number"].as_u64()).max().unwrap_or(0) + 1;
            let x = &mut s["issues"][i];
            (x["repo"], x["number"], x["url"], x["card"]) = (repo.into(), n.into(), format!("https://github.com/{repo}/issues/{n}").into(), false.into());
            let url = x["url"].clone();
            let issues = s["issues"].as_array_mut().unwrap();
            for child in issues.iter_mut().filter(|x| x["parent"] == all[i]["url"]) { child["parent"] = url.clone(); }
            done(json!({ "transferIssue": { "issue": issue(&issues[i], issues) } }));
        }
        "Card" => { let i = by(&v["issue"]).unwrap(); s["issues"][i]["card"] = true.into(); done(json!({ "addProjectV2ItemById": { "item": { "id": card(&all[i])["id"] } } })); }
        "Column" | "Off" => {
            let i = all.iter().position(|x| card(x)["id"] == v["card"]).unwrap();
            if name == "Off" { s["issues"][i]["card"] = false.into(); s["issues"][i]["column"] = Value::Null; }
            else { s["issues"][i]["column"] = s["board"]["options"].as_array().unwrap().iter().find(|o| o["id"] == v["option"]).unwrap()["name"].clone(); s["issues"][i]["since"] = now.into(); }
            done(json!({ "x": { "clientMutationId": null }, "ok": true }));
        }
        "First" => { let i = all.iter().position(|x| card(x)["id"] == v["card"]).unwrap(); let l = s["issues"].as_array_mut().unwrap(); let x = l.remove(i); l.insert(0, x); done(json!({ "ok": true })); }
        "Close" | "Reopen" => { let i = by(&v["issue"]).unwrap(); s["issues"][i]["state"] = if name == "Close" { "CLOSED" } else { "OPEN" }.into(); s["issues"][i]["why"] = v["why"].clone(); done(json!({ "ok": true })); }
        "Delete" => { let i = by(&v["issue"]).unwrap(); let url = all[i]["url"].clone(); let l = s["issues"].as_array_mut().unwrap(); l.remove(i); for x in l.iter_mut().filter(|x| x["parent"] == url) { x["parent"] = Value::Null; } done(json!({ "ok": true })); }
        "addSubIssue" | "removeSubIssue" => {
            let i = by(&v["other"]).unwrap();
            s["issues"][i]["parent"] = if name=="addSubIssue" { all[by(&v["issue"]).unwrap()]["url"].clone() } else { Value::Null };
            done(json!({"ok":true}));
        }
        "addBlockedBy" | "removeBlockedBy" => {
            let x = &mut s["issues"][by(&v["issue"]).unwrap()];
            let mut list = x["blockers"].as_array().cloned().unwrap_or_default();
            if name=="addBlockedBy" { list.push(v["other"].clone()); } else { list.retain(|i| i!=&v["other"]); }
            x["blockers"] = list.into();
            done(json!({"ok":true}));
        }
        "Edit" => {
            let i = by(&v["issue"]).unwrap();
            for key in ["title","body"] { s["issues"][i][key] = v[key].clone(); }
            done(json!({"ok":true}));
        }
        "Comment" => { let i = by(&v["issue"]).unwrap(); s["issues"][i]["comments"].as_array_mut().unwrap().push(json!(["ann", now, v["body"]])); done(json!({ "ok": true })); }
        "Labels" => {
            let Some(r) = crate::repo(&s, &format!("{}/{}", v["owner"].as_str().unwrap(), v["name"].as_str().unwrap())) else { fail("Could not resolve to a Repository") };
            let l: Vec<Value> = r["labels"].as_array().into_iter().flatten().map(|l| json!({ "id": l, "name": l })).collect();
            return done(json!({ "repository": { "id": r["name"], "labels": { "pageInfo": { "hasNextPage": false, "endCursor": null }, "nodes": l } } }))
        }
        "NewLabel" => {
            let r = s["repos"].as_array_mut().unwrap().iter_mut().find(|r| r["name"] == v["repo"]).unwrap();
            if r["labels"].is_null() { r["labels"] = json!([]); }
            r["labels"].as_array_mut().unwrap().push(v["name"].clone());
            done(json!({ "createLabel": { "label": { "id": v["name"] } } }));
        }
        "Relabel" => {
            let i = by(&v["issue"]).unwrap();
            let x = &mut s["issues"][i];
            let l = x["labels"].as_array_mut().unwrap();
            l.retain(|l| !v["take"].as_array().unwrap().contains(&l[0]));
            for n in v["put"].as_array().unwrap() { l.push(json!([n, "cccccc"])); }
            for n in v["put"].as_array().unwrap() { x["labelled"][n.as_str().unwrap()] = now.into(); }
            done(json!({ "ok": true }));
        }
        "Labelled" => {
            let nodes: Vec<Value> = v["issues"].as_array().unwrap().iter().map(|id| json!({ "id": id, "timelineItems": { "nodes": all[by(id).unwrap()]["labelled"].as_object().into_iter().flatten().map(|(n, at)| json!({ "createdAt": at, "label": { "name": n } })).collect::<Vec<_>>() } })).collect();
            return done(json!({ "nodes": nodes }))
        }
        "NewBoard" => {
            s["board"] = json!({ "title": v["title"], "url": "https://github.com/users/ann/projects/2", "options": [{ "id": "o1", "name": "Todo", "color": "GREEN" }, { "id": "o2", "name": "In Progress", "color": "YELLOW" }, { "id": "o3", "name": "Done", "color": "PURPLE" }] });
            let mut b = board(&s);
            b["views"] = json!({ "nodes": [{ "id": "view" }] });
            b["workflows"] = json!({ "nodes": [{ "id": "w1", "name": "Auto-add sub-issues to project" }, { "id": "w2", "name": "Item closed" }] });
            done(json!({ "createProjectV2": { "projectV2": b } }));
        }
        "Columns" => { let o: Vec<Value> = v["options"].as_array().unwrap().iter().enumerate().map(|(i, o)| json!({ "id": o["id"].as_str().map_or(format!("n{i}"), str::to_owned), "name": o["name"], "color": o["color"] })).collect(); s["board"]["options"] = o.into(); done(json!({ "ok": true })); }
        "View" | "NoSubtasks" => done(json!({ "ok": true })),
        n => fail(&format!("no such question: {n}")),
    }
    let new = format!("{at}.new");
    fs::write(&new, serde_json::to_string_pretty(&s).unwrap()).unwrap();
    fs::rename(new, at).unwrap();
}
