import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CommentStream from "./CommentStream";
import { useGitUserName } from "../hooks/useGitUserName";
import { FilePlus2, MoreHorizontal, Save, Table2, X } from "lucide-react";
import CaseBreadcrumb from "./CaseBreadcrumb";
import { CustomFieldsEditStrip } from "./CaseCustomFields";
import {
  METADATA_VALUE_CLS,
  METADATA_VALUE_DEFAULT_CLS,
  MetadataEnumChip,
  MetadataInlineEditChip,
  MetadataLinkEditChip,
} from "./MetadataField";
import TicketIdChip from "./TicketIdChip";
import { getTagColorClass } from "../utils/tagColor";
import DetailPanel from "./DetailPanel";
import DetailPlainTitle from "./DetailPlainTitle";
import MetadataMoreFields from "./MetadataMoreFields";
import Tooltip from "./Tooltip";
import ToolbarPopover from "./ToolbarPopover";
import {
  SORT_DROPDOWN_CONTAINER_CLASS,
  SORT_OPTION_ROW_CLASS,
} from "./SortDropdown";
import DetailPanelEmpty from "./DetailPanelEmpty";
import ApproveStatusBadge from "./ApproveStatusBadge";
import MarkdownEditorChrome from "./MarkdownEditorChrome";
import MarkdownToolbar from "./MarkdownToolbar";
import EntityLinkPicker from "./EntityLinkPicker";
import StickyThenScroll from "./StickyThenScroll";
import { useMarkdownEditor } from "../hooks/useMarkdownEditor";
import BodyMarkdownEditor from "./BodyMarkdownEditor";
import { priorityColors } from "./TestCaseDetailModal";
import AssigneeInput from "./AssigneeInput";
import TagsInput from "./TagsInput";
import TicketIdsInput from "./TicketIdsInput";
import { normalizeRequirementIds } from "../utils/requirementIds";
import { useDebouncedAutoSave } from "../hooks/useDebouncedAutoSave";
import { DEBOUNCE_MS } from "../constants/autoSave";
import { registerAutoSaveFlush } from "../utils/autoSaveFlushRegistry";
import { syncedSaveTarget } from "../utils/syncedSaveTarget";
import UpdatedByLine from "./UpdatedByLine";
import { isCaseArchived } from "../utils/caseArchived";
import { getCaseTemplateContent, listCaseTemplates, saveCaseTemplate, saveTestAsset } from "../services/api";
import { DEFAULT_CASE_BODY } from "../constants/defaultCaseBodyTemplates";
import { generateAssetFileName } from "../utils/generateAssetFileName";
import { markdownImageSnippet } from "../utils/markdownImageSnippet";
import { actionExpectationTableSnippet } from "../utils/actionExpectationTable";
import { formatWikiPageLink, formatWikiTicketLink } from "../utils/ticketLinks";
import { isTauri } from "../utils/tauriEnv";

const inputCls =
  "w-full rounded border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none ring-indigo-400 transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500";
const selectCls =
  "w-full rounded border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none ring-indigo-400 transition focus:ring-2 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100";
const labelCls = "mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400";

const CASE_PRIORITY_OPTIONS = [
  { value: "high", label: "High", labelClass: priorityColors.high },
  { value: "medium", label: "Medium", labelClass: priorityColors.medium },
  { value: "low", label: "Low", labelClass: priorityColors.low },
];

function capitalize(str) {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1);
}

const normalizeParamsRecord = (params) => {
  const entries = Object.entries(params ?? {})
    .map(([k, v]) => [String(k).trim(), String(v).trim()])
    .filter(([k, v]) => k && v)
    .sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(Object.fromEntries(entries));
};

const normalizeCaseDraft = (d) => ({
  title: (d.title || "").trim(),
  priority: (d.priority || "medium").trim().toLowerCase(),
  tags: (d.tagsStr || "").split(",").map((t) => t.trim()).filter(Boolean).join(","),
  requirement_ids: normalizeRequirementIds(d.requirementIds).join("\n"),
  assigned_to: (d.assignedTo || "").trim(),
  automated: Boolean(d.automated),
  body: (d.body || "").trim(),
  params: normalizeParamsRecord(d.params),
});

/**
 * Fixed right panel: empty state, editable detail, or create. Save-as-template uses a small name modal.
 * Detail auto-saves with debounce when ready and not locked.
 */
function CaseEditorPanel({
  caseDetail,
  selectedCaseFilePath,
  caseDetailLoading = false,
  onClearSelection,
  onSave,
  onPostCaseComment,
  onDeleteCaseComment,
  onArchive,
  showCreateForm,
  onStartCreate,
  onCancelCreate,
  onCreate,
  directory,
  targetFolder,
  editorLocked = false,
  allTags = null,
  paramKeys = null,
  paramValuesByKey = null,
  allUsernames = null,
  repoSlug = null,
  reviewEnabled = true,
  storageSyncConfigured = false,
  onOpenStorageSyncSettings,
  gitProfileVersion = 0,
  onOpenTicket = null,
  onOpenWikiPage = null,
}) {
  const [caseId, setCaseId] = useState("");
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState("medium");
  const [status, setStatus] = useState("active");
  const [tagsStr, setTagsStr] = useState("");
  const [requirementIds, setRequirementIds] = useState([]);
  const [assignedTo, setAssignedTo] = useState("");
  const [automated, setAutomated] = useState(false);
  const [params, setParams] = useState({});
  const [body, setBody] = useState("");
  const [assetUploading, setAssetUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const imageInputRef = useRef(null);
  const linkButtonRef = useRef(null);
  const pendingLinkSelectionRef = useRef(null);
  const [entityLinkPickerOpen, setEntityLinkPickerOpen] = useState(false);
  const [error, setError] = useState("");
  const [measuredBodyHeight, setMeasuredBodyHeight] = useState(null);
  const [caseTemplates, setCaseTemplates] = useState([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [saveTemplateModalOpen, setSaveTemplateModalOpen] = useState(false);
  const [saveTemplateName, setSaveTemplateName] = useState("");
  const [saveTemplateError, setSaveTemplateError] = useState("");
  const [saveTemplateSubmitting, setSaveTemplateSubmitting] = useState(false);
  const [commentPosting, setCommentPosting] = useState(false);
  const [forceShow, setForceShow] = useState(() => new Set());
  const [editingField, setEditingField] = useState(null);
  const [customStartNonce, setCustomStartNonce] = useState(0);
  const gitUserName = useGitUserName(repoSlug, gitProfileVersion);

  const prevInitKeyRef = useRef(null);
  const titleInputRef = useRef(null);
  const bodyMeasureRef = useRef(null);
  const moreMenuRef = useRef(null);
  /**
   * Form fields have been filled from the current `caseDetail` for this selection (after effect runs).
   * Without this, one render can have tree+API aligned on case B while React state still holds A's draft
   * — autosave would PUT A's body under B's path (wrong-file write).
   */
  const [formSyncedPath, setFormSyncedPath] = useState(null);

  /** Detail row matches tree selection, fetch finished, and form draft matches that case (avoids wrong-file PUT). */
  const caseDetailReady =
    !caseDetailLoading &&
    !!caseDetail &&
    !!selectedCaseFilePath &&
    caseDetail.file_path === selectedCaseFilePath &&
    formSyncedPath === selectedCaseFilePath &&
    formSyncedPath === caseDetail.file_path;

  // Sync form state when selected case changes (same as RunSummaryPanel: always re-init on entity change
  // so draft is never stale and debounce cannot write A's content to B when user switched case before timer fired).
  useEffect(() => {
    if (!caseDetail) {
      setFormSyncedPath(null);
      prevInitKeyRef.current = null;
      return;
    }
    if (caseDetail.file_path !== selectedCaseFilePath) {
      setFormSyncedPath(null);
      prevInitKeyRef.current = null;
      return;
    }
    const initKey = selectedCaseFilePath;
    if (initKey === prevInitKeyRef.current) return;
    prevInitKeyRef.current = initKey;
    setCaseId(caseDetail.case_id ?? "");
    setTitle(caseDetail.title ?? "");
    setPriority((caseDetail.priority ?? "medium").toLowerCase());
    setStatus((caseDetail.status ?? "active").toLowerCase());
    setTagsStr(Array.isArray(caseDetail.tags) ? caseDetail.tags.join(", ") : "");
    setRequirementIds(normalizeRequirementIds(caseDetail));
    setAssignedTo(caseDetail.assigned_to ?? "");
    setAutomated(Boolean(caseDetail.automated));
    setParams(caseDetail.params ?? {});
    setBody(caseDetail.body ?? "");
    setError("");
    setForceShow(new Set());
    setEditingField(null);
    setFormSyncedPath(selectedCaseFilePath);
  }, [caseDetail, selectedCaseFilePath]);

  const revealField = useCallback((id) => {
    setForceShow((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    if (id === "custom") {
      setCustomStartNonce((n) => n + 1);
      setEditingField(null);
      return;
    }
    setEditingField(id);
  }, []);

  useEffect(() => {
    if (!caseDetailReady || editorLocked) {
      setMeasuredBodyHeight(null);
    }
  }, [caseDetailReady, editorLocked]);

  useEffect(() => {
    if (!caseDetailReady || editorLocked || !bodyMeasureRef.current) return;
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
  }, [caseDetailReady, editorLocked, body]);

  useEffect(() => {
    if (showCreateForm) {
      setCaseId("");
      setTitle("");
      setPriority("medium");
      setStatus("active");
      setTagsStr("");
      setRequirementIds([]);
      setAutomated(false);
      setParams({});
      setBody(DEFAULT_CASE_BODY);
      setError("");
    }
  }, [showCreateForm]);

  const isValidTitle = title.trim().length > 0;
  const canCreate = isValidTitle && !loading;

  // --- Auto-save for edit mode ---
  const draft = useMemo(
    () => ({ title, priority, tagsStr, requirementIds, assignedTo, automated, body, params }),
    [title, priority, tagsStr, requirementIds, assignedTo, automated, body, params],
  );

  const persistedSnapshot = useMemo(
    () => ({
      title: caseDetail?.title ?? "",
      priority: (caseDetail?.priority ?? "medium").toLowerCase(),
      tagsStr: Array.isArray(caseDetail?.tags) ? caseDetail.tags.join(", ") : "",
      requirementIds: normalizeRequirementIds(caseDetail),
      assignedTo: caseDetail?.assigned_to ?? "",
      automated: Boolean(caseDetail?.automated),
      body: caseDetail?.body ?? "",
      params: caseDetail?.params ?? {},
    }),
    [caseDetail],
  );

  const displayTags = useMemo(
    () =>
      (tagsStr || "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    [tagsStr],
  );

  const persistedTags = useMemo(() => {
    if (Array.isArray(allTags) && allTags.length > 0) {
      return Array.from(
        new Set(
          allTags
            .map((t) => String(t).trim())
            .filter(Boolean),
        ),
      );
    }
    const raw = persistedSnapshot.tagsStr || "";
    const parts = raw
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    return Array.from(new Set(parts));
  }, [allTags, persistedSnapshot.tagsStr]);

  const handleTagsChange = useCallback((tags) => {
    setTagsStr((Array.isArray(tags) ? tags : []).join(", "));
  }, []);

  const handleAutoSave = useCallback(
    async (d) => {
      const targetPath = syncedSaveTarget({
        ready: caseDetailReady,
        syncedPath: formSyncedPath,
        detailPath: caseDetail?.file_path,
        selectedPath: selectedCaseFilePath,
      });
      if (!targetPath || !onSave) return;
      setError("");
      const tags = (d.tagsStr || "").split(",").map((t) => t.trim()).filter(Boolean);
      try {
        await onSave({
          file_path: targetPath,
          case_id: (caseDetail?.case_id ?? caseId).trim(),
          title: d.title.trim(),
          priority: d.priority,
          status: caseDetail?.status ?? status,
          approve_status: caseDetail?.approve_status ?? "draft",
          tags,
          requirement_ids: normalizeRequirementIds(d.requirementIds),
          assigned_to: (d.assignedTo || "").trim(),
          automated: Boolean(d.automated),
          body: (d.body || "").trim(),
          params: d.params ?? {},
        });
      } catch (err) {
        setError(err?.response?.data?.detail || err?.message || "Auto-save failed");
      }
    },
    [onSave, selectedCaseFilePath, caseDetail, caseId, status, caseDetailReady, formSyncedPath],
  );

  const { flush } = useDebouncedAutoSave({
    enabled: !editorLocked && !!selectedCaseFilePath && caseDetailReady,
    key: selectedCaseFilePath,
    draft,
    persisted: persistedSnapshot,
    normalize: normalizeCaseDraft,
    save: handleAutoSave,
    delayMs: DEBOUNCE_MS,
    silent: true,
  });

  useEffect(() => {
    return registerAutoSaveFlush(flush);
  }, [flush]);

  useEffect(() => {
    if (editorLocked || !repoSlug || !caseDetailReady) {
      setCaseTemplates([]);
      setMoreMenuOpen(false);
      return;
    }
    let cancelled = false;
    setTemplatesLoading(true);
    listCaseTemplates(repoSlug)
      .then((data) => {
        if (!cancelled) setCaseTemplates(Array.isArray(data?.items) ? data.items : []);
      })
      .catch(() => {
        if (!cancelled) setCaseTemplates([]);
      })
      .finally(() => {
        if (!cancelled) setTemplatesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [editorLocked, repoSlug, caseDetailReady, selectedCaseFilePath]);

  const handleInsertTemplate = useCallback(
    async (filePath) => {
      if (!filePath || !repoSlug) {
        setError("Connect a workspace repository to load templates from disk.");
        setMoreMenuOpen(false);
        return;
      }
      setError("");
      try {
        const data = await getCaseTemplateContent(filePath, repoSlug);
        const content = data?.content ?? "";
        setBody(content);
      } catch (err) {
        setError(err?.response?.data?.detail || err?.message || "Failed to load template");
      } finally {
        setMoreMenuOpen(false);
      }
    },
    [repoSlug],
  );

  const handleOpenSaveTemplateModal = useCallback(async () => {
    setMoreMenuOpen(false);
    await flush();
    setSaveTemplateName("");
    setSaveTemplateError("");
    setSaveTemplateModalOpen(true);
  }, [flush]);

  const handleSaveTemplateForm = useCallback(
    async (e) => {
      e.preventDefault();
      const name = saveTemplateName.trim();
      if (!name || !repoSlug) return;
      setSaveTemplateSubmitting(true);
      setSaveTemplateError("");
      try {
        await saveCaseTemplate({ name, body }, repoSlug);
        setSaveTemplateModalOpen(false);
        const data = await listCaseTemplates(repoSlug);
        setCaseTemplates(Array.isArray(data?.items) ? data.items : []);
      } catch (err) {
        setSaveTemplateError(err?.response?.data?.detail || err?.message || "Failed to save template");
      } finally {
        setSaveTemplateSubmitting(false);
      }
    },
    [saveTemplateName, body, repoSlug],
  );

  const { toolbarProps, getLiveEditorProps, insertAtCursor, liveEditorRef } = useMarkdownEditor(body, setBody, {
    onBlur: flush,
    disabled: editorLocked,
    growWithContent: true,
    initialHeight: measuredBodyHeight ?? undefined,
    livePreview: true,
    repoSlug,
    entityKey: selectedCaseFilePath || null,
  });

  const processImageFile = useCallback(
    async (file) => {
      if (!repoSlug || !file?.type?.startsWith("image/")) {
        setError("Only image files can be attached.");
        return;
      }
      setAssetUploading(true);
      setError("");
      try {
        const name = generateAssetFileName(file.type);
        const bytes = new Uint8Array(await file.arrayBuffer());
        await saveTestAsset(repoSlug, name, Array.from(bytes));
        insertAtCursor(markdownImageSnippet(name));
      } catch (err) {
        setError(err?.message || String(err) || "Failed to save image");
      } finally {
        setAssetUploading(false);
      }
    },
    [repoSlug, insertAtCursor],
  );

  const handleImageInputChange = useCallback(
    (e) => {
      const file = e.target.files?.[0];
      if (file) processImageFile(file);
      e.target.value = "";
    },
    [processImageFile],
  );

  const imageBlockedBySync = isTauri() && Boolean(repoSlug) && !storageSyncConfigured;

  const handleInsertImageClick = useCallback(() => {
    if (!isTauri()) {
      setError("Image insert is available in the desktop app only.");
      return;
    }
    if (!repoSlug) {
      setError("Connect a workspace repository to attach images.");
      return;
    }
    if (imageBlockedBySync) {
      onOpenStorageSyncSettings?.();
      return;
    }
    imageInputRef.current?.click();
  }, [repoSlug, imageBlockedBySync, onOpenStorageSyncSettings]);

  const handleInsertEntityLinkClick = useCallback(() => {
    if (!repoSlug) return;
    const ed = liveEditorRef.current;
    const el = ed?.getTextareaRef?.() ?? null;
    if (el && typeof el.selectionStart === "number" && typeof el.selectionEnd === "number") {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const selected = (el.value || "").slice(start, end).trim();
      pendingLinkSelectionRef.current =
        end > start
          ? { label: selected, start, end }
          : { label: "", start, end: start };
    } else if (typeof ed?.getSelectedText === "function") {
      const selected = (ed.getSelectedText() || "").trim();
      pendingLinkSelectionRef.current = { label: selected, start: 0, end: 0 };
    } else {
      pendingLinkSelectionRef.current = null;
    }
    setEntityLinkPickerOpen((open) => !open);
  }, [repoSlug, liveEditorRef]);

  const applyLinkSnippet = useCallback(
    (snippet) => {
      if (!snippet) return;
      const pending = pendingLinkSelectionRef.current;
      const el = liveEditorRef.current?.getTextareaRef?.() ?? null;
      if (el && pending && typeof pending.start === "number" && pending.end > pending.start) {
        el.focus();
        el.setSelectionRange(pending.start, pending.end);
      }
      insertAtCursor(`${snippet} `);
      pendingLinkSelectionRef.current = null;
    },
    [insertAtCursor, liveEditorRef],
  );

  const handleEntityLinkSelect = useCallback(
    (item) => {
      const id = (item?.id || "").trim();
      if (!id || !item?.kind) return;
      const pending = pendingLinkSelectionRef.current;
      const selectedLabel = (pending?.label || "").trim();
      const rowTitle = (item?.title || "").trim();
      const snippet =
        item.kind === "wiki"
          ? formatWikiPageLink(id, selectedLabel || rowTitle)
          : formatWikiTicketLink(id, selectedLabel || rowTitle);
      applyLinkSnippet(snippet);
      setEntityLinkPickerOpen(false);
    },
    [applyLinkSnippet],
  );

  const handleInsertActionExpectationTable = useCallback(() => {
    insertAtCursor(actionExpectationTableSnippet());
  }, [insertAtCursor]);

  const handlePostComment = useCallback(
    async (text) => {
      if (!caseDetail?.file_path || !onPostCaseComment) return;
      setCommentPosting(true);
      try {
        await onPostCaseComment(caseDetail.file_path, text);
      } finally {
        setCommentPosting(false);
      }
    },
    [caseDetail?.file_path, onPostCaseComment],
  );

  const handleDeleteComment = useCallback(
    async (index) => {
      if (!caseDetail?.file_path || !onDeleteCaseComment) return;
      await onDeleteCaseComment(caseDetail.file_path, index);
    },
    [caseDetail?.file_path, onDeleteCaseComment],
  );

  const caseCommentStream = caseDetail ? (
    <CommentStream
      comments={caseDetail.comments ?? []}
      currentAuthor={gitUserName}
      onPost={onPostCaseComment && !editorLocked ? handlePostComment : undefined}
      onDelete={onDeleteCaseComment && !editorLocked ? handleDeleteComment : undefined}
      disabled={editorLocked}
      posting={commentPosting}
    />
  ) : null;

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!canCreate || !directory) return;
    setLoading(true);
    setError("");
    const tags = tagsStr.split(",").map((t) => t.trim()).filter(Boolean);
    try {
      await onCreate({
        case_id: "",
        title: title.trim(),
        priority,
        status,
        tags,
        requirement_ids: normalizeRequirementIds(requirementIds),
        automated: automated || undefined,
        params: Object.keys(params ?? {}).length > 0 ? params : undefined,
        directory,
        target_folder: targetFolder || undefined,
      });
      onCancelCreate?.();
    } catch (err) {
      setError(err?.response?.data?.detail || err?.message || "Failed to create");
    } finally {
      setLoading(false);
    }
  };

  // ─── Loading detail after tree selection (avoid empty vs wrong-content flash) ───
  if (selectedCaseFilePath && caseDetailLoading && !caseDetail && !showCreateForm) {
    return (
      <DetailPanel>
        <div className="flex min-h-[12rem] flex-1 items-center justify-center px-4 text-sm text-slate-500 dark:text-slate-400">
          Loading test case…
        </div>
      </DetailPanel>
    );
  }

  // ─── Empty state ───
  if (!caseDetail && !showCreateForm) {
    return (
      <DetailPanel>
        <DetailPanelEmpty
          iconComponent={FilePlus2}
          title="Select a test case from the list"
          description="or create a new one"
          action={
            !editorLocked && directory ? (
              <button
                type="button"
                onClick={onStartCreate}
                className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
              >
                New test case
              </button>
            ) : undefined
          }
        />
      </DetailPanel>
    );
  }

  // ─── Create form (inline) ───
  if (showCreateForm) {
    return (
      <DetailPanel title="New test case" onClose={onCancelCreate}>
        <form onSubmit={handleCreate} className="flex min-h-0 flex-1 flex-col overflow-y-auto py-3">
          <div>
            <label htmlFor="new-tc-title" className={labelCls}>Title *</label>
            <input id="new-tc-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Login with valid credentials" spellCheck={false} className={inputCls} />
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Case ID is assigned automatically when you create.
            </p>
          </div>
          <div className="mt-2">
            <label htmlFor="new-tc-priority" className={labelCls}>Priority</label>
            <select id="new-tc-priority" value={priority} onChange={(e) => setPriority(e.target.value)} className={selectCls}>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div className="mt-2">
            <label className={labelCls}>Requirement / Ticket IDs</label>
            <TicketIdsInput
              value={requirementIds}
              onChange={setRequirementIds}
              repoSlug={repoSlug}
              className="mt-0.5"
            />
          </div>
          <div className="mt-2">
            <label className={`${labelCls} flex items-center gap-2`}>
              <input
                id="new-tc-automated"
                type="checkbox"
                checked={automated}
                onChange={(e) => setAutomated(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Automated test
            </label>
          </div>
          <div className="mt-2">
            <label htmlFor="new-tc-tags" className={labelCls}>Tags (comma-separated)</label>
            <input id="new-tc-tags" type="text" value={tagsStr} onChange={(e) => setTagsStr(e.target.value)} placeholder="auth, login" className={inputCls} />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
            <CustomFieldsEditStrip
              value={params}
              onChange={setParams}
              paramKeys={paramKeys ?? []}
              paramValuesByKey={paramValuesByKey ?? {}}
            />
          </div>
          {error && <div className="mt-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300">{error}</div>}
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={onCancelCreate} disabled={loading} className="rounded px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800">Cancel</button>
            <button type="submit" disabled={!canCreate} className="rounded bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50">Create</button>
          </div>
        </form>
      </DetailPanel>
    );
  }

  // ─── Detail: sticky header + toolbar, only body scrolls (same pattern as Run) ───
  const priorityKey = priority.toLowerCase();
  const archivedByPath = isCaseArchived({
    file_path: caseDetail?.file_path ?? selectedCaseFilePath,
  });

  const normRequirementIds = normalizeRequirementIds(requirementIds);
  const hasRequirement = normRequirementIds.length > 0;
  const hasTags = displayTags.length > 0;
  const hasCustom = Object.keys(params ?? {}).length > 0;
  const showRequirement = hasRequirement || forceShow.has("requirement");
  const showTags = hasTags || forceShow.has("tags");
  const showCustomStrip = hasCustom || forceShow.has("custom") || customStartNonce > 0;
  const moreFieldItems = [];
  if (!hasRequirement && !forceShow.has("requirement")) {
    moreFieldItems.push({ id: "requirement", label: "Requirement" });
  }
  if (!hasTags && !forceShow.has("tags")) moreFieldItems.push({ id: "tags", label: "Tags" });
  moreFieldItems.push({ id: "custom", label: "Custom field" });

  const caseHeader = (
    <header className="relative z-20 border-b border-slate-200 px-3 py-3 dark:border-slate-700">
      <div className="flex flex-wrap items-center gap-2">
        <DetailPlainTitle
          inputRef={titleInputRef}
          value={title}
          onChange={setTitle}
          placeholder="Untitled Test Case"
          disabled={editorLocked}
          aria-label="Test case title"
        />
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <span className="font-mono text-xs font-normal tracking-wide text-slate-500 dark:text-slate-400">
          {caseId || ""}
        </span>
        {archivedByPath ? (
          <span
            className="shrink-0 rounded-ui bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800 dark:bg-amber-900/50 dark:text-amber-200"
            aria-label="Archived"
          >
            Archived
          </span>
        ) : null}
        <ApproveStatusBadge status={caseDetail?.approve_status} reviewEnabled={reviewEnabled} />
      </div>
      {error ? (
        <p className="mt-2 text-xs text-red-600 dark:text-red-400">{error}</p>
      ) : null}
    </header>
  );

  const caseMetadataStrip = (
    <div className="flex flex-wrap items-stretch gap-x-1 gap-y-1">
      <MetadataEnumChip
        label="Priority"
        value={priority}
        options={CASE_PRIORITY_OPTIONS}
        onChange={setPriority}
        valueClassName={priorityColors[priorityKey] || METADATA_VALUE_DEFAULT_CLS}
        formatDisplay={(v) => capitalize(v)}
        disabled={editorLocked}
      />
      <MetadataInlineEditChip
        label="Assignee"
        disabled={editorLocked}
        display={
          assignedTo ? (
            <span className={`${METADATA_VALUE_CLS} ${METADATA_VALUE_DEFAULT_CLS}`}>
              {assignedTo}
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
            value={assignedTo}
            onChange={setAssignedTo}
            suggestions={allUsernames ?? []}
            placeholder="Unassigned"
            onBlur={close}
            embedded
          />
        )}
      </MetadataInlineEditChip>
      <MetadataInlineEditChip
        label="Automated"
        disabled={editorLocked}
        display={
          <span className={`${METADATA_VALUE_CLS} ${METADATA_VALUE_DEFAULT_CLS}`}>
            {automated ? "Yes" : "No"}
          </span>
        }
      >
        <label className="flex min-h-[1.75rem] cursor-pointer items-center gap-2 px-0.5">
          <input
            type="checkbox"
            checked={automated}
            onChange={(e) => setAutomated(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            aria-label="Automated test case"
          />
        </label>
      </MetadataInlineEditChip>
      {showRequirement ? (
        <MetadataLinkEditChip
          label="Requirement"
          className="min-w-[12rem] max-w-full"
          hasValue={hasRequirement}
          emptyDisplay="add"
          disabled={editorLocked}
          editing={editingField === "requirement" ? true : undefined}
          onEditingChange={(next) => {
            if (!next && editingField === "requirement") setEditingField(null);
          }}
          linkContent={
            <div className="flex flex-wrap items-center gap-1">
              {normRequirementIds.map((id) => (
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
          {({ close }) => (
            <TicketIdsInput
              value={requirementIds}
              onChange={setRequirementIds}
              repoSlug={repoSlug}
              disabled={editorLocked}
              embedded
            />
          )}
        </MetadataLinkEditChip>
      ) : null}
      {showTags ? (
        <MetadataInlineEditChip
          label="Tags"
          className="min-w-[12rem]"
          disabled={editorLocked}
          display={
            hasTags ? (
              <div className="flex flex-wrap items-center gap-1">
                {displayTags.map((tag) => (
                  <span
                    key={tag}
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${getTagColorClass(tag)}`}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            ) : null
          }
          emptyDisplay="add"
          editing={editingField === "tags" ? true : undefined}
          onEditingChange={(next) => {
            if (!next && editingField === "tags") setEditingField(null);
          }}
        >
          <TagsInput
            value={displayTags}
            onChange={handleTagsChange}
            options={persistedTags}
            disabled={editorLocked}
            embedded
          />
        </MetadataInlineEditChip>
      ) : null}
      {showCustomStrip ? (
        <CustomFieldsEditStrip
          value={params}
          onChange={setParams}
          paramKeys={paramKeys ?? []}
          paramValuesByKey={paramValuesByKey ?? {}}
          disabled={editorLocked}
          displayFirst
          showAddButton={false}
          startDraftNonce={customStartNonce}
        />
      ) : null}
      <MetadataMoreFields items={moreFieldItems} onSelect={revealField} disabled={editorLocked} />
    </div>
  );

  const bodyEditorProps = getLiveEditorProps({
    placeholder: "Write your test case body in Markdown…",
    "aria-label": "Case body (Markdown)",
    className:
      "min-h-[7.5rem] w-full overflow-y-hidden resize-none border-0 bg-transparent text-sm leading-relaxed text-ink outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500",
    measureRef: bodyMeasureRef,
    onOpenTicket,
    onOpenWikiPage,
  });

  return (
    <DetailPanel title={<CaseBreadcrumb filePath={caseDetail?.file_path ?? selectedCaseFilePath} />} bodyScroll={false}>
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        <StickyThenScroll
          resetKey={selectedCaseFilePath}
          stickyContent={caseHeader}
          scrollContent={
            <>
              <div className="px-3 pb-2 pt-3">{caseMetadataStrip}</div>
              <MarkdownEditorChrome
                isViewMode={toolbarProps.isViewMode}
                onToggleViewEdit={toolbarProps.onToggleViewEdit}
                disabled={editorLocked}
                stickyAside={
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    aria-hidden
                    tabIndex={-1}
                    onChange={handleImageInputChange}
                  />
                }
                toolbar={
                  <>
                    <MarkdownToolbar
                      {...toolbarProps}
                      onInsertImage={handleInsertImageClick}
                      imageDisabled={editorLocked || !repoSlug || !isTauri()}
                      imageSyncBlocked={imageBlockedBySync}
                      imageTooltip="Configure storage sync in Project Settings to add images."
                      onImageConfigureClick={onOpenStorageSyncSettings}
                      onInsertEntityLink={handleInsertEntityLinkClick}
                      entityLinkDisabled={editorLocked || !repoSlug}
                      entityLinkActive={entityLinkPickerOpen}
                      entityLinkButtonRef={linkButtonRef}
                      rightContent={
                        <>
                          <Tooltip label="Insert action-expectation table" placement="bottom">
                            <span className="inline-flex shrink-0">
                              <button
                                type="button"
                                onClick={handleInsertActionExpectationTable}
                                disabled={editorLocked}
                                aria-label="Insert action-expectation table"
                                className="inline-flex shrink-0 items-center justify-center rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-slate-700 dark:hover:text-slate-300"
                              >
                                <Table2 className="h-4 w-4" />
                              </button>
                            </span>
                          </Tooltip>
                          <div className="relative shrink-0" ref={moreMenuRef}>
                            <Tooltip
                              label={
                                !repoSlug
                                  ? "Connect a repository to use templates"
                                  : "Templates"
                              }
                              placement="bottom"
                            >
                              <span className="inline-flex shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setMoreMenuOpen((v) => !v)}
                                  disabled={editorLocked || !repoSlug}
                                  aria-label="More tools"
                                  aria-haspopup="menu"
                                  aria-expanded={moreMenuOpen}
                                  className="inline-flex shrink-0 items-center justify-center rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-slate-700 dark:hover:text-slate-300"
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </button>
                              </span>
                            </Tooltip>
                            <ToolbarPopover
                              open={moreMenuOpen}
                              onClose={() => setMoreMenuOpen(false)}
                              anchorRef={moreMenuRef}
                              align="right"
                            >
                              <div
                                className={`${SORT_DROPDOWN_CONTAINER_CLASS} flex min-w-[12rem] max-w-[16rem] flex-col`}
                                role="menu"
                                aria-label="Templates"
                              >
                                <button
                                  type="button"
                                  role="menuitem"
                                  disabled={saveTemplateSubmitting || !repoSlug}
                                  className={SORT_OPTION_ROW_CLASS}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleOpenSaveTemplateModal();
                                  }}
                                >
                                  <Save className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
                                  <span className="min-w-0 flex-1 truncate">Save as template</span>
                                </button>
                                <div
                                  className="mx-1 my-1 border-t border-slate-200 dark:border-slate-600"
                                  role="separator"
                                />
                                <p className="px-2.5 pb-0.5 pt-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                                  Use template
                                </p>
                                <div className="max-h-56 overflow-y-auto">
                                  {templatesLoading ? (
                                    <p className="px-2.5 py-1.5 text-xs text-slate-500 dark:text-slate-400">
                                      Loading…
                                    </p>
                                  ) : caseTemplates.length > 0 ? (
                                    caseTemplates.map((t) => (
                                      <button
                                        key={t.file_path}
                                        type="button"
                                        role="menuitem"
                                        className={SORT_OPTION_ROW_CLASS}
                                        title={t.stem || t.file_path}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          void handleInsertTemplate(t.file_path);
                                        }}
                                      >
                                        <span className="min-w-0 flex-1 truncate">
                                          {t.stem || t.file_path}
                                        </span>
                                      </button>
                                    ))
                                  ) : (
                                    <p className="px-2.5 py-1.5 text-xs text-slate-500 dark:text-slate-400">
                                      No templates available.
                                    </p>
                                  )}
                                </div>
                              </div>
                            </ToolbarPopover>
                          </div>
                        </>
                      }
                    />
                    <EntityLinkPicker
                      open={entityLinkPickerOpen}
                      anchorRef={linkButtonRef}
                      onClose={() => setEntityLinkPickerOpen(false)}
                      repoSlug={repoSlug}
                      onSelect={handleEntityLinkSelect}
                    />
                  </>
                }
              >
                <div className="px-3 pb-3 pt-1">
                  <div className="relative">
                    <BodyMarkdownEditor {...bodyEditorProps} />
                  </div>
                  {caseCommentStream ? <div className="mt-6">{caseCommentStream}</div> : null}
                </div>
              </MarkdownEditorChrome>
            </>
          }
        />
        {(caseDetail?.updated_at || caseDetail?.updated_by) && (
          <footer className="shrink-0 border-t border-slate-200 px-2 py-1.5 dark:border-slate-700">
            <UpdatedByLine updatedAt={caseDetail?.updated_at} updatedBy={caseDetail?.updated_by} />
          </footer>
        )}
      </div>
      {saveTemplateModalOpen ? (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
          role="presentation"
          onClick={() => !saveTemplateSubmitting && setSaveTemplateModalOpen(false)}
        >
          <div
            role="dialog"
            aria-labelledby="save-template-title"
            aria-modal="true"
            className="w-full max-w-md rounded-ui border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"
            onClick={(ev) => ev.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
              <h2 id="save-template-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Save as template
              </h2>
              <button
                type="button"
                onClick={() => !saveTemplateSubmitting && setSaveTemplateModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveTemplateForm} className="space-y-4 px-4 py-4">
              <div>
                <label htmlFor="save-template-name" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Template name
                </label>
                <input
                  id="save-template-name"
                  type="text"
                  autoFocus
                  value={saveTemplateName}
                  onChange={(e) => {
                    setSaveTemplateName(e.target.value);
                    setSaveTemplateError("");
                  }}
                  placeholder="e.g. smoke-test-body"
                  className="w-full rounded border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none ring-indigo-400 focus:border-indigo-400 focus:ring-2 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Saved as <code className="rounded bg-slate-200 px-1 dark:bg-slate-700">.gitoza/test/templates/&lt;name&gt;.md</code>
                </p>
              </div>
              {saveTemplateError ? (
                <div className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300">
                  {saveTemplateError}
                </div>
              ) : null}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => !saveTemplateSubmitting && setSaveTemplateModalOpen(false)}
                  className="rounded px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveTemplateSubmitting || !saveTemplateName.trim()}
                  className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {saveTemplateSubmitting ? "Saving…" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </DetailPanel>
  );
}

export default CaseEditorPanel;
