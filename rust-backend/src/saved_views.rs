//! Team saved filters under `.gitoza/filters/` (flat YAML frontmatter, disk-listed).

use std::path::{Path, PathBuf};

use anyhow::{anyhow, Context, Result};
use indexmap::IndexMap;
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;

pub(crate) const VIEWS_PREFIX: &str = ".gitoza/filters/";
const VIEW_ID_PREFIX: &str = "V";
const VIEW_ID_SUFFIX_LEN: usize = 6;
const VIEW_ID_ALPHABET: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

const VIEW_META_KEYS: &[&str] = &["name", "entity", "project"];
const TICKET_BUILTIN_KEYS: &[&str] = &[
    "type",
    "status",
    "priority",
    "assigned_to",
    "release",
    "tags",
    "q",
];
const CASE_BUILTIN_KEYS: &[&str] = &[
    "priority",
    "approve_status",
    "updated_by",
    "assigned_to",
    "automated",
    "tags",
    "q",
];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SavedView {
    pub id: String,
    pub file_path: String,
    pub name: String,
    pub entity: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub project: Option<String>,
    /// Flat filter map: scalars as strings, `tags` as a string array.
    pub filters: IndexMap<String, JsonValue>,
    #[serde(default)]
    pub body: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SavedViewListResponse {
    pub items: Vec<SavedView>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SavedViewWritePayload {
    pub name: String,
    pub entity: String,
    #[serde(default)]
    pub project: Option<String>,
    #[serde(default)]
    pub filters: IndexMap<String, JsonValue>,
    #[serde(default)]
    pub body: String,
}

pub(crate) fn is_saved_view_path(path: &str) -> bool {
    validate_saved_view_file_path(path).is_ok()
}

pub(crate) fn validate_saved_view_file_path(file_path: &str) -> Result<String, String> {
    let file_path = file_path.trim_start_matches('/').trim().replace('\\', "/");
    if file_path.is_empty() || file_path.contains("..") || file_path.starts_with('/') {
        return Err("Invalid file_path".to_string());
    }
    if !file_path.starts_with(VIEWS_PREFIX) || file_path == VIEWS_PREFIX.trim_end_matches('/') {
        return Err("Saved view must be under .gitoza/filters/".to_string());
    }
    let rest = &file_path[VIEWS_PREFIX.len()..];
    if rest.is_empty() || rest.contains('/') {
        return Err("Saved view must be a single file under .gitoza/filters/".to_string());
    }
    if rest.starts_with('.') {
        return Err("Saved view filename is invalid".to_string());
    }
    if !rest.to_ascii_lowercase().ends_with(".md") {
        return Err("Saved view file must be .md".to_string());
    }
    Ok(file_path)
}

pub(crate) fn view_id_from_path(file_path: &str) -> Option<String> {
    let validated = validate_saved_view_file_path(file_path).ok()?;
    Path::new(&validated)
        .file_stem()
        .and_then(|s| s.to_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
}

fn views_dir(repo_path: &Path) -> PathBuf {
    repo_path.join(".gitoza/filters")
}

fn random_view_id_suffix(len: usize) -> String {
    let mut out = String::with_capacity(len);
    while out.len() < len {
        let u = uuid::Uuid::new_v4();
        for b in u.as_bytes() {
            if out.len() >= len {
                break;
            }
            out.push(VIEW_ID_ALPHABET[(*b as usize) % VIEW_ID_ALPHABET.len()] as char);
        }
    }
    out
}

fn view_id_taken(repo_path: &Path, id: &str) -> bool {
    views_dir(repo_path).join(format!("{id}.md")).is_file()
}

pub(crate) fn generate_unique_view_id(repo_path: &Path) -> Result<String> {
    for _ in 0..64 {
        let id = format!("{VIEW_ID_PREFIX}-{}", random_view_id_suffix(VIEW_ID_SUFFIX_LEN));
        if view_id_taken(repo_path, &id) {
            continue;
        }
        return Ok(id);
    }
    anyhow::bail!("Failed to allocate unique saved view id")
}

fn yaml_key_string(key: &serde_yaml::Value) -> Option<String> {
    match key {
        serde_yaml::Value::String(s) => {
            let t = s.trim();
            if t.is_empty() {
                None
            } else {
                Some(t.to_string())
            }
        }
        _ => None,
    }
}

fn yaml_scalar_string(v: &serde_yaml::Value) -> Option<String> {
    let value = match v {
        serde_yaml::Value::String(s) => s.trim().to_string(),
        serde_yaml::Value::Number(n) => n.to_string(),
        serde_yaml::Value::Bool(b) => b.to_string(),
        _ => return None,
    };
    if value.is_empty() {
        None
    } else {
        Some(value)
    }
}

fn json_scalar(v: &JsonValue) -> Option<String> {
    let value = match v {
        JsonValue::String(s) => s.trim().to_string(),
        JsonValue::Number(n) => n.to_string(),
        JsonValue::Bool(b) => b.to_string(),
        _ => return None,
    };
    if value.is_empty() {
        None
    } else {
        Some(value)
    }
}

fn json_tags(v: &JsonValue) -> Vec<String> {
    match v {
        JsonValue::Array(items) => items.iter().filter_map(json_scalar).collect(),
        other => json_scalar(other).into_iter().collect(),
    }
}

fn parse_tags(v: &serde_yaml::Value) -> Vec<String> {
    match v {
        serde_yaml::Value::Sequence(seq) => seq
            .iter()
            .filter_map(yaml_scalar_string)
            .collect(),
        other => yaml_scalar_string(other).into_iter().collect(),
    }
}

fn normalize_entity(raw: &str) -> Result<String, String> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "tickets" => Ok("tickets".to_string()),
        "cases" => Ok("cases".to_string()),
        _ => Err("entity must be tickets or cases".to_string()),
    }
}

fn builtin_keys_for_entity(entity: &str) -> &'static [&'static str] {
    if entity == "cases" {
        CASE_BUILTIN_KEYS
    } else {
        TICKET_BUILTIN_KEYS
    }
}

fn is_view_meta_key(key: &str) -> bool {
    VIEW_META_KEYS
        .iter()
        .any(|k| k.eq_ignore_ascii_case(key.trim()))
}

fn markdown_body_after_front_matter(raw: &str) -> String {
    let stripped = raw.trim_start();
    if !stripped.starts_with("---") {
        return String::new();
    }
    let rest = &stripped[3..];
    match rest.find("\n---") {
        Some(idx) => rest[idx + 4..].trim_start().to_string(),
        None => String::new(),
    }
}

pub(crate) fn parse_saved_view_raw(file_path: &str, raw: &str) -> Result<SavedView> {
    let file_path = validate_saved_view_file_path(file_path).map_err(|e| anyhow!(e))?;
    let id = view_id_from_path(&file_path).ok_or_else(|| anyhow!("Invalid saved view path"))?;
    let mapping = crate::parse_front_matter_mapping(raw)
        .ok_or_else(|| anyhow!("Saved view is missing YAML frontmatter"))?;

    let mut name = String::new();
    let mut entity = String::new();
    let mut project = None;
    let mut filters = IndexMap::new();

    for (k, v) in mapping {
        let Some(key) = yaml_key_string(&k) else {
            continue;
        };
        let lower = key.to_ascii_lowercase();
        if lower == "name" {
            if let Some(s) = yaml_scalar_string(&v) {
                name = s;
            }
            continue;
        }
        if lower == "entity" {
            if let Some(s) = yaml_scalar_string(&v) {
                entity = s;
            }
            continue;
        }
        if lower == "project" {
            project = yaml_scalar_string(&v);
            continue;
        }
        if lower == "tags" {
            let tags = parse_tags(&v);
            if !tags.is_empty() {
                filters.insert("tags".to_string(), JsonValue::Array(
                    tags.into_iter().map(JsonValue::String).collect(),
                ));
            }
            continue;
        }
        if let Some(scalar) = yaml_scalar_string(&v) {
            filters.insert(key, JsonValue::String(scalar));
        }
    }

    let entity = normalize_entity(&entity).map_err(|e| anyhow!(e))?;
    if name.trim().is_empty() {
        anyhow::bail!("Saved view name is required");
    }

    Ok(SavedView {
        id,
        file_path,
        name,
        entity,
        project,
        filters,
        body: markdown_body_after_front_matter(raw),
    })
}

pub(crate) fn read_saved_view(repo_path: &Path, file_path: &str) -> Result<SavedView> {
    let file_path = validate_saved_view_file_path(file_path).map_err(|e| anyhow!(e))?;
    let full = repo_path.join(&file_path);
    let raw = std::fs::read_to_string(&full)
        .with_context(|| format!("Failed to read saved view {file_path}"))?;
    parse_saved_view_raw(&file_path, &raw)
}

pub(crate) fn list_saved_views_from_disk(repo_path: &Path) -> Result<Vec<SavedView>> {
    let dir = views_dir(repo_path);
    let mut items = Vec::new();
    if !dir.is_dir() {
        return Ok(items);
    }
    for entry in std::fs::read_dir(&dir).with_context(|| format!("read_dir {}", dir.display()))? {
        let entry = entry?;
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let name = match path.file_name().and_then(|s| s.to_str()) {
            Some(n) => n,
            None => continue,
        };
        if name.starts_with('.') || !name.to_ascii_lowercase().ends_with(".md") {
            continue;
        }
        let rel = format!("{VIEWS_PREFIX}{name}");
        match read_saved_view(repo_path, &rel) {
            Ok(view) => items.push(view),
            Err(_) => continue,
        }
    }
    items.sort_by(|a, b| {
        a.entity
            .cmp(&b.entity)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
            .then_with(|| a.id.cmp(&b.id))
    });
    Ok(items)
}

fn normalize_write_payload(payload: &SavedViewWritePayload) -> Result<SavedViewWritePayload, String> {
    let name = payload.name.trim().to_string();
    if name.is_empty() {
        return Err("Saved view name is required".to_string());
    }
    let entity = normalize_entity(&payload.entity)?;
    let project = payload
        .project
        .as_ref()
        .map(|p| p.trim().to_string())
        .filter(|p| !p.is_empty());
    if let Some(p) = &project {
        if p.contains('/') || p.contains('\\') || p.contains("..") {
            return Err("Invalid project".to_string());
        }
    }

    let mut filters = IndexMap::new();
    for (raw_key, value) in &payload.filters {
        let key = raw_key.trim();
        if key.is_empty() || is_view_meta_key(key) {
            continue;
        }
        if key.eq_ignore_ascii_case("tags") {
            let tags = json_tags(value);
            if !tags.is_empty() {
                filters.insert(
                    "tags".to_string(),
                    JsonValue::Array(tags.into_iter().map(JsonValue::String).collect()),
                );
            }
            continue;
        }
        if let Some(scalar) = json_scalar(value) {
            filters.insert(key.to_string(), JsonValue::String(scalar));
        }
    }

    Ok(SavedViewWritePayload {
        name,
        entity,
        project,
        filters,
        body: payload.body.clone(),
    })
}

fn front_matter_for_view(payload: &SavedViewWritePayload) -> IndexMap<String, serde_yaml::Value> {
    let mut fm = IndexMap::new();
    fm.insert(
        "name".to_string(),
        serde_yaml::Value::String(payload.name.clone()),
    );
    fm.insert(
        "entity".to_string(),
        serde_yaml::Value::String(payload.entity.clone()),
    );
    if let Some(project) = &payload.project {
        fm.insert(
            "project".to_string(),
            serde_yaml::Value::String(project.clone()),
        );
    }

    let builtins = builtin_keys_for_entity(&payload.entity);
    for key in builtins {
        if *key == "tags" {
            continue;
        }
        if let Some(value) = payload.filters.get(*key).and_then(json_scalar) {
            fm.insert((*key).to_string(), serde_yaml::Value::String(value));
        }
    }

    let mut custom: Vec<_> = payload
        .filters
        .iter()
        .filter(|(k, v)| {
            json_scalar(v).is_some()
                && !is_view_meta_key(k)
                && !builtins.iter().any(|b| b.eq_ignore_ascii_case(k))
        })
        .collect();
    custom.sort_by(|a, b| a.0.to_ascii_lowercase().cmp(&b.0.to_ascii_lowercase()));
    for (key, value) in custom {
        if let Some(scalar) = json_scalar(value) {
            fm.insert(key.clone(), serde_yaml::Value::String(scalar));
        }
    }

    let tags = payload.filters.get("tags").map(json_tags).unwrap_or_default();
    if !tags.is_empty() {
        fm.insert(
            "tags".to_string(),
            serde_yaml::Value::Sequence(tags.into_iter().map(serde_yaml::Value::String).collect()),
        );
    }

    fm
}

pub(crate) fn write_saved_view_file(
    repo_path: &Path,
    file_path: &str,
    payload: &SavedViewWritePayload,
) -> Result<SavedView> {
    let file_path = validate_saved_view_file_path(file_path).map_err(|e| anyhow!(e))?;
    let payload = normalize_write_payload(payload).map_err(|e| anyhow!(e))?;
    let full = repo_path.join(&file_path);
    if let Some(parent) = full.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let fm = front_matter_for_view(&payload);
    crate::write_full_yaml(&full, &fm, &payload.body)?;
    read_saved_view(repo_path, &file_path)
}

pub(crate) fn create_saved_view_on_disk(
    repo_path: &Path,
    payload: &SavedViewWritePayload,
) -> Result<SavedView> {
    let id = generate_unique_view_id(repo_path)?;
    let file_path = format!("{VIEWS_PREFIX}{id}.md");
    write_saved_view_file(repo_path, &file_path, payload)
}

pub(crate) fn delete_saved_view_on_disk(repo_path: &Path, file_path: &str) -> Result<()> {
    let file_path = validate_saved_view_file_path(file_path).map_err(|e| anyhow!(e))?;
    let full = repo_path.join(&file_path);
    if full.is_file() {
        std::fs::remove_file(&full)
            .with_context(|| format!("Failed to delete saved view {file_path}"))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn temp_repo() -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "gitoza-saved-views-{}",
            uuid::Uuid::new_v4()
        ));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn validate_rejects_path_escape_and_nested_files() {
        assert!(validate_saved_view_file_path(".gitoza/filters/V-ABC123.md").is_ok());
        assert!(validate_saved_view_file_path("../.gitoza/filters/V-ABC123.md").is_err());
        assert!(validate_saved_view_file_path(".gitoza/filters/nested/V-ABC123.md").is_err());
        assert!(validate_saved_view_file_path(".gitoza/views/V-ABC123.md").is_err());
        assert!(validate_saved_view_file_path(".gitoza/tasks/tickets/demo/T-1.md").is_err());
    }

    #[test]
    fn parse_and_write_flat_frontmatter() {
        let repo = temp_repo();
        let payload = SavedViewWritePayload {
            name: "Active sprint".to_string(),
            entity: "tickets".to_string(),
            project: Some("demo".to_string()),
            filters: IndexMap::from([
                ("status".to_string(), JsonValue::String("open".to_string())),
                ("sprint".to_string(), JsonValue::String("33".to_string())),
                (
                    "assigned_to".to_string(),
                    JsonValue::String("__me__".to_string()),
                ),
                (
                    "tags".to_string(),
                    JsonValue::Array(vec![JsonValue::String("smoke".to_string())]),
                ),
            ]),
            body: String::new(),
        };
        let created = create_saved_view_on_disk(&repo, &payload).unwrap();
        assert!(created.file_path.starts_with(VIEWS_PREFIX));
        let raw = fs::read_to_string(repo.join(&created.file_path)).unwrap();
        assert!(raw.contains("name: Active sprint"));
        assert!(raw.contains("status: open"));
        assert!(raw.contains("sprint:"));
        assert!(!raw.contains("chips:"));
        assert_eq!(
            created.filters.get("sprint").and_then(|v| v.as_str()),
            Some("33")
        );
        assert_eq!(
            created.filters.get("tags").and_then(|v| v.as_array()).map(|a| a.len()),
            Some(1)
        );

        let listed = list_saved_views_from_disk(&repo).unwrap();
        assert_eq!(listed.len(), 1);
        delete_saved_view_on_disk(&repo, &created.file_path).unwrap();
        assert!(list_saved_views_from_disk(&repo).unwrap().is_empty());
        let _ = fs::remove_dir_all(&repo);
    }

    #[test]
    fn parse_and_write_markdown_body() {
        let repo = temp_repo();
        let payload = SavedViewWritePayload {
            name: "Sprint notes".to_string(),
            entity: "tickets".to_string(),
            project: None,
            filters: IndexMap::from([(
                "status".to_string(),
                JsonValue::String("open".to_string()),
            )]),
            body: "Open work for this sprint.\n\nKeep the board current.".to_string(),
        };
        let created = create_saved_view_on_disk(&repo, &payload).unwrap();
        assert_eq!(created.body.trim(), payload.body);
        let raw = fs::read_to_string(repo.join(&created.file_path)).unwrap();
        assert!(raw.contains("Open work for this sprint."));
        let parsed = parse_saved_view_raw(&created.file_path, &raw).unwrap();
        assert_eq!(parsed.body.trim(), payload.body);
        let _ = fs::remove_dir_all(&repo);
    }

    #[test]
    fn create_allows_named_view_with_no_filters() {
        let repo = temp_repo();
        let payload = SavedViewWritePayload {
            name: "New team filter".to_string(),
            entity: "tickets".to_string(),
            project: None,
            filters: IndexMap::new(),
            body: String::new(),
        };
        let created = create_saved_view_on_disk(&repo, &payload).unwrap();
        assert_eq!(created.name, "New team filter");
        assert!(created.filters.is_empty());
        let updated = write_saved_view_file(
            &repo,
            &created.file_path,
            &SavedViewWritePayload {
                name: "New team filter".to_string(),
                entity: "cases".to_string(),
                project: Some("demo".to_string()),
                filters: IndexMap::new(),
                body: "Cases only".to_string(),
            },
        )
        .unwrap();
        assert_eq!(updated.entity, "cases");
        assert!(updated.filters.is_empty());
        assert_eq!(updated.body.trim(), "Cases only");
        let _ = fs::remove_dir_all(&repo);
    }
}
