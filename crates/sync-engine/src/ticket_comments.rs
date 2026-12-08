//! Auto-merge frontmatter `comments` during rebase conflicts (tickets, cases, runs).
//!
//! Normalizes comments across base/ours/theirs, then runs `git merge-file` so
//! only real field/body conflicts reach the conflict UI.

use std::collections::{BTreeSet, HashMap};
use std::path::Path;

use anyhow::{anyhow, Context, Result};
use serde::{Deserialize, Serialize};
use sync_git::run::git_run;

use crate::conflict::{self, parse_ls_files_unmerged};
use crate::rebase::{git_show_index_stage, is_safe_repo_relative_path};

const TICKETS_PREFIX: &str = ".gitoza/tasks/tickets/";
const CASES_PREFIX: &str = ".gitoza/test/cases/";
const RUNS_PREFIX: &str = ".gitoza/test/runs/";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Comment {
    pub author: String,
    pub timestamp: String,
    pub text: String,
}

#[derive(Debug, Default)]
pub struct AutoMergeResult {
    /// Paths fully resolved (`git add`).
    pub fully_resolved: usize,
    /// Paths rewritten with merged comments but still conflicted.
    pub partially_normalized: usize,
    /// Paths skipped because base/yours/shared comments already match.
    pub skipped_identical: usize,
}

#[derive(Debug, PartialEq, Eq)]
enum CommentMergeOutcome {
    Resolved,
    Partial,
    SkippedIdentical,
}

fn comment_key(c: &Comment) -> (String, String, String) {
    (c.author.clone(), c.timestamp.clone(), c.text.clone())
}

fn comments_fingerprint(comments: &[Comment]) -> BTreeSet<(String, String, String)> {
    comments.iter().map(comment_key).collect()
}

/// Order-independent equality of comment identity sets.
pub fn comments_sets_equal(a: &[Comment], b: &[Comment]) -> bool {
    comments_fingerprint(a) == comments_fingerprint(b)
}

/// True when base, yours, and shared all carry the same comment set.
pub fn comments_three_way_identical(
    base: &[Comment],
    yours: &[Comment],
    shared: &[Comment],
) -> bool {
    comments_sets_equal(base, yours) && comments_sets_equal(base, shared)
}

/// Ticket markdown under `.gitoza/tasks/tickets/` (excludes `/.` segments).
pub fn is_ticket_md_path(path: &str) -> bool {
    let p = path.replace('\\', "/");
    is_safe_repo_relative_path(&p)
        && p.starts_with(TICKETS_PREFIX)
        && p.ends_with(".md")
        && !p.contains("/.")
}

/// Top-level FM `comments`: tickets, active cases, and run `head.md` (incl. archive heads).
pub fn is_top_level_comment_md_path(path: &str) -> bool {
    let p = path.replace('\\', "/");
    if !is_safe_repo_relative_path(&p) || !p.ends_with(".md") {
        return false;
    }
    if (p.starts_with(TICKETS_PREFIX) || p.starts_with(CASES_PREFIX)) && !p.contains("/.") {
        return true;
    }
    p.starts_with(RUNS_PREFIX) && p.ends_with("/head.md")
}

/// Run membership shard with nested `cases[].comments`.
pub fn is_run_cases_md_path(path: &str) -> bool {
    let p = path.replace('\\', "/");
    is_safe_repo_relative_path(&p) && p.starts_with(RUNS_PREFIX) && p.ends_with("/cases.md")
}

/// 3-way set merge of comments, then sort by timestamp (then author, text).
pub fn merge_comments_three_way(
    base: &[Comment],
    ours: &[Comment],
    theirs: &[Comment],
) -> Vec<Comment> {
    let base_set: BTreeSet<_> = base.iter().map(comment_key).collect();
    let ours_set: BTreeSet<_> = ours.iter().map(comment_key).collect();
    let theirs_set: BTreeSet<_> = theirs.iter().map(comment_key).collect();

    let added_ours: BTreeSet<_> = ours_set.difference(&base_set).cloned().collect();
    let added_theirs: BTreeSet<_> = theirs_set.difference(&base_set).cloned().collect();
    let deleted_ours: BTreeSet<_> = base_set.difference(&ours_set).cloned().collect();
    let deleted_theirs: BTreeSet<_> = base_set.difference(&theirs_set).cloned().collect();

    let mut result = base_set;
    for d in deleted_ours.iter().chain(deleted_theirs.iter()) {
        result.remove(d);
    }
    for a in added_ours.iter().chain(added_theirs.iter()) {
        result.insert(a.clone());
    }

    let mut by_key = HashMap::new();
    for c in base.iter().chain(ours.iter()).chain(theirs.iter()) {
        by_key.entry(comment_key(c)).or_insert_with(|| c.clone());
    }

    let mut out: Vec<Comment> = result
        .into_iter()
        .filter_map(|k| by_key.remove(&k))
        .collect();
    out.sort_by(|a, b| {
        a.timestamp
            .cmp(&b.timestamp)
            .then_with(|| a.author.cmp(&b.author))
            .then_with(|| a.text.cmp(&b.text))
    });
    out
}

/// Split `---\n` frontmatter / body. Returns `(fm_yaml, body)`.
///
/// Accepts a closing `---` with or without a trailing newline (git stdout helpers
/// often trim the blob, which breaks frontmatter-only run shards).
pub fn split_front_matter(content: &str) -> Option<(&str, &str)> {
    let rest = content
        .strip_prefix("---\n")
        .or_else(|| content.strip_prefix("---\r\n"))?;
    let (fm, body) = if let Some(i) = rest.find("\n---\n") {
        (&rest[..i], &rest[i + "\n---\n".len()..])
    } else if let Some(i) = rest.find("\n---\r\n") {
        (&rest[..i], &rest[i + "\n---\r\n".len()..])
    } else if let Some(fm) = rest.strip_suffix("\n---") {
        (fm, "")
    } else if let Some(fm) = rest.strip_suffix("\r\n---") {
        (fm, "")
    } else if rest == "---" {
        ("", "")
    } else if let Some(rest2) = rest.strip_prefix("---\n") {
        ("", rest2)
    } else {
        return None;
    };
    Some((fm, body))
}

fn yaml_str_key(k: &str) -> serde_yaml::Value {
    serde_yaml::Value::String(k.to_string())
}

pub fn parse_comments_from_fm_yaml(fm_yaml: &str) -> Result<Vec<Comment>> {
    if fm_yaml.trim().is_empty() {
        return Ok(vec![]);
    }
    let value: serde_yaml::Value =
        serde_yaml::from_str(fm_yaml).context("parse frontmatter")?;
    let Some(map) = value.as_mapping() else {
        return Ok(vec![]);
    };
    Ok(comments_from_mapping(map))
}

fn comments_from_mapping(map: &serde_yaml::Mapping) -> Vec<Comment> {
    let Some(v) = map.get(&yaml_str_key("comments")) else {
        return vec![];
    };
    comments_from_value(v)
}

fn comments_from_value(v: &serde_yaml::Value) -> Vec<Comment> {
    let serde_yaml::Value::Sequence(seq) = v else {
        return vec![];
    };
    seq.iter()
        .filter_map(|item| {
            let serde_yaml::Value::Mapping(m) = item else {
                return None;
            };
            let get = |k: &str| {
                m.get(&yaml_str_key(k))
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string())
            };
            let author = get("author").unwrap_or_default();
            let timestamp = get("timestamp").unwrap_or_default();
            let text = get("text").unwrap_or_default();
            if text.trim().is_empty() {
                return None;
            }
            Some(Comment {
                author,
                timestamp,
                text,
            })
        })
        .collect()
}

fn comments_to_yaml_value(comments: &[Comment]) -> serde_yaml::Value {
    serde_yaml::Value::Sequence(
        comments
            .iter()
            .map(|c| {
                let mut m = serde_yaml::Mapping::new();
                m.insert(yaml_str_key("author"), serde_yaml::Value::String(c.author.clone()));
                m.insert(
                    yaml_str_key("timestamp"),
                    serde_yaml::Value::String(c.timestamp.clone()),
                );
                m.insert(yaml_str_key("text"), serde_yaml::Value::String(c.text.clone()));
                serde_yaml::Value::Mapping(m)
            })
            .collect(),
    )
}

/// Must match rust-backend `MANAGED_FRONT_MATTER_KEYS` emit order (comments placement).
const MANAGED_FM_KEY_ORDER: &[&str] = &[
    "title",
    "tags",
    "type",
    "status",
    "priority",
    "approve_status",
    "approved_by",
    "approved_at",
    "requirement_ids",
    "requirement_id",
    "assigned_to",
    "reporter",
    // Deprecated ticket field: kept so merge drops `sprint:` on write (not emitted).
    "sprint",
    "release",
    "parent",
    "ticket_id",
    "release_id",
    "name",
    "project",
    "automated",
    "params",
    "comments",
    "updated_at",
    "updated_by",
    "archived_at",
    "archived_reason",
];

fn managed_key_index(name: &str) -> Option<usize> {
    MANAGED_FM_KEY_ORDER
        .iter()
        .position(|k| k.eq_ignore_ascii_case(name))
}

/// Set or remove `comments` without reshuffling other keys.
/// Existing key: update in place. Missing: insert at canonical position.
fn set_top_level_comments(map: &mut serde_yaml::Mapping, comments: &[Comment]) {
    let key = yaml_str_key("comments");
    if comments.is_empty() {
        map.remove(&key);
        return;
    }
    let val = comments_to_yaml_value(comments);
    if let Some(slot) = map.get_mut(&key) {
        // Avoid Mapping::insert — LinkedHashMap moves overwritten keys to the end.
        *slot = val;
        return;
    }
    insert_key_at_canonical_position(map, "comments", val);
}

fn insert_key_at_canonical_position(
    map: &mut serde_yaml::Mapping,
    name: &str,
    val: serde_yaml::Value,
) {
    let name_idx = managed_key_index(name).unwrap_or(usize::MAX);
    let entries: Vec<(serde_yaml::Value, serde_yaml::Value)> =
        map.iter().map(|(k, v)| (k.clone(), v.clone())).collect();
    let mut insert_at = entries.len();
    for (i, (k, _)) in entries.iter().enumerate() {
        let Some(ks) = k.as_str() else {
            continue;
        };
        match managed_key_index(ks) {
            Some(idx) if idx > name_idx => {
                insert_at = i;
                break;
            }
            Some(_) => {}
            None => {
                insert_at = i;
                break;
            }
        }
    }
    let mut rebuilt = serde_yaml::Mapping::new();
    for (i, (k, v)) in entries.into_iter().enumerate() {
        if i == insert_at {
            rebuilt.insert(yaml_str_key(name), val.clone());
        }
        rebuilt.insert(k, v);
    }
    if insert_at == rebuilt.len() {
        // append (insert_at pointed past last entry)
        rebuilt.insert(yaml_str_key(name), val);
    }
    *map = rebuilt;
}

/// Nested case row: update comments in place, or append if missing.
fn set_case_row_comments(map: &mut serde_yaml::Mapping, comments: &[Comment]) {
    let key = yaml_str_key("comments");
    if comments.is_empty() {
        map.remove(&key);
        return;
    }
    let val = comments_to_yaml_value(comments);
    if let Some(slot) = map.get_mut(&key) {
        *slot = val;
    } else {
        map.insert(key, val);
    }
}

/// Parse FM mapping, replace top-level comments, emit full document with original body.
pub fn normalize_ticket_with_comments(content: &str, comments: &[Comment]) -> Result<String> {
    let (fm_yaml, body) =
        split_front_matter(content).ok_or_else(|| anyhow!("missing frontmatter"))?;
    let mut value: serde_yaml::Value = if fm_yaml.trim().is_empty() {
        serde_yaml::Value::Mapping(serde_yaml::Mapping::new())
    } else {
        serde_yaml::from_str(fm_yaml).context("parse frontmatter for normalize")?
    };
    let map = value
        .as_mapping_mut()
        .ok_or_else(|| anyhow!("frontmatter is not a mapping"))?;
    set_top_level_comments(map, comments);
    emit_frontmatter_doc(&value, body)
}

fn emit_frontmatter_doc(fm_value: &serde_yaml::Value, body: &str) -> Result<String> {
    let mut yaml = serde_yaml::to_string(fm_value).context("serialize frontmatter")?;
    if let Some(stripped) = yaml.strip_prefix("---\n") {
        yaml = stripped.to_string();
    }
    if !yaml.ends_with('\n') {
        yaml.push('\n');
    }
    let body = body.trim_start_matches('\n');
    if body.is_empty() {
        Ok(format!("---\n{yaml}---\n"))
    } else {
        let body = body.strip_suffix('\n').unwrap_or(body);
        Ok(format!("---\n{yaml}---\n\n{body}\n"))
    }
}

/// Map `file_path` → comments from a run `cases.md` frontmatter document.
pub fn case_comments_by_file_path(content: &str) -> Result<HashMap<String, Vec<Comment>>> {
    let fm_yaml = split_front_matter(content)
        .map(|(fm, _)| fm)
        .unwrap_or("");
    if fm_yaml.trim().is_empty() {
        return Ok(HashMap::new());
    }
    let value: serde_yaml::Value =
        serde_yaml::from_str(fm_yaml).context("parse cases.md frontmatter")?;
    let Some(map) = value.as_mapping() else {
        return Ok(HashMap::new());
    };
    let mut out = HashMap::new();
    let Some(cases) = map.get(&yaml_str_key("cases")).and_then(|v| v.as_sequence()) else {
        return Ok(out);
    };
    for item in cases {
        let Some(m) = item.as_mapping() else {
            continue;
        };
        let Some(fp) = m.get(&yaml_str_key("file_path")).and_then(|v| v.as_str()) else {
            continue;
        };
        out.insert(fp.to_string(), comments_from_mapping(m));
    }
    Ok(out)
}

fn apply_merged_case_comments(
    map: &mut serde_yaml::Mapping,
    merged_by_path: &HashMap<String, Vec<Comment>>,
) {
    let Some(cases_val) = map.get_mut(&yaml_str_key("cases")) else {
        return;
    };
    let Some(seq) = cases_val.as_sequence_mut() else {
        return;
    };
    for item in seq.iter_mut() {
        let Some(m) = item.as_mapping_mut() else {
            continue;
        };
        let Some(fp) = m
            .get(&yaml_str_key("file_path"))
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
        else {
            continue;
        };
        let comments = merged_by_path.get(&fp).cloned().unwrap_or_default();
        set_case_row_comments(m, &comments);
    }
}

/// Rewrite nested `cases[].comments` on one side; leave membership/other fields alone.
pub fn normalize_cases_md_with_comments(
    content: &str,
    merged_by_path: &HashMap<String, Vec<Comment>>,
) -> Result<String> {
    let (fm_yaml, body) =
        split_front_matter(content).ok_or_else(|| anyhow!("missing cases.md frontmatter"))?;
    let mut value: serde_yaml::Value = if fm_yaml.trim().is_empty() {
        serde_yaml::Value::Mapping(serde_yaml::Mapping::new())
    } else {
        serde_yaml::from_str(fm_yaml).context("parse cases.md for normalize")?
    };
    let map = value
        .as_mapping_mut()
        .ok_or_else(|| anyhow!("cases.md frontmatter is not a mapping"))?;
    apply_merged_case_comments(map, merged_by_path);
    emit_frontmatter_doc(&value, body)
}

/// 3-way merge nested case comments keyed by `file_path`.
pub fn merge_nested_case_comments(
    base: &HashMap<String, Vec<Comment>>,
    yours: &HashMap<String, Vec<Comment>>,
    shared: &HashMap<String, Vec<Comment>>,
) -> HashMap<String, Vec<Comment>> {
    let mut keys = BTreeSet::new();
    keys.extend(base.keys().cloned());
    keys.extend(yours.keys().cloned());
    keys.extend(shared.keys().cloned());
    let empty: Vec<Comment> = vec![];
    let mut out = HashMap::new();
    for fp in keys {
        let merged = merge_comments_three_way(
            base.get(&fp).unwrap_or(&empty),
            yours.get(&fp).unwrap_or(&empty),
            shared.get(&fp).unwrap_or(&empty),
        );
        if !merged.is_empty() {
            out.insert(fp, merged);
        } else {
            out.insert(fp, vec![]);
        }
    }
    out
}

fn nested_comments_three_way_identical(
    base: &HashMap<String, Vec<Comment>>,
    yours: &HashMap<String, Vec<Comment>>,
    shared: &HashMap<String, Vec<Comment>>,
) -> bool {
    let mut keys = BTreeSet::new();
    keys.extend(base.keys().cloned());
    keys.extend(yours.keys().cloned());
    keys.extend(shared.keys().cloned());
    let empty: Vec<Comment> = vec![];
    for fp in keys {
        if !comments_three_way_identical(
            base.get(&fp).unwrap_or(&empty),
            yours.get(&fp).unwrap_or(&empty),
            shared.get(&fp).unwrap_or(&empty),
        ) {
            return false;
        }
    }
    true
}

/// Run `git merge-file` on three normalized temps; returns `(merged_text, conflict_count)`.
pub async fn merge_file_normalized(
    ours: &str,
    base: &str,
    theirs: &str,
) -> Result<(String, i32)> {
    let dir = tempfile::tempdir().context("tempdir for merge-file")?;
    let ours_path = dir.path().join("ours.md");
    let base_path = dir.path().join("base.md");
    let theirs_path = dir.path().join("theirs.md");
    tokio::fs::write(&ours_path, ours).await?;
    tokio::fs::write(&base_path, base).await?;
    tokio::fs::write(&theirs_path, theirs).await?;

    let mut cmd = tokio::process::Command::new("git");
    cmd.args([
        "merge-file",
        "-L",
        "yours",
        "-L",
        "base",
        "-L",
        "incoming",
        ours_path.to_str().unwrap(),
        base_path.to_str().unwrap(),
        theirs_path.to_str().unwrap(),
    ]);
    let out = cmd.output().await.context("run git merge-file")?;
    let code = out.status.code().unwrap_or(255);
    let merged = tokio::fs::read_to_string(&ours_path)
        .await
        .context("read merge-file result")?;
    if code == 255 {
        let err = String::from_utf8_lossy(&out.stderr);
        return Err(anyhow!("git merge-file failed: {}", err.trim()));
    }
    Ok((merged, code))
}

async fn write_merge_result(
    repo_path: &Path,
    path: &str,
    merged_text: &str,
    conflicts: i32,
) -> Result<CommentMergeOutcome> {
    let full = repo_path.join(path);
    if let Some(parent) = full.parent() {
        tokio::fs::create_dir_all(parent).await?;
    }
    tokio::fs::write(&full, merged_text).await?;
    if conflicts == 0 {
        let add = git_run(repo_path, &["add", "--", path]).await?;
        if !add.success {
            return Err(anyhow!("git add failed for {path}: {}", add.output));
        }
        Ok(CommentMergeOutcome::Resolved)
    } else {
        Ok(CommentMergeOutcome::Partial)
    }
}

async fn try_merge_top_level_comments(
    repo_path: &Path,
    path: &str,
    base: &str,
    shared: &str,
    yours: &str,
) -> Result<CommentMergeOutcome> {
    let base_comments = parse_comments_from_fm_yaml(
        split_front_matter(base)
            .map(|(fm, _)| fm)
            .unwrap_or(""),
    )?;
    let shared_comments = parse_comments_from_fm_yaml(
        split_front_matter(shared)
            .map(|(fm, _)| fm)
            .unwrap_or(""),
    )?;
    let yours_comments = parse_comments_from_fm_yaml(
        split_front_matter(yours)
            .map(|(fm, _)| fm)
            .unwrap_or(""),
    )?;

    if comments_three_way_identical(&base_comments, &yours_comments, &shared_comments) {
        return Ok(CommentMergeOutcome::SkippedIdentical);
    }

    let merged_comments =
        merge_comments_three_way(&base_comments, &yours_comments, &shared_comments);

    let norm_base = normalize_ticket_with_comments(base, &merged_comments)?;
    let norm_shared = normalize_ticket_with_comments(shared, &merged_comments)?;
    let norm_yours = normalize_ticket_with_comments(yours, &merged_comments)?;

    let (merged_text, conflicts) =
        merge_file_normalized(&norm_yours, &norm_base, &norm_shared).await?;
    write_merge_result(repo_path, path, &merged_text, conflicts).await
}

async fn try_merge_nested_cases_md(
    repo_path: &Path,
    path: &str,
    base: &str,
    shared: &str,
    yours: &str,
) -> Result<CommentMergeOutcome> {
    let base_map = case_comments_by_file_path(base)?;
    let shared_map = case_comments_by_file_path(shared)?;
    let yours_map = case_comments_by_file_path(yours)?;

    if nested_comments_three_way_identical(&base_map, &yours_map, &shared_map) {
        return Ok(CommentMergeOutcome::SkippedIdentical);
    }

    let merged = merge_nested_case_comments(&base_map, &yours_map, &shared_map);
    let norm_base = normalize_cases_md_with_comments(base, &merged)?;
    let norm_shared = normalize_cases_md_with_comments(shared, &merged)?;
    let norm_yours = normalize_cases_md_with_comments(yours, &merged)?;

    let (merged_text, conflicts) =
        merge_file_normalized(&norm_yours, &norm_base, &norm_shared).await?;
    write_merge_result(repo_path, path, &merged_text, conflicts).await
}

/// Auto-merge frontmatter comment conflicts for tickets, cases, and run shards.
pub async fn auto_merge_ticket_comment_conflicts(repo_path: &Path) -> Result<AutoMergeResult> {
    let ls = sync_git::run::git_stdout(repo_path, &["ls-files", "-u"])
        .await
        .unwrap_or_default();
    let all_stages = parse_ls_files_unmerged(&ls);

    let mut candidates: BTreeSet<String> = BTreeSet::new();
    for path in all_stages.keys() {
        if is_top_level_comment_md_path(path) || is_run_cases_md_path(path) {
            candidates.insert(path.clone());
        }
    }

    let mut result = AutoMergeResult::default();
    for path in candidates {
        let stages = all_stages.get(&path).cloned().unwrap_or_default();
        if !(stages.contains_key(&1) && stages.contains_key(&2) && stages.contains_key(&3)) {
            continue;
        }
        let (s2, s3) = conflict::stage_paths_for_content(&path, &all_stages);
        if s2.as_deref() != Some(path.as_str()) || s3.as_deref() != Some(path.as_str()) {
            continue;
        }

        let Some(base) = git_show_index_stage(repo_path, 1, &path).await else {
            continue;
        };
        let Some(shared) = git_show_index_stage(repo_path, 2, &path).await else {
            continue;
        };
        let Some(yours) = git_show_index_stage(repo_path, 3, &path).await else {
            continue;
        };

        let outcome = if is_run_cases_md_path(&path) {
            try_merge_nested_cases_md(repo_path, &path, &base, &shared, &yours).await
        } else {
            try_merge_top_level_comments(repo_path, &path, &base, &shared, &yours).await
        };

        match outcome {
            Ok(CommentMergeOutcome::Resolved) => result.fully_resolved += 1,
            Ok(CommentMergeOutcome::Partial) => result.partially_normalized += 1,
            Ok(CommentMergeOutcome::SkippedIdentical) => result.skipped_identical += 1,
            Err(_) => {}
        }
    }
    Ok(result)
}

/// Convenience: run auto-merge then [`crate::rebase::read_conflicts`].
pub async fn read_conflicts_after_auto_merge(
    repo_path: &Path,
) -> Result<(Vec<String>, Vec<crate::types::ConflictFile>)> {
    let _ = auto_merge_ticket_comment_conflicts(repo_path).await?;
    crate::rebase::read_conflicts(repo_path).await
}

#[cfg(test)]
mod tests {
    use super::*;

    fn c(author: &str, ts: &str, text: &str) -> Comment {
        Comment {
            author: author.to_string(),
            timestamp: ts.to_string(),
            text: text.to_string(),
        }
    }

    #[test]
    fn split_front_matter_accepts_closing_fence_without_trailing_newline() {
        let doc = "---\nrun_id: R-1\ntitle: Run\n---";
        let (fm, body) = split_front_matter(doc).expect("split");
        assert!(fm.contains("run_id: R-1"));
        assert!(body.is_empty());
        let with_comments = "---\nrun_id: R-1\ncomments:\n- author: A\n  timestamp: t\n  text: hi\n---";
        let comments = parse_comments_from_fm_yaml(
            split_front_matter(with_comments).unwrap().0,
        )
        .unwrap();
        assert_eq!(comments.len(), 1);
    }

    #[test]
    fn path_gates_tickets_cases_run_head_and_cases_md() {
        assert!(is_ticket_md_path(".gitoza/tasks/tickets/proj/T-1.md"));
        assert!(is_top_level_comment_md_path(
            ".gitoza/tasks/tickets/proj/T-1.md"
        ));
        assert!(is_top_level_comment_md_path(
            ".gitoza/test/cases/proj/C-1.md"
        ));
        assert!(is_top_level_comment_md_path(
            ".gitoza/test/runs/R-1/head.md"
        ));
        assert!(is_top_level_comment_md_path(
            ".gitoza/test/runs/.archive/R-1/head.md"
        ));
        assert!(is_run_cases_md_path(".gitoza/test/runs/R-1/cases.md"));
        assert!(is_run_cases_md_path(
            ".gitoza/test/runs/.archive/R-1/cases.md"
        ));

        assert!(!is_top_level_comment_md_path(".gitoza/wiki/page.md"));
        assert!(!is_top_level_comment_md_path(".gitoza/test/cases/.archive/x.md"));
        assert!(!is_top_level_comment_md_path(".gitoza/test/runs/R-1/results.md"));
        assert!(!is_run_cases_md_path(".gitoza/test/runs/R-1/head.md"));
        assert!(!is_ticket_md_path(".gitoza/test/cases/a.md"));
        assert!(!is_top_level_comment_md_path("/abs.md"));
    }

    #[test]
    fn comments_three_way_identical_order_independent() {
        let a = vec![
            c("A", "2024-01-01T00:00:00Z", "x"),
            c("B", "2024-01-02T00:00:00Z", "y"),
        ];
        let b = vec![
            c("B", "2024-01-02T00:00:00Z", "y"),
            c("A", "2024-01-01T00:00:00Z", "x"),
        ];
        let empty: Vec<Comment> = vec![];
        assert!(comments_three_way_identical(&a, &b, &a));
        assert!(comments_three_way_identical(&empty, &empty, &empty));
        assert!(!comments_three_way_identical(
            &a,
            &a,
            &[c("A", "2024-01-01T00:00:00Z", "x")]
        ));
    }

    #[test]
    fn merge_both_sides_add_keeps_both_sorted() {
        let base = vec![c("A", "2024-01-01T00:00:00Z", "first")];
        let ours = vec![
            c("A", "2024-01-01T00:00:00Z", "first"),
            c("A", "2024-01-02T00:00:00Z", "ours"),
        ];
        let theirs = vec![
            c("A", "2024-01-01T00:00:00Z", "first"),
            c("B", "2024-01-01T12:00:00Z", "theirs"),
        ];
        let merged = merge_comments_three_way(&base, &ours, &theirs);
        assert_eq!(
            merged,
            vec![
                c("A", "2024-01-01T00:00:00Z", "first"),
                c("B", "2024-01-01T12:00:00Z", "theirs"),
                c("A", "2024-01-02T00:00:00Z", "ours"),
            ]
        );
    }

    #[test]
    fn merge_delete_honored_with_other_add() {
        let base = vec![
            c("A", "2024-01-01T00:00:00Z", "keep"),
            c("A", "2024-01-02T00:00:00Z", "gone"),
        ];
        let ours = vec![c("A", "2024-01-01T00:00:00Z", "keep")];
        let theirs = vec![
            c("A", "2024-01-01T00:00:00Z", "keep"),
            c("A", "2024-01-02T00:00:00Z", "gone"),
            c("B", "2024-01-03T00:00:00Z", "new"),
        ];
        let merged = merge_comments_three_way(&base, &ours, &theirs);
        assert_eq!(
            merged,
            vec![
                c("A", "2024-01-01T00:00:00Z", "keep"),
                c("B", "2024-01-03T00:00:00Z", "new"),
            ]
        );
    }

    #[test]
    fn merge_identical_add_dedupes() {
        let base: Vec<Comment> = vec![];
        let ours = vec![c("A", "2024-01-01T00:00:00Z", "same")];
        let theirs = vec![c("A", "2024-01-01T00:00:00Z", "same")];
        let merged = merge_comments_three_way(&base, &ours, &theirs);
        assert_eq!(merged, vec![c("A", "2024-01-01T00:00:00Z", "same")]);
    }

    #[test]
    fn nested_case_comment_merge_same_and_different_cases() {
        let fp = ".gitoza/test/cases/p/C-1.md";
        let fp2 = ".gitoza/test/cases/p/C-2.md";
        let mut base = HashMap::new();
        base.insert(fp.to_string(), vec![c("A", "2024-01-01T00:00:00Z", "first")]);
        base.insert(fp2.to_string(), vec![]);

        let mut yours = HashMap::new();
        yours.insert(
            fp.to_string(),
            vec![
                c("A", "2024-01-01T00:00:00Z", "first"),
                c("A", "2024-01-02T00:00:00Z", "ours"),
            ],
        );
        yours.insert(fp2.to_string(), vec![c("A", "2024-01-02T00:00:00Z", "on2")]);

        let mut shared = HashMap::new();
        shared.insert(
            fp.to_string(),
            vec![
                c("A", "2024-01-01T00:00:00Z", "first"),
                c("B", "2024-01-01T12:00:00Z", "theirs"),
            ],
        );
        shared.insert(fp2.to_string(), vec![]);

        let merged = merge_nested_case_comments(&base, &yours, &shared);
        assert_eq!(
            merged.get(fp).unwrap(),
            &vec![
                c("A", "2024-01-01T00:00:00Z", "first"),
                c("B", "2024-01-01T12:00:00Z", "theirs"),
                c("A", "2024-01-02T00:00:00Z", "ours"),
            ]
        );
        assert_eq!(
            merged.get(fp2).unwrap(),
            &vec![c("A", "2024-01-02T00:00:00Z", "on2")]
        );
        assert!(!nested_comments_three_way_identical(&base, &yours, &shared));
        assert!(nested_comments_three_way_identical(&base, &base, &base));
    }

    #[test]
    fn normalize_cases_md_rewrites_nested_comments() {
        let base = "---\nrun_id: R-1\ncases:\n- file_path: a.md\n  case_id: C1\n  comments:\n  - author: A\n    timestamp: 2024-01-01T00:00:00Z\n    text: first\n---\n";
        let mut merged = HashMap::new();
        merged.insert(
            "a.md".to_string(),
            vec![
                c("A", "2024-01-01T00:00:00Z", "first"),
                c("B", "2024-01-02T00:00:00Z", "second"),
            ],
        );
        let out = normalize_cases_md_with_comments(base, &merged).unwrap();
        let map = case_comments_by_file_path(&out).unwrap();
        assert_eq!(map.get("a.md").unwrap().len(), 2);
    }

    #[test]
    fn normalize_makes_comment_blocks_identical() {
        let base = "---\ntitle: T\nstatus: open\ncomments:\n- author: A\n  timestamp: 2024-01-01T00:00:00Z\n  text: first\n---\n\nBody\n";
        let ours = "---\ntitle: T\nstatus: open\ncomments:\n- author: A\n  timestamp: 2024-01-01T00:00:00Z\n  text: first\n- author: A\n  timestamp: 2024-01-02T00:00:00Z\n  text: ours\n---\n\nBody\n";
        let theirs = "---\ntitle: T\nstatus: open\ncomments:\n- author: A\n  timestamp: 2024-01-01T00:00:00Z\n  text: first\n- author: B\n  timestamp: 2024-01-01T12:00:00Z\n  text: theirs\n---\n\nBody\n";

        let merged = merge_comments_three_way(
            &parse_comments_from_fm_yaml(split_front_matter(base).unwrap().0).unwrap(),
            &parse_comments_from_fm_yaml(split_front_matter(ours).unwrap().0).unwrap(),
            &parse_comments_from_fm_yaml(split_front_matter(theirs).unwrap().0).unwrap(),
        );
        let nb = normalize_ticket_with_comments(base, &merged).unwrap();
        let no = normalize_ticket_with_comments(ours, &merged).unwrap();
        let nt = normalize_ticket_with_comments(theirs, &merged).unwrap();

        let cb = parse_comments_from_fm_yaml(split_front_matter(&nb).unwrap().0).unwrap();
        let co = parse_comments_from_fm_yaml(split_front_matter(&no).unwrap().0).unwrap();
        let ct = parse_comments_from_fm_yaml(split_front_matter(&nt).unwrap().0).unwrap();
        assert!(comments_sets_equal(&cb, &co));
        assert!(comments_sets_equal(&co, &ct));
        let strip_comments = |doc: &str| {
            let (fm, _) = split_front_matter(doc).unwrap();
            let v: serde_yaml::Value = serde_yaml::from_str(fm).unwrap();
            serde_yaml::to_string(v.as_mapping().unwrap().get(&yaml_str_key("comments")).unwrap())
                .unwrap()
        };
        assert_eq!(strip_comments(&nb), strip_comments(&no));
        assert_eq!(strip_comments(&no), strip_comments(&nt));
    }

    #[test]
    fn normalize_preserves_non_comment_key_order() {
        // Deliberately non-canonical / non-alphabetical managed order.
        let doc = "---\nstatus: open\ntitle: T\npriority: high\nai_only: x\n---\n\nBody\n";
        let out = normalize_ticket_with_comments(
            doc,
            &[c("A", "2024-01-01T00:00:00Z", "hi")],
        )
        .unwrap();
        let (fm, _) = split_front_matter(&out).unwrap();
        let keys: Vec<&str> = fm
            .lines()
            .filter_map(|l| {
                if l.starts_with(' ') || l.starts_with('-') {
                    return None;
                }
                l.split(':').next()
            })
            .collect();
        assert_eq!(
            keys,
            vec!["status", "title", "priority", "comments", "ai_only"]
        );

        // Updating an existing comments key must not move it.
        let with_comments = "---\nstatus: open\ncomments:\n- author: A\n  timestamp: t\n  text: old\ntitle: T\n---\n\nBody\n";
        let out2 = normalize_ticket_with_comments(
            with_comments,
            &[c("B", "2024-01-02T00:00:00Z", "new")],
        )
        .unwrap();
        let (fm2, _) = split_front_matter(&out2).unwrap();
        let keys2: Vec<&str> = fm2
            .lines()
            .filter_map(|l| {
                if l.starts_with(' ') || l.starts_with('-') {
                    return None;
                }
                l.split(':').next()
            })
            .collect();
        assert_eq!(keys2, vec!["status", "comments", "title"]);
        assert!(fm2.contains("text: new"));
    }

    #[tokio::test]
    async fn merge_file_comment_only_is_clean() {
        let base = "---\ntitle: T\nstatus: open\n---\n\nBody\n";
        let ours = "---\ntitle: T\nstatus: open\ncomments:\n- author: A\n  timestamp: 2024-01-02T00:00:00Z\n  text: ours\n---\n\nBody\n";
        let theirs = "---\ntitle: T\nstatus: open\ncomments:\n- author: B\n  timestamp: 2024-01-01T12:00:00Z\n  text: theirs\n---\n\nBody\n";
        let merged = merge_comments_three_way(
            &parse_comments_from_fm_yaml(split_front_matter(base).unwrap().0).unwrap(),
            &parse_comments_from_fm_yaml(split_front_matter(ours).unwrap().0).unwrap(),
            &parse_comments_from_fm_yaml(split_front_matter(theirs).unwrap().0).unwrap(),
        );
        let nb = normalize_ticket_with_comments(base, &merged).unwrap();
        let no = normalize_ticket_with_comments(ours, &merged).unwrap();
        let nt = normalize_ticket_with_comments(theirs, &merged).unwrap();
        let (out, conflicts) = merge_file_normalized(&no, &nb, &nt).await.unwrap();
        assert_eq!(conflicts, 0, "out={out}");
        let comments = parse_comments_from_fm_yaml(split_front_matter(&out).unwrap().0).unwrap();
        assert_eq!(comments.len(), 2);
    }

    #[tokio::test]
    async fn merge_file_nested_cases_md_comments_clean() {
        let base = "---\nrun_id: R-1\ncases:\n- file_path: a.md\n  case_id: C1\n---\n";
        let yours = "---\nrun_id: R-1\ncases:\n- file_path: a.md\n  case_id: C1\n  comments:\n  - author: A\n    timestamp: 2024-01-02T00:00:00Z\n    text: ours\n---\n";
        let shared = "---\nrun_id: R-1\ncases:\n- file_path: a.md\n  case_id: C1\n  comments:\n  - author: B\n    timestamp: 2024-01-01T12:00:00Z\n    text: theirs\n---\n";
        let merged = merge_nested_case_comments(
            &case_comments_by_file_path(base).unwrap(),
            &case_comments_by_file_path(yours).unwrap(),
            &case_comments_by_file_path(shared).unwrap(),
        );
        let nb = normalize_cases_md_with_comments(base, &merged).unwrap();
        let no = normalize_cases_md_with_comments(yours, &merged).unwrap();
        let nt = normalize_cases_md_with_comments(shared, &merged).unwrap();
        let (out, conflicts) = merge_file_normalized(&no, &nb, &nt).await.unwrap();
        assert_eq!(conflicts, 0, "out={out}");
        let map = case_comments_by_file_path(&out).unwrap();
        assert_eq!(map.get("a.md").unwrap().len(), 2);
    }
}
