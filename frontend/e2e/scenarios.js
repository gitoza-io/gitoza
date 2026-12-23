const REPO_SLUG = "demo";
const REPO_PATH = "/tmp/gitoza-e2e/demo";
const PROJECT_PATH = ".gitoza/test/cases/auth.gitoza.test";
const CASE_PATH = `${PROJECT_PATH}/TC-1.md`;

const CASE_ROW = {
  case_id: "TC-1",
  title: "Login",
  tags: [],
  status: "draft",
  priority: "medium",
  file_path: CASE_PATH,
  repo_slug: REPO_SLUG,
  directory: PROJECT_PATH,
  indexed_at: null,
  approve_status: "draft",
  updated_at: null,
  updated_by: null,
  approved_by: null,
  approved_at: null,
  requirement_ids: [],
  assigned_to: null,
  automated: false,
};

const CASE_DETAIL = {
  ...CASE_ROW,
  body: "Sign in with a valid account.",
  comments: [],
  params: {},
};

const PROJECT_NODE = {
  type: "folder",
  name: "auth.gitoza.test",
  display_name: "auth",
  children: [],
  directory_path: PROJECT_PATH,
  path_from_root: ["auth"],
  is_project: true,
  case_count: 1,
};

const REPO_ITEM = {
  slug: REPO_SLUG,
  display_name: "demo",
  repo_path: REPO_PATH,
  total_test_cases: 1,
  total_suites: 0,
  last_sync: null,
  workspace_kind: "remote_git",
};

function agbStatus(accepted) {
  return {
    accepted,
    currentVersion: 4,
    storedVersion: accepted ? 4 : null,
    acceptedAt: accepted ? "2026-01-01T00:00:00+00:00" : null,
    displayVersion: "2.0.0",
  };
}

function dashboardSummary(hasCase) {
  return {
    global_stats: {
      total_test_cases: hasCase ? 1 : 0,
      total_projects: hasCase ? 1 : 0,
      high_priority_focus: 0,
      automated_count: 0,
      last_repository_sync: null,
    },
    projects: hasCase
      ? [
          {
            project_name: "auth",
            project_path: PROJECT_PATH,
            suite_count: 0,
            total_test_cases: 1,
            automated_count: 0,
            project_priority_distribution: {},
            last_activity: { timestamp: null, author: null },
            test_suites: [],
            aggregated_priority: {},
            latest_activity: { timestamp: null, author: null },
          },
        ]
      : [],
  };
}

function repoStatus(workplaceMode) {
  return {
    is_valid_repo: true,
    repo_path: REPO_PATH,
    current_branch: "gitoza",
    last_commit_hash: null,
    last_commit_message: null,
    last_commit_author: null,
    last_commit_date: null,
    is_dirty: workplaceMode === "editing",
    workplace_mode: workplaceMode,
    case_files_dirty: workplaceMode === "editing",
    run_files_dirty: false,
    run_yaml_pending: false,
    push_failed_due_to_remote: false,
    enable_review_system: true,
    modules: {},
    workspace_kind: "remote_git",
  };
}

function workspaceFixture({ workplaceMode = "baseline", pendingSync = false } = {}) {
  return {
    agbAccepted: true,
    connected: true,
    repos: [REPO_ITEM],
    defaultSlug: REPO_SLUG,
    dashboard: dashboardSummary(true),
    tree: [{ ...PROJECT_NODE }],
    cases: [CASE_ROW],
    caseDetails: { [CASE_PATH]: CASE_DETAIL },
    savedViews: [
      {
        id: "V-SPRINT",
        file_path: ".gitoza/filters/V-SPRINT.md",
        name: "Active sprint",
        entity: "tickets",
        project: null,
        filters: { status: "open", sprint: "33" },
        body: "",
      },
      {
        id: "V-SMOKE1",
        file_path: ".gitoza/filters/V-SMOKE1.md",
        name: "High priority tests",
        entity: "cases",
        project: null,
        filters: { priority: "high" },
        body: "",
      },
    ],
    repoStatus: repoStatus(workplaceMode),
    pending: pendingSync
      ? {
          files: [CASE_PATH],
          changes: [{ path: CASE_PATH, status: "M" }],
          diffs: {
            [CASE_PATH]: "--- a/TC-1.md\n+++ b/TC-1.md\n@@\n-old\n+Login\n",
          },
        }
      : { files: [], changes: [], diffs: {} },
  };
}

const SCENARIOS = {
  "agb-pending": {
    ...workspaceFixture(),
    agbAccepted: false,
    connected: false,
    repos: [],
    defaultSlug: null,
    dashboard: dashboardSummary(false),
    tree: [],
    cases: [],
    caseDetails: {},
  },
  empty: {
    agbAccepted: true,
    connected: false,
    repos: [],
    defaultSlug: null,
    dashboard: dashboardSummary(false),
    tree: [],
    cases: [],
    caseDetails: {},
    repoStatus: repoStatus("baseline"),
    pending: { files: [], changes: [], diffs: {} },
  },
  workspace: workspaceFixture(),
  "pending-sync": workspaceFixture({ workplaceMode: "editing", pendingSync: true }),
};

export const E2E_PATHS = {
  repoSlug: REPO_SLUG,
  projectPath: PROJECT_PATH,
  casePath: CASE_PATH,
};

export function resolveScenarioName() {
  const fromWindow =
    typeof window !== "undefined" ? window.__GITOZA_E2E_SCENARIO__ : null;
  const name = typeof fromWindow === "string" && fromWindow.trim() ? fromWindow.trim() : "workspace";
  if (!SCENARIOS[name]) {
    throw new Error(`Unknown e2e scenario: ${name}`);
  }
  return name;
}

export function createScenarioState(name = resolveScenarioName()) {
  const fixture = SCENARIOS[name];
  return {
    name,
    agbAccepted: fixture.agbAccepted,
    connected: fixture.connected,
    repos: fixture.repos.map((repo) => ({ ...repo })),
    defaultSlug: fixture.defaultSlug,
    dashboard: fixture.dashboard,
    tree: fixture.tree.map((node) => ({ ...node })),
    cases: fixture.cases.map((row) => ({ ...row })),
    caseDetails: { ...fixture.caseDetails },
    savedViews: (fixture.savedViews ?? []).map((view) => ({ ...view })),
    repoStatus: { ...fixture.repoStatus },
    pending: {
      files: [...fixture.pending.files],
      changes: fixture.pending.changes.map((change) => ({ ...change })),
      diffs: { ...fixture.pending.diffs },
    },
  };
}
