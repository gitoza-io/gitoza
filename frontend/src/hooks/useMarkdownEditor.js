import { useRef, useCallback, useEffect, useState } from "react";
import {
  continueListOnEnter,
  indentListSelection,
  outdentListSelection,
} from "../utils/markdownListEdit";
import {
  loadMarkdownEditFlavor,
  MARKDOWN_EDITOR_MODES,
  normalizeMarkdownEditFlavor,
  saveMarkdownEditFlavor,
} from "../utils/markdownSmartPaste";
import { genericTableSnippet } from "../utils/genericTableMarkdown";
import {
  CODE_FENCE_CLOSE,
  CODE_FENCE_OPEN,
  MERMAID_FENCE_CLOSE,
  MERMAID_FENCE_OPEN,
  codeFenceCursorOffset,
  codeFenceSnippet,
  mermaidFenceCursorOffset,
  mermaidFenceSnippet,
} from "../utils/markdownFenceSnippets";

/**
 * Inserts or replaces text at selection. Returns { newValue, newCursor } (cursor after inserted text).
 */
function replaceSelection(value, start, end, inserted) {
  const before = value.slice(0, start);
  const after = value.slice(end);
  const newValue = before + inserted + after;
  const newCursor = start + inserted.length;
  return { newValue, newCursor };
}

/**
 * Shared Markdown editor logic: View (read) | Edit (Normal TipTap or Markdown raw),
 * toolbar actions, insert helpers.
 *
 * View/edit surface is session-only and resets when `entityKey` changes.
 * Only Normal vs Markdown flavor is persisted.
 *
 * @param {string} value
 * @param {(v: string) => void} onChange
 * @param {{
 *   onBlur?: () => void,
 *   disabled?: boolean,
 *   growWithContent?: boolean,
 *   initialHeight?: number,
 *   livePreview?: boolean,
 *   repoSlug?: string | null,
 *   entityKey?: string | null,
 * }} [options]
 */
export function useMarkdownEditor(value, onChange, options = {}) {
  const {
    onBlur,
    disabled = false,
    growWithContent = false,
    initialHeight,
    livePreview = false,
    repoSlug = null,
    entityKey = null,
  } = options;
  const textareaRef = useRef(null);
  /** Shared ref for BodyMarkdownEditor (Visual or Live). */
  const bodyEditorRef = useRef(null);
  const liveEditorRef = bodyEditorRef;
  const useLive = Boolean(livePreview);
  const entityKeyRef = useRef(entityKey);

  const [surface, setSurface] = useState("view");
  const [editFlavor, setEditFlavorState] = useState(() => loadMarkdownEditFlavor());

  const normalizedMode =
    surface === "edit" ? editFlavor : MARKDOWN_EDITOR_MODES.view;
  const isVisual = normalizedMode === MARKDOWN_EDITOR_MODES.normal;
  const isViewMode = normalizedMode === MARKDOWN_EDITOR_MODES.view;
  const [inTable, setInTable] = useState(false);

  const setEditFlavor = useCallback((next) => {
    const flavor = normalizeMarkdownEditFlavor(next);
    setEditFlavorState(flavor);
    saveMarkdownEditFlavor(flavor);
  }, []);

  const enterEdit = useCallback(() => {
    setSurface("edit");
  }, []);

  const exitEdit = useCallback(() => {
    setSurface("view");
  }, []);

  const onToggleViewEdit = useCallback(() => {
    setSurface((prev) => (prev === "view" ? "edit" : "view"));
  }, []);

  const onEditFlavorChange = useCallback(
    (next) => {
      setSurface("edit");
      setEditFlavor(next);
    },
    [setEditFlavor],
  );

  useEffect(() => {
    if (entityKeyRef.current === entityKey) return;
    entityKeyRef.current = entityKey;
    setSurface("view");
  }, [entityKey]);

  useEffect(() => {
    if (!isVisual) setInTable(false);
  }, [isVisual]);

  useEffect(() => {
    if (!growWithContent || useLive) return;
    if (!textareaRef.current) return;
    const el = textareaRef.current;
    el.style.height = "auto";
    const contentHeight = el.scrollHeight;
    const height = initialHeight != null ? Math.max(initialHeight, contentHeight) : contentHeight;
    el.style.height = `${height}px`;
  }, [value, growWithContent, initialHeight, useLive]);

  const insertAtCursorPlain = useCallback(
    (toInsert, cursorOffset = toInsert.length) => {
      const el = textareaRef.current;
      if (!el || typeof onChange !== "function") return;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const { newValue, newCursor } = replaceSelection(value, start, end, toInsert);
      onChange(newValue);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          const pos = newCursor + (typeof cursorOffset === "number" ? cursorOffset - toInsert.length : 0);
          textareaRef.current.setSelectionRange(pos, pos);
        }
      });
    },
    [value, onChange],
  );

  const insertAtCursor = useCallback(
    (toInsert, cursorOffset = toInsert.length) => {
      if (isViewMode) return;
      if (useLive && bodyEditorRef.current?.insertAtCursor) {
        bodyEditorRef.current.insertAtCursor(toInsert, cursorOffset);
        return;
      }
      insertAtCursorPlain(toInsert, cursorOffset);
    },
    [isViewMode, useLive, insertAtCursorPlain],
  );

  const wrapSelectionPlain = useCallback(
    (before, after) => {
      const el = textareaRef.current;
      if (!el || typeof onChange !== "function") return;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const selected = value.slice(start, end);
      const inserted = selected ? before + selected + after : before + after;
      const { newValue } = replaceSelection(value, start, end, inserted);
      onChange(newValue);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          const p = start + before.length + (end - start);
          textareaRef.current.setSelectionRange(p, p);
        }
      });
    },
    [value, onChange],
  );

  const wrapSelection = useCallback(
    (before, after) => {
      if (isViewMode) return;
      if (useLive && bodyEditorRef.current?.wrapSelection) {
        bodyEditorRef.current.wrapSelection(before, after);
        return;
      }
      wrapSelectionPlain(before, after);
    },
    [isViewMode, useLive, wrapSelectionPlain],
  );

  const handleKeyDown = useCallback(
    (e) => {
      const el = textareaRef.current;
      if (!el || typeof onChange !== "function") return;
      const selStart = el.selectionStart;
      const selEnd = el.selectionEnd;

      if (e.key === "Tab") {
        const result = e.shiftKey
          ? outdentListSelection(value, selStart, selEnd)
          : indentListSelection(value, selStart, selEnd);
        if (!result) return;
        e.preventDefault();
        onChange(result.newValue);
        requestAnimationFrame(() => {
          if (textareaRef.current) {
            textareaRef.current.focus();
            textareaRef.current.setSelectionRange(
              result.selectionStart,
              result.selectionEnd,
            );
          }
        });
        return;
      }

      if (e.key !== "Enter") return;
      if (selStart !== selEnd) return;
      const continued = continueListOnEnter(value, selStart);
      if (!continued) return;
      e.preventDefault();
      onChange(continued.newValue);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          textareaRef.current.setSelectionRange(
            continued.newCursor,
            continued.newCursor,
          );
        }
      });
    },
    [value, onChange],
  );

  const runVisualOrMarkdown = useCallback(
    (visualFn, markdownFn) => {
      if (isViewMode) return;
      if (isVisual && bodyEditorRef.current) {
        visualFn(bodyEditorRef.current);
        return;
      }
      markdownFn();
    },
    [isViewMode, isVisual],
  );

  const toolbarProps = {
    onBold: () =>
      runVisualOrMarkdown(
        (ed) => {
          ed.toggleBold?.();
        },
        () => wrapSelection("**", "**"),
      ),
    onHeading: () =>
      runVisualOrMarkdown(
        (ed) => {
          ed.toggleHeading?.(2);
        },
        () => insertAtCursor("## "),
      ),
    onBulletList: () =>
      runVisualOrMarkdown(
        (ed) => {
          ed.toggleBulletList?.();
        },
        () => insertAtCursor("- "),
      ),
    onNumberedList: () =>
      runVisualOrMarkdown(
        (ed) => {
          ed.toggleOrderedList?.();
        },
        () => insertAtCursor("1. "),
      ),
    onChecklist: () =>
      runVisualOrMarkdown(
        (ed) => {
          ed.toggleTaskList?.();
        },
        () => insertAtCursor("- [ ] "),
      ),
    onInsertTable: () =>
      runVisualOrMarkdown(
        (ed) => {
          ed.insertTable?.();
        },
        () => insertAtCursor(genericTableSnippet()),
      ),
    onInsertCode: () => {
      if (isViewMode) return;
      if (isVisual) {
        const snippet = codeFenceSnippet();
        insertAtCursor(snippet, codeFenceCursorOffset());
        return;
      }
      wrapSelection(CODE_FENCE_OPEN, CODE_FENCE_CLOSE);
    },
    onInsertMermaid: () => {
      if (isViewMode) return;
      if (isVisual) {
        const snippet = mermaidFenceSnippet();
        insertAtCursor(snippet, mermaidFenceCursorOffset());
        return;
      }
      wrapSelection(MERMAID_FENCE_OPEN, MERMAID_FENCE_CLOSE);
    },
    blockFormatsInTable: isVisual && inTable,
    disabled,
    editorMode: normalizedMode,
    editFlavor,
    onEditFlavorChange,
    isViewMode,
    onToggleViewEdit,
  };

  const getTextareaProps = useCallback(
    (overrides = {}) => ({
      ref: textareaRef,
      value,
      onChange: (e) => onChange(e.target.value),
      onBlur,
      onKeyDown: handleKeyDown,
      disabled,
      spellCheck: false,
      ...overrides,
    }),
    [value, onChange, onBlur, handleKeyDown, disabled],
  );

  const getLiveEditorProps = useCallback(
    (overrides = {}) => ({
      ref: bodyEditorRef,
      value,
      onChange,
      repoSlug,
      onBlur,
      onInTableChange: setInTable,
      disabled,
      growWithContent,
      initialHeight,
      editorMode: normalizedMode,
      ...overrides,
    }),
    [
      value,
      onChange,
      repoSlug,
      onBlur,
      disabled,
      growWithContent,
      initialHeight,
      normalizedMode,
    ],
  );

  const getBodyEditorProps = getLiveEditorProps;

  return {
    toolbarProps,
    textareaRef,
    liveEditorRef,
    bodyEditorRef,
    getTextareaProps,
    getLiveEditorProps,
    getBodyEditorProps,
    insertAtCursor,
    editorMode: normalizedMode,
    isViewMode,
    onToggleViewEdit,
    enterEdit,
    exitEdit,
    editFlavor,
    onEditFlavorChange,
    livePreview: useLive,
    repoSlug,
  };
}
