import { ArrowLeft, FileCode2, Workflow } from "lucide-react";
import SidebarRow from "./SidebarRow";
import Tooltip from "./Tooltip";
import {
  treeRowHoverFullWidthClass,
  treeRowSelectedFullWidthClass,
} from "./SidebarSection";
import { TreeScrollContainer } from "../contexts/TreeScrollContext";
import { flexFillScroll } from "../utils/layoutClasses";

const INDENT = 14;
const BASE_PAD = 8;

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

function basenamePath(path) {
  if (!path) return "";
  const parts = String(path).split("/").filter(Boolean);
  return parts[parts.length - 1] || path;
}

/**
 * Lazy JUnit results tree: directories and XML files only (XML is the leaf).
 * Wiki-style open-focus: double-click a folder to enter; Back pops up.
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
    if (node.node_type !== "dir" && node.node_type !== "file") return null;

    const key = nodeKey(node);
    const ek = expandKeyFor(node);
    const canExpand = node.node_type === "dir";
    const isOpen = ek ? Boolean(expanded[ek]) : false;
    const selected = isSelected(node, selection);
    const pad = BASE_PAD + depth * INDENT;

    const icon =
      node.node_type === "file" ? (
        <FileCode2 className="h-4 w-4 shrink-0 text-indigo-500 dark:text-indigo-400" />
      ) : null;

    return (
      <div key={key}>
        <SidebarRow
          selected={selected}
          paddingLeft={pad}
          expandIcon={canExpand ? (isOpen ? "open" : "closed") : undefined}
          onExpandClick={canExpand ? () => onToggleExpand?.(node) : undefined}
          icon={icon}
          label={
            <span className="truncate text-sm" title={node.name}>
              {node.name}
            </span>
          }
          onClick={() => onSelect?.(node)}
          onDoubleClick={
            canExpand
              ? (e) => {
                  e.preventDefault();
                  onOpenFolder?.(node);
                }
              : undefined
          }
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

  const focused = Boolean(openedFolderPath);
  const focusLabel = openedFolderName || basenamePath(openedFolderPath);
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
            className={`${focusSelected ? treeRowSelectedFullWidthClass : ""} ${treeRowHoverFullWidthClass}`}
          >
            <SidebarRow
              selected={focusSelected}
              selectionOnParent
              paddingLeft={BASE_PAD}
              expandIcon="none"
              icon={
                <span className="flex items-center gap-0.5">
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
                  <Workflow className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
                </span>
              }
              label={
                <span className="truncate text-sm font-medium" title={focusLabel}>
                  {focusLabel}
                </span>
              }
              onClick={() =>
                onSelect?.({
                  node_type: "dir",
                  path: openedFolderPath,
                  name: focusLabel,
                })
              }
            />
          </div>
          {focusLoading ? (
            <div
              className="px-3 py-1 text-xs text-slate-400"
              style={{ paddingLeft: BASE_PAD + INDENT }}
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
