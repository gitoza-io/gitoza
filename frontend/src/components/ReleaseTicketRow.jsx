import CaseRowLabel from "./CaseRowLabel";
import SidebarRow from "./SidebarRow";
import TicketListRowMeta from "./TicketListRowMeta";
import { TicketTypeIcon } from "./TestEntityIcons";
import {
  TreeRowGuides,
  COMPACT_TREE_PADDING_PER_LEVEL,
  COMPACT_TREE_ROW_CONTENT_GAP,
  treeRowHoverFullWidthClass,
  treeRowSelectedFullWidthClass,
} from "./SidebarSection";

/**
 * Single ticket row in ReleaseNavigatorTree (virtual list compatible).
 */
function ReleaseTicketRow({
  ticket,
  effectiveLevel = 0,
  isSelected = false,
  onSelect,
  onStatusChange = null,
  statusChangeDisabled = false,
  rowRef,
  as: Root = "li",
  treePaddingPerLevel = COMPACT_TREE_PADDING_PER_LEVEL,
  treeContentGap = COMPACT_TREE_ROW_CONTENT_GAP,
  compactLeafRows = true,
}) {
  const gap = treeContentGap;
  const ticketType = ticket.type ?? ticket.ticket_type ?? "task";

  return (
    <Root ref={rowRef}>
      <div
        className={`flex min-w-0 w-full ${isSelected ? treeRowSelectedFullWidthClass : treeRowHoverFullWidthClass}`}
      >
        <TreeRowGuides level={effectiveLevel + 1} paddingPerLevel={treePaddingPerLevel} />
        <div className="flex min-w-0 flex-1 items-center gap-1" style={{ paddingLeft: `${gap}px` }}>
          <SidebarRow
            selected={isSelected}
            selectionOnParent
            expandIcon={compactLeafRows ? "none" : undefined}
            icon={<TicketTypeIcon type={ticketType} />}
            label={<CaseRowLabel title={ticket.title} caseId={ticket.ticket_id} />}
            right={
              <TicketListRowMeta
                status={ticket.status}
                assignedTo={ticket.assigned_to}
                disabled={statusChangeDisabled}
                onStatusChange={
                  onStatusChange ? (next) => onStatusChange(ticket, next) : null
                }
              />
            }
            onClick={() => onSelect?.(ticket)}
          />
        </div>
      </div>
    </Root>
  );
}

export default ReleaseTicketRow;
