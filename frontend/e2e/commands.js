import { handlePluginCommand } from "./pluginMocks.js";

function page(items, args = {}) {
  const limit = typeof args.limit === "number" ? args.limit : items.length;
  const offset = typeof args.offset === "number" ? args.offset : 0;
  return {
    total: items.length,
    items: items.slice(offset, offset + (limit > 0 ? limit : items.length)),
    limit,
    offset,
  };
}

function matchesPrefix(filePath, prefix) {
  if (!prefix) return true;
  const path = String(filePath || "").replace(/\\/g, "/");
  const normalized = String(prefix).replace(/\\/g, "/").replace(/\/+$/, "");
  return path === normalized || path.startsWith(`${normalized}/`);
}

function emptyCaseFilters() {
  return {
    statuses: [],
    priorities: [],
    tags: [],
    directories: [],
    assigned_to: [],
    updated_by: [],
    param_keys: [],
    param_values_by_key: {},
  };
}

function emptyTicketFilters() {
  return {
    statuses: [],
    priorities: [],
    types: [],
    tags: [],
    assigned_to: [],
    releases: [],
    param_keys: [],
    param_values_by_key: {},
  };
}

function emptyRunCaseFilters() {
  return {
    priorities: [],
    tags: [],
    requirement_ids: [],
    executed_by: [],
    assigned_to: [],
  };
}

/**
 * @param {ReturnType<import("./scenarios.js").createScenarioState>} state
 * @param {string} cmd
 * @param {Record<string, unknown> | undefined} args
 */
export function handleCommand(state, cmd, args = {}) {
  const pluginResult = handlePluginCommand(cmd);
  if (pluginResult !== undefined) return pluginResult;

  switch (cmd) {
    case "get_agb_status":
      return {
        accepted: state.agbAccepted,
        currentVersion: 4,
        storedVersion: state.agbAccepted ? 4 : null,
        acceptedAt: state.agbAccepted ? "2026-01-01T00:00:00+00:00" : null,
        displayVersion: "2.0.0",
      };
    case "record_agb_acceptance":
      state.agbAccepted = true;
      return {
        accepted: true,
        currentVersion: 4,
        storedVersion: 4,
        acceptedAt: "2026-01-01T00:00:00+00:00",
        displayVersion: "2.0.0",
      };
    case "get_repo_connection":
      return state.connected
        ? { connected: true, repo_path: state.repos[0]?.repo_path ?? null }
        : { connected: false };
    case "list_repos":
      return { repos: state.repos, default_slug: state.defaultSlug };
    case "get_ssh_status":
      return { system_key_detected: false };
    case "sync_git_user_cache":
      return { status: "ok" };
    case "quick_sync_repo":
      return { status: "ok", pulled: 0, message: "Already up to date." };
    case "recover_confirm_workflow":
      return { status: "ok" };
    case "get_project_sync_config":
      return {
        provider_type: "",
        aws_credentials_configured: false,
      };
    case "get_dashboard_summary":
      return state.dashboard;
    case "get_case_filters":
      return emptyCaseFilters();
    case "get_run_case_filters":
      return emptyRunCaseFilters();
    case "get_workspace_usernames":
      return { usernames: [] };
    case "get_repo_status":
      return state.repoStatus;
    case "get_repository_tree": {
      const prefix = args.folderPrefix || args.folder_prefix || null;
      if (!prefix) return state.tree;
      return state.tree.filter((node) => node.directory_path === prefix);
    }
    case "list_cases": {
      const prefix = args.pathPrefix || args.path_prefix || null;
      const rows = state.cases.filter((row) => matchesPrefix(row.file_path, prefix));
      return page(rows, args);
    }
    case "get_case_detail": {
      const filePath = args.filePath || args.file_path;
      const detail = state.caseDetails[filePath];
      if (!detail) {
        throw new Error(`Case not found: ${filePath}`);
      }
      return detail;
    }
    case "list_runs":
      return [];
    case "get_run":
      throw new Error(`Run not found: ${args.runId || args.run_id}`);
    case "list_ticket_projects":
      return [];
    case "list_tickets":
      return page([], args);
    case "get_ticket_filters":
      return emptyTicketFilters();
    case "get_wiki_tree":
      return [];
    case "list_wiki_pages":
      return page([], args);
    case "get_wiki_filters":
      return { tags: [], statuses: [] };
    case "list_releases":
      return page([], args);
    case "get_release_filters":
      return { statuses: [], tags: [] };
    case "get_git_user_name":
      return { user_name: "e2e" };
    case "get_git_profile":
      return {
        global_user_name: "e2e",
        global_user_email: "e2e@example.com",
        local_user_name: null,
        local_user_email: null,
        effective_user_name: "e2e",
        effective_user_email: "e2e@example.com",
        cached_user_name: "e2e",
        cached_user_email: "e2e@example.com",
        has_local_override: false,
        repos_synced: 1,
      };
    case "get_junit_results_root":
      return { inferred: false };
    case "list_case_templates":
      return [];
    case "list_saved_views":
      return { items: state.savedViews ?? [] };
    case "get_saved_view": {
      const filePath = args.filePath || args.file_path;
      const view = (state.savedViews ?? []).find((v) => v.file_path === filePath);
      if (!view) throw new Error(`Saved view not found: ${filePath}`);
      return view;
    }
    case "create_saved_view": {
      const payload = args.payload || {};
      const id = `V-E2E${(state.savedViews ?? []).length + 1}`;
      const view = {
        id,
        file_path: `.gitoza/filters/${id}.md`,
        name: payload.name,
        entity: payload.entity,
        project: payload.project ?? null,
        filters: payload.filters || {},
        body: payload.body ?? "",
      };
      state.savedViews = [...(state.savedViews ?? []), view];
      return view;
    }
    case "update_saved_view": {
      const filePath = args.filePath || args.file_path;
      const payload = args.payload || {};
      state.savedViews = (state.savedViews ?? []).map((v) =>
        v.file_path === filePath ? { ...v, ...payload, file_path: filePath, id: v.id } : v,
      );
      return (state.savedViews ?? []).find((v) => v.file_path === filePath);
    }
    case "delete_saved_view": {
      const filePath = args.filePath || args.file_path;
      state.savedViews = (state.savedViews ?? []).filter((v) => v.file_path !== filePath);
      return { status: "ok" };
    }
    case "capture_pending_changes":
    case "get_pending_diff_files":
      return {
        files: state.pending.files,
        changes: state.pending.changes,
      };
    case "get_pending_diff_content": {
      const filePath = args.filePath || args.file_path;
      return { content: state.pending.diffs[filePath] ?? "" };
    }
    case "clear_pending_changes":
      return { status: "ok" };
    case "prefetch_repo":
      return { status: "ok" };
    default:
      throw new Error(`Unmocked IPC command: ${cmd}`);
  }
}
