import { ArrowUpRight, Plus } from "lucide-react";
import HiddenViewBanner from "./HiddenViewBanner";
import SidebarRow from "./SidebarRow";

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

function ViewGroup({ title, items, selectedPath, onSelect, onGoto }) {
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
              label={<span className="truncate text-sm">{view.name}</span>}
              right={
                <button
                  type="button"
                  aria-label={`Open ${view.name}`}
                  title="Open"
                  onClick={(e) => {
                    e.stopPropagation();
                    onGoto?.(view);
                  }}
                  className="rounded p-1 text-indigo-600 hover:bg-list-hover dark:text-indigo-400"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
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
}) {
  const grouped = groupViews(views, { ticketsEnabled, casesEnabled });
  const empty = grouped.tickets.length === 0 && grouped.cases.length === 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <HiddenViewBanner
        label="Team views"
        tooltip="Saved team filters. Click a name to inspect it, or use Open to apply it in search."
      />
      <div className="flex items-center justify-between px-2 py-1.5">
        <p className="text-xs font-medium text-ink">Saved filters</p>
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs font-medium text-ink hover:bg-list-hover"
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pb-2">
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
            />
            <ViewGroup
              title="Tests"
              items={grouped.cases}
              selectedPath={selectedPath}
              onSelect={onSelect}
              onGoto={onGoto}
            />
          </>
        )}
      </div>
    </div>
  );
}

export function groupSavedViews(views, flags) {
  return groupViews(views, flags);
}
