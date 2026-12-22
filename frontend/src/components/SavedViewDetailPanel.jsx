import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import DetailPanel from "./DetailPanel";
import FilterSelect from "./FilterSelect";
import ParamKeyValueComposer from "./ParamKeyValueComposer";
import TagChipPicker from "./TagChipPicker";
import { ticketSearchKeys, caseSearchKeys } from "../constants/searchKeys";
import { withParamSearchKeys } from "../utils/querySearch";
import {
  getCaseFilters,
  getDashboardSummary,
  getTicketFilters,
  listTicketProjects,
} from "../services/api";
import { chipsToSavedViewFilters, savedViewFiltersToChips } from "../utils/savedViewFilters";
import {
  chipsToFormState,
  emptyFilterForm,
  formStateToChips,
} from "../utils/filterForm";

function searchKeysForEntity(entity, reviewEnabled, filterOptions) {
  const base = entity === "cases" ? caseSearchKeys(reviewEnabled) : ticketSearchKeys();
  return withParamSearchKeys(base, filterOptions);
}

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

export default function SavedViewDetailPanel({
  view = null,
  creating = false,
  ticketsEnabled = true,
  casesEnabled = true,
  reviewEnabled = true,
  repoSlug = null,
  ticketFilterOptions: ticketFilterOptionsProp = null,
  caseFilterOptions: caseFilterOptionsProp = null,
  onSave,
  onDelete,
  onGoto,
  onCancelCreate,
}) {
  const [editing, setEditing] = useState(creating);
  const [name, setName] = useState(view?.name || "");
  const [entity, setEntity] = useState(view?.entity === "cases" ? "cases" : "tickets");
  const [project, setProject] = useState(view?.project || "");
  const [formState, setFormState] = useState(() => emptyFilterForm([]));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [ticketFilterOptions, setTicketFilterOptions] = useState(ticketFilterOptionsProp || {});
  const [caseFilterOptions, setCaseFilterOptions] = useState(caseFilterOptionsProp || {});
  const [ticketProjects, setTicketProjects] = useState([]);
  const [caseProjects, setCaseProjects] = useState([]);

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

  const filterOptions = entity === "cases" ? caseFilterOptions : ticketFilterOptions;
  const searchKeys = useMemo(
    () => searchKeysForEntity(entity, reviewEnabled, filterOptions),
    [entity, reviewEnabled, filterOptions],
  );

  useEffect(() => {
    setEditing(creating);
    setName(view?.name || "");
    const nextEntity = view?.entity === "cases" ? "cases" : creating && !ticketsEnabled ? "cases" : "tickets";
    setEntity(view?.entity === "cases" || nextEntity === "cases" ? "cases" : "tickets");
    setProject(view?.project || "");
    setError("");
  }, [creating, view, ticketsEnabled]);

  useEffect(() => {
    const chips = savedViewFiltersToChips(view?.filters, entity);
    setFormState(chipsToFormState(chips, searchKeys, { freeTextSearchKey: "q" }));
  }, [view, entity, searchKeys]);

  const projectOptions = (entity === "cases" ? caseProjects : ticketProjects).map((p) => ({
    value: p.value,
    label: p.label || p.value,
  }));

  const updateField = (key, value) => {
    setFormState((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    const chips = formStateToChips(formState, searchKeys, { freeTextSearchKey: "q" }).map((chip) =>
      chip.key === "param" && chip.paramKey
        ? { key: chip.paramKey, value: chip.value }
        : chip,
    );
    const filters = chipsToSavedViewFilters(chips);
    if (!name.trim()) {
      setError("Name is required");
      return;
    }
    if (!Object.keys(filters).length) {
      setError("Add at least one filter");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave?.({
        name: name.trim(),
        entity,
        project: project.trim() || null,
        filters,
      });
      setEditing(false);
    } catch (err) {
      setError(err?.message || "Could not save view");
    } finally {
      setSaving(false);
    }
  };

  if (!creating && !view) return null;

  const chips = savedViewFiltersToChips(view?.filters, view?.entity);

  return (
    <DetailPanel
      title={creating ? "New team filter" : view?.name}
      headerExtra={
        !creating && view ? (
          <button
            type="button"
            onClick={() => onGoto?.(view)}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-list-hover dark:text-indigo-400"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
            Open
          </button>
        ) : null
      }
    >
      <div className="space-y-3 px-4 py-3">
        {editing ? (
          <>
            <label className="block text-xs font-medium text-muted">
              Name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded border border-border bg-input px-2 py-1.5 text-sm text-ink outline-none focus:border-primary"
              />
            </label>
            <FilterSelect
              label="Applies to"
              value={entity}
              emptyLabel="Tickets"
              onChange={(value) => setEntity(value === "cases" ? "cases" : "tickets")}
              options={[
                ...(ticketsEnabled ? [{ value: "tickets", label: "Tickets" }] : []),
                ...(casesEnabled ? [{ value: "cases", label: "Tests" }] : []),
              ]}
            />
            <FilterSelect
              label="Project"
              value={project}
              emptyLabel="All projects"
              onChange={setProject}
              options={projectOptions}
            />
            <label className="block text-xs font-medium text-muted">
              Free text
              <input
                value={String(formState.q ?? "")}
                onChange={(e) => updateField("q", e.target.value)}
                className="mt-1 w-full rounded border border-border bg-input px-2 py-1.5 text-sm text-ink outline-none focus:border-primary"
              />
            </label>
            {searchKeys
              .filter((k) => k.type !== "param")
              .map((keyDef) => {
                if (keyDef.type === "tag") {
                  return (
                    <div key={keyDef.key} className="flex items-start gap-2">
                      <span className="w-28 shrink-0 pt-1.5 text-xs font-medium text-muted">
                        {keyDef.label}
                      </span>
                      <div className="min-w-0 flex-1">
                        <TagChipPicker
                          options={filterOptions.tags ?? []}
                          value={Array.isArray(formState.tag) ? formState.tag : []}
                          onChange={(next) => updateField("tag", next)}
                        />
                      </div>
                    </div>
                  );
                }
                if (keyDef.type === "param-field") {
                  return (
                    <label key={keyDef.key} className="flex items-center gap-2">
                      <span className="w-28 shrink-0 text-xs font-medium text-muted">{keyDef.label}</span>
                      <input
                        value={String(formState[keyDef.key] ?? "")}
                        onChange={(e) => updateField(keyDef.key, e.target.value)}
                        className="min-w-0 flex-1 rounded border border-border bg-input px-2 py-1.5 text-sm text-ink outline-none focus:border-primary"
                      />
                    </label>
                  );
                }
                return (
                  <FilterSelect
                    key={keyDef.key}
                    label={keyDef.label}
                    value={String(formState[keyDef.key] ?? "")}
                    onChange={(value) => updateField(keyDef.key, value)}
                    options={optionsForKey(keyDef, filterOptions)}
                  />
                );
              })}
            <ParamKeyValueComposer
              paramKeys={filterOptions.param_keys ?? []}
              paramValuesByKey={filterOptions.param_values_by_key ?? {}}
              onConfirm={({ key, value }) => {
                updateField(key, value);
              }}
              confirmAriaLabel="Add custom field filter"
            />
            {error ? <p className="text-xs text-red-600">{error}</p> : null}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="rounded bg-blue-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => {
                  if (creating) onCancelCreate?.();
                  else setEditing(false);
                }}
                className="rounded border border-border px-3 py-1.5 text-xs"
              >
                Cancel
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-xs text-muted">
              {view.entity === "cases" ? "Tests" : "Tickets"}
              {view.project ? ` · ${view.project}` : ""}
            </p>
            <ul className="space-y-1">
              {chips.map((chip, idx) => (
                <li key={`${chip.key}-${chip.value}-${idx}`} className="text-sm text-ink">
                  <span className="font-semibold">{chip.key}</span>: {chip.value}
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="rounded border border-border px-3 py-1.5 text-xs"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => onDelete?.(view)}
                className="rounded border border-border px-3 py-1.5 text-xs text-red-600"
              >
                Delete
              </button>
            </div>
          </>
        )}
      </div>
    </DetailPanel>
  );
}
