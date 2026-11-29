import { useCallback, useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  clearJunitResultsRoot,
  getJunitFileSummary,
  getJunitResultsRoot,
  listJunitTree,
  setJunitResultsRoot,
  syncAutomationExecutions,
} from "../services/api";
import AutomationSyncStatusLine from "../components/AutomationSyncStatusLine";
import ConfirmChangesTwoColumnLayout from "../components/ConfirmChangesTwoColumnLayout";
import DetailPanel from "../components/DetailPanel";
import DetailPanelEmpty from "../components/DetailPanelEmpty";
import DetailPanelLoading from "../components/DetailPanelLoading";
import JunitFileReportPanel from "../components/JunitFileReportPanel";
import JunitResultsTree, { expandKeyFor } from "../components/JunitResultsTree";
import PageMessage from "../components/PageMessage";
import SidebarSection from "../components/SidebarSection";
import Tooltip from "../components/Tooltip";
import { useRefetchWhenActive } from "../components/PersistentView";
import { getInvokeErrorMessage } from "../utils/invokeError";
import { formatAutomationSyncFeedback } from "../utils/formatAutomationSyncFeedback";

const STORAGE_KEYS = { sidebarWidth: "automation.col.sidebarWidth" };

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

  const loadRootNodes = useCallback(async (slug) => {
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
  }, []);

  const clearDetailState = useCallback(() => {
    setSelection(null);
    setFileSummary(null);
  }, []);

  const refreshRoot = useCallback(async () => {
    if (!activeRepoSlug) {
      setResultsRoot(null);
      setRootNodes([]);
      setChildrenByKey({});
      setExpanded({});
      clearDetailState();
      return;
    }
    try {
      const resp = await getJunitResultsRoot(activeRepoSlug);
      const path = applyRootResponse(resp);
      setChildrenByKey({});
      setExpanded({});
      clearDetailState();
      if (path) {
        await loadRootNodes(activeRepoSlug);
      } else {
        setRootNodes([]);
      }
    } catch (err) {
      setError(getInvokeErrorMessage(err) || "Failed to load results folder");
      setRootNodes([]);
    }
  }, [activeRepoSlug, applyRootResponse, clearDetailState, loadRootNodes]);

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
      clearDetailState();
      await loadRootNodes(activeRepoSlug);
    } catch (err) {
      setError(getInvokeErrorMessage(err) || "Failed to open folder");
    }
  }, [activeRepoSlug, applyRootResponse, clearDetailState, loadRootNodes]);

  const handleClearFolder = useCallback(async () => {
    if (!activeRepoSlug) return;
    setError("");
    try {
      const resp = await clearJunitResultsRoot(activeRepoSlug);
      applyRootResponse(resp);
      setChildrenByKey({});
      setExpanded({});
      clearDetailState();
      if (resp?.path) {
        await loadRootNodes(activeRepoSlug);
      } else {
        setRootNodes([]);
      }
    } catch (err) {
      setError(getInvokeErrorMessage(err) || "Failed to clear folder");
    }
  }, [activeRepoSlug, applyRootResponse, clearDetailState, loadRootNodes]);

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
      if (!activeRepoSlug || node?.node_type !== "dir") return;
      const ek = expandKeyFor(node);
      if (!ek) return;
      setLoadingKeys((prev) => ({ ...prev, [ek]: true }));
      try {
        const rows = await listJunitTree(activeRepoSlug, { path: node.path });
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
      if (node?.node_type !== "dir") return;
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
        return;
      }
      if (node.node_type === "file") {
        setSelection({ kind: "file", path: node.path, name: node.name });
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
  } else if (selection?.kind === "file") {
    detailColumn = detailLoading ? (
      <DetailPanelLoading />
    ) : (
      <JunitFileReportPanel
        fileName={selection.name}
        filePath={selection.path}
        summary={fileSummary}
        repoSlug={activeRepoSlug}
      />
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
              ? "Choose a JUnit file from the tree."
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
