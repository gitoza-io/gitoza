import { ArrowLeft, ChevronDown, ChevronRight, FileCode2, Globe, Workflow } from "lucide-react";
import Tooltip from "./Tooltip";
import {
  TREE_PADDING_PER_LEVEL,
  TREE_ROW_CONTENT_GAP,
  TreeRowGuides,
  treeRowHoverFullWidthClass,
  treeRowSelectedFullWidthClass,
} from "./SidebarSection";
import { TreeScrollContainer } from "../contexts/TreeScrollContext";
import { flexFillScroll } from "../utils/layoutClasses";

/** Guides width + content gap + chevron column (w-6 = 24px). */
function loadingPadLeft(depth) {
  return depth * TREE_PADDING_PER_LEVEL + TREE_ROW_CONTENT_GAP + 24;
}

function nodeKey(node) {
  return `${node.node_type}:${node.path}`;
}

function isSelected(node, selection) {
  if (!selection) return false;
  if (selection.kind !== node.node_type) return false;
  return selection.path === node.path;
}

function expandKeyFor(node) {
  if (node.node_type === "dir") return node.path;
  return null;
}

/**
 * Lazy JUnit results tree: directories, XML files, optional HTML reports.
 * Wiki-style open-focus: double-click a folder to enter; Back pops up.
 * Row chrome matches Tickets FolderTreeRow (guides, gap-0.5, font-medium, py-1.5 label).
 */
function JunitResultsTree({
  nodes = [],
  childrenByKey = {},
  expanded = {},
  loadingKeys = {},
  selection = null,
  openedFolderPath = null,
  openedFolderName = null,
  onToggleExpand,
  onSelect,
  onOpenFolder,
  onCloseOpenedFolder,
  emptyMessage = "No JUnit XML files in this folder.",
}) {
  const renderNode = (node, depth) => {
    if (
      node.node_type !== "dir" &&
      node.node_type !== "file" &&
      node.node_type !== "html"
    ) {
      return null;
    }

    const key = nodeKey(node);
    const ek = expandKeyFor(node);
    const canExpand = node.node_type === "dir";
    const isOpen = ek ? Boolean(expanded[ek]) : false;
    const selected = isSelected(node, selection);

    // Root-level dirs (Tickets project Box analogue): Workflow; nested dirs: chevron only.
    let icon = null;
    if (node.node_type === "file") {
      icon = (
        <FileCode2 className="h-4 w-4 shrink-0 text-indigo-500 dark:text-indigo-400" />
      );
    } else if (node.node_type === "html") {
      icon = (
        <Globe className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
      );
    } else if (canExpand && depth === 0) {
      icon = (
        <Workflow className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
      );
    }

    return (
      <div key={key}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={canExpand ? isOpen : undefined}
          title={node.name}
          className={`flex min-w-0 w-full cursor-pointer select-none outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400/80 dark:focus-visible:ring-indigo-500/70 ${
            selected ? treeRowSelectedFullWidthClass : treeRowHoverFullWidthClass
          }`}
          onClick={() => onSelect?.(node)}
          onDoubleClick={
            canExpand
              ? (e) => {
                  e.preventDefault();
                  onOpenFolder?.(node);
                }
              : node.node_type === "html"
                ? (e) => {
                    e.preventDefault();
                    onSelect?.(node);
                  }
                : undefined
          }
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelect?.(node);
            }
          }}
        >
          <TreeRowGuides level={depth} />
          <div
            className="flex min-w-0 flex-1 items-center gap-0.5 font-medium"
            style={{ paddingLeft: `${TREE_ROW_CONTENT_GAP}px` }}
          >
            {canExpand ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleExpand?.(node);
                }}
                aria-expanded={isOpen}
                aria-label={isOpen ? `Collapse ${node.name}` : `Expand ${node.name}`}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-300"
              >
                {isOpen ? (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                )}
              </button>
            ) : (
              <span className="w-6 shrink-0" />
            )}
            <div
              className={`group flex min-w-0 flex-1 select-none flex-col gap-1 rounded py-1.5 pr-1 text-left text-sm ${
                selected
                  ? "font-semibold text-ink dark:text-slate-100"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <div className="flex min-w-0 items-center gap-1">
                {icon}
                <span className="min-w-0 flex-1 truncate">{node.name}</span>
              </div>
            </div>
          </div>
        </div>
        {canExpand && isOpen ? (
          <div>
            {loadingKeys[ek] ? (
              <div
                className="py-1 text-xs text-slate-400"
                style={{ paddingLeft: loadingPadLeft(depth + 1) }}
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

  const focused = Boolean(openedFolderPath);
  const focusLabel = openedFolderPath || openedFolderName || "";
  const focusSelected =
    selection?.kind === "dir" && selection?.path === openedFolderPath;
  const focusChildren = focused ? childrenByKey[openedFolderPath] || [] : nodes;
  const focusLoading = focused && Boolean(loadingKeys[openedFolderPath]);

  if (!focused && !nodes.length) {
    return (
      <div className="px-3 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
        {emptyMessage}
      </div>
    );
  }

  return (
    <TreeScrollContainer className={`${flexFillScroll} min-h-0 flex-1 pl-0 pr-1 pt-0 pb-2`}>
      {focused ? (
        <>
          <div
            role="button"
            tabIndex={0}
            title={focusLabel}
            className={`flex min-w-0 w-full cursor-pointer select-none outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400/80 dark:focus-visible:ring-indigo-500/70 ${
              focusSelected ? treeRowSelectedFullWidthClass : treeRowHoverFullWidthClass
            }`}
            onClick={() =>
              onSelect?.({
                node_type: "dir",
                path: openedFolderPath,
                name: focusLabel,
              })
            }
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect?.({
                  node_type: "dir",
                  path: openedFolderPath,
                  name: focusLabel,
                });
              }
            }}
          >
            <TreeRowGuides level={0} />
            <div
              className="flex min-w-0 flex-1 items-center gap-0.5 font-medium"
              style={{ paddingLeft: `${TREE_ROW_CONTENT_GAP}px` }}
            >
              <Tooltip label="Back to parent folder" placement="bottom">
                <button
                  type="button"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-500 hover:bg-slate-200/80 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-700/80 dark:hover:text-slate-200"
                  aria-label="Back to parent folder"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseOpenedFolder?.();
                  }}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
              <div
                className={`group flex min-w-0 flex-1 select-none flex-col gap-1 rounded py-1.5 pr-1 text-left text-sm ${
                  focusSelected
                    ? "font-semibold text-ink dark:text-slate-100"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                <div className="flex min-w-0 items-center gap-1">
                  <Workflow className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
                  <span className="min-w-0 flex-1 truncate">{focusLabel}</span>
                </div>
              </div>
            </div>
          </div>
          {focusLoading ? (
            <div
              className="py-1 text-xs text-slate-400"
              style={{ paddingLeft: loadingPadLeft(1) }}
            >
              Loading…
            </div>
          ) : focusChildren.length ? (
            focusChildren.map((child) => renderNode(child, 1))
          ) : (
            <div className="px-3 py-4 text-center text-sm text-slate-500 dark:text-slate-400">
              {emptyMessage}
            </div>
          )}
        </>
      ) : (
        nodes.map((n) => renderNode(n, 0))
      )}
    </TreeScrollContainer>
  );
}

export default JunitResultsTree;
export { nodeKey, expandKeyFor };
