import { FileCode2, Folder, FolderOpen } from "lucide-react";
import SidebarRow from "./SidebarRow";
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

/**
 * Lazy JUnit results tree: directories and XML files only (XML is the leaf).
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
    if (node.node_type !== "dir" && node.node_type !== "file") return null;

    const key = nodeKey(node);
    const ek = expandKeyFor(node);
    const canExpand = node.node_type === "dir";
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
    } else {
      icon = <FileCode2 className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />;
    }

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
