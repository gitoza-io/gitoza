import { useCallback, useEffect, useRef, useState } from "react";
import {
  FIND_MARK_ACTIVE_CLASS,
  FIND_MARK_CLASS,
  applyFindMarks,
  clearFindMarks,
  selectionTextInsideRoot,
} from "../utils/detailFind";

/**
 * In-panel find (Ctrl/Cmd+F) scoped to a container element.
 *
 * @param {React.RefObject<HTMLElement | null>} containerRef
 * @param {boolean} [enabled=true]
 * @param {unknown} [resetKey] - when this changes, close find and clear marks
 * @param {unknown} [contentKey] - when this changes while open, re-apply marks (e.g. expanded rows)
 */
export function useDetailFind(
  containerRef,
  enabled = true,
  resetKey = null,
  contentKey = null,
) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [matchIndex, setMatchIndex] = useState(0);
  const [matchCount, setMatchCount] = useState(0);
  const inputRef = useRef(null);
  const matchesRef = useRef([]);

  const clearActive = useCallback(() => {
    for (const el of matchesRef.current) {
      el.classList.remove(FIND_MARK_ACTIVE_CLASS);
      if (!el.classList.contains(FIND_MARK_CLASS)) {
        el.classList.add(FIND_MARK_CLASS);
      }
    }
  }, []);

  const activateMatch = useCallback(
    (index) => {
      const matches = matchesRef.current;
      if (!matches.length) {
        setMatchIndex(0);
        setMatchCount(0);
        return;
      }
      const next = ((index % matches.length) + matches.length) % matches.length;
      clearActive();
      const el = matches[next];
      el.classList.add(FIND_MARK_ACTIVE_CLASS);
      el.scrollIntoView({ block: "center", inline: "nearest" });
      setMatchIndex(next);
      setMatchCount(matches.length);
    },
    [clearActive],
  );

  const refreshMarks = useCallback(
    (nextQuery) => {
      const root = containerRef.current;
      if (!root) {
        matchesRef.current = [];
        setMatchCount(0);
        setMatchIndex(0);
        return;
      }
      const marks = applyFindMarks(root, nextQuery);
      matchesRef.current = marks;
      setMatchCount(marks.length);
      if (!marks.length) {
        setMatchIndex(0);
        return;
      }
      activateMatch(0);
    },
    [containerRef, activateMatch],
  );

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    clearFindMarks(containerRef.current);
    matchesRef.current = [];
    setMatchCount(0);
    setMatchIndex(0);
  }, [containerRef]);

  const openFind = useCallback(
    (seed = "") => {
      setOpen(true);
      const initial = String(seed || "");
      setQuery(initial);
      // Defer so the bar mounts and input can focus; marks apply in effect.
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
      refreshMarks(initial);
    },
    [refreshMarks],
  );

  const goNext = useCallback(() => {
    if (!matchesRef.current.length) return;
    activateMatch(matchIndex + 1);
  }, [activateMatch, matchIndex]);

  const goPrev = useCallback(() => {
    if (!matchesRef.current.length) return;
    activateMatch(matchIndex - 1);
  }, [activateMatch, matchIndex]);

  const onQueryChange = useCallback(
    (value) => {
      setQuery(value);
      refreshMarks(value);
    },
    [refreshMarks],
  );

  const onInputKeyDown = useCallback(
    (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close();
        return;
      }
      if (e.key === "Enter" || e.key === "F3") {
        e.preventDefault();
        if (e.shiftKey) goPrev();
        else goNext();
      }
    },
    [close, goNext, goPrev],
  );

  useEffect(() => {
    if (!enabled) {
      close();
      return undefined;
    }
    const onKeyDown = (e) => {
      const isFind = (e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "f";
      if (isFind) {
        const active = document.activeElement;
        const root = containerRef.current;
        const inEditableOutside =
          active &&
          root &&
          !root.contains(active) &&
          (active.tagName === "INPUT" ||
            active.tagName === "TEXTAREA" ||
            active.tagName === "SELECT" ||
            active.isContentEditable);
        if (inEditableOutside) return;
        e.preventDefault();
        e.stopPropagation();
        const seed = selectionTextInsideRoot(window.getSelection(), root);
        openFind(seed);
        return;
      }
      if (!open) return;
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key === "F3") {
        e.preventDefault();
        if (e.shiftKey) goPrev();
        else goNext();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [enabled, open, openFind, close, goNext, goPrev, containerRef]);

  useEffect(() => {
    close();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when key changes
  }, [resetKey]);

  useEffect(() => {
    if (!open) return;
    refreshMarks(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-scan when panel content changes
  }, [contentKey]);

  useEffect(() => {
    return () => {
      clearFindMarks(containerRef.current);
    };
  }, [containerRef]);

  return {
    open,
    query,
    matchIndex,
    matchCount,
    inputRef,
    onQueryChange,
    onInputKeyDown,
    goNext,
    goPrev,
    close,
    openFind,
  };
}
