export const FIND_MARK_ATTR = "data-gitoza-find";
export const FIND_MARK_CLASS = "gitoza-find-mark";
export const FIND_MARK_ACTIVE_CLASS = "gitoza-find-mark-active";

function isSkippableElement(el) {
  if (!el || el.nodeType !== Node.ELEMENT_NODE) return true;
  const tag = el.tagName;
  return (
    tag === "SCRIPT" ||
    tag === "STYLE" ||
    tag === "NOSCRIPT" ||
    tag === "TEXTAREA" ||
    tag === "INPUT" ||
    tag === "SELECT"
  );
}

/**
 * Unwrap all find marks under root, restoring plain text nodes.
 * @param {ParentNode | null | undefined} root
 */
export function clearFindMarks(root) {
  if (!root || typeof root.querySelectorAll !== "function") return;
  const marks = root.querySelectorAll(`mark[${FIND_MARK_ATTR}]`);
  marks.forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
    parent.normalize();
  });
}

/**
 * Collect text nodes under root suitable for find highlighting.
 * @param {ParentNode} root
 * @returns {Text[]}
 */
function collectTextNodes(root) {
  const out = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent || isSkippableElement(parent)) return NodeFilter.FILTER_REJECT;
      if (parent.closest(`mark[${FIND_MARK_ATTR}]`)) return NodeFilter.FILTER_REJECT;
      if (parent.closest("[data-gitoza-find-bar]")) return NodeFilter.FILTER_REJECT;
      if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  let current = walker.nextNode();
  while (current) {
    out.push(current);
    current = walker.nextNode();
  }
  return out;
}

/**
 * Clear existing marks, then wrap case-insensitive substring matches.
 * @param {ParentNode | null | undefined} root
 * @param {string} query
 * @returns {HTMLElement[]} mark elements in document order
 */
export function applyFindMarks(root, query) {
  clearFindMarks(root);
  const q = String(query ?? "");
  if (!root || !q.trim()) return [];

  const needle = q.toLowerCase();
  const needleLen = needle.length;
  const textNodes = collectTextNodes(root);
  const marks = [];

  for (const textNode of textNodes) {
    const value = textNode.nodeValue ?? "";
    const lower = value.toLowerCase();
    let start = 0;
    const pieces = [];
    let cursor = 0;

    while (start < lower.length) {
      const idx = lower.indexOf(needle, start);
      if (idx === -1) break;
      if (idx > cursor) {
        pieces.push(document.createTextNode(value.slice(cursor, idx)));
      }
      const mark = document.createElement("mark");
      mark.setAttribute(FIND_MARK_ATTR, "1");
      mark.className = FIND_MARK_CLASS;
      mark.textContent = value.slice(idx, idx + needleLen);
      pieces.push(mark);
      marks.push(mark);
      cursor = idx + needleLen;
      start = cursor;
    }

    if (pieces.length === 0) continue;
    if (cursor < value.length) {
      pieces.push(document.createTextNode(value.slice(cursor)));
    }

    const parent = textNode.parentNode;
    if (!parent) continue;
    for (const piece of pieces) {
      parent.insertBefore(piece, textNode);
    }
    parent.removeChild(textNode);
  }

  return marks;
}

/**
 * @param {Selection | null} selection
 * @param {ParentNode | null | undefined} root
 * @returns {string}
 */
export function selectionTextInsideRoot(selection, root) {
  if (!selection || selection.isCollapsed || !root) return "";
  const text = String(selection.toString() || "").trim();
  if (!text) return "";
  const anchor = selection.anchorNode;
  const focus = selection.focusNode;
  if (!anchor || !focus) return "";
  if (!root.contains(anchor) || !root.contains(focus)) return "";
  return text;
}
