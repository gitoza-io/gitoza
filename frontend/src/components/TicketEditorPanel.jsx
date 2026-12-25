import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ClipboardCopy, Ticket } from "lucide-react";
import CommentStream from "./CommentStream";
import DetailPanel from "./DetailPanel";
import DetailPanelEmpty from "./DetailPanelEmpty";
import DetailPlainTitle from "./DetailPlainTitle";
import BodyMarkdownEditor from "./BodyMarkdownEditor";
import MarkdownEditorChrome from "./MarkdownEditorChrome";
import MarkdownToolbar from "./MarkdownToolbar";
import StickyThenScroll from "./StickyThenScroll";
import { CustomFieldsEditStrip } from "./CaseCustomFields";
import { ChildTickets, LinkedCases, LinkedRuns } from "./TicketRelatedLists";
import Tooltip from "./Tooltip";
import UpdatedByLine from "./UpdatedByLine";
import AssigneeInput from "./AssigneeInput";
import TagsInput from "./TagsInput";
import TicketParentInput from "./TicketParentInput";
import TicketReleaseInput from "./TicketReleaseInput";
import TicketIdChip from "./TicketIdChip";
import { ReleaseLinkContent } from "./ReleaseChip";
import EntityLinkPicker from "./EntityLinkPicker";
import MetadataMoreFields from "./MetadataMoreFields";
import {
  METADATA_VALUE_CLS,
  METADATA_VALUE_DEFAULT_CLS,
  MetadataEnumChip,
  MetadataInlineEditChip,
  MetadataLinkEditChip,
} from "./MetadataField";
import { priorityColors } from "./TestCaseDetailModal";
import { useDebouncedAutoSave } from "../hooks/useDebouncedAutoSave";
import { useGitUserName } from "../hooks/useGitUserName";
import { useMarkdownEditor } from "../hooks/useMarkdownEditor";
import { DEBOUNCE_MS } from "../constants/autoSave";
import { ticketProjectFromPath } from "../constants/ticketPaths";
import { formatTicketStatusLabel } from "../utils/ticketStatus";
import { ticketStatusEnumOptions } from "../utils/ticketStatusVisual";
import { ticketTypeEnumOptions } from "../utils/ticketTypeVisual";
import { getTagColorClass } from "../utils/tagColor";
import { isTauri } from "../utils/tauriEnv";
import { saveTestAsset } from "../services/api";
import { copyToClipboard } from "../utils/copyToClipboard.js";
import { generateAssetFileName } from "../utils/generateAssetFileName";
import { markdownImageSnippet } from "../utils/markdownImageSnippet";
import { formatWikiPageLink, formatWikiTicketLink } from "../utils/ticketLinks";
import { registerAutoSaveFlush } from "../utils/autoSaveFlushRegistry";
import { syncedSaveTarget } from "../utils/syncedSaveTarget";

const TICKET_TYPE_OPTIONS = ticketTypeEnumOptions();

const TICKET_PRIORITY_OPTIONS = [
  { value: "high", label: "High", labelClass: priorityColors.high },
  { value: "medium", label: "Medium", labelClass: priorityColors.medium },
  { value: "low", label: "Low", labelClass: priorityColors.low },
];

const STATUS_ENUM_OPTIONS = ticketStatusEnumOptions();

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

const normalizeTicketDraft = (d) => ({
  title: (d.title || "").trim(),
  type: (d.type || "task").trim().toLowerCase(),
  status: (d.status || "open").trim().toLowerCase(),
  priority: (d.priority || "medium").trim().toLowerCase(),
  tags: (d.tagsStr || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean)
    .join(","),
  assigned_to: (d.assignedTo || "").trim(),
  release: (d.release || "").trim(),
  parent: (d.parent || "").trim(),
  body: (d.body || "").trim(),
  params: normalizeParamsRecord(d.params),
});

/**
 * Ticket detail / edit panel — mirrors CaseEditorPanel (autosave + LiveMarkdownEditor).
 * New tickets are created instantly from the Tickets page (auto id); no create form here.
 */
function TicketEditorPanel({
  ticketDetail = null,
  selectedTicketFilePath = null,
  ticketDetailLoading = false,
  /** Bumped only after a successful detail GET so the form re-hydrates; autosave must not bump. */
  ticketDetailLoadGeneration = 0,
  autoFocusTitlePath = null,
  onTitleFocused = null,
  onSave,
  onPostComment,
  onDeleteComment,
  onStartCreate,
  allTags = null,
  paramKeys = null,
  paramValuesByKey = null,
  allUsernames = null,
  repoSlug = null,
  gitProfileVersion = 0,
  onOpenTicket = null,
  onNavigateToCase = null,
  onNavigateToRun = null,
  onNavigateToRelease = null,
  onOpenWikiPage = null,
  storageSyncConfigured = false,
  onOpenStorageSyncSettings,
}) {
  const [ticketId, setTicketId] = useState("");
  const [title, setTitle] = useState("");
  const [ticketType, setTicketType] = useState("task");
  const [status, setStatus] = useState("open");
  const [priority, setPriority] = useState("medium");
  const [tagsStr, setTagsStr] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [release, setRelease] = useState("");
  const [parent, setParent] = useState("");
  const [params, setParams] = useState({});
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [commentPosting, setCommentPosting] = useState(false);
  const [formSyncedPath, setFormSyncedPath] = useState(null);
  const [measuredBodyHeight, setMeasuredBodyHeight] = useState(null);
  const prevInitKeyRef = useRef(null);
  const bodyMeasureRef = useRef(null);
  const titleInputRef = useRef(null);
  const imageInputRef = useRef(null);
  const linkButtonRef = useRef(null);
  const pendingLinkSelectionRef = useRef(null);
  const [entityLinkPickerOpen, setEntityLinkPickerOpen] = useState(false);
  const [copiedTicketId, setCopiedTicketId] = useState(false);
  /** Optional fields forced visible via More (release|parent|tags|custom). */
  const [forceShow, setForceShow] = useState(() => new Set());
  const [editingField, setEditingField] = useState(null);
  const [customStartNonce, setCustomStartNonce] = useState(0);
  const gitUserName = useGitUserName(repoSlug, gitProfileVersion);

  const ticketDetailReady =
    !ticketDetailLoading &&
    !!ticketDetail &&
    !!selectedTicketFilePath &&
    ticketDetail.file_path === selectedTicketFilePath &&
    formSyncedPath === selectedTicketFilePath &&
    formSyncedPath === ticketDetail.file_path;

  useEffect(() => {
    if (!ticketDetail) {
      setFormSyncedPath(null);
      prevInitKeyRef.current = null;
      return;
    }
    if (ticketDetail.file_path !== selectedTicketFilePath) {
      setFormSyncedPath(null);
      prevInitKeyRef.current = null;
      return;
    }
    const initKey = `${selectedTicketFilePath}::${ticketDetailLoadGeneration}`;
    if (initKey === prevInitKeyRef.current) return;
    prevInitKeyRef.current = initKey;
    setTicketId(ticketDetail.ticket_id ?? "");
    setTitle(ticketDetail.title ?? "");
    setTicketType((ticketDetail.type || ticketDetail.ticket_type || "task").toLowerCase());
    setStatus((ticketDetail.status ?? "open").toLowerCase());
    setPriority((ticketDetail.priority ?? "medium").toLowerCase());
    setTagsStr(Array.isArray(ticketDetail.tags) ? ticketDetail.tags.join(", ") : "");
    setAssignedTo(ticketDetail.assigned_to ?? "");
    setRelease(ticketDetail.release ?? "");
    setParent(ticketDetail.parent ?? "");
    setParams(ticketDetail.params ?? {});
    setBody(ticketDetail.body ?? "");
    setError("");
    setCopiedTicketId(false);
    setForceShow(new Set());
    setEditingField(null);
    setFormSyncedPath(selectedTicketFilePath);
  }, [ticketDetail, selectedTicketFilePath, ticketDetailLoadGeneration]);

  const onCopyTicketId = useCallback(async () => {
    const id = (ticketDetail?.ticket_id || ticketId || "").trim();
    if (!id) return;
    const ok = await copyToClipboard(id);
    if (ok) {
      setCopiedTicketId(true);
      window.setTimeout(() => setCopiedTicketId(false), 2000);
    }
  }, [ticketDetail?.ticket_id, ticketId]);

  const titleShouldAutoFocus =
    !!autoFocusTitlePath &&
    ticketDetailReady &&
    selectedTicketFilePath === autoFocusTitlePath;

  useEffect(() => {
    if (!titleShouldAutoFocus) return;
    onTitleFocused?.();
  }, [titleShouldAutoFocus, onTitleFocused]);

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
    if (!bodyMeasureRef.current) return;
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
  }, [body, selectedTicketFilePath]);

  const draft = useMemo(
    () => ({
      title,
      type: ticketType,
      status,
      priority,
      tagsStr,
      assignedTo,
      release,
      parent,
      body,
      params,
    }),
    [
      title,
      ticketType,
      status,
      priority,
      tagsStr,
      assignedTo,
      release,
      parent,
      body,
      params,
    ],
  );
  const persistedSnapshot = useMemo(
    () => ({
      title: ticketDetail?.title ?? "",
      type: (ticketDetail?.type || ticketDetail?.ticket_type || "task").toLowerCase(),
      status: (ticketDetail?.status ?? "open").toLowerCase(),
      priority: (ticketDetail?.priority ?? "medium").toLowerCase(),
      tagsStr: Array.isArray(ticketDetail?.tags) ? ticketDetail.tags.join(", ") : "",
      assignedTo: ticketDetail?.assigned_to ?? "",
      release: ticketDetail?.release ?? "",
      parent: ticketDetail?.parent ?? "",
      body: ticketDetail?.body ?? "",
      params: ticketDetail?.params ?? {},
    }),
    [ticketDetail],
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
      return Array.from(new Set(allTags.map((t) => String(t).trim()).filter(Boolean)));
    }
    return (persistedSnapshot.tagsStr || "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
  }, [allTags, persistedSnapshot.tagsStr]);

  const handleTagsChange = useCallback((tags) => {
    setTagsStr((Array.isArray(tags) ? tags : []).join(", "));
  }, []);

  const handleAutoSave = useCallback(
    async (d) => {
      // Use the ticket path closed over with this save fn (snapshot on key change /
      // unmount), not the currently selected path — otherwise switching tickets
      // before debounce fires silently drops metadata edits (e.g. release).
      const targetPath = syncedSaveTarget({
        ready: ticketDetailReady,
        syncedPath: formSyncedPath,
        detailPath: ticketDetail?.file_path,
        selectedPath: selectedTicketFilePath,
      });
      if (!targetPath || !onSave) return;
      setError("");
      const tags = (d.tagsStr || "").split(",").map((t) => t.trim()).filter(Boolean);
      try {
        await onSave({
          file_path: targetPath,
          title: d.title.trim(),
          type: d.type,
          status: d.status,
          priority: d.priority,
          tags,
          assigned_to: (d.assignedTo || "").trim(),
          release: (d.release || "").trim(),
          parent: (d.parent || "").trim(),
          body: (d.body || "").trim(),
          params: d.params ?? {},
        });
      } catch (err) {
        setError(err?.message || "Auto-save failed");
      }
    },
    [onSave, ticketDetail?.file_path, ticketDetailReady, formSyncedPath, selectedTicketFilePath],
  );

  const { flush } = useDebouncedAutoSave({
    enabled: !!selectedTicketFilePath && ticketDetailReady,
    key: selectedTicketFilePath,
    draft,
    persisted: persistedSnapshot,
    normalize: normalizeTicketDraft,
    save: handleAutoSave,
    delayMs: DEBOUNCE_MS,
    silent: true,
  });

  useEffect(() => registerAutoSaveFlush(flush), [flush]);

  const { getLiveEditorProps, toolbarProps, insertAtCursor, liveEditorRef } = useMarkdownEditor(
    body,
    setBody,
    {
      onBlur: flush,
      disabled: false,
      growWithContent: true,
      initialHeight: measuredBodyHeight ?? undefined,
      livePreview: true,
      repoSlug,
      entityKey: selectedTicketFilePath || ticketId || null,
    },
  );

  const processImageFile = useCallback(
    async (file) => {
      if (!repoSlug || !file?.type?.startsWith("image/")) {
        setError("Only image files can be attached.");
        return;
      }
      setError("");
      try {
        const name = generateAssetFileName(file.type);
        const bytes = new Uint8Array(await file.arrayBuffer());
        await saveTestAsset(repoSlug, name, Array.from(bytes));
        insertAtCursor(markdownImageSnippet(name));
      } catch (err) {
        setError(err?.message || String(err) || "Failed to save image");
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
      const title = (item?.title || "").trim();
      const snippet =
        item.kind === "wiki"
          ? formatWikiPageLink(id, selectedLabel || title)
          : formatWikiTicketLink(id, selectedLabel || title);
      applyLinkSnippet(snippet);
      setEntityLinkPickerOpen(false);
    },
    [applyLinkSnippet],
  );

  const commentStream = ticketDetail ? (
    <CommentStream
      comments={ticketDetail.comments ?? []}
      currentAuthor={gitUserName}
      posting={commentPosting}
      onPost={
        onPostComment 
          ? async (text) => {
              setCommentPosting(true);
              try {
                await onPostComment(ticketDetail.file_path, text);
              } finally {
                setCommentPosting(false);
              }
            }
          : undefined
      }
      onDelete={
        onDeleteComment 
          ? async (index) => onDeleteComment(ticketDetail.file_path, index)
          : undefined
      }
    />
  ) : null;

  const hasRelease = !!(release || "").trim();
  const hasParent = !!(parent || "").trim();
  const hasTags = displayTags.length > 0;
  const hasCustom = Object.keys(params ?? {}).length > 0;
  const moreFieldItems = useMemo(() => {
    const items = [];
    if (!hasRelease && !forceShow.has("release")) items.push({ id: "release", label: "Release" });
    if (!hasParent && !forceShow.has("parent")) items.push({ id: "parent", label: "Parent" });
    if (!hasTags && !forceShow.has("tags")) items.push({ id: "tags", label: "Tags" });
    items.push({ id: "custom", label: "Custom field" });
    return items;
  }, [hasRelease, hasParent, hasTags, forceShow]);

  if (selectedTicketFilePath && ticketDetailLoading && !ticketDetail) {
    return (
      <DetailPanel>
        <div className="flex min-h-[12rem] flex-1 items-center justify-center px-4 text-sm text-slate-500 dark:text-slate-400">
          Loading ticket…
        </div>
      </DetailPanel>
    );
  }

  if (!ticketDetail) {
    return (
      <DetailPanel>
        <DetailPanelEmpty
          iconComponent={Ticket}
          title="Select a ticket from the list"
          description="or create a new one"
          action={
            onStartCreate ? (
              <button
                type="button"
                onClick={onStartCreate}
                className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
              >
                New ticket
              </button>
            ) : undefined
          }
        />
      </DetailPanel>
    );
  }

  const projectTitle =
    ticketProjectFromPath(ticketDetail?.file_path ?? selectedTicketFilePath) ?? "Project";
  const ticketProject =
    ticketProjectFromPath(ticketDetail?.file_path ?? selectedTicketFilePath) || null;

  const copyTicketIdButton = (
    <Tooltip label={copiedTicketId ? "Copied" : "Copy ID"} placement="bottom">
      <button
        type="button"
        onClick={onCopyTicketId}
        disabled={!(ticketDetail?.ticket_id || ticketId)}
        className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
        aria-label={copiedTicketId ? "Copied" : "Copy ticket ID"}
      >
        {copiedTicketId ? (
          <Check className="h-4 w-4 text-emerald-600" aria-hidden />
        ) : (
          <ClipboardCopy className="h-4 w-4" aria-hidden />
        )}
      </button>
    </Tooltip>
  );

  const priorityKey = priority.toLowerCase();
  const bodyEditorProps = getLiveEditorProps({
    placeholder: "Write ticket details in Markdown…",
    "aria-label": "Ticket body (Markdown)",
    className:
      "min-h-[7.5rem] w-full overflow-y-hidden resize-none border-0 bg-transparent text-sm leading-relaxed text-ink outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500",
    measureRef: bodyMeasureRef,
    onOpenTicket,
    onOpenWikiPage,
  });

  const showType = !!(ticketType || "").trim();
  const showRelease =
    hasRelease || forceShow.has("release") || editingField === "release";
  const showParent =
    hasParent || forceShow.has("parent") || editingField === "parent";
  const showTags = hasTags || forceShow.has("tags");
  const showCustomStrip = hasCustom || forceShow.has("custom") || customStartNonce > 0;

  const ticketHeader = (
    <header className="relative z-20 border-b border-slate-200 px-3 py-3 dark:border-slate-700">
      <div className="flex flex-wrap items-center gap-2">
        <DetailPlainTitle
          inputRef={titleInputRef}
          value={title}
          onChange={setTitle}
          placeholder="Untitled ticket"
          autoFocus={titleShouldAutoFocus}
          aria-label="Ticket title"
        />
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <div className="flex items-center gap-0.5">
          <span className="font-mono text-xs font-normal tracking-wide text-slate-500 dark:text-slate-400">
            {ticketId || ""}
          </span>
          {copyTicketIdButton}
        </div>
      </div>
      {error ? (
        <p className="mt-2 text-xs text-red-600 dark:text-red-400">{error}</p>
      ) : null}
    </header>
  );

  const ticketMetadataStrip = (
    <div className="flex flex-wrap items-stretch gap-x-1 gap-y-1">
      {showType ? (
        <MetadataEnumChip
          label="Type"
          value={ticketType}
          options={TICKET_TYPE_OPTIONS}
          onChange={setTicketType}
          formatDisplay={(v) => capitalize(v)}
        />
      ) : null}
      <MetadataEnumChip
        label="Status"
        value={status}
        options={STATUS_ENUM_OPTIONS}
        onChange={setStatus}
        formatDisplay={(v) => formatTicketStatusLabel(v)}
      />
      <MetadataEnumChip
        label="Priority"
        value={priority}
        options={TICKET_PRIORITY_OPTIONS}
        onChange={setPriority}
        valueClassName={priorityColors[priorityKey] || METADATA_VALUE_DEFAULT_CLS}
        formatDisplay={(v) => capitalize(v)}
      />
      <MetadataInlineEditChip
        label="Assignee"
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
              releaseId={release}
              repoSlug={repoSlug}
              onNavigateToRelease={onNavigateToRelease}
            />
          }
        >
          {({ close }) => (
            <TicketReleaseInput
              value={release}
              onChange={setRelease}
              onBlur={() => {
                void flush();
                close();
              }}
              repoSlug={repoSlug}
              project={ticketProject}
              embedded
            />
          )}
        </MetadataLinkEditChip>
      ) : null}
      {showParent ? (
        <MetadataLinkEditChip
          label="Parent"
          hasValue={hasParent}
          emptyDisplay="add"
          editing={editingField === "parent" ? true : undefined}
          onEditingChange={(next) => {
            if (!next && editingField === "parent") setEditingField(null);
          }}
          linkContent={
            <TicketIdChip
              ticketId={parent}
              repoSlug={repoSlug}
              onOpenTicket={onOpenTicket}
              showLabel={false}
            />
          }
        >
          {({ close }) => (
            <TicketParentInput
              value={parent}
              onChange={setParent}
              onBlur={close}
              repoSlug={repoSlug}
              excludeTicketId={ticketId}
              embedded
            />
          )}
        </MetadataLinkEditChip>
      ) : null}
      {showTags ? (
        <MetadataInlineEditChip
          label="Tags"
          className="min-w-[12rem]"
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
          displayFirst
          showAddButton={false}
          startDraftNonce={customStartNonce}
        />
      ) : null}
      <MetadataMoreFields items={moreFieldItems} onSelect={revealField} />
    </div>
  );

  return (
    <DetailPanel
      title={<span className="text-sm text-slate-600 dark:text-slate-300">{projectTitle}</span>}
      bodyScroll={false}
    >
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        <StickyThenScroll
          resetKey={selectedTicketFilePath}
          stickyContent={ticketHeader}
          scrollContent={
            <>
              <div className="px-3 pb-2 pt-3">{ticketMetadataStrip}</div>
              <MarkdownEditorChrome
                isViewMode={toolbarProps.isViewMode}
                onToggleViewEdit={toolbarProps.onToggleViewEdit}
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
                      imageDisabled={!repoSlug || !isTauri()}
                      imageSyncBlocked={imageBlockedBySync}
                      imageTooltip="Configure storage sync in Project Settings to add images."
                      onImageConfigureClick={onOpenStorageSyncSettings}
                      onInsertEntityLink={handleInsertEntityLinkClick}
                      entityLinkDisabled={!repoSlug}
                      entityLinkActive={entityLinkPickerOpen}
                      entityLinkButtonRef={linkButtonRef}
                    />
                    <EntityLinkPicker
                      open={entityLinkPickerOpen}
                      anchorRef={linkButtonRef}
                      onClose={() => setEntityLinkPickerOpen(false)}
                      repoSlug={repoSlug}
                      excludeTicketId={ticketId}
                      onSelect={handleEntityLinkSelect}
                    />
                  </>
                }
              >
                <div className="px-3 pb-3 pt-1">
                  <div className="relative">
                    <BodyMarkdownEditor {...bodyEditorProps} />
                  </div>
                  <ChildTickets ticketId={ticketId} repoSlug={repoSlug} onOpenTicket={onOpenTicket} />
                  <LinkedCases
                    ticketId={ticketId}
                    repoSlug={repoSlug}
                    onNavigateToCase={onNavigateToCase}
                    editable
                  />
                  <LinkedRuns
                    ticketId={ticketId}
                    repoSlug={repoSlug}
                    onNavigateToRun={onNavigateToRun}
                    editable
                  />
                  {commentStream ? <div className="mt-6">{commentStream}</div> : null}
                </div>
              </MarkdownEditorChrome>
            </>
          }
        />
        {(error || ticketDetail?.updated_at || ticketDetail?.updated_by) && (
          <footer className="shrink-0 border-t border-slate-200 px-2 py-1.5 dark:border-slate-700">
            {error ? (
              <div className="mb-1 rounded border border-red-300 bg-red-50 px-3 py-1.5 text-xs text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300">
                {error}
              </div>
            ) : null}
            <UpdatedByLine
              updatedAt={ticketDetail?.updated_at}
              updatedBy={ticketDetail?.updated_by}
            />
          </footer>
        )}
      </div>
    </DetailPanel>
  );
}

export default TicketEditorPanel;
