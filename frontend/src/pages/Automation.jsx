import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, CloudDownload, FolderOpen, Globe, Loader2 } from "lucide-react";
import {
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
import JunitResultsEmptyGuide from "../components/JunitResultsEmptyGuide";
import JunitResultsPathBar from "../components/JunitResultsPathBar";
import JunitResultsTree, { expandKeyFor } from "../components/JunitResultsTree";
import PageMessage from "../components/PageMessage";
import SidebarSection from "../components/SidebarSection";
import Tooltip from "../components/Tooltip";
import TreeToolbar from "../components/TreeToolbar";
import { useRefetchWhenActive } from "../components/PersistentView";
import { TOOLBAR_BTN_BASE, TOOLBAR_BTN_SELECTED } from "../constants/toolbarStyles";
import { getInvokeErrorMessage } from "../utils/invokeError";
import { formatAutomationSyncFeedback } from "../utils/formatAutomationSyncFeedback";
import {
  loadResultsRootHistory,
  pushResultsRootHistory,
} from "../utils/resultsRootHistory";
import { openLocalHtmlFile } from "../utils/openLocalHtmlFile";

const STORAGE_KEYS = { sidebarWidth: "automation.col.sidebarWidth" };

function parentJunitPath(path) {
  if (!path) return null;
  const normalized = String(path).replace(/\/+$/, "");
  const i = normalized.lastIndexOf("/");
  if (i <= 0) return null;
  return normalized.slice(0, i);
}

/** Join results root + relative tree path for absolute display (API still uses relative). */
function absoluteResultsPath(root, relative) {
  if (!relative) return root || "";
  if (!root) return relative;
  const sep = String(root).includes("\\") ? "\\" : "/";
  const trimmedRoot = String(root).replace(/[/\\]+$/, "");
  const trimmedRel = String(relative).replace(/^[/\\]+/, "").replace(/[/\\]/g, sep);
  return `${trimmedRoot}${sep}${trimmedRel}`;
}

function basenameJunitPath(path) {
  if (!path) return "";
  const normalized = String(path).replace(/[/\\]+$/, "");
  const parts = normalized.split(/[/\\]/).filter(Boolean);
  return parts[parts.length - 1] || path;
}

function showHtmlReportsStorageKey(repoSlug) {
  return `automation.showHtmlReports.${repoSlug}`;
}

function loadShowHtmlReports(repoSlug) {
  const slug = (repoSlug ?? "").trim();
  if (!slug || typeof localStorage === "undefined") return false;
  try {
    return localStorage.getItem(showHtmlReportsStorageKey(slug)) === "1";
  } catch {
    return false;
  }
}

function saveShowHtmlReports(repoSlug, enabled) {
  const slug = (repoSlug ?? "").trim();
  if (!slug || typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(showHtmlReportsStorageKey(slug), enabled ? "1" : "0");
  } catch {
    /* ignore quota */
  }
}

/** Drop HTML report nodes for display when the HTML toggle is off. */
function withoutHtmlNodes(nodes) {
  if (!Array.isArray(nodes)) return [];
  return nodes.filter((n) => n?.node_type !== "html");
}

function Automation({
  activeRepoSlug,
  storageSyncConfigured = false,
  onOpenStorageSyncSettings,
  sidebarFooter,
  sidebarTitleRight,
}) {
  const [resultsRoot, setResultsRoot] = useState(null);
  const [rootInferred, setRootInferred] = useState(false);
  const [storagePath, setStoragePath] = useState(null);
  const [rootNodes, setRootNodes] = useState([]);
  const [childrenByKey, setChildrenByKey] = useState({});
  const [expanded, setExpanded] = useState({});
  const [loadingKeys, setLoadingKeys] = useState({});
  const [treeLoading, setTreeLoading] = useState(false);
  const [openedFolderPath, setOpenedFolderPath] = useState(null);
  const [openedFolderName, setOpenedFolderName] = useState(null);
  const [selection, setSelection] = useState(null);
  const [fileSummary, setFileSummary] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState(null);
  const [importEmptyGuide, setImportEmptyGuide] = useState(false);
  const [pathPickerOpen, setPathPickerOpen] = useState(false);
  const [pathHistory, setPathHistory] = useState([]);
  const [showHtmlReports, setShowHtmlReports] = useState(() =>
    loadShowHtmlReports(activeRepoSlug),
  );
  const fileSummaryFetchIdRef = useRef(0);

  const applyRootResponse = useCallback((resp) => {
    const path = resp?.path?.trim() || null;
    setResultsRoot(path);
    setRootInferred(Boolean(resp?.inferred));
    setStoragePath(resp?.storage_path?.trim() || null);
    return path;
  }, []);

  useEffect(() => {
    setPathHistory(loadResultsRootHistory(activeRepoSlug));
    setPathPickerOpen(false);
    setImportEmptyGuide(false);
    setShowHtmlReports(loadShowHtmlReports(activeRepoSlug));
  }, [activeRepoSlug]);

  const loadRootNodes = useCallback(async (slug) => {
    if (!slug) {
      setRootNodes([]);
      return;
    }
    setTreeLoading(true);
    setError("");
    try {
      // Always fetch HTML so the toggle can show/hide without refetching or resetting expand.
      const rows = await listJunitTree(slug, { includeHtml: true });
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

  const clearOpenFocus = useCallback(() => {
    setOpenedFolderPath(null);
    setOpenedFolderName(null);
  }, []);

  const refreshRoot = useCallback(async () => {
    if (!activeRepoSlug) {
      setResultsRoot(null);
      setStoragePath(null);
      setRootNodes([]);
      setChildrenByKey({});
      setExpanded({});
      clearOpenFocus();
      clearDetailState();
      return;
    }
    try {
      const resp = await getJunitResultsRoot(activeRepoSlug);
      const path = applyRootResponse(resp);
      setChildrenByKey({});
      setExpanded({});
      clearOpenFocus();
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
  }, [activeRepoSlug, applyRootResponse, clearDetailState, clearOpenFocus, loadRootNodes]);

  useEffect(() => {
    void refreshRoot();
  }, [refreshRoot]);

  useRefetchWhenActive(refreshRoot);

  const closePathPicker = useCallback(() => {
    setPathPickerOpen(false);
  }, []);

  const handleApplyResultsPath = useCallback(
    async (path) => {
      if (!activeRepoSlug) throw new Error("Select a workspace first");
      setError("");
      try {
        const resp = await setJunitResultsRoot(path, activeRepoSlug);
        applyRootResponse(resp);
        setPathHistory(pushResultsRootHistory(activeRepoSlug, path));
        setChildrenByKey({});
        setExpanded({});
        clearOpenFocus();
        clearDetailState();
        await loadRootNodes(activeRepoSlug);
        setPathPickerOpen(false);
      } catch (err) {
        const message = getInvokeErrorMessage(err) || "Failed to set results folder";
        setError(message);
        throw new Error(message);
      }
    },
    [activeRepoSlug, applyRootResponse, clearDetailState, clearOpenFocus, loadRootNodes],
  );

  const handleImportFromStorage = useCallback(async () => {
    if (!activeRepoSlug || !storageSyncConfigured || syncing) return;
    setSyncing(true);
    setSyncFeedback(null);
    setError("");
    try {
      const res = await syncAutomationExecutions(activeRepoSlug);
      const discovered = res?.discovered ?? 0;
      setImportEmptyGuide(discovered === 0);
      setSyncFeedback(
        formatAutomationSyncFeedback({
          updated: res?.updated ?? 0,
          discovered,
          removed: res?.removed ?? 0,
        }),
      );
      const resp = await getJunitResultsRoot(activeRepoSlug);
      applyRootResponse(resp);
      setChildrenByKey({});
      setExpanded({});
      clearOpenFocus();
      await loadRootNodes(activeRepoSlug);
    } catch (err) {
      setImportEmptyGuide(false);
      setError(getInvokeErrorMessage(err) || "Import from storage failed");
    } finally {
      setSyncing(false);
    }
  }, [
    activeRepoSlug,
    storageSyncConfigured,
    syncing,
    applyRootResponse,
    clearOpenFocus,
    loadRootNodes,
  ]);

  const loadChildren = useCallback(
    async (node) => {
      if (!activeRepoSlug || node?.node_type !== "dir") return;
      const ek = expandKeyFor(node);
      if (!ek) return;
      setLoadingKeys((prev) => ({ ...prev, [ek]: true }));
      try {
        const rows = await listJunitTree(activeRepoSlug, {
          path: node.path,
          includeHtml: true,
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

  const openHtmlReport = useCallback(
    async (relativePath) => {
      if (!resultsRoot || !relativePath) return;
      const abs = absoluteResultsPath(resultsRoot, relativePath);
      try {
        await openLocalHtmlFile(abs, { resultsRoot });
      } catch (err) {
        setError(getInvokeErrorMessage(err) || "Failed to open HTML report");
      }
    },
    [resultsRoot],
  );

  const visibleRootNodes = useMemo(
    () => (showHtmlReports ? rootNodes : withoutHtmlNodes(rootNodes)),
    [rootNodes, showHtmlReports],
  );

  const visibleChildrenByKey = useMemo(() => {
    if (showHtmlReports) return childrenByKey;
    const next = {};
    for (const [key, rows] of Object.entries(childrenByKey)) {
      next[key] = withoutHtmlNodes(rows);
    }
    return next;
  }, [childrenByKey, showHtmlReports]);

  const handleToggleShowHtmlReports = useCallback(() => {
    if (!activeRepoSlug) return;
    setShowHtmlReports((prev) => {
      const next = !prev;
      saveShowHtmlReports(activeRepoSlug, next);
      if (!next) {
        setSelection((sel) => (sel?.kind === "html" ? null : sel));
      }
      return next;
    });
  }, [activeRepoSlug]);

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
        fileSummaryFetchIdRef.current += 1;
        setSelection({ kind: "dir", path: node.path, name: node.name });
        setFileSummary(null);
        setDetailLoading(false);
        return;
      }
      if (node.node_type === "html") {
        fileSummaryFetchIdRef.current += 1;
        setSelection({ kind: "html", path: node.path, name: node.name });
        setFileSummary(null);
        setDetailLoading(false);
        await openHtmlReport(node.path);
        return;
      }
      if (node.node_type === "file") {
        const fetchId = ++fileSummaryFetchIdRef.current;
        setImportEmptyGuide(false);
        setSelection({ kind: "file", path: node.path, name: node.name });
        setDetailLoading(true);
        try {
          const summary = await getJunitFileSummary(node.path, activeRepoSlug);
          if (fileSummaryFetchIdRef.current !== fetchId) return;
          setFileSummary(summary);
        } catch (err) {
          if (fileSummaryFetchIdRef.current !== fetchId) return;
          setFileSummary(null);
          setError(getInvokeErrorMessage(err) || "Failed to parse JUnit file");
        } finally {
          if (fileSummaryFetchIdRef.current === fetchId) {
            setDetailLoading(false);
          }
        }
      }
    },
    [activeRepoSlug, openHtmlReport],
  );

  const handleOpenFolderFocus = useCallback(
    (node) => {
      if (!node || node.node_type !== "dir" || !node.path) return;
      setOpenedFolderPath(node.path);
      setOpenedFolderName(node.path);
      setSelection({ kind: "dir", path: node.path, name: node.path });
      setFileSummary(null);
      setExpanded((prev) => ({ ...prev, [node.path]: true }));
      if (childrenByKey[node.path] == null) {
        void loadChildren(node);
      }
    },
    [childrenByKey, loadChildren],
  );

  const handleCloseOpenedFolder = useCallback(() => {
    const leaving = openedFolderPath;
    const parentPath = parentJunitPath(leaving);
    if (!parentPath) {
      clearOpenFocus();
      if (leaving) {
        setSelection({ kind: "dir", path: leaving, name: leaving });
      }
      return;
    }
    const parentLeaf = parentPath.split("/").filter(Boolean).pop() || parentPath;
    setOpenedFolderPath(parentPath);
    setOpenedFolderName(parentPath);
    setSelection({ kind: "dir", path: parentPath, name: parentPath });
    setFileSummary(null);
    setExpanded((prev) => {
      const next = { ...prev };
      if (leaving) delete next[leaving];
      next[parentPath] = true;
      return next;
    });
    if (childrenByKey[parentPath] == null) {
      void loadChildren({ node_type: "dir", path: parentPath, name: parentLeaf });
    }
  }, [
    openedFolderPath,
    clearOpenFocus,
    childrenByKey,
    loadChildren,
  ]);

  const noWorkspace = !activeRepoSlug;

  const resultsRootSubtitle = resultsRoot ? (
    <span className="break-all font-mono text-xs" title={resultsRoot}>
      {rootInferred ? "Using " : ""}
      {resultsRoot}
    </span>
  ) : null;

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
  } else if (
    importEmptyGuide &&
    selection?.kind !== "file" &&
    selection?.kind !== "html"
  ) {
    detailColumn = (
      <DetailPanel title="Import from Storage Sync" subtitle={resultsRootSubtitle}>
        <JunitResultsEmptyGuide
          repoSlug={activeRepoSlug}
          variant="import"
          storageSyncConfigured={storageSyncConfigured}
          onImport={() => void handleImportFromStorage()}
          onOpenStorageSyncSettings={onOpenStorageSyncSettings}
        />
      </DetailPanel>
    );
  } else if (selection?.kind === "html") {
    const absHtml = absoluteResultsPath(resultsRoot, selection.path);
    detailColumn = (
      <DetailPanel
        title={selection.name}
        subtitle={
          absHtml ? (
            <span className="break-all font-mono text-xs" title={absHtml}>
              {absHtml}
            </span>
          ) : null
        }
      >
        <DetailPanelEmpty
          title="HTML report"
          description="Opens in your default browser (Mac, Windows, Linux)."
        />
        <div className="flex justify-center pb-6">
          <button
            type="button"
            className="rounded-ui border border-slate-300 px-3 py-1.5 text-sm font-medium text-ink hover:bg-list-hover dark:border-slate-600"
            onClick={() => void openHtmlReport(selection.path)}
          >
            Open in browser
          </button>
        </div>
      </DetailPanel>
    );
  } else if (selection?.kind === "file") {
    const summaryMatches =
      fileSummary?.path != null && fileSummary.path === selection.path;
    const showPath = summaryMatches
      ? selection.path
      : fileSummary?.path ?? selection.path;
    const showName = summaryMatches
      ? selection.name
      : fileSummary?.path
        ? basenameJunitPath(fileSummary.path)
        : selection.name;
    detailColumn =
      detailLoading && !fileSummary ? (
        <DetailPanelLoading />
      ) : (
        <JunitFileReportPanel
          fileName={showName}
          filePath={showPath}
          displayPath={absoluteResultsPath(resultsRoot, showPath)}
          summary={fileSummary}
          repoSlug={activeRepoSlug}
        />
      );
  } else if (selection?.kind === "dir") {
    detailColumn = (
      <DetailPanel title={selection.name} subtitle={resultsRootSubtitle}>
        <DetailPanelEmpty
          title={selection.name}
          description="Double-click the folder to open it, or expand with the chevron to browse JUnit XML files."
        />
      </DetailPanel>
    );
  } else if (!visibleRootNodes.length) {
    detailColumn = (
      <DetailPanel title="Nothing found" subtitle={resultsRootSubtitle}>
        <JunitResultsEmptyGuide
          repoSlug={activeRepoSlug}
          variant="folder"
          storageSyncConfigured={storageSyncConfigured}
          onImport={
            storageSyncConfigured ? () => void handleImportFromStorage() : null
          }
          onOpenStorageSyncSettings={onOpenStorageSyncSettings}
        />
      </DetailPanel>
    );
  } else {
    detailColumn = (
      <DetailPanel title="Select a result" subtitle={resultsRootSubtitle}>
        <DetailPanelEmpty
          title="Select a result"
          description="Choose a JUnit file from the tree."
        />
      </DetailPanel>
    );
  }

  const openFolderButton = (
    <Tooltip
      label={pathPickerOpen ? "Back to tree" : "Choose results folder…"}
      placement="bottom"
    >
      <button
        type="button"
        onClick={() => {
          if (noWorkspace) return;
          setPathPickerOpen((open) => !open);
        }}
        disabled={noWorkspace}
        className={`${TOOLBAR_BTN_BASE} ${pathPickerOpen ? TOOLBAR_BTN_SELECTED : ""}`}
        aria-label={pathPickerOpen ? "Back to tree" : "Choose results folder"}
        aria-pressed={pathPickerOpen}
      >
        {pathPickerOpen ? (
          <ArrowLeft className="h-4 w-4" />
        ) : (
          <FolderOpen className="h-4 w-4" />
        )}
      </button>
    </Tooltip>
  );

  const showHtmlButton = (
    <Tooltip
      label={showHtmlReports ? "Hide HTML reports" : "Show HTML reports"}
      placement="bottom"
    >
      <button
        type="button"
        onClick={handleToggleShowHtmlReports}
        disabled={noWorkspace}
        className={`${TOOLBAR_BTN_BASE} ${showHtmlReports ? TOOLBAR_BTN_SELECTED : ""}`}
        aria-label={showHtmlReports ? "Hide HTML reports" : "Show HTML reports"}
        aria-pressed={showHtmlReports}
      >
        <Globe className="h-4 w-4" />
      </button>
    </Tooltip>
  );

  const importNeedsConfig = !storageSyncConfigured;
  const importButton = (
    <Tooltip
      label={
        importNeedsConfig
          ? "Configure Storage Sync in Project Settings to import CI JUnit artifacts."
          : "Download or refresh CI JUnit artifacts from Storage Sync into the results cache, then reload the tree."
      }
      placement="bottom"
    >
      <button
        type="button"
        onClick={() => {
          if (noWorkspace || syncing) return;
          if (importNeedsConfig) {
            onOpenStorageSyncSettings?.();
            return;
          }
          void handleImportFromStorage();
        }}
        disabled={noWorkspace || syncing}
        aria-busy={syncing}
        className={`${TOOLBAR_BTN_BASE}${importNeedsConfig && !noWorkspace ? " opacity-40" : ""}`}
        aria-label={
          importNeedsConfig ? "Open Storage Sync settings" : "Import from Storage Sync"
        }
      >
        {syncing ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <CloudDownload className="h-4 w-4" />
        )}
      </button>
    </Tooltip>
  );

  const toolbar = (
    <TreeToolbar
      sortButton={null}
      searchNode={
        <div className="flex items-center gap-1">
          {openFolderButton}
          {showHtmlButton}
        </div>
      }
      onBeforeAction={pathPickerOpen ? closePathPicker : undefined}
      extraActions={importButton}
    />
  );

  const sidebarColumn = (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      <div className="shrink-0 border-b border-slate-200 px-2 py-2 dark:border-slate-700">
        <SidebarSection
          title="Test Results"
          titleRight={sidebarTitleRight}
          toolbar={toolbar}
        />
        <AutomationSyncStatusLine
          feedback={syncFeedback}
          onDismiss={() => setSyncFeedback(null)}
        />
      </div>
      {pathPickerOpen && !noWorkspace ? (
        <JunitResultsPathBar
          initialPath={resultsRoot}
          storagePath={storagePath}
          recentPaths={pathHistory}
          onApply={handleApplyResultsPath}
          onClose={closePathPicker}
        />
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {noWorkspace ? (
          <div className="flex flex-1 items-center justify-center px-3">
            <PageMessage variant="hint" title="Select a workspace to browse test results." />
          </div>
        ) : treeLoading ? (
          <div className="px-3 py-6 text-sm text-slate-500">Loading…</div>
        ) : (
          <JunitResultsTree
            nodes={visibleRootNodes}
            childrenByKey={visibleChildrenByKey}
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
            openedFolderPath={openedFolderPath}
            openedFolderName={openedFolderName}
            onToggleExpand={handleToggleExpand}
            onSelect={handleSelect}
            onOpenFolder={handleOpenFolderFocus}
            onCloseOpenedFolder={handleCloseOpenedFolder}
            emptyMessage={
              resultsRoot
                ? "Nothing found — CI needs a run folder under test_results (see Help in the detail panel)."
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
