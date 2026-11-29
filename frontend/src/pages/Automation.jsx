import { useCallback, useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  clearJunitResultsRoot,
  getJunitCaseDetail,
  getJunitFileSummary,
  getJunitResultsRoot,
  listJunitTree,
  setJunitResultsRoot,
  syncAutomationExecutions,
} from "../services/api";
import AutomationResultDetailPanel from "../components/AutomationResultDetailPanel";
import AutomationSyncStatusLine from "../components/AutomationSyncStatusLine";
import ConfirmChangesTwoColumnLayout from "../components/ConfirmChangesTwoColumnLayout";
import DetailPanel from "../components/DetailPanel";
import DetailPanelEmpty from "../components/DetailPanelEmpty";
import DetailPanelLoading from "../components/DetailPanelLoading";
import JunitResultsTree, { expandKeyFor } from "../components/JunitResultsTree";
import PageMessage from "../components/PageMessage";
import SidebarSection from "../components/SidebarSection";
import Tooltip from "../components/Tooltip";
import { useRefetchWhenActive } from "../components/PersistentView";
import { getInvokeErrorMessage } from "../utils/invokeError";
import { formatAutomationSyncFeedback } from "../utils/formatAutomationSyncFeedback";

const STORAGE_KEYS = { sidebarWidth: "automation.col.sidebarWidth" };

function StatsBlock({ stats }) {
  if (!stats) return null;
  return (
    <dl className="grid grid-cols-[7rem_1fr] gap-2 text-sm">
      <dt className="text-slate-500 dark:text-slate-400">Total</dt>
      <dd className="tabular-nums">{stats.total ?? 0}</dd>
      <dt className="text-slate-500 dark:text-slate-400">Passed</dt>
      <dd className="tabular-nums text-emerald-700 dark:text-emerald-300">{stats.passed ?? 0}</dd>
      <dt className="text-slate-500 dark:text-slate-400">Failed</dt>
      <dd className="tabular-nums text-red-700 dark:text-red-300">{stats.failed ?? 0}</dd>
      <dt className="text-slate-500 dark:text-slate-400">Errors</dt>
      <dd className="tabular-nums text-red-700 dark:text-red-300">{stats.error ?? 0}</dd>
      <dt className="text-slate-500 dark:text-slate-400">Skipped</dt>
      <dd className="tabular-nums text-amber-700 dark:text-amber-300">{stats.skipped ?? 0}</dd>
    </dl>
  );
}

function Automation({
  activeRepoSlug,
  storageSyncConfigured = false,
  sidebarFooter,
  sidebarTitleRight,
}) {
  const [resultsRoot, setResultsRoot] = useState(null);
  const [rootInferred, setRootInferred] = useState(false);
  const [rootNodes, setRootNodes] = useState([]);
  const [childrenByKey, setChildrenByKey] = useState({});
  const [expanded, setExpanded] = useState({});
  const [loadingKeys, setLoadingKeys] = useState({});
  const [treeLoading, setTreeLoading] = useState(false);
  const [selection, setSelection] = useState(null);
  const [fileSummary, setFileSummary] = useState(null);
  const [caseDetail, setCaseDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState(null);

  const applyRootResponse = useCallback((resp) => {
    const path = resp?.path?.trim() || null;
    setResultsRoot(path);
    setRootInferred(Boolean(resp?.inferred));
    return path;
  }, []);

  const loadRootNodes = useCallback(
    async (slug) => {
      if (!slug) {
        setRootNodes([]);
        return;
      }
      setTreeLoading(true);
      setError("");
      try {
        const rows = await listJunitTree(slug, {});
        setRootNodes(Array.isArray(rows) ? rows : []);
      } catch (err) {
        setRootNodes([]);
        setError(getInvokeErrorMessage(err) || "Failed to load results tree");
      } finally {
        setTreeLoading(false);
      }
    },
    [],
  );

  const refreshRoot = useCallback(async () => {
    if (!activeRepoSlug) {
      setResultsRoot(null);
      setRootNodes([]);
      setChildrenByKey({});
      setExpanded({});
      setSelection(null);
      return;
    }
    try {
      const resp = await getJunitResultsRoot(activeRepoSlug);
      const path = applyRootResponse(resp);
      setChildrenByKey({});
      setExpanded({});
      setSelection(null);
      setFileSummary(null);
      setCaseDetail(null);
      if (path) {
        await loadRootNodes(activeRepoSlug);
      } else {
        setRootNodes([]);
      }
    } catch (err) {
      setError(getInvokeErrorMessage(err) || "Failed to load results folder");
      setRootNodes([]);
    }
  }, [activeRepoSlug, applyRootResponse, loadRootNodes]);

  useEffect(() => {
    void refreshRoot();
  }, [refreshRoot]);

  useRefetchWhenActive(refreshRoot);

  const handleOpenFolder = useCallback(async () => {
    if (!activeRepoSlug) return;
    setError("");
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: "Open JUnit results folder",
      });
      if (!selected || typeof selected !== "string") return;
      const resp = await setJunitResultsRoot(selected, activeRepoSlug);
      applyRootResponse(resp);
      setChildrenByKey({});
      setExpanded({});
      setSelection(null);
      setFileSummary(null);
      setCaseDetail(null);
      await loadRootNodes(activeRepoSlug);
    } catch (err) {
      setError(getInvokeErrorMessage(err) || "Failed to open folder");
    }
  }, [activeRepoSlug, applyRootResponse, loadRootNodes]);

  const handleClearFolder = useCallback(async () => {
    if (!activeRepoSlug) return;
    setError("");
    try {
      const resp = await clearJunitResultsRoot(activeRepoSlug);
      applyRootResponse(resp);
      setChildrenByKey({});
      setExpanded({});
      setSelection(null);
      setFileSummary(null);
      setCaseDetail(null);
      if (resp?.path) {
        await loadRootNodes(activeRepoSlug);
      } else {
        setRootNodes([]);
      }
    } catch (err) {
      setError(getInvokeErrorMessage(err) || "Failed to clear folder");
    }
  }, [activeRepoSlug, applyRootResponse, loadRootNodes]);

  const handleImportFromStorage = useCallback(async () => {
    if (!activeRepoSlug || !storageSyncConfigured || syncing) return;
    setSyncing(true);
    setSyncFeedback(null);
    setError("");
    try {
      const res = await syncAutomationExecutions(activeRepoSlug);
      setSyncFeedback(
        formatAutomationSyncFeedback({
          updated: res?.updated ?? 0,
          discovered: res?.discovered ?? 0,
          removed: res?.removed ?? 0,
        }),
      );
      // After import, re-resolve root (cache may now have files) and refresh tree.
      const resp = await getJunitResultsRoot(activeRepoSlug);
      applyRootResponse(resp);
      setChildrenByKey({});
      setExpanded({});
      await loadRootNodes(activeRepoSlug);
    } catch (err) {
      setError(getInvokeErrorMessage(err) || "Import from storage failed");
    } finally {
      setSyncing(false);
    }
  }, [activeRepoSlug, storageSyncConfigured, syncing, applyRootResponse, loadRootNodes]);

  const loadChildren = useCallback(
    async (node) => {
      if (!activeRepoSlug) return;
      const ek = expandKeyFor(node);
      if (!ek) return;
      setLoadingKeys((prev) => ({ ...prev, [ek]: true }));
      try {
        const suiteName =
          node.node_type === "suite" ? node.suite_name ?? node.name : null;
        const path =
          node.node_type === "dir" || node.node_type === "file" || node.node_type === "suite"
            ? node.path
            : null;
        const rows = await listJunitTree(activeRepoSlug, {
          path,
          suiteName: node.node_type === "suite" ? suiteName : null,
        });
        setChildrenByKey((prev) => ({
          ...prev,
          [ek]: Array.isArray(rows) ? rows : [],
        }));
      } catch (err) {
        setError(getInvokeErrorMessage(err) || "Failed to expand tree node");
        setChildrenByKey((prev) => ({ ...prev, [ek]: [] }));
      } finally {
        setLoadingKeys((prev) => {
          const next = { ...prev };
          delete next[ek];
          return next;
        });
      }
    },
    [activeRepoSlug],
  );

  const handleToggleExpand = useCallback(
    (node) => {
      const ek = expandKeyFor(node);
      if (!ek) return;
      setExpanded((prev) => {
        const open = !prev[ek];
        const next = { ...prev, [ek]: open };
        if (open && childrenByKey[ek] == null) {
          void loadChildren(node);
        }
        return next;
      });
    },
    [childrenByKey, loadChildren],
  );

  const handleSelect = useCallback(
    async (node) => {
      if (!activeRepoSlug || !node) return;
      setError("");
      if (node.node_type === "dir") {
        setSelection({ kind: "dir", path: node.path, name: node.name });
        setFileSummary(null);
        setCaseDetail(null);
        return;
      }
      if (node.node_type === "file") {
        setSelection({ kind: "file", path: node.path, name: node.name });
        setCaseDetail(null);
        setDetailLoading(true);
        try {
          const summary = await getJunitFileSummary(node.path, activeRepoSlug);
          setFileSummary(summary);
        } catch (err) {
          setFileSummary(null);
          setError(getInvokeErrorMessage(err) || "Failed to parse JUnit file");
        } finally {
          setDetailLoading(false);
        }
        return;
      }
      if (node.node_type === "suite") {
        setSelection({
          kind: "suite",
          path: node.path,
          name: node.name,
          suiteName: node.suite_name ?? node.name,
          stats: node.stats,
        });
        setCaseDetail(null);
        setFileSummary(null);
        return;
      }
      if (node.node_type === "case") {
        const preview = {
          kind: "case",
          path: node.path,
          name: node.name,
          classname: node.classname,
          suiteName: node.suite_name,
          caseIndex: node.case_index,
          result: node.result,
        };
        setSelection(preview);
        setFileSummary(null);
        setCaseDetail(null);
        setDetailLoading(true);
        try {
          const detail = await getJunitCaseDetail(
            node.path,
            {
              classname: node.classname ?? null,
              name: node.name,
              suiteName: node.suite_name ?? null,
              caseIndex: node.case_index ?? null,
            },
            activeRepoSlug,
          );
          setCaseDetail(detail);
        } catch (err) {
          setError(getInvokeErrorMessage(err) || "Failed to load test case");
        } finally {
          setDetailLoading(false);
        }
      }
    },
    [activeRepoSlug],
  );

  const noWorkspace = !activeRepoSlug;

  let detailColumn;
  if (noWorkspace) {
    detailColumn = (
      <DetailPanel>
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <PageMessage
            variant="hint"
            title="Select a workspace from the header to view test results."
          />
        </div>
      </DetailPanel>
    );
  } else if (!resultsRoot) {
    detailColumn = (
      <DetailPanel>
        <DetailPanelEmpty
          title="Open a results folder"
          description="Choose a local folder that contains JUnit XML files. Storage Sync is optional — use Import when you already upload CI results to S3 or a shared folder."
        />
      </DetailPanel>
    );
  } else if (selection?.kind === "case") {
    detailColumn = (
      <AutomationResultDetailPanel
        detail={caseDetail}
        preview={{
          name: selection.name,
          classname: selection.classname,
          result: selection.result,
          junit_file: selection.path,
        }}
        detailLoading={detailLoading}
        loading={detailLoading && !caseDetail}
      />
    );
  } else if (selection?.kind === "file") {
    detailColumn = detailLoading ? (
      <DetailPanelLoading />
    ) : (
      <DetailPanel
        header={
          <h2 className="min-w-0 truncate text-lg font-semibold">{selection.name}</h2>
        }
      >
        <div className="space-y-4 p-4">
          <p className="break-all font-mono text-xs text-slate-500 dark:text-slate-400">
            {selection.path}
          </p>
          <StatsBlock stats={fileSummary?.stats} />
          {fileSummary?.suites?.length ? (
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                Suites
              </h3>
              <ul className="space-y-1 text-sm">
                {fileSummary.suites.map((s) => (
                  <li key={s.name} className="flex justify-between gap-2">
                    <span className="min-w-0 truncate">{s.name}</span>
                    <span className="shrink-0 tabular-nums text-slate-500">
                      {s.stats?.failed || s.stats?.error
                        ? `${(s.stats.failed ?? 0) + (s.stats.error ?? 0)} failed / ${s.case_count}`
                        : `${s.case_count} tests`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </DetailPanel>
    );
  } else if (selection?.kind === "suite") {
    detailColumn = (
      <DetailPanel
        header={
          <h2 className="min-w-0 truncate text-lg font-semibold">{selection.name}</h2>
        }
      >
        <div className="space-y-4 p-4">
          <p className="break-all font-mono text-xs text-slate-500 dark:text-slate-400">
            {selection.path}
          </p>
          <StatsBlock stats={selection.stats} />
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Expand the suite in the tree and select a test case for details.
          </p>
        </div>
      </DetailPanel>
    );
  } else if (selection?.kind === "dir") {
    detailColumn = (
      <DetailPanel>
        <DetailPanelEmpty
          title={selection.name}
          description="Expand this folder in the tree to browse JUnit XML files."
        />
      </DetailPanel>
    );
  } else {
    detailColumn = (
      <DetailPanel>
        <DetailPanelEmpty
          title="Select a result"
          description={
            rootNodes.length
              ? "Choose a JUnit file or test case from the tree."
              : "This folder has no JUnit XML files yet. Add reports locally or import from Storage Sync."
          }
        />
      </DetailPanel>
    );
  }

  const rootLabel = resultsRoot
    ? resultsRoot.length > 48
      ? `…${resultsRoot.slice(-46)}`
      : resultsRoot
    : null;

  const toolbar = (
    <div className="flex flex-wrap items-center gap-1.5 pl-2">
      <button
        type="button"
        onClick={handleOpenFolder}
        disabled={noWorkspace}
        className="inline-flex items-center rounded-ui bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-600"
      >
        Open folder…
      </button>
      {resultsRoot ? (
        <button
          type="button"
          onClick={handleClearFolder}
          className="inline-flex items-center rounded-ui border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-list-hover dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          Clear
        </button>
      ) : null}
      {storageSyncConfigured ? (
        <Tooltip
          label="Download or refresh CI JUnit artifacts from Storage Sync into the results cache, then reload the tree."
          placement="bottom"
        >
          <button
            type="button"
            onClick={handleImportFromStorage}
            disabled={syncing || noWorkspace}
            aria-busy={syncing}
            className="inline-flex items-center rounded-ui border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-list-hover disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {syncing ? "Importing…" : "Import from Storage Sync"}
          </button>
        </Tooltip>
      ) : null}
    </div>
  );

  const sidebarColumn = (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      <div className="shrink-0 border-b border-slate-200 px-2 py-2 dark:border-slate-700">
        <SidebarSection
          title="Test Results"
          titleRight={sidebarTitleRight}
          toolbar={toolbar}
        />
        {rootLabel ? (
          <p
            className="mt-1 truncate px-1 text-[11px] text-slate-400 dark:text-slate-500"
            title={resultsRoot}
          >
            {rootInferred ? "Using " : ""}
            {rootLabel}
          </p>
        ) : null}
        <AutomationSyncStatusLine
          feedback={syncFeedback}
          onDismiss={() => setSyncFeedback(null)}
        />
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {noWorkspace ? (
          <div className="flex flex-1 items-center justify-center px-3">
            <PageMessage variant="hint" title="Select a workspace to browse test results." />
          </div>
        ) : treeLoading ? (
          <div className="px-3 py-6 text-sm text-slate-500">Loading…</div>
        ) : (
          <JunitResultsTree
            nodes={rootNodes}
            childrenByKey={childrenByKey}
            expanded={expanded}
            loadingKeys={loadingKeys}
            selection={
              selection
                ? {
                    kind: selection.kind,
                    path: selection.path,
                    suiteName: selection.suiteName,
                    caseIndex: selection.caseIndex,
                  }
                : null
            }
            onToggleExpand={handleToggleExpand}
            onSelect={handleSelect}
            emptyMessage={
              resultsRoot
                ? "No JUnit XML files in this folder."
                : "Open a local folder to browse JUnit results."
            }
          />
        )}
      </div>
      {sidebarFooter != null ? (
        <div
          data-sidebar-footer
          className="shrink-0 border-t border-slate-200 px-2 py-1.5 dark:border-slate-700"
        >
          {sidebarFooter}
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      <ConfirmChangesTwoColumnLayout
        storageKeys={STORAGE_KEYS}
        sidebarColumn={sidebarColumn}
        detailColumn={detailColumn}
      />
      {error ? (
        <div className="mt-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300">
          {error}
        </div>
      ) : null}
    </>
  );
}

export default Automation;
