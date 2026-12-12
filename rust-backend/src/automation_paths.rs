//! Path helpers for CI test-result artifacts under `{repo_slug}/test_results/`.

use crate::project_sync_config::ProjectSyncConfig;

pub const TEST_RESULTS_SUBFOLDER: &str = "test_results";

/// Relative path under repo storage root: `test_results/{execution_folder}/`.
pub fn execution_folder_relative_from_folder(execution_folder: &str) -> String {
    let folder = execution_folder.trim().trim_matches('/');
    format!("{TEST_RESULTS_SUBFOLDER}/{folder}/")
}

/// Stable execution id used as SQLite primary key (= folder under `test_results/`).
pub fn execution_id_from_folder(execution_folder: &str) -> String {
    execution_folder.trim().trim_matches('/').to_string()
}

/// Relative path under repo storage root: `test_results/{pipeline}/{date}/{build_id}/`.
/// Skips empty date segments so `{pipeline}/{build_id}` stays clean.
pub fn execution_folder_relative(pipeline: &str, date_folder: &str, build_id: &str) -> String {
    execution_folder_relative_from_folder(&execution_id(pipeline, date_folder, build_id))
}

/// Stable execution id used as SQLite primary key.
/// Empty `date_folder` is omitted. When pipeline equals build and date is empty, a single segment.
pub fn execution_id(pipeline: &str, date_folder: &str, build_id: &str) -> String {
    let pipeline = sanitize_path_segment(pipeline);
    let date = sanitize_path_segment(date_folder);
    let build = sanitize_path_segment(build_id);
    if date.is_empty() {
        if pipeline.is_empty() {
            return build;
        }
        if build.is_empty() || build == pipeline {
            return pipeline;
        }
        return format!("{pipeline}/{build}");
    }
    if build.is_empty() {
        return format!("{pipeline}/{date}");
    }
    format!("{pipeline}/{date}/{build}")
}

/// Relative object path under `{repo_slug}/`: `test_results/.../junit.xml`.
pub fn execution_file_relative(
    pipeline: &str,
    date_folder: &str,
    build_id: &str,
    file_name: &str,
) -> String {
    format!(
        "{}{}",
        execution_folder_relative(pipeline, date_folder, build_id),
        sanitize_path_segment(file_name)
    )
}

/// Prefix for listing executions: `{repo_slug}/test_results/` (no leading global prefix).
pub fn test_results_repo_relative_prefix() -> &'static str {
    TEST_RESULTS_SUBFOLDER
}

/// Full S3 object key: `{optional_prefix}/{repo_slug}/{path_under_slug}`.
pub fn s3_repo_relative_key(
    cfg: &ProjectSyncConfig,
    repo_slug: &str,
    path_under_slug: &str,
) -> String {
    let slug = repo_slug.trim();
    let rel = path_under_slug.trim().trim_start_matches('/');
    let combined = if rel.is_empty() {
        slug.to_string()
    } else {
        format!("{slug}/{rel}")
    };
    let prefix = cfg
        .s3_prefix
        .as_deref()
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .unwrap_or("");
    if prefix.is_empty() {
        combined
    } else {
        let p = prefix.trim_end_matches('/');
        format!("{p}/{combined}")
    }
}

/// S3 list prefix ending with `/` for all objects under repo test results.
pub fn s3_test_results_list_prefix(cfg: &ProjectSyncConfig, repo_slug: &str) -> String {
    let rel = format!("{TEST_RESULTS_SUBFOLDER}/");
    let key = s3_repo_relative_key(cfg, repo_slug, &rel);
    if key.ends_with('/') {
        key
    } else {
        format!("{key}/")
    }
}

/// Stable case key within an execution (unique across junit files).
pub fn automation_case_key(junit_file: &str, classname: &str, name: &str) -> String {
    format!(
        "{}\x1f{}\x1f{}",
        junit_file.trim(),
        classname.trim(),
        name.trim()
    )
}

/// Stable suite key within an execution (`junit_file` + JUnit testsuite name).
pub fn automation_suite_key(junit_file: &str, suite_name: &str) -> String {
    format!("{}\x1f{}", junit_file.trim(), suite_name.trim())
}

/// Parse `automation_suite_key` into `(junit_file, suite_name)`.
pub fn parse_automation_suite_key(suite_key: &str) -> Option<(String, String)> {
    let mut parts = suite_key.splitn(2, '\x1f');
    let junit_file = parts.next()?.trim();
    let suite_name = parts.next()?.trim();
    if junit_file.is_empty() {
        return None;
    }
    Some((junit_file.to_string(), suite_name.to_string()))
}

/// Relative path under `{repo_slug}/` in the local JUnit cache: `{execution_id}/{junit_file}`.
pub fn cache_relative_path_for_junit(execution_id: &str, junit_file: &str) -> String {
    let exec = execution_id.trim().trim_matches('/');
    let file = sanitize_path_segment(junit_file.trim());
    format!("{exec}/{file}")
}

/// Reject path segments that could escape storage layout.
pub fn sanitize_path_segment(segment: &str) -> String {
    segment
        .trim()
        .replace('\\', "/")
        .split('/')
        .filter(|p| !p.is_empty() && *p != "." && *p != "..")
        .collect::<Vec<_>>()
        .join("_")
}

/// Parse `test_results/{execution_folder…}/{file}` from a relative path.
///
/// Requires at least one directory under `test_results/` (flat `test_results/junit.xml` is rejected).
/// - 1 folder: `pipeline` = `build_id` = that folder
/// - 2 folders: `pipeline` / `build_id`
/// - 3+ folders: `pipeline` / `date` / … / `build_id` (last segment)
pub fn parse_execution_file_relative(relative: &str) -> Option<ExecutionPathParts> {
    let rel = relative.trim().trim_start_matches('/');
    let parts: Vec<&str> = rel.split('/').filter(|p| !p.is_empty()).collect();
    // test_results + ≥1 folder + file
    if parts.len() < 3 || parts[0] != TEST_RESULTS_SUBFOLDER {
        return None;
    }
    let file_name = parts[parts.len() - 1].to_string();
    if file_name.is_empty() {
        return None;
    }
    let folder_parts = &parts[1..parts.len() - 1];
    if folder_parts.is_empty() {
        return None;
    }
    let execution_folder = folder_parts.join("/");
    let pipeline_name = folder_parts[0].to_string();
    let build_id = folder_parts[folder_parts.len() - 1].to_string();
    let date_folder = if folder_parts.len() >= 3 {
        folder_parts[1].to_string()
    } else {
        String::new()
    };
    Some(ExecutionPathParts {
        execution_folder,
        pipeline_name,
        date_folder,
        build_id,
        file_name,
    })
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ExecutionPathParts {
    /// Folder path under `test_results/` (execution id / remote prefix body).
    pub execution_folder: String,
    pub pipeline_name: String,
    pub date_folder: String,
    pub build_id: String,
    pub file_name: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn execution_id_and_folder_relative() {
        assert_eq!(
            execution_id("nightly-api", "2024-06-01", "42"),
            "nightly-api/2024-06-01/42"
        );
        assert_eq!(
            execution_folder_relative("nightly-api", "2024-06-01", "42"),
            "test_results/nightly-api/2024-06-01/42/"
        );
        assert_eq!(execution_id("pr-checks", "", "12345"), "pr-checks/12345");
        assert_eq!(execution_id("run-987", "", "run-987"), "run-987");
        assert_eq!(
            execution_folder_relative("run-987", "", "run-987"),
            "test_results/run-987/"
        );
    }

    #[test]
    fn s3_repo_relative_key_with_prefix() {
        let cfg = ProjectSyncConfig {
            provider_type: "cloud_api".to_string(),
            s3_prefix: Some("team-assets/".to_string()),
            ..Default::default()
        };
        assert_eq!(
            s3_repo_relative_key(
                &cfg,
                "my-repo",
                "test_results/nightly/2024-01-01/1/junit.xml"
            ),
            "team-assets/my-repo/test_results/nightly/2024-01-01/1/junit.xml"
        );
    }

    #[test]
    fn parse_execution_file_relative_legacy_four_level() {
        let parsed = parse_execution_file_relative(
            "test_results/nightly/2024-01-01/build-1/junit-integration.xml",
        )
        .unwrap();
        assert_eq!(parsed.execution_folder, "nightly/2024-01-01/build-1");
        assert_eq!(parsed.pipeline_name, "nightly");
        assert_eq!(parsed.date_folder, "2024-01-01");
        assert_eq!(parsed.build_id, "build-1");
        assert_eq!(parsed.file_name, "junit-integration.xml");
    }

    #[test]
    fn parse_execution_file_relative_single_folder() {
        let parsed = parse_execution_file_relative("test_results/run-987/junit.xml").unwrap();
        assert_eq!(parsed.execution_folder, "run-987");
        assert_eq!(parsed.pipeline_name, "run-987");
        assert_eq!(parsed.date_folder, "");
        assert_eq!(parsed.build_id, "run-987");
        assert_eq!(parsed.file_name, "junit.xml");
        assert_eq!(
            execution_id_from_folder(&parsed.execution_folder),
            "run-987"
        );
        assert_eq!(
            execution_folder_relative_from_folder(&parsed.execution_folder),
            "test_results/run-987/"
        );
    }

    #[test]
    fn parse_execution_file_relative_two_folder() {
        let parsed =
            parse_execution_file_relative("test_results/pr-checks/12345/junit.xml").unwrap();
        assert_eq!(parsed.execution_folder, "pr-checks/12345");
        assert_eq!(parsed.pipeline_name, "pr-checks");
        assert_eq!(parsed.date_folder, "");
        assert_eq!(parsed.build_id, "12345");
        assert_eq!(parsed.file_name, "junit.xml");
    }

    #[test]
    fn parse_execution_file_relative_rejects_flat_file() {
        assert!(parse_execution_file_relative("test_results/junit.xml").is_none());
        assert!(parse_execution_file_relative("other/run/junit.xml").is_none());
    }

    #[test]
    fn sanitize_rejects_traversal() {
        assert_eq!(sanitize_path_segment("../bad"), "bad");
    }

    #[test]
    fn cache_relative_path_for_junit_matches_execution_layout() {
        assert_eq!(
            cache_relative_path_for_junit("nightly-api/2026-06-24/42", "junit.xml"),
            "nightly-api/2026-06-24/42/junit.xml"
        );
        assert_eq!(
            cache_relative_path_for_junit("run-987", "junit.xml"),
            "run-987/junit.xml"
        );
    }
}
