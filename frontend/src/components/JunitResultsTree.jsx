import { FileCode2, Folder, FolderOpen, Layers } from "lucide-react";
import SidebarRow from "./SidebarRow";
import { CaseResultRight } from "./CaseResultButtons";
import { TreeScrollContainer } from "../contexts/TreeScrollContext";
import { flexFillScroll } from "../utils/layoutClasses";

const INDENT = 14;
const BASE_PAD = 8;

function nodeKey(node) {
  if (node.node_type === "suite") {
    return `suite:${node.path}:${node.suite_name ?? node.name}`;
  }
  if (node.node_type === "case") {
    return `case:${node.path}:${node.case_index ?? 0}:${node.name}`;
  }
  return `${node.node_type}:${node.path}`;
}

function isSelected(node, selection) {
  if (!selection) return false;
  if (selection.kind !== node.node_type) return false;
  if (selection.path !== node.path) return false;
  if (node.node_type === "suite") {
    return selection.suiteName === (node.suite_name ?? node.name);
  }
  if (node.node_type === "case") {
    return selection.caseIndex === node.case_index;
  }
  return true;
}

function expandKeyFor(node) {
  if (node.node_type === "dir" || node.node_type === "file") return node.path;
  if (node.node_type === "suite") return `suite:${node.path}:${node.suite_name ?? node.name}`;
  return null;
}

function StatsHint({ stats }) {
  if (!stats) return null;
  const bad = (stats.failed ?? 0) + (stats.error ?? 0);
  const label =
    bad > 0
      ? `${bad} failed`
      : stats.skipped > 0 && stats.passed === stats.total - stats.skipped
        ? `${stats.passed} passed`
        : `${stats.total}`;
  return (
    <span className="shrink-0 text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
      {label}
    </span>
  );
}

/**
 * Lazy JUnit results tree: dirs → XML files → suites → cases.
 */
function JunitResultsTree({
  nodes = [],
  childrenByKey = {},
  expanded = {},
  loadingKeys = {},
  selection = null,
  onToggleExpand,
  onSelect,
  emptyMessage = "No JUnit XML files in this folder.",
}) {
  const renderNode = (node, depth) => {
    const key = nodeKey(node);
    const ek = expandKeyFor(node);
    const canExpand = node.node_type === "dir" || node.node_type === "file" || node.node_type === "suite";
    const isOpen = ek ? Boolean(expanded[ek]) : false;
    const selected = isSelected(node, selection);
    const pad = BASE_PAD + depth * INDENT;

    let icon = null;
    if (node.node_type === "dir") {
      icon = isOpen ? (
        <FolderOpen className="h-4 w-4 text-amber-500" />
      ) : (
        <Folder className="h-4 w-4 text-amber-500" />
      );
    } else if (node.node_type === "file") {
      icon = <FileCode2 className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />;
    } else if (node.node_type === "suite") {
      icon = <Layers className="h-4 w-4 text-slate-500 dark:text-slate-400" />;
    }

    const right =
      node.node_type === "case" ? (
        <CaseResultRight result={node.result} caseResultMode="icon" />
      ) : (
        <StatsHint stats={node.stats} />
      );

    return (
      <div key={key}>
        <SidebarRow
          selected={selected}
          paddingLeft={pad}
          expandIcon={canExpand ? (isOpen ? "open" : "closed") : "none"}
          icon={icon}
          label={
            <span className="truncate text-sm" title={node.name}>
              {node.name}
            </span>
          }
          right={right}
          onClick={() => {
            if (canExpand) onToggleExpand?.(node);
            onSelect?.(node);
          }}
        />
        {canExpand && isOpen ? (
          <div>
            {loadingKeys[ek] ? (
              <div
                className="px-3 py-1 text-xs text-slate-400"
                style={{ paddingLeft: pad + INDENT }}
              >
                Loading…
              </div>
            ) : (
              (childrenByKey[ek] || []).map((child) => renderNode(child, depth + 1))
            )}
          </div>
        ) : null}
      </div>
    );
  };

  if (!nodes.length) {
    return (
      <div className="px-3 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
        {emptyMessage}
      </div>
    );
  }

  return (
    <TreeScrollContainer className={`${flexFillScroll} min-h-0 flex-1 pl-0 pr-1 pt-0 pb-2`}>
      {nodes.map((n) => renderNode(n, 0))}
    </TreeScrollContainer>
  );
}

export default JunitResultsTree;
export { nodeKey, expandKeyFor };
