import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ClipboardCopy, X } from "lucide-react";
import DetailPanel from "./DetailPanel";
import DetailPlainTitle from "./DetailPlainTitle";
import SavedViewAddFilter from "./SavedViewAddFilter";
import BodyMarkdownEditor from "./BodyMarkdownEditor";
import MarkdownEditorChrome from "./MarkdownEditorChrome";
import MarkdownToolbar from "./MarkdownToolbar";
import StickyThenScroll from "./StickyThenScroll";
import Tooltip from "./Tooltip";
import TagsInput from "./TagsInput";
import AssigneeInput from "./AssigneeInput";
import {
  METADATA_EDIT_INPUT_CLS,
  METADATA_EDIT_INPUT_DEFAULT_CLS,
  METADATA_VALUE_CLS,
  METADATA_VALUE_DEFAULT_CLS,
  MetadataEnumChip,
  MetadataInlineEditChip,
} from "./MetadataField";
import { ASSIGNED_TO_ME, ASSIGNED_TO_ME_LABEL } from "../constants/assignee";
import { DEBOUNCE_MS } from "../constants/autoSave";
import {
  getCaseFilters,
  getDashboardSummary,
  getTicketFilters,
  listTicketProjects,
} from "../services/api";
import { copyToClipboard } from "../utils/copyToClipboard.js";
import { getTagColorClass } from "../utils/tagColor";
import { useDebouncedAutoSave } from "../hooks/useDebouncedAutoSave";
import { useMarkdownEditor } from "../hooks/useMarkdownEditor";
import { registerAutoSaveFlush } from "../utils/autoSaveFlushRegistry";
import {
  filterKeyForSearchKey,
  normalizeSavedViewDraft,
  retainFiltersForEntity,
  savedViewMoreFieldItems,
  searchKeysForViewEntity,
  visibleSavedViewFilterKeys,
} from "../utils/savedViewDetailModel";
import { savedViewAddFilterCommit } from "../utils/savedViewAddFilter";

function optionsForKey(keyDef, filterOptions) {
  const special = (keyDef.specialOptions ?? []).map((opt) => ({
    value: opt.value,
    label: opt.label || opt.value,
  }));
  if (keyDef.options) return [...special, ...keyDef.options];
  if (keyDef.filterKey && filterOptions?.[keyDef.filterKey]) {
    return [
      ...special,
      ...filterOptions[keyDef.filterKey].map((v) => ({ value: v, label: v })),
    ];
  }
  return special;
}

function tagsFromFilters(filters) {
  const raw = filters?.tags;
  if (Array.isArray(raw)) return raw.map((t) => String(t).trim()).filter(Boolean);
  if (raw == null || raw === "") return [];
  const value = String(raw).trim();
  return value ? [value] : [];
}

function RemovableFilterChip({ label, onRemove, children }) {
  return (
    <div className="group/saved-filter relative inline-flex max-w-full self-stretch">
      {children}
      <button
        type="button"
        aria-label={`Remove ${label} filter`}
        onMouseDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onRemove?.();
        }}
        className="absolute right-0.5 top-1 z-10 flex h-5 w-5 items-center justify-center rounded text-slate-400 opacity-0 transition pointer-events-none hover:bg-slate-100 hover:text-rose-600 group-hover/saved-filter:pointer-events-auto group-hover/saved-filter:opacity-100 group-focus-within/saved-filter:pointer-events-auto group-focus-within/saved-filter:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100 dark:hover:bg-slate-800 dark:hover:text-rose-400"
      >
        <X className="h-3 w-3" strokeWidth={2} />
      </button>
    </div>
  );
}

export default function SavedViewDetailPanel({
  view = null,
  ticketsEnabled = true,
  casesEnabled = true,
  reviewEnabled = true,
  repoSlug = null,
  ticketFilterOptions: ticketFilterOptionsProp = null,
  caseFilterOptions: caseFilterOptionsProp = null,
  onSave,
}) {
  const [name, setName] = useState(view?.name || "");
  const [entity, setEntity] = useState(view?.entity === "cases" ? "cases" : "tickets");
  const [project, setProject] = useState(view?.project || "");
  const [filters, setFilters] = useState(() => ({ ...(view?.filters || {}) }));
  const [body, setBody] = useState(view?.body || "");
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState(false);
  const [editingField, setEditingField] = useState(null);
  const [ticketFilterOptions, setTicketFilterOptions] = useState(ticketFilterOptionsProp || {});
  const [caseFilterOptions, setCaseFilterOptions] = useState(caseFilterOptionsProp || {});
  const [ticketProjects, setTicketProjects] = useState([]);
  const [caseProjects, setCaseProjects] = useState([]);
  const hydratedPathRef = useRef(null);

  useEffect(() => {
    if (!repoSlug) return undefined;
    let cancelled = false;
    void Promise.all([
      ticketFilterOptionsProp ? Promise.resolve(ticketFilterOptionsProp) : getTicketFilters(repoSlug),
      caseFilterOptionsProp ? Promise.resolve(caseFilterOptionsProp) : getCaseFilters(repoSlug),
      listTicketProjects(repoSlug),
      getDashboardSummary(repoSlug),
    ]).then(([ticketOpts, caseOpts, ticketProjectNodes, dashboard]) => {
      if (cancelled) return;
      setTicketFilterOptions(ticketOpts || {});
      setCaseFilterOptions(caseOpts || {});
      setTicketProjects(
        (Array.isArray(ticketProjectNodes) ? ticketProjectNodes : []).map((n) => ({
          value: (n.directory_path || "").split("/").pop() || n.display_name,
          label: n.display_name || n.directory_path,
        })),
      );
      setCaseProjects(
        (dashboard?.projects || []).map((p) => ({
          value: p.project_name || (p.project_path || "").split("/").pop(),
          label: p.project_name || p.project_path,
        })),
      );
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [repoSlug, ticketFilterOptionsProp, caseFilterOptionsProp]);

  useEffect(() => {
    const nextPath = view?.file_path || null;
    if (!nextPath || nextPath === hydratedPathRef.current) return;
    hydratedPathRef.current = nextPath;
    setName(view.name || "");
    setEntity(view.entity === "cases" ? "cases" : "tickets");
    setProject(view.project || "");
    setFilters({ ...(view.filters || {}) });
    setBody(view.body || "");
    setError("");
    setEditingField(null);
    setCopiedId(false);
  }, [view]);

  const filterOptions = entity === "cases" ? caseFilterOptions : ticketFilterOptions;
  const searchKeys = useMemo(
    () => searchKeysForViewEntity(entity, reviewEnabled, filterOptions),
    [entity, reviewEnabled, filterOptions],
  );
  const keyByFilter = useMemo(() => {
    const map = new Map();
    for (const keyDef of searchKeys) {
      map.set(filterKeyForSearchKey(keyDef), keyDef);
    }
    return map;
  }, [searchKeys]);

  const draft = useMemo(
    () => ({ name, entity, project, filters, body }),
    [name, entity, project, filters, body],
  );
  const persisted = useMemo(
    () => ({
      name: view?.name || "",
      entity: view?.entity === "cases" ? "cases" : "tickets",
      project: view?.project || "",
      filters: view?.filters || {},
      body: view?.body || "",
    }),
    [view],
  );

  const handleAutoSave = useCallback(
    async (d) => {
      const targetPath = view?.file_path;
      if (!targetPath || !onSave) return;
      if (!String(d.name ?? "").trim()) return;
      setError("");
      try {
        await onSave({
          name: String(d.name).trim(),
          entity: d.entity === "cases" ? "cases" : "tickets",
          project: String(d.project ?? "").trim() || null,
          filters: normalizeSavedViewDraft(d).filters,
          body: d.body ?? "",
        });
      } catch (err) {
        setError(err?.message || "Auto-save failed");
        throw err;
      }
    },
    [onSave, view?.file_path],
  );

  const { flush } = useDebouncedAutoSave({
    enabled: Boolean(view?.file_path),
    key: view?.file_path,
    draft,
    persisted,
    normalize: normalizeSavedViewDraft,
    save: handleAutoSave,
    delayMs: DEBOUNCE_MS,
    silent: true,
  });

  useEffect(() => registerAutoSaveFlush(flush), [flush]);

  const { getLiveEditorProps, toolbarProps, isViewMode, onToggleViewEdit } = useMarkdownEditor(
    body,
    setBody,
    {
      onBlur: flush,
      growWithContent: true,
      livePreview: true,
      repoSlug,
      entityKey: view?.file_path || null,
    },
  );

  const projectOptions = (entity === "cases" ? caseProjects : ticketProjects).map((p) => ({
    value: p.value,
    label: p.label || p.value,
  }));

  const entityOptions = [
    ...(ticketsEnabled ? [{ value: "tickets", label: "Tickets" }] : []),
    ...(casesEnabled ? [{ value: "cases", label: "Tests" }] : []),
  ];

  const visibleFilterKeys = visibleSavedViewFilterKeys({
    entity,
    filters,
    searchKeys,
  });
  const moreFieldItems = savedViewMoreFieldItems({
    entity,
    project,
    filters,
    searchKeys,
  });
  const showProject = Boolean(String(project || "").trim());

  const setFilterValue = (filterKey, value) => {
    setFilters((prev) => {
      const next = { ...prev };
      if (filterKey === "tags") {
        const tags = Array.isArray(value) ? value.map((t) => String(t).trim()).filter(Boolean) : [];
        if (tags.length) next.tags = tags;
        else delete next.tags;
        return next;
      }
      const scalar = String(value ?? "").trim();
      if (scalar) next[filterKey] = scalar;
      else delete next[filterKey];
      return next;
    });
  };

  const removeFilterKey = (filterKey) => {
    if (filterKey === "project") {
      setProject("");
    } else if (filterKey === "tags") {
      setFilterValue("tags", []);
    } else {
      setFilterValue(filterKey, "");
    }
    if (editingField === filterKey) setEditingField(null);
  };

  const handleEntityChange = (next) => {
    const nextEntity = next === "cases" ? "cases" : "tickets";
    setEntity(nextEntity);
    setFilters((prev) => retainFiltersForEntity(prev, nextEntity));
  };

  const handleAddFilterCommit = (key, value) => {
    if (key === "project") {
      const next = String(value ?? "").trim();
      if (next) setProject(next);
      return;
    }
    setFilters((prev) => savedViewAddFilterCommit(key, value, prev).filters);
  };

  const onCopyId = async () => {
    const ok = await copyToClipboard(view?.id || "");
    if (!ok) return;
    setCopiedId(true);
    window.setTimeout(() => setCopiedId(false), 1500);
  };

  if (!view) return null;

  const header = (
    <header
      className="relative z-20 border-b border-slate-200 px-3 py-3 dark:border-slate-700"
      onBlur={() => {
        void flush();
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <DetailPlainTitle
          value={name}
          onChange={setName}
          placeholder="New team filter"
          aria-label="Team filter name"
        />
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <div className="flex items-center gap-0.5">
          <span className="font-mono text-xs font-normal tracking-wide text-slate-500 dark:text-slate-400">
            {view.id || ""}
          </span>
          <Tooltip label={copiedId ? "Copied" : "Copy ID"} placement="bottom">
            <button
              type="button"
              onClick={() => void onCopyId()}
              disabled={!view.id}
              className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
              aria-label={copiedId ? "Copied" : "Copy filter ID"}
            >
              {copiedId ? (
                <Check className="h-4 w-4 text-emerald-600" aria-hidden />
              ) : (
                <ClipboardCopy className="h-4 w-4" aria-hidden />
              )}
            </button>
          </Tooltip>
        </div>
      </div>
      {error ? <p className="mt-2 text-xs text-red-600 dark:text-red-400">{error}</p> : null}
    </header>
  );

  const metadataStrip = (
    <div className="flex flex-wrap items-stretch gap-x-1 gap-y-1">
      <MetadataEnumChip
        label="Applies to"
        value={entity}
        options={entityOptions}
        onChange={handleEntityChange}
        formatDisplay={(v) => (v === "cases" ? "Tests" : "Tickets")}
      />
      {showProject ? (
        <RemovableFilterChip label="Project" onRemove={() => removeFilterKey("project")}>
          <MetadataEnumChip
            label="Project"
            value={project}
            className="pr-5"
            options={[...projectOptions, { value: "", label: "All projects" }]}
            onChange={(next) => setProject(next || "")}
            formatDisplay={(v) => v || "All projects"}
          />
        </RemovableFilterChip>
      ) : null}
      {visibleFilterKeys.map((filterKey) => {
        const keyDef = keyByFilter.get(filterKey) || {
          key: filterKey,
          label: filterKey,
          type: "param-field",
        };
        const chipLabel = keyDef.label || (filterKey === "tags" ? "Tag" : filterKey);
        let chip = null;
        if (filterKey === "tags" || keyDef.type === "tag") {
          const tags = tagsFromFilters(filters);
          chip = (
            <MetadataInlineEditChip
              label={chipLabel}
              className="min-w-[12rem] pr-5"
              display={
                tags.length ? (
                  <div className="flex flex-wrap items-center gap-1">
                    {tags.map((tag) => (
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
              editing={editingField === filterKey ? true : undefined}
              onEditingChange={(next) => {
                if (!next) {
                  if (editingField === filterKey) setEditingField(null);
                  void flush();
                }
              }}
            >
              <TagsInput
                value={tags}
                onChange={(next) => setFilterValue("tags", next)}
                options={filterOptions.tags ?? []}
                embedded
              />
            </MetadataInlineEditChip>
          );
        } else if (keyDef.type === "user" || filterKey === "assigned_to") {
          const current = String(filters[filterKey] ?? "");
          const display =
            current === ASSIGNED_TO_ME
              ? ASSIGNED_TO_ME_LABEL
              : current;
          chip = (
            <MetadataInlineEditChip
              label={chipLabel}
              className="pr-5"
              display={
                display ? (
                  <span className={`${METADATA_VALUE_CLS} ${METADATA_VALUE_DEFAULT_CLS}`}>
                    {display}
                  </span>
                ) : null
              }
              emptyDisplay="add"
              editing={editingField === filterKey ? true : undefined}
              onEditingChange={(next) => {
                if (!next) {
                  if (editingField === filterKey) setEditingField(null);
                  void flush();
                }
              }}
            >
              {({ close }) => (
                <AssigneeInput
                  value={current}
                  onChange={(next) => setFilterValue(filterKey, next)}
                  suggestions={filterOptions.assigned_to ?? filterOptions.updated_by ?? []}
                  placeholder={chipLabel}
                  specialOptions={keyDef.specialOptions ?? []}
                  onBlur={close}
                  embedded
                />
              )}
            </MetadataInlineEditChip>
          );
        } else if (keyDef.type === "enum" && (keyDef.options || keyDef.filterKey || keyDef.specialOptions)) {
          const options = optionsForKey(keyDef, filterOptions);
          const current = String(filters[filterKey] ?? "");
          chip = (
            <MetadataEnumChip
              label={chipLabel}
              value={current}
              className="pr-5"
              options={options}
              onChange={(next) => setFilterValue(filterKey, next)}
              formatDisplay={(v, active) => {
                if (!v) return `+ ${chipLabel}`;
                return active?.label || v;
              }}
            />
          );
        } else {
          const current = String(filters[filterKey] ?? "");
          chip = (
            <MetadataInlineEditChip
              label={chipLabel}
              className="pr-5"
              display={
                current ? (
                  <span className={`${METADATA_VALUE_CLS} ${METADATA_VALUE_DEFAULT_CLS}`}>
                    {current}
                  </span>
                ) : null
              }
              emptyDisplay="add"
              editing={editingField === filterKey ? true : undefined}
              onEditingChange={(next) => {
                if (!next) {
                  if (editingField === filterKey) setEditingField(null);
                  void flush();
                }
              }}
            >
              {({ close }) => (
                <input
                  value={current}
                  onChange={(e) => setFilterValue(filterKey, e.target.value)}
                  onBlur={close}
                  className={`${METADATA_EDIT_INPUT_CLS} ${METADATA_EDIT_INPUT_DEFAULT_CLS} w-full max-w-none`}
                />
              )}
            </MetadataInlineEditChip>
          );
        }
        return (
          <RemovableFilterChip
            key={filterKey}
            label={chipLabel}
            onRemove={() => removeFilterKey(filterKey === "tags" || keyDef.type === "tag" ? "tags" : filterKey)}
          >
            {chip}
          </RemovableFilterChip>
        );
      })}
      <SavedViewAddFilter
        items={moreFieldItems}
        searchKeys={searchKeys}
        filterOptions={filterOptions}
        projectOptions={projectOptions}
        onCommit={handleAddFilterCommit}
      />
    </div>
  );

  const bodyEditorProps = getLiveEditorProps({
    placeholder: "Write a description in Markdown…",
    "aria-label": "Team filter description",
    className:
      "min-h-[7.5rem] w-full overflow-y-hidden resize-none border-0 bg-transparent text-sm leading-relaxed text-ink outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500",
  });

  return (
    <DetailPanel bodyScroll={false}>
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        <StickyThenScroll
          resetKey={view.file_path}
          stickyContent={header}
          scrollContent={
            <>
              <div className="px-3 pb-2 pt-3">{metadataStrip}</div>
              <MarkdownEditorChrome
                isViewMode={isViewMode}
                onToggleViewEdit={onToggleViewEdit}
                toolbar={<MarkdownToolbar {...toolbarProps} entityLinkDisabled />}
              >
                <div className="px-3 pb-3 pt-1">
                  <BodyMarkdownEditor {...bodyEditorProps} />
                </div>
              </MarkdownEditorChrome>
            </>
          }
        />
      </div>
    </DetailPanel>
  );
}
