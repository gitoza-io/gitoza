//! Local JUnit results viewer: per-slug results root prefs + filesystem tree + parse-on-demand.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Component, Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::automation_cache;
use crate::junit_parser::{self, ParsedJUnitStats, ParsedTestCase};
use crate::local_sync_paths;
use crate::models::{
    AutomationResultDetailResponse, JunitCaseSummaryRow, JunitFileSummary, JunitNodeStats,
    JunitResultsRootResponse, JunitSuiteSummary, JunitTreeNode,
};
use crate::project_sync_config;
use crate::AppState;

const ROOTS_DIR: &str = "junit_results_roots";

#[derive(Debug, Clone, Serialize, Deserialize)]
struct ResultsRootProfile {
    path: String,
}

fn roots_dir(state: &AppState) -> PathBuf {
    state.config_dir.join(ROOTS_DIR)
}

fn profile_path(state: &AppState, repo_slug: &str) -> PathBuf {
    roots_dir(state).join(format!("{}.json", repo_slug.trim()))
}

fn write_json_atomic(path: &Path, contents: &str) -> Result<(), String> {
    let dir = path
        .parent()
        .ok_or_else(|| "Invalid junit results root profile location".to_string())?;
    fs::create_dir_all(dir).map_err(|e| format!("Failed to create junit results roots dir: {e}"))?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, contents).map_err(|e| format!("Failed to write {}: {e}", tmp.display()))?;
    fs::rename(&tmp, path).map_err(|e| format!("Failed to rename {}: {e}", path.display()))?;
    Ok(())
}

pub fn load_saved_results_root(state: &AppState, repo_slug: &str) -> Option<String> {
    let path = profile_path(state, repo_slug);
    let raw = fs::read_to_string(path).ok()?;
    let profile: ResultsRootProfile = serde_json::from_str(&raw).ok()?;
    let trimmed = profile.path.trim();
    if trimmed.is_empty() {
        return None;
    }
    Some(trimmed.to_string())
}

pub fn save_results_root(state: &AppState, repo_slug: &str, path: &str) -> Result<(), String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("results root path must not be empty".to_string());
    }
    let pb = PathBuf::from(trimmed);
    if !pb.is_dir() {
        return Err(format!("Not a directory: {trimmed}"));
    }
    let out = serde_json::to_string_pretty(&ResultsRootProfile {
        path: trimmed.to_string(),
    })
    .map_err(|e| format!("Failed to serialize junit results root: {e}"))?;
    write_json_atomic(&profile_path(state, repo_slug), &out)
}

pub fn clear_results_root(state: &AppState, repo_slug: &str) -> Result<(), String> {
    let path = profile_path(state, repo_slug);
    if !path.exists() {
        return Ok(());
    }
    fs::remove_file(&path).map_err(|e| {
        format!(
            "Failed to remove junit results root profile {}: {e}",
            path.display()
        )
    })
}

fn stats_from_parsed(s: &ParsedJUnitStats) -> JunitNodeStats {
    JunitNodeStats {
        total: s.total,
        passed: s.passed,
        failed: s.failed,
        skipped: s.skipped,
        error: s.error,
    }
}

fn is_junit_xml_name(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    lower.ends_with(".xml")
}

fn is_html_name(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    lower.ends_with(".html") || lower.ends_with(".htm")
}

fn validate_relative_path(rel: &str) -> Result<(), String> {
    let rel = rel.trim();
    if rel.is_empty() {
        return Ok(());
    }
    if rel.contains('\\') {
        return Err("Invalid path: backslash not allowed".to_string());
    }
    let pb = Path::new(rel);
    for c in pb.components() {
        match c {
            Component::Normal(_) => {}
            Component::CurDir => {}
            _ => return Err("Invalid path: traversal not allowed".to_string()),
        }
    }
    Ok(())
}

fn resolve_under_root(root: &Path, rel: &str) -> Result<PathBuf, String> {
    validate_relative_path(rel)?;
    let joined = if rel.trim().is_empty() {
        root.to_path_buf()
    } else {
        root.join(rel.trim())
    };
    let root_canon = root
        .canonicalize()
        .map_err(|e| format!("Failed to resolve results root {}: {e}", root.display()))?;
    let joined_canon = if joined.exists() {
        joined
            .canonicalize()
            .map_err(|e| format!("Failed to resolve path {}: {e}", joined.display()))?
    } else {
        return Err(format!("Path not found: {}", joined.display()));
    };
    if !joined_canon.starts_with(&root_canon) {
        return Err("Path escapes results root".to_string());
    }
    Ok(joined_canon)
}

/// Infer default results root from Storage Sync local path or the download cache.
pub fn infer_results_root(state: &AppState, repo_slug: &str) -> Option<PathBuf> {
    let repo_path = crate::resolve_repo_path(state, Some(repo_slug)).ok()?;
    let cfg = project_sync_config::load_project_sync_config(&repo_path);
    let provider = cfg.provider_type_normalized();

    if provider == "local_path" {
        if let Some(assets) = local_sync_paths::effective_local_assets_path(state, repo_slug, &cfg)
        {
            let candidate = assets.join(repo_slug.trim()).join("test_results");
            if candidate.is_dir() {
                return Some(candidate);
            }
        }
    }

    // S3, unconfigured, or local_path without test_results yet: download cache.
    let _ = automation_cache::ensure_cache_dir(state, repo_slug);
    Some(automation_cache::cache_dir(state, repo_slug))
}

pub fn get_results_root(state: &AppState, repo_slug: &str) -> JunitResultsRootResponse {
    let storage_path =
        infer_results_root(state, repo_slug).map(|p| p.to_string_lossy().into_owned());

    if let Some(saved) = load_saved_results_root(state, repo_slug) {
        let pb = PathBuf::from(&saved);
        if pb.is_dir() {
            return JunitResultsRootResponse {
                path: Some(saved),
                inferred: false,
                storage_path,
            };
        }
    }
    JunitResultsRootResponse {
        path: storage_path.clone(),
        inferred: storage_path.is_some(),
        storage_path,
    }
}

fn require_root(state: &AppState, repo_slug: &str) -> Result<PathBuf, String> {
    let resp = get_results_root(state, repo_slug);
    let Some(path) = resp.path.filter(|p| !p.trim().is_empty()) else {
        return Err("No JUnit results folder configured. Open a local folder first.".to_string());
    };
    let pb = PathBuf::from(&path);
    if !pb.is_dir() {
        return Err(format!("Results folder not found: {path}"));
    }
    Ok(pb)
}

fn list_dir_children(
    root: &Path,
    rel_dir: &str,
    include_html: bool,
) -> Result<Vec<JunitTreeNode>, String> {
    let abs = resolve_under_root(root, rel_dir)?;
    if !abs.is_dir() {
        return Err(format!("Not a directory: {}", abs.display()));
    }
    let mut entries: Vec<_> = fs::read_dir(&abs)
        .map_err(|e| format!("Failed to read {}: {e}", abs.display()))?
        .filter_map(|e| e.ok())
        .collect();
    entries.sort_by_key(|e| e.file_name());

    let mut nodes = Vec::new();
    for entry in entries {
        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') {
            continue;
        }
        let child_rel = if rel_dir.trim().is_empty() {
            name.clone()
        } else {
            format!("{}/{}", rel_dir.trim().trim_end_matches('/'), name)
        };
        if meta.is_dir() {
            nodes.push(JunitTreeNode {
                node_type: "dir".to_string(),
                name,
                path: child_rel,
                suite_name: None,
                classname: None,
                case_index: None,
                result: None,
                stats: None,
            });
        } else if meta.is_file() && is_junit_xml_name(&name) {
            nodes.push(JunitTreeNode {
                node_type: "file".to_string(),
                name,
                path: child_rel,
                suite_name: None,
                classname: None,
                case_index: None,
                result: None,
                stats: None,
            });
        } else if include_html && meta.is_file() && is_html_name(&name) {
            nodes.push(JunitTreeNode {
                node_type: "html".to_string(),
                name,
                path: child_rel,
                suite_name: None,
                classname: None,
                case_index: None,
                result: None,
                stats: None,
            });
        }
    }
    Ok(nodes)
}

fn parse_file(root: &Path, rel_file: &str) -> Result<(PathBuf, junit_parser::ParsedJUnitFile), String> {
    let abs = resolve_under_root(root, rel_file)?;
    if !abs.is_file() {
        return Err(format!("Not a file: {}", abs.display()));
    }
    let bytes = fs::read(&abs).map_err(|e| format!("Failed to read {}: {e}", abs.display()))?;
    let parsed = junit_parser::parse_junit_xml(&bytes)?;
    Ok((abs, parsed))
}

fn suite_label(case: &ParsedTestCase) -> String {
    case.suite_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("(default)")
        .to_string()
}

fn list_suites_for_file(root: &Path, rel_file: &str) -> Result<Vec<JunitTreeNode>, String> {
    let (_, parsed) = parse_file(root, rel_file)?;
    let mut by_suite: BTreeMap<String, Vec<&ParsedTestCase>> = BTreeMap::new();
    for case in &parsed.cases {
        by_suite.entry(suite_label(case)).or_default().push(case);
    }
    let mut nodes = Vec::new();
    for (suite_name, cases) in by_suite {
        let mut node_stats = JunitNodeStats::default();
        for c in &cases {
            node_stats.total += 1;
            match c.result.as_str() {
                "passed" => node_stats.passed += 1,
                "failed" => node_stats.failed += 1,
                "skipped" => node_stats.skipped += 1,
                "error" => node_stats.error += 1,
                _ => node_stats.passed += 1,
            }
        }
        nodes.push(JunitTreeNode {
            node_type: "suite".to_string(),
            name: suite_name.clone(),
            path: rel_file.to_string(),
            suite_name: Some(suite_name),
            classname: None,
            case_index: None,
            result: None,
            stats: Some(node_stats),
        });
    }
    Ok(nodes)
}

fn list_cases_for_suite(
    root: &Path,
    rel_file: &str,
    suite_name: &str,
) -> Result<Vec<JunitTreeNode>, String> {
    let (_, parsed) = parse_file(root, rel_file)?;
    let want = suite_name.trim();
    let mut nodes = Vec::new();
    for (idx, case) in parsed.cases.iter().enumerate() {
        if suite_label(case) != want {
            continue;
        }
        nodes.push(JunitTreeNode {
            node_type: "case".to_string(),
            name: case.name.clone(),
            path: rel_file.to_string(),
            suite_name: Some(suite_label(case)),
            classname: case.classname.clone(),
            case_index: Some(idx as i64),
            result: Some(case.result.clone()),
            stats: None,
        });
    }
    Ok(nodes)
}

/// List tree children under `path` (relative). Empty path = root.
/// When `path` is an XML file and `suite_name` is None → suites.
/// When `path` is an XML file and `suite_name` is Some → cases in that suite.
pub fn list_junit_tree(
    state: &AppState,
    repo_slug: &str,
    path: Option<String>,
    suite_name: Option<String>,
    include_html: Option<bool>,
) -> Result<Vec<JunitTreeNode>, String> {
    let include_html = include_html.unwrap_or(false);
    let root = require_root(state, repo_slug)?;
    let rel = path.as_deref().unwrap_or("").trim();
    if rel.is_empty() {
        return list_dir_children(&root, "", include_html);
    }
    validate_relative_path(rel)?;
    let abs = resolve_under_root(&root, rel)?;
    if abs.is_dir() {
        return list_dir_children(&root, rel, include_html);
    }
    if abs.is_file() && is_junit_xml_name(rel) {
        return match suite_name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            None => list_suites_for_file(&root, rel),
            Some(suite) => list_cases_for_suite(&root, rel, suite),
        };
    }
    Err(format!("Unsupported path for tree listing: {rel}"))
}

pub fn get_junit_file_summary(
    state: &AppState,
    repo_slug: &str,
    relative_path: &str,
) -> Result<JunitFileSummary, String> {
    let root = require_root(state, repo_slug)?;
    let (_, parsed) = parse_file(&root, relative_path)?;
    let mut by_suite: BTreeMap<String, Vec<(usize, &ParsedTestCase)>> = BTreeMap::new();
    for (idx, case) in parsed.cases.iter().enumerate() {
        by_suite
            .entry(suite_label(case))
            .or_default()
            .push((idx, case));
    }
    let mut suites = Vec::new();
    for (name, cases) in by_suite {
        let mut stats = JunitNodeStats::default();
        let mut rows = Vec::with_capacity(cases.len());
        for (idx, c) in cases {
            stats.total += 1;
            match c.result.as_str() {
                "passed" => stats.passed += 1,
                "failed" => stats.failed += 1,
                "skipped" => stats.skipped += 1,
                "error" => stats.error += 1,
                _ => stats.passed += 1,
            }
            rows.push(JunitCaseSummaryRow {
                name: c.name.clone(),
                classname: c.classname.clone(),
                result: c.result.clone(),
                duration_sec: c.duration_sec,
                case_index: idx as i64,
                failure_message: c.failure_message.clone(),
            });
        }
        suites.push(JunitSuiteSummary {
            name,
            case_count: stats.total,
            stats,
            cases: rows,
        });
    }
    Ok(JunitFileSummary {
        path: relative_path.trim().to_string(),
        stats: stats_from_parsed(&parsed.stats),
        suites,
    })
}

pub fn get_junit_case_detail(
    state: &AppState,
    repo_slug: &str,
    relative_path: &str,
    classname: Option<String>,
    name: Option<String>,
    suite_name: Option<String>,
    case_index: Option<i64>,
) -> Result<AutomationResultDetailResponse, String> {
    let root = require_root(state, repo_slug)?;
    let (_, parsed) = parse_file(&root, relative_path)?;

    let case = if let Some(idx) = case_index {
        parsed
            .cases
            .get(idx as usize)
            .ok_or_else(|| format!("Case index {idx} out of range"))?
    } else {
        let want_name = name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or_else(|| "Case name is required".to_string())?;
        let want_class = classname.as_deref().map(str::trim).unwrap_or("");
        let want_suite = suite_name.as_deref().map(str::trim).filter(|s| !s.is_empty());
        parsed
            .cases
            .iter()
            .find(|c| {
                c.name == want_name
                    && c.classname.as_deref().unwrap_or("") == want_class
                    && want_suite
                        .map(|s| suite_label(c) == s)
                        .unwrap_or(true)
            })
            .ok_or_else(|| "Test case not found in JUnit file".to_string())?
    };

    let case_key = format!(
        "{}::{}::{}",
        case.classname.as_deref().unwrap_or(""),
        case.name,
        case_index.unwrap_or(0)
    );

    Ok(AutomationResultDetailResponse {
        case_key,
        classname: case.classname.clone(),
        name: case.name.clone(),
        result: case.result.clone(),
        duration_sec: case.duration_sec,
        junit_file: Some(relative_path.trim().to_string()),
        failure_message: case.failure_message.clone(),
        failure_body: case.failure_body.clone(),
        system_out: case.system_out.clone(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    fn sample_xml() -> &'static [u8] {
        br#"<?xml version="1.0"?>
<testsuites>
  <testsuite name="SuiteA">
    <testcase classname="a.A" name="ok" time="0.1"/>
    <testcase classname="a.A" name="bad" time="0.2">
      <failure message="boom">stack</failure>
    </testcase>
  </testsuite>
</testsuites>"#
    }

    #[test]
    fn list_tree_dirs_files_suites_cases() {
        let tmp = TempDir::new().unwrap();
        let root = tmp.path().join("results");
        fs::create_dir_all(root.join("nightly")).unwrap();
        fs::write(root.join("nightly/junit.xml"), sample_xml()).unwrap();

        let state = crate::new_state(tmp.path().join("cfg"));
        save_results_root(&state, "repo", root.to_str().unwrap()).unwrap();

        let top = list_junit_tree(&state, "repo", None, None, None).unwrap();
        assert_eq!(top.len(), 1);
        assert_eq!(top[0].node_type, "dir");
        assert_eq!(top[0].name, "nightly");

        let files = list_junit_tree(&state, "repo", Some("nightly".into()), None, None).unwrap();
        assert_eq!(files.len(), 1);
        assert_eq!(files[0].node_type, "file");

        let suites =
            list_junit_tree(&state, "repo", Some("nightly/junit.xml".into()), None, None).unwrap();
        assert_eq!(suites.len(), 1);
        assert_eq!(suites[0].node_type, "suite");
        assert_eq!(suites[0].name, "SuiteA");

        let cases = list_junit_tree(
            &state,
            "repo",
            Some("nightly/junit.xml".into()),
            Some("SuiteA".into()),
            None,
        )
        .unwrap();
        assert_eq!(cases.len(), 2);
        assert!(cases.iter().any(|c| c.name == "bad" && c.result.as_deref() == Some("failed")));

        let detail = get_junit_case_detail(
            &state,
            "repo",
            "nightly/junit.xml",
            Some("a.A".into()),
            Some("bad".into()),
            Some("SuiteA".into()),
            None,
        )
        .unwrap();
        assert_eq!(detail.result, "failed");
        assert!(detail.failure_body.as_deref().unwrap_or("").contains("stack"));

        let summary = get_junit_file_summary(&state, "repo", "nightly/junit.xml").unwrap();
        assert_eq!(summary.stats.total, 2);
        assert_eq!(summary.suites.len(), 1);
        assert_eq!(summary.suites[0].cases.len(), 2);
        let bad = summary.suites[0]
            .cases
            .iter()
            .find(|c| c.name == "bad")
            .unwrap();
        assert_eq!(bad.result, "failed");
        assert_eq!(bad.case_index, 1);
        assert_eq!(bad.failure_message.as_deref(), Some("boom"));
    }

    #[test]
    fn list_tree_include_html_flag() {
        let tmp = TempDir::new().unwrap();
        let root = tmp.path().join("results");
        fs::create_dir_all(root.join("nightly")).unwrap();
        fs::write(root.join("nightly/junit.xml"), sample_xml()).unwrap();
        fs::write(root.join("nightly/log.html"), "<html><body>log</body></html>").unwrap();

        let state = crate::new_state(tmp.path().join("cfg"));
        save_results_root(&state, "repo", root.to_str().unwrap()).unwrap();

        let without =
            list_junit_tree(&state, "repo", Some("nightly".into()), None, Some(false)).unwrap();
        assert_eq!(without.len(), 1);
        assert_eq!(without[0].node_type, "file");
        assert_eq!(without[0].name, "junit.xml");

        let with =
            list_junit_tree(&state, "repo", Some("nightly".into()), None, Some(true)).unwrap();
        assert_eq!(with.len(), 2);
        assert!(with.iter().any(|n| n.node_type == "file" && n.name == "junit.xml"));
        assert!(with.iter().any(|n| n.node_type == "html" && n.name == "log.html"));
    }
}
