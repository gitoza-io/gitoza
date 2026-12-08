//! Auto-merge ticket frontmatter `comments` during rebase conflicts.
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

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Comment {
    pub author: String,
    pub timestamp: String,
    pub text: String,
}

#[derive(Debug, Default)]
pub struct AutoMergeResult {
    /// Ticket paths fully resolved (`git add`).
    pub fully_resolved: usize,
    /// Ticket paths rewritten with merged comments but still conflicted.
    pub partially_normalized: usize,
    /// Ticket paths skipped because base/yours/shared comments already match.
    pub skipped_identical: usize,
}

#[derive(Debug, PartialEq, Eq)]
enum TicketCommentMerge {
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

/// True for managed ticket markdown paths.
pub fn is_ticket_md_path(path: &str) -> bool {
    let p = path.replace('\\', "/");
    is_safe_repo_relative_path(&p)
        && p.starts_with(TICKETS_PREFIX)
        && p.ends_with(".md")
        && !p.contains("/.")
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
pub fn split_front_matter(content: &str) -> Option<(&str, &str)> {
    let rest = content
        .strip_prefix("---\n")
        .or_else(|| content.strip_prefix("---\r\n"))?;
    let (fm, body) = if let Some(i) = rest.find("\n---\n") {
        (&rest[..i], &rest[i + "\n---\n".len()..])
    } else if let Some(i) = rest.find("\n---\r\n") {
        (&rest[..i], &rest[i + "\n---\r\n".len()..])
    } else if let Some(rest2) = rest.strip_prefix("---\n") {
        // empty FM edge: "---\n---\n..."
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
        serde_yaml::from_str(fm_yaml).context("parse ticket frontmatter")?;
    let Some(map) = value.as_mapping() else {
        return Ok(vec![]);
    };
    Ok(comments_from_mapping(map))
}

fn comments_from_mapping(map: &serde_yaml::Mapping) -> Vec<Comment> {
    let Some(v) = map.get(&yaml_str_key("comments")) else {
        return vec![];
    };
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

/// Parse FM mapping, replace comments, emit full ticket document with original body.
pub fn normalize_ticket_with_comments(content: &str, comments: &[Comment]) -> Result<String> {
    let (fm_yaml, body) =
        split_front_matter(content).ok_or_else(|| anyhow!("missing ticket frontmatter"))?;
    let mut value: serde_yaml::Value = if fm_yaml.trim().is_empty() {
        serde_yaml::Value::Mapping(serde_yaml::Mapping::new())
    } else {
        serde_yaml::from_str(fm_yaml).context("parse ticket frontmatter for normalize")?
    };
    let map = value
        .as_mapping_mut()
        .ok_or_else(|| anyhow!("ticket frontmatter is not a mapping"))?;
    if comments.is_empty() {
        map.remove(&yaml_str_key("comments"));
    } else {
        map.insert(yaml_str_key("comments"), comments_to_yaml_value(comments));
    }
    emit_ticket_doc(&value, body)
}

fn emit_ticket_doc(fm_value: &serde_yaml::Value, body: &str) -> Result<String> {
    let mut yaml = serde_yaml::to_string(fm_value).context("serialize ticket frontmatter")?;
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

/// Run `git merge-file` on three normalized temps; returns `(merged_text, conflict_count)`.
/// `conflict_count == 0` means clean merge. Git uses exit status as conflict count (or 255).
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

/// Try comment-normalize + merge-file for one ticket path.
/// - `Resolved` — fully staged
/// - `Partial` — written with markers, still unmerged
/// - `SkippedIdentical` — comments already match; leave Git conflict alone
/// - `Err` — parse/merge failure; leave path untouched
async fn try_merge_one_ticket(
    repo_path: &Path,
    path: &str,
    base: &str,
    shared: &str,
    yours: &str,
) -> Result<TicketCommentMerge> {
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
        return Ok(TicketCommentMerge::SkippedIdentical);
    }

    let merged_comments =
        merge_comments_three_way(&base_comments, &yours_comments, &shared_comments);

    let norm_base = normalize_ticket_with_comments(base, &merged_comments)?;
    let norm_shared = normalize_ticket_with_comments(shared, &merged_comments)?;
    let norm_yours = normalize_ticket_with_comments(yours, &merged_comments)?;

    // merge-file: current=yours, base=base, other=shared(incoming)
    let (merged_text, conflicts) =
        merge_file_normalized(&norm_yours, &norm_base, &norm_shared).await?;

    let full = repo_path.join(path);
    if let Some(parent) = full.parent() {
        tokio::fs::create_dir_all(parent).await?;
    }
    tokio::fs::write(&full, &merged_text).await?;

    if conflicts == 0 {
        let add = git_run(repo_path, &["add", "--", path]).await?;
        if !add.success {
            return Err(anyhow!("git add failed for {path}: {}", add.output));
        }
        Ok(TicketCommentMerge::Resolved)
    } else {
        Ok(TicketCommentMerge::Partial)
    }
}

/// Auto-merge ticket comment conflicts for all unmerged ticket paths.
pub async fn auto_merge_ticket_comment_conflicts(repo_path: &Path) -> Result<AutoMergeResult> {
    let ls = sync_git::run::git_stdout(repo_path, &["ls-files", "-u"])
        .await
        .unwrap_or_default();
    let all_stages = parse_ls_files_unmerged(&ls);

    let mut candidates: BTreeSet<String> = BTreeSet::new();
    for path in all_stages.keys() {
        if is_ticket_md_path(path) {
            candidates.insert(path.clone());
        }
    }

    let mut result = AutoMergeResult::default();
    for path in candidates {
        let stages = all_stages.get(&path).cloned().unwrap_or_default();
        if !(stages.contains_key(&1) && stages.contains_key(&2) && stages.contains_key(&3)) {
            continue;
        }
        // Skip rename-style groupings (use same-path 3-stage content conflicts only).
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

        match try_merge_one_ticket(repo_path, &path, &base, &shared, &yours).await {
            Ok(TicketCommentMerge::Resolved) => result.fully_resolved += 1,
            Ok(TicketCommentMerge::Partial) => result.partially_normalized += 1,
            Ok(TicketCommentMerge::SkippedIdentical) => result.skipped_identical += 1,
            Err(_) => {
                // Leave Git's original conflict markers; UI can still resolve.
            }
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
    fn is_ticket_md_path_gate() {
        assert!(is_ticket_md_path(".gitoza/tasks/tickets/proj/T-1.md"));
        assert!(!is_ticket_md_path(".gitoza/test/cases/a.md"));
        assert!(!is_ticket_md_path(".gitoza/tasks/tickets/../x.md"));
        assert!(!is_ticket_md_path("/abs.md"));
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
        let ours = vec![c("A", "2024-01-01T00:00:00Z", "keep")]; // deleted gone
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
        // Comment YAML region should match after normalize (same serializer + same list).
        let strip_comments = |doc: &str| {
            let (fm, _) = split_front_matter(doc).unwrap();
            let v: serde_yaml::Value = serde_yaml::from_str(fm).unwrap();
            serde_yaml::to_string(v.as_mapping().unwrap().get(&yaml_str_key("comments")).unwrap())
                .unwrap()
        };
        assert_eq!(strip_comments(&nb), strip_comments(&no));
        assert_eq!(strip_comments(&no), strip_comments(&nt));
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
}
