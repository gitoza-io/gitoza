import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ClipboardCopy } from "lucide-react";
import UpdatedByLine from "./UpdatedByLine";
import { MetadataEnumChip, MetadataFieldRead } from "./MetadataField";
import DetailPanel from "./DetailPanel";
import Tooltip from "./Tooltip";
import MarkdownToolbar from "./MarkdownToolbar";
import BodyMarkdownEditor from "./BodyMarkdownEditor";
import StickyThenScroll from "./StickyThenScroll";
import {
  MetricCard,
  RELEASE_LIFECYCLE_STATUS_VISUAL,
  StatusCountList,
  TicketStatusProgressBar,
  TypeCountList,
  statusCountRowsFromBreakdown,
  typeCountRowsFromBreakdown,
} from "./overviewMetricCards";
import { useMarkdownEditor } from "../hooks/useMarkdownEditor";
import { useDebouncedAutoSave } from "../hooks/useDebouncedAutoSave";
import { DEBOUNCE_MS } from "../constants/autoSave";
import { registerAutoSaveFlush } from "../utils/autoSaveFlushRegistry";
import { getReleaseTicketBreakdown, updateRelease } from "../services/api";
import ReleaseLinkedRuns from "./ReleaseLinkedRuns";

const inlineCls =
  "bg-transparent border-0 border-b border-transparent outline-none transition-colors focus:border-indigo-400 dark:focus:border-indigo-500";

const RELEASE_STATUS_OPTIONS = [
  { value: "open", label: "Open" },
  { value: "shipped", label: "Shipped" },
  { value: "cancelled", label: "Cancelled" },
];

function capitalize(str) {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function normalizeReleaseDraft(d) {
  const name = (d.name || "").trim();
  return {
    name,
    status: (d.status || "open").trim().toLowerCase() || "open",
    body: d.body || "",
  };
}

/**
 * Release header summary panel (column 3 when no ticket selected).
 * Display-first metadata with debounced autosave.
 */
export default function ReleaseSummaryPanel({
  releaseDetail = null,
  loading = false,
  releaseDetailLoadGeneration = 0,
  repoSlug = null,
  onSaved = null,
  onNavigateToRun = null,
  onAfterRepoWrite = null,
}) {
  const [name, setName] = useState("");
  const [status, setStatus] = useState("open");
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [copiedReleaseId, setCopiedReleaseId] = useState(false);
  const [measuredBodyHeight, setMeasuredBodyHeight] = useState(null);
  const [formSyncedPath, setFormSyncedPath] = useState(null);
  const [breakdown, setBreakdown] = useState(null);
  const [breakdownLoading, setBreakdownLoading] = useState(false);
  const [breakdownError, setBreakdownError] = useState(null);
  const bodyMeasureRef = useRef(null);
  const prevInitKeyRef = useRef(null);
  const copyTimerRef = useRef(null);

  const releaseId = releaseDetail?.release_id || null;
  const selectedPath = releaseDetail?.file_path ?? null;

  const releaseDetailReady =
    !!releaseDetail &&
    !!selectedPath &&
    formSyncedPath === selectedPath &&
    formSyncedPath === releaseDetail.file_path;

  useEffect(() => {
    if (!releaseDetail) {
      setFormSyncedPath(null);
      prevInitKeyRef.current = null;
      return;
    }
    if (!selectedPath || releaseDetail.file_path !== selectedPath) {
      setFormSyncedPath(null);
      prevInitKeyRef.current = null;
      return;
    }
    const initKey = `${selectedPath}::${releaseDetailLoadGeneration}`;
    if (initKey === prevInitKeyRef.current) return;
    prevInitKeyRef.current = initKey;
    setName(releaseDetail.name ?? "");
    setStatus((releaseDetail.status || "open").toLowerCase());
    setBody(releaseDetail.body ?? "");
    setError("");
    setMeasuredBodyHeight(null);
    setFormSyncedPath(selectedPath);
  }, [releaseDetail, selectedPath, releaseDetailLoadGeneration]);

  useEffect(() => {
    if (!releaseDetailReady || !bodyMeasureRef.current) return;
    let cancelled = false;
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!cancelled && bodyMeasureRef.current) {
          setMeasuredBodyHeight(bodyMeasureRef.current.scrollHeight);
        }
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(id);
    };
  }, [releaseDetailReady, body]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!releaseId || !repoSlug) {
      setBreakdown(null);
      setBreakdownLoading(false);
      setBreakdownError(null);
      return undefined;
    }
    let cancelled = false;
    setBreakdownLoading(true);
    setBreakdownError(null);
    getReleaseTicketBreakdown(releaseId, repoSlug)
      .then((data) => {
        if (!cancelled) setBreakdown(data ?? null);
      })
      .catch(() => {
        if (!cancelled) {
          setBreakdown(null);
          setBreakdownError("Failed to load ticket breakdown.");
        }
      })
      .finally(() => {
        if (!cancelled) setBreakdownLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [releaseId, repoSlug, releaseDetail?.updated_at]);

  const draft = useMemo(() => ({ name, status, body }), [name, status, body]);
  const persisted = useMemo(
    () => ({
      name: releaseDetail?.name ?? "",
      status: (releaseDetail?.status || "open").toLowerCase(),
      body: releaseDetail?.body ?? "",
    }),
    [releaseDetail],
  );

  const handleAutoSave = useCallback(
    async (d) => {
      if (!releaseDetailReady || !releaseDetail?.file_path || !repoSlug) return;
      const trimmed = (d.name || "").trim();
      if (!trimmed) {
        setError("Name is required");
        return;
      }
      setError("");
      try {
        const updated = await updateRelease(
          releaseDetail.file_path,
          {
            name: trimmed,
            status: (d.status || "open").trim().toLowerCase() || "open",
            body: d.body || "",
          },
          repoSlug,
        );
        onSaved?.(updated);
      } catch (e) {
        setError(e?.message || "Failed to save");
        throw e;
      }
    },
    [releaseDetail?.file_path, repoSlug, onSaved, releaseDetailReady],
  );

  const normalizeForSave = useCallback(
    (d) => {
      const norm = normalizeReleaseDraft(d);
      if (!norm.name) {
        return normalizeReleaseDraft({
          name: releaseDetail?.name ?? "",
          status: (releaseDetail?.status || "open").toLowerCase(),
          body: releaseDetail?.body ?? "",
        });
      }
      return norm;
    },
    [releaseDetail?.name, releaseDetail?.status, releaseDetail?.body],
  );

  const { flush, saving } = useDebouncedAutoSave({
    enabled: releaseDetailReady && !!repoSlug,
    key: releaseDetail?.file_path,
    draft,
    persisted,
    normalize: normalizeForSave,
    save: handleAutoSave,
    delayMs: DEBOUNCE_MS,
  });

  useEffect(() => {
    return registerAutoSaveFlush(flush);
  }, [flush]);

  useEffect(() => {
    if (!releaseDetailReady) return;
    const trimmed = (name || "").trim();
    if (!trimmed) {
      setError("Name is required");
    } else {
      setError((prev) => (prev === "Name is required" ? "" : prev));
    }
  }, [name, releaseDetailReady]);

  const onCopyReleaseId = useCallback(async () => {
    const id = releaseDetail?.release_id;
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      setCopiedReleaseId(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedReleaseId(false), 1500);
    } catch {
      /* ignore */
    }
  }, [releaseDetail?.release_id]);

  const { toolbarProps, getLiveEditorProps } = useMarkdownEditor(body, setBody, {
    onBlur: () => flush(),
    growWithContent: true,
    initialHeight: measuredBodyHeight ?? undefined,
    livePreview: true,
    repoSlug,
  });

  const statusRows = useMemo(
    () => statusCountRowsFromBreakdown(breakdown?.by_status),
    [breakdown],
  );
  const typeRows = useMemo(
    () => typeCountRowsFromBreakdown(breakdown?.by_type),
    [breakdown],
  );
  const lifecycleKey = String(status || "open").trim().toLowerCase();
  const lifecycleClass =
    RELEASE_LIFECYCLE_STATUS_VISUAL[lifecycleKey] || RELEASE_LIFECYCLE_STATUS_VISUAL.open;

  if (loading && !releaseDetail) {
    return (
      <DetailPanel title="Release">
        <p className="p-4 text-sm text-slate-600 dark:text-slate-300">Loading…</p>
      </DetailPanel>
    );
  }

  if (!releaseDetail) {
    return (
      <DetailPanel title="Release">
        <p className="p-4 text-center text-sm text-slate-600 dark:text-slate-300">Select a release</p>
      </DetailPanel>
    );
  }

  const projectTitle = releaseDetail.project || "Release";

  const copyReleaseIdButton = (
    <Tooltip label={copiedReleaseId ? "Copied" : "Copy ID"} placement="bottom">
      <button
        type="button"
        onClick={onCopyReleaseId}
        disabled={!releaseDetail.release_id}
        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
        aria-label={copiedReleaseId ? "Copied" : "Copy release ID"}
      >
        {copiedReleaseId ? (
          <Check className="h-4 w-4 text-emerald-600" aria-hidden />
        ) : (
          <ClipboardCopy className="h-4 w-4" aria-hidden />
        )}
      </button>
    </Tooltip>
  );

  const bodyEditorProps = getLiveEditorProps({
    placeholder: "Short release description… (Markdown supported)",
    "aria-label": "Release body (Markdown)",
    className:
      "min-h-[7.5rem] w-full overflow-y-hidden resize-none border-0 bg-transparent text-sm leading-relaxed text-slate-800 outline-none placeholder:text-slate-400 dark:text-slate-200 dark:placeholder:text-slate-500",
    measureRef: bodyMeasureRef,
  });

  const releaseHeader = (
    <header className="relative z-20 border-b border-slate-200 bg-slate-50 px-3 py-3 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Untitled release"
          className={`${inlineCls} min-w-0 flex-1 rounded border border-indigo-200 bg-white text-lg font-bold leading-snug text-slate-900 outline-none ring-indigo-400 placeholder:text-slate-300 focus:border-indigo-400 focus:ring-2 dark:border-indigo-500/40 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-600`}
        />
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <div className="flex items-center gap-0.5">
          <span className="font-mono text-sm font-normal tracking-wide text-slate-800 dark:text-slate-100">
            {releaseDetail.release_id || "—"}
          </span>
          {copyReleaseIdButton}
        </div>
        {saving ? (
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Saving…</span>
        ) : null}
      </div>
      {error ? (
        <p className="mt-2 text-xs text-red-600 dark:text-red-400">{error}</p>
      ) : null}
    </header>
  );

  const metadataStrip = (
    <div className="flex flex-wrap items-stretch gap-2">
      <MetadataFieldRead label="Project" value={releaseDetail.project || "—"} />
      <MetadataEnumChip
        label="Status"
        value={status}
        options={RELEASE_STATUS_OPTIONS}
        onChange={setStatus}
        formatDisplay={(v) => capitalize(v)}
        valueClassName={`font-medium ${lifecycleClass}`.trim()}
      />
    </div>
  );

  return (
    <DetailPanel
      title={<span className="text-sm text-slate-700 dark:text-slate-300">{projectTitle}</span>}
      bodyScroll={false}
    >
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        <StickyThenScroll
          stickyContent={releaseHeader}
          scrollContent={
            <>
              <div className="px-3 pb-2 pt-3">{metadataStrip}</div>
              <div className="sticky top-0 z-10 border-b border-slate-200 bg-white px-3 pt-2 dark:border-slate-700 dark:bg-slate-900">
                <MarkdownToolbar {...toolbarProps} />
              </div>
              <div className="relative px-3 py-2">
                <BodyMarkdownEditor {...bodyEditorProps} />
              </div>
              {breakdownError ? (
                <p className="px-3 text-sm text-amber-700 dark:text-amber-300">{breakdownError}</p>
              ) : null}
              <div className="grid grid-cols-1 gap-3 px-3 lg:grid-cols-2">
                <MetricCard title="By status" titleId="release-overview-status-heading">
                  {breakdownLoading && !breakdown ? (
                    <p className="text-xs text-slate-600 dark:text-slate-300">…</p>
                  ) : (
                    <div className="space-y-3">
                      <TicketStatusProgressBar byStatus={breakdown?.by_status} />
                      <StatusCountList rows={statusRows} />
                    </div>
                  )}
                </MetricCard>
                <MetricCard title="By type" titleId="release-overview-type-heading">
                  {breakdownLoading && !breakdown ? (
                    <p className="text-xs text-slate-600 dark:text-slate-300">…</p>
                  ) : (
                    <TypeCountList rows={typeRows} />
                  )}
                </MetricCard>
              </div>
              <div className="px-3 pb-4">
                <ReleaseLinkedRuns
                  releaseId={releaseId}
                  repoSlug={repoSlug}
                  editable
                  onNavigateToRun={onNavigateToRun}
                  onAfterChange={onAfterRepoWrite}
                />
              </div>
            </>
          }
        />
        {releaseDetail.updated_at || releaseDetail.updated_by ? (
          <footer className="shrink-0 border-t border-slate-200 px-2 py-1.5 dark:border-slate-700">
            <UpdatedByLine
              updatedAt={releaseDetail.updated_at}
              updatedBy={releaseDetail.updated_by}
            />
          </footer>
        ) : null}
      </div>
    </DetailPanel>
  );
}