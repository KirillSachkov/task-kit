//! The rules of tasks that several projects share: one text of the person's, a copy of it in each project, so that whoever opens the project finds them there.
//! Around the copy a project says what it has of its own. A project without the marks lives by its own rules and is left alone.
use crate::{settings::{Project, Settings}, system};
use anyhow::{Context, Result, bail};
use std::{fs, path::{Path, PathBuf}};

const FROM: &str = "<!-- tasks: common rules, change them in all projects together -->";
const TO: &str = "<!-- /tasks -->";
pub const PLACE: &str = "docs/agents/issue-tracker.md";

#[derive(PartialEq, Clone, Copy)]
pub enum State { Same, Other, Own, None, Away }

pub fn common(s: &Settings) -> Result<String> {
    let at = s.rules()?.with_context(|| l!("No common rules yet: name their file as “rules” in the file of task-kit where", "Общих правил пока нет: назови их файл в строке «rules» файла из task-kit where"))?;
    Ok(plain(&fs::read_to_string(&at).with_context(|| at.display().to_string())?))
}
fn plain(t: &str) -> String { t.replace("\r\n", "\n").trim().to_owned() }
fn file(p: &Project) -> Option<PathBuf> { p.folder().map(|f| f.join(PLACE)) }
/// Where the copy begins and ends in a text.
fn copy(t: &str) -> Option<(usize, usize)> { let a = t.find(FROM)? + FROM.len(); Some((a, a + t[a..].find(TO)?)) }

pub fn state(p: &Project, common: &str) -> State {
    let Some(at) = file(p) else { return State::Away };
    let Ok(t) = fs::read_to_string(at) else { return State::None };
    match copy(&t) { Some((a, b)) if plain(&t[a..b]) == common => State::Same, Some(_) => State::Other, None => State::Own }
}
/// Writes the common rules into a project: over the copy, or under the title of a file that has none.
pub fn put(p: &Project, common: &str) -> Result<PathBuf> {
    let at = file(p).with_context(|| { let n = &p.name; l!("“{n}” is not on this computer", "Проекта «{n}» нет на этом компьютере") })?;
    let new = with(&match fs::read_to_string(&at) { Ok(t) => t, Err(e) if e.kind() == std::io::ErrorKind::NotFound => "# Tasks\n".into(), Err(e) => return Err(e).with_context(|| at.display().to_string()) }, common, &at)?;
    fs::create_dir_all(at.parent().context("docs")?)?;
    system::write(&at, new.as_bytes())?;
    Ok(at)
}
fn with(t: &str, common: &str, at: &Path) -> Result<String> {
    let inner = format!("\n{common}\n");
    if let Some((a, b)) = copy(t) { return Ok(format!("{}{inner}{}", &t[..a], &t[b..])) }
    // Half of the marks is somebody's slip: a guess could swallow their text.
    if t.contains(FROM) || t.contains(TO) { let at = at.display(); bail!(l!("One of the two marks of the common rules is gone in {at}", "В {at} нет одной из двух отметок общих правил")) }
    let under = if t.starts_with("# ") { t.find('\n').map_or(t.len(), |i| i + 1) } else { 0 };
    let (head, rest) = (t[..under].trim_end(), t[under..].trim_start_matches(['\n', '\r']));
    let gap = if head.is_empty() { "" } else { "\n\n" };
    Ok(format!("{head}{gap}{FROM}{inner}{TO}\n{}{rest}", if rest.is_empty() { "" } else { "\n" }))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_copy_leaves_the_words_around_it() {
        let at = Path::new("x");
        let one = with("# Issues\n\nOurs.\n", "a", at).unwrap();
        assert_eq!(one, format!("# Issues\n\n{FROM}\na\n{TO}\n\nOurs.\n"));
        assert_eq!(with(&one, "b", at).unwrap(), one.replace("\na\n", "\nb\n"));
        assert_eq!(with("Ours.\n", "a", at).unwrap(), format!("{FROM}\na\n{TO}\n\nOurs.\n"));
        assert!(with(&one.replace(TO, ""), "b", at).is_err());
    }
}
