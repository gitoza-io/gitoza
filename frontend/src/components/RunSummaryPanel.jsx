import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import CommentStream from "./CommentStream";
import { useGitUserName } from "../hooks/useGitUserName";
import UpdatedByLine from "./UpdatedByLine";
import MarkdownEditorChrome from "./MarkdownEditorChrome";
import MarkdownToolbar from "./MarkdownToolbar";
import { useMarkdownEditor } from "../hooks/useMarkdownEditor";
import BodyMarkdownEditor from "./BodyMarkdownEditor";
import { renderMarkdown } from "./TestCaseDetailModal";
import DetailPanel from "./DetailPanel";
import MetadataMoreFields from "./MetadataMoreFields";
import {
  METADATA_VALUE_CLS,
  METADATA_VALUE_DEFAULT_CLS,
  MetadataInlineEditChip,
  MetadataLinkEditChip,
} from "./MetadataField";
import ApproveStatusBadge from "./ApproveStatusBadge";
import { useDebouncedAutoSave } from "../hooks/useDebouncedAutoSave";
import { DEBOUNCE_MS } from "../constants/autoSave";
import { registerAutoSaveFlush } from "../utils/autoSaveFlushRegistry";
import AssigneeInput from "./AssigneeInput";
import TicketIdsInput from "./TicketIdsInput";
import TicketIdChip from "./TicketIdChip";
import TicketIdTitleList from "./TicketIdTitleList";
import TicketReleaseInput from "./TicketReleaseInput";
import { ReleaseLinkContent } from "./ReleaseChip";
import { normalizeRequirementIds, mergeRunCoversFromCases, enrichCasesRequirementIdsFromLive } from "../utils/requirementIds";
import { fetchAllRunCases, getCaseDetail } from "../services/api";
import RunBreakdownStats from "./RunBreakdownStats";

const normalizeRunDraft = (d) => ({
  description: (d.description || "").trim(),
  assigned_to: (d.assignedTo || "").trim(),
  requirement_ids: normalizeRequirementIds(d.requirementIds ?? d.requirement_ids).join("\n"),
  release: (d.release || "").trim(),
});

function normalizeReleaseValue(v) {
  return (v || "").trim();
}

/** Prominent result summary: passed / failed / skipped / pending with color. */
function RunResultSummary({ run }) {
  const total = run?.total_cases ?? 0;
  const passed = run?.passed ?? 0;
  const failed = run?.failed ?? 0;
  const skipped = run?.skipped ?? 0;
  const pending = Math.max(0, total - passed - failed - skipped);
  if (total === 0) return null;
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <span className="rounded-ui bg-emerald-100 px-2.5 py-1 text-sm font-semibold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
        {passed} passed
      </span>
      <span className="rounded-ui bg-red-100 px-2.5 py-1 text-sm font-semibold text-red-800 dark:bg-red-500/20 dark:text-red-300">
        {failed} failed
      </span>
      {skipped > 0 && (
        <span className="rounded-ui bg-amber-100 px-2.5 py-1 text-sm font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
          {skipped} skipped
        </span>
      )}
      {pending > 0 && (
        <span className="rounded-ui bg-amber-50 px-2.5 py-1 text-sm font-medium text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
          {pending} pending
        </span>
      )}
    </div>
  );
}

/**
 * Shared run summary panel — display-first metadata with debounced auto-save when writable.
 */
function RunSummaryPanel({
  run,
  runCases: _runCases = [],
  loading: _loading = false,
  statusBadge = null,
  reviewEnabled = true,
  footer = null,
  readOnly = false,
  onSaveRun,
  onPostRunComment,
  onDeleteRunComment,
  repoSlug = null,
  gitProfileVersion = 0,
  allUsernames = null,
  onOpenTicket = null,
  onNavigateToRelease = null,
}) {
  const [localDesc, setLocalDesc] = useState(() => run?.description || "");
  const [localAssignedTo, setLocalAssignedTo] = useState(() => run?.assigned_to || "");
  const [localRequirementIds, setLocalRequirementIds] = useState(() =>
    normalizeRequirementIds(run),
  );
  const [localRelease, setLocalRelease] = useState(() => normalizeReleaseValue(run?.release));
  const [error, setError] = useState("");
  const [measuredDescHeight, setMeasuredDescHeight] = useState(null);
  const [commentPosting, setCommentPosting] = useState(false);
  const [addingFromCases, setAddingFromCases] = useState(false);
  const [forceShow, setForceShow] = useState(() => new Set());
  const [editingField, setEditingField] = useState(null);
  /**
   * Form fields have been filled from the current `run` (after effect runs).
   * Without this, a run switch can keep the previous run's draft while `run`
   * already points at the next run — autosave would PATCH the wrong header.
   */
  const [formSyncedRunId, setFormSyncedRunId] = useState(null);
  const gitUserName = useGitUserName(repoSlug, gitProfileVersion);

  const prevRunKeyRef = useRef(null);
  const prevDescRef = useRef(null);
  const prevAssignedRef = useRef(null);
  const prevReqRef = useRef(null);
  const prevReleaseRef = useRef(null);
  const descMeasureRef = useRef(null);

  const writable = Boolean(run) && !readOnly;
  const runDetailReady = Boolean(run?.run_id) && formSyncedRunId === run.run_id;

  useEffect(() => {
    if (!run?.run_id) {
      setFormSyncedRunId(null);
      prevRunKeyRef.current = null;
      return;
    }
    const initKey = run.run_id;
    const serverReq = normalizeRequirementIds(run);
    const serverRelease = normalizeReleaseValue(run.release);
    if (initKey !== prevRunKeyRef.current) {
      prevRunKeyRef.current = initKey;
      prevDescRef.current = run.description;
      prevAssignedRef.current = run.assigned_to;
      prevReqRef.current = serverReq.join("\n");
      prevReleaseRef.current = serverRelease;
      setLocalDesc(run.description || "");
      setLocalAssignedTo(run.assigned_to || "");
      setLocalRequirementIds(serverReq);
      setLocalRelease(serverRelease);
      setError("");
      setForceShow(new Set());
      setEditingField(null);
      setFormSyncedRunId(initKey);
      return;
    }
    if (!writable) {
      setFormSyncedRunId(initKey);
      return;
    }
    if (run.description !== prevDescRef.current && localDesc === (prevDescRef.current ?? "")) {
      prevDescRef.current = run.description;
      setLocalDesc(run.description || "");
    }
    if (run.assigned_to !== prevAssignedRef.current && localAssignedTo === (prevAssignedRef.current ?? "")) {
      prevAssignedRef.current = run.assigned_to;
      setLocalAssignedTo(run.assigned_to || "");
    }
    const serverReqKey = serverReq.join("\n");
    if (
      serverReqKey !== prevReqRef.current &&
      normalizeRequirementIds(localRequirementIds).join("\n") === (prevReqRef.current ?? "")
    ) {
      prevReqRef.current = serverReqKey;
      setLocalRequirementIds(serverReq);
    }
    if (
      serverRelease !== prevReleaseRef.current &&
      normalizeReleaseValue(localRelease) === (prevReleaseRef.current ?? "")
    ) {
      prevReleaseRef.current = serverRelease;
      setLocalRelease(serverRelease);
    }
    setFormSyncedRunId(initKey);
  }, [writable, run, localDesc, localAssignedTo, localRequirementIds, localRelease]);

  useEffect(() => {
    if (writable || !descMeasureRef.current) return;
    setMeasuredDescHeight(null);
  }, [writable]);

  useEffect(() => {
    if (!writable || !descMeasureRef.current) return;
    let cancelled = false;
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!cancelled && descMeasureRef.current) {
          setMeasuredDescHeight(descMeasureRef.current.scrollHeight);
        }
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(id);
    };
  }, [writable, localDesc]);

  const runDraft = {
    description: localDesc,
    assignedTo: localAssignedTo,
    requirementIds: localRequirementIds,
    release: localRelease,
  };
  const persistedRunDraft = {
    description: run?.description || "",
    assignedTo: run?.assigned_to || "",
    requirementIds: normalizeRequirementIds(run),
    release: normalizeReleaseValue(run?.release),
  };

  const displayRequirementIds = useMemo(
    () => normalizeRequirementIds(localRequirementIds),
    [localRequirementIds],
  );

  const revealField = useCallback((id) => {
    setForceShow((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    setEditingField(id);
  }, []);

  const handleAutoSaveRun = useCallback(
    async (draft, runIdFromHook) => {
      setError("");
      const runId = runIdFromHook ?? run?.run_id;
      if (!runId || formSyncedRunId !== runId) return;
      try {
        await onSaveRun?.({
          description: (draft.description || "").trim(),
          assigned_to: (draft.assignedTo || "").trim(),
          requirement_ids: normalizeRequirementIds(draft.requirementIds),
          release: normalizeReleaseValue(draft.release),
          run_id: runId,
        });
      } catch (err) {
        setError(err?.response?.data?.detail || err?.message || "Failed to save");
      }
    },
    [onSaveRun, run, formSyncedRunId],
  );

  const { flush } = useDebouncedAutoSave({
    enabled: writable && runDetailReady,
    key: run?.run_id,
    draft: runDraft,
    persisted: persistedRunDraft,
    normalize: normalizeRunDraft,
    save: handleAutoSaveRun,
    delayMs: DEBOUNCE_MS,
    silent: true,
  });

  useEffect(() => {
    return registerAutoSaveFlush(flush);
  }, [flush]);

  const handleAddFromCases = useCallback(async () => {
    if (!run?.run_id || addingFromCases || !runDetailReady) return;
    setAddingFromCases(true);
    setError("");
    try {
      const cases = await fetchAllRunCases(run.run_id, repoSlug);
      const enriched = await enrichCasesRequirementIdsFromLive(cases, (fp) =>
        getCaseDetail(fp, repoSlug),
      );
      const merged = mergeRunCoversFromCases(localRequirementIds, enriched);
      const mergedKey = merged.join("\n");
      const currentKey = normalizeRequirementIds(localRequirementIds).join("\n");
      if (mergedKey === currentKey) {
        return;
      }
      setLocalRequirementIds(merged);
      prevReqRef.current = mergedKey;
      await onSaveRun?.({
        description: (localDesc || "").trim(),
        assigned_to: (localAssignedTo || "").trim(),
        requirement_ids: merged,
        release: normalizeReleaseValue(localRelease),
        run_id: run.run_id,
      });
    } catch (err) {
      setError(err?.message || "Failed to load cases for this run");
    } finally {
      setAddingFromCases(false);
    }
  }, [
    run?.run_id,
    localRequirementIds,
    localDesc,
    localAssignedTo,
    localRelease,
    repoSlug,
    addingFromCases,
    onSaveRun,
    runDetailReady,
  ]);

  const handlePostComment = useCallback(
    async (text) => {
      if (!run?.run_id || !onPostRunComment) return;
      setCommentPosting(true);
      try {
        await onPostRunComment(run.run_id, text);
      } finally {
        setCommentPosting(false);
      }
    },
    [run?.run_id, onPostRunComment],
  );

  const handleDeleteComment = useCallback(
    async (index) => {
      if (!run?.run_id || !onDeleteRunComment) return;
      await onDeleteRunComment(run.run_id, index);
    },
    [run?.run_id, onDeleteRunComment],
  );

  const commentBlock = run ? (
    <CommentStream
      comments={run.comments ?? []}
      currentAuthor={gitUserName}
      onPost={onPostRunComment && !readOnly ? handlePostComment : undefined}
      onDelete={onDeleteRunComment && !readOnly ? handleDeleteComment : undefined}
      disabled={readOnly}
      posting={commentPosting}
    />
  ) : null;

  const { toolbarProps, getLiveEditorProps } = useMarkdownEditor(localDesc, setLocalDesc, {
    onBlur: () => flush(),
    disabled: readOnly,
    growWithContent: true,
    initialHeight: measuredDescHeight ?? undefined,
    livePreview: true,
    repoSlug,
    entityKey: run?.run_id || null,
  });

  if (!run) return null;

  const viewRequirementIds = normalizeRequirementIds(run);

  const subtitle = (run.updated_at || run.updated_by) ? (
    <p className="text-xs text-slate-500 dark:text-slate-400">
      <UpdatedByLine updatedAt={run.updated_at} updatedBy={run.updated_by} />
    </p>
  ) : null;

  const panelTitle = run.name;
  const panelBadge =
    statusBadge ?? (
      <ApproveStatusBadge status={run.approve_status} entityType="run" reviewEnabled={reviewEnabled} />
    );

  if (readOnly) {
    return (
      <DetailPanel title={panelTitle} statusBadge={panelBadge} subtitle={subtitle} footer={footer}>
        <RunResultSummary run={run} />

        {run.assigned_to ? (
          <p className="mb-3 text-sm text-slate-700 dark:text-slate-300">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Assigned to{" "}
            </span>
            <span className="font-semibold">{run.assigned_to}</span>
          </p>
        ) : null}

        {normalizeReleaseValue(run.release) ? (
          <p className="mb-3 text-sm text-slate-700 dark:text-slate-300">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Release{" "}
            </span>
            <ReleaseLinkContent
              releaseId={run.release}
              repoSlug={repoSlug}
              onNavigateToRelease={onNavigateToRelease}
            />
          </p>
        ) : null}

        {viewRequirementIds.length > 0 ? (
          <div className="mb-3">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Covers
            </span>
            <TicketIdTitleList
              ticketIds={viewRequirementIds}
              repoSlug={repoSlug}
              onOpenTicket={onOpenTicket}
            />
          </div>
        ) : null}

        {run.description ? (
          <article className="prose-rex mb-3">{renderMarkdown(run.description, { repoSlug })}</article>
        ) : (
          <p className="mb-3 text-sm text-slate-400 dark:text-slate-500">No description.</p>
        )}

        {commentBlock ? <div className="mt-6">{commentBlock}</div> : null}

        <div className="mt-6 pb-4">
          <RunBreakdownStats runId={run.run_id} repoSlug={repoSlug} totalCases={run.total_cases ?? 0} />
        </div>
      </DetailPanel>
    );
  }

  const descEditorProps = getLiveEditorProps({
    placeholder: "Add a description… (Markdown supported)",
    "aria-label": "Run description (Markdown)",
    className:
      "min-h-[7.5rem] w-full overflow-y-hidden resize-none border-0 bg-transparent text-sm leading-relaxed text-slate-800 outline-none placeholder:text-slate-400 dark:text-slate-200 dark:placeholder:text-slate-500",
    measureRef: descMeasureRef,
    onOpenTicket,
  });

  const hasRelease = !!normalizeReleaseValue(localRelease);
  const hasCovers = displayRequirementIds.length > 0;
  const showRelease =
    hasRelease || forceShow.has("release") || editingField === "release";
  const showCovers = hasCovers || forceShow.has("covers");
  const moreFieldItems = [];
  if (!hasRelease && !forceShow.has("release")) {
    moreFieldItems.push({ id: "release", label: "Release" });
  }
  if (!hasCovers && !forceShow.has("covers")) {
    moreFieldItems.push({ id: "covers", label: "Covers" });
  }

  const runMetadataStrip = (
    <div className="flex flex-wrap items-stretch gap-x-1 gap-y-1">
      <MetadataInlineEditChip
        label="Assignee"
        display={
          localAssignedTo ? (
            <span className={`${METADATA_VALUE_CLS} ${METADATA_VALUE_DEFAULT_CLS}`}>
              {localAssignedTo}
            </span>
          ) : null
        }
        emptyDisplay="add"
        editing={editingField === "assignee" ? true : undefined}
        onEditingChange={(next) => {
          if (!next && editingField === "assignee") setEditingField(null);
        }}
      >
        {({ close }) => (
          <AssigneeInput
            value={localAssignedTo}
            onChange={setLocalAssignedTo}
            onBlur={() => {
              void flush();
              close();
            }}
            suggestions={allUsernames ?? []}
            placeholder="Default for cases in this run"
            embedded
          />
        )}
      </MetadataInlineEditChip>
      {showRelease ? (
        <MetadataLinkEditChip
          label="Release"
          hasValue={hasRelease}
          emptyDisplay="add"
          editing={editingField === "release" ? true : undefined}
          onEditingChange={(next) => {
            if (!next && editingField === "release") setEditingField(null);
          }}
          linkContent={
            <ReleaseLinkContent
              releaseId={localRelease}
              repoSlug={repoSlug}
              onNavigateToRelease={onNavigateToRelease}
            />
          }
        >
          {({ close }) => (
            <TicketReleaseInput
              value={localRelease}
              onChange={(id) => setLocalRelease(normalizeReleaseValue(id))}
              onBlur={() => {
                void flush();
                close();
              }}
              repoSlug={repoSlug}
              embedded
            />
          )}
        </MetadataLinkEditChip>
      ) : null}
      {showCovers ? (
        <MetadataLinkEditChip
          label="Covers"
          className="min-w-[12rem]"
          hasValue={hasCovers}
          emptyDisplay="add"
          editing={editingField === "covers" ? true : undefined}
          onEditingChange={(next) => {
            if (!next && editingField === "covers") setEditingField(null);
          }}
          linkContent={
            <div className="inline-flex max-w-full flex-wrap items-center gap-1">
              {displayRequirementIds.map((id) => (
                <TicketIdChip
                  key={id}
                  ticketId={id}
                  repoSlug={repoSlug}
                  onOpenTicket={onOpenTicket}
                  showLabel={false}
                />
              ))}
            </div>
          }
        >
          <div className="w-full space-y-1">
            <button
              type="button"
              onClick={handleAddFromCases}
              disabled={addingFromCases}
              className="rounded px-1.5 py-0.5 text-[11px] font-medium text-indigo-600 hover:bg-indigo-50 disabled:opacity-50 dark:text-indigo-400 dark:hover:bg-slate-800"
            >
              {addingFromCases ? "Adding…" : "Add from cases in this run"}
            </button>
            <TicketIdsInput
              value={localRequirementIds}
              onChange={(ids) => setLocalRequirementIds(normalizeRequirementIds(ids))}
              repoSlug={repoSlug}
              embedded
            />
          </div>
        </MetadataLinkEditChip>
      ) : null}
      <MetadataMoreFields items={moreFieldItems} onSelect={revealField} />
    </div>
  );

  return (
    <DetailPanel
      title={panelTitle}
      statusBadge={panelBadge}
      subtitle={subtitle}
      footer={footer}
      bodyScroll={false}
    >
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        <div className="shrink-0 px-2 pt-2">
          <RunResultSummary run={run} />
          <div className="px-1 pb-2 pt-1">{runMetadataStrip}</div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <MarkdownEditorChrome
            isViewMode={toolbarProps.isViewMode}
            onToggleViewEdit={toolbarProps.onToggleViewEdit}
            disabled={readOnly}
            stickyClassName="sticky top-0 z-10 border-b border-slate-200 bg-white px-2 pt-1 dark:border-slate-700 dark:bg-slate-900"
            toolbar={<MarkdownToolbar {...toolbarProps} />}
          >
            <div className="relative px-2 pb-2 pt-1">
              <BodyMarkdownEditor {...descEditorProps} />
            </div>
            {error ? (
              <div className="mx-2 mb-3 rounded border border-red-300 bg-red-50 px-3 py-1.5 text-xs text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300">
                {error}
              </div>
            ) : null}
            {commentBlock ? <div className="mt-6 px-2">{commentBlock}</div> : null}
            <div className="mt-6 px-2 pb-4">
              <RunBreakdownStats runId={run.run_id} repoSlug={repoSlug} totalCases={run.total_cases ?? 0} />
            </div>
          </MarkdownEditorChrome>
        </div>
      </div>
    </DetailPanel>
  );
}

export default RunSummaryPanel;