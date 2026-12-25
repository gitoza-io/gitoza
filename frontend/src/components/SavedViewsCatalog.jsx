import { useCallback, useState } from "react";
import { ArrowUpRight, Plus, Trash2 } from "lucide-react";
import ContextMenu from "./ContextMenu";
import SidebarRow from "./SidebarRow";
import Tooltip from "./Tooltip";

function groupViews(views, { ticketsEnabled, casesEnabled }) {
  const tickets = [];
  const cases = [];
  for (const view of views || []) {
    if (view?.entity === "cases") {
      if (casesEnabled) cases.push(view);
    } else if (ticketsEnabled) {
      tickets.push(view);
    }
  }
  return { tickets, cases };
}

function isEditableTarget(target) {
  if (!target || typeof target.closest !== "function") return false;
  return Boolean(
    target.closest("input, textarea, select, [contenteditable='true'], [contenteditable='']"),
  );
}

function ViewGroup({ title, items, selectedPath, onSelect, onGoto, onRowContextMenu }) {
  if (!items.length) return null;
  return (
    <div className="mb-2">
      <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
        {title}
      </p>
      <ul>
        {items.map((view) => (
          <li key={view.file_path}>
            <SidebarRow
              selected={selectedPath === view.file_path}
              onClick={() => onSelect?.(view)}
              onContextMenu={(e) => onRowContextMenu?.(e, view)}
              label={<span className="truncate text-sm">{view.name}</span>}
              right={
                <button
                  type="button"
                  aria-label={`Open ${view.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onGoto?.(view);
                  }}
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/50 dark:hover:text-indigo-300"
                >
                  Open
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </button>
              }
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function SavedViewsCatalog({
  views = [],
  selectedPath = null,
  ticketsEnabled = true,
  casesEnabled = true,
  onSelect,
  onGoto,
  onAdd,
  onDelete,
}) {
  const grouped = groupViews(views, { ticketsEnabled, casesEnabled });
  const empty = grouped.tickets.length === 0 && grouped.cases.length === 0;
  const [contextMenu, setContextMenu] = useState(null);

  const closeMenu = useCallback(() => setContextMenu(null), []);

  const confirmDelete = useCallback(
    (view) => {
      if (!view || typeof onDelete !== "function") return;
      const name = String(view.name || "this team filter").trim() || "this team filter";
      const ok = window.confirm(`Delete team filter "${name}"? This cannot be undone.`);
      if (!ok) return;
      void onDelete(view);
    },
    [onDelete],
  );

  const openRowMenu = useCallback(
    (e, view) => {
      e.preventDefault();
      e.stopPropagation();
      onSelect?.(view);
      setContextMenu({ x: e.clientX, y: e.clientY, view });
    },
    [onSelect],
  );

  const openEmptyMenu = useCallback((e) => {
    if (e.target.closest?.("[role='button']")) return;
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, view: null });
  }, []);

  const handleCatalogKeyDown = useCallback(
    (e) => {
      if (e.key !== "Delete") return;
      if (!selectedPath || isEditableTarget(e.target)) return;
      const view = (views || []).find((item) => item.file_path === selectedPath);
      if (!view) return;
      e.preventDefault();
      confirmDelete(view);
    },
    [confirmDelete, selectedPath, views],
  );

  const menuItems = contextMenu?.view
    ? [
        {
          icon: ArrowUpRight,
          label: "Open",
          onClick: () => onGoto?.(contextMenu.view),
        },
        {
          icon: Trash2,
          label: "Delete",
          variant: "danger",
          onClick: () => confirmDelete(contextMenu.view),
        },
      ]
    : [
        {
          icon: Plus,
          label: "Add",
          onClick: () => onAdd?.(),
        },
      ];

  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
      onKeyDown={handleCatalogKeyDown}
    >
      <div className="grid w-full shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b border-amber-200 bg-amber-100 px-2 py-1.5 dark:border-amber-700/50 dark:bg-amber-900/50">
        <span aria-hidden />
        <Tooltip
          label="Saved team filters. Click a name to inspect it, or use Open to apply it in search."
          placement="bottom"
        >
          <p className="text-center text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-200">
            Team filters
          </p>
        </Tooltip>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white/80 px-2 py-0.5 text-xs font-medium text-amber-900 transition-colors hover:border-amber-400 hover:bg-white dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-100 dark:hover:bg-amber-950/70"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add
          </button>
        </div>
      </div>
      <div
        className="min-h-0 flex-1 overflow-y-auto pb-2 pt-1"
        onContextMenu={openEmptyMenu}
      >
        {empty ? (
          <p className="px-3 py-2 text-xs text-muted">No team filters yet.</p>
        ) : (
          <>
            <ViewGroup
              title="Tickets"
              items={grouped.tickets}
              selectedPath={selectedPath}
              onSelect={onSelect}
              onGoto={onGoto}
              onRowContextMenu={openRowMenu}
            />
            <ViewGroup
              title="Tests"
              items={grouped.cases}
              selectedPath={selectedPath}
              onSelect={onSelect}
              onGoto={onGoto}
              onRowContextMenu={openRowMenu}
            />
          </>
        )}
      </div>
      <ContextMenu
        open={Boolean(contextMenu)}
        x={contextMenu?.x ?? 0}
        y={contextMenu?.y ?? 0}
        onClose={closeMenu}
        items={menuItems}
      />
    </div>
  );
}

export function groupSavedViews(views, flags) {
  return groupViews(views, flags);
}
