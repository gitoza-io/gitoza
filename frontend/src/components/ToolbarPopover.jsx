import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const VIEWPORT_MARGIN = 8;
/** Fallback when panel has not painted yet (≈ min-w-[11rem]). */
const FALLBACK_PANEL_WIDTH = 11 * 16;

/**
 * Generic popover for toolbar buttons (Sort, Search, metadata chips, etc.).
 * Renders the popup panel in a Portal on document.body with high z-index
 * so it is never clipped or covered by sticky rows or sidebar overflow.
 *
 * Outside dismiss uses capture-phase pointerdown without stopping the event,
 * so a click on another control (e.g. next metadata field) both closes this
 * popover and activates that control in one gesture.
 *
 * @param {Object} props
 * @param {boolean} props.open - Whether the popover is visible.
 * @param {() => void} props.onClose - Called when the popover should close (outside click, Escape).
 * @param {React.ReactNode} props.children - Popover content.
 * @param {React.RefObject<HTMLElement>} props.anchorRef - Ref to the trigger element for positioning.
 * @param {'left'|'right'|'auto'} [props.align='right'] - Horizontal alignment; `auto` prefers left then flips to stay in viewport.
 */
function ToolbarPopover({ open, onClose, children, anchorRef, align = "right" }) {
  const panelRef = useRef(null);
  const [style, setStyle] = useState(null);

  const updatePosition = useCallback(() => {
    if (!anchorRef?.current) return;
    const rect = anchorRef.current.getBoundingClientRect();
    const top = rect.bottom + 4;
    const panelWidth = panelRef.current?.offsetWidth || FALLBACK_PANEL_WIDTH;
    const vw = window.innerWidth;

    let useRight = align === "right";
    if (align === "auto") {
      // Prefer left under the chip; flip if the panel would overflow the right edge.
      useRight = rect.left + panelWidth > vw - VIEWPORT_MARGIN;
    } else if (align === "left") {
      useRight = false;
    }

    let next;
    if (useRight) {
      const right = vw - rect.right;
      const leftEdge = rect.right - panelWidth;
      next =
        leftEdge < VIEWPORT_MARGIN
          ? { position: "fixed", top, left: VIEWPORT_MARGIN, right: "auto" }
          : { position: "fixed", top, right, left: "auto" };
    } else {
      let left = rect.left;
      if (left + panelWidth > vw - VIEWPORT_MARGIN) {
        left = Math.max(VIEWPORT_MARGIN, vw - VIEWPORT_MARGIN - panelWidth);
      }
      if (left < VIEWPORT_MARGIN) left = VIEWPORT_MARGIN;
      next = { position: "fixed", top, left, right: "auto" };
    }

    setStyle((prev) => {
      if (
        prev &&
        prev.top === next.top &&
        prev.left === next.left &&
        prev.right === next.right
      ) {
        return prev;
      }
      return next;
    });
  }, [anchorRef, align]);

  useEffect(() => {
    if (!open) {
      setStyle(null);
      return undefined;
    }
    updatePosition();
    // Remeasure after paint (content / fonts) and once more for suggestion lists.
    const raf1 = requestAnimationFrame(() => {
      updatePosition();
      requestAnimationFrame(updatePosition);
    });
    return () => cancelAnimationFrame(raf1);
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return undefined;
    const onScrollOrResize = () => updatePosition();
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    return () => {
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return undefined;
    const panel = panelRef.current;
    if (!panel || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => updatePosition());
    ro.observe(panel);
    return () => ro.disconnect();
  }, [open, updatePosition, style]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e) => {
      const target = e.target;
      if (!(target instanceof Node)) return;
      if (panelRef.current?.contains(target)) return;
      if (anchorRef?.current?.contains(target)) return;
      // Nested suggestion portals (Assignee/Tags/Parent) mark themselves floating.
      if (target instanceof Element && target.closest("[data-gitoza-floating]")) {
        return;
      }
      // Do not preventDefault/stopPropagation — let the same click hit the next field.
      onClose();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open, onClose, anchorRef]);

  if (!open || !style) return null;

  return createPortal(
    <div
      ref={panelRef}
      className="fixed z-50 min-w-[10rem]"
      style={style}
    >
      {children}
    </div>,
    document.body,
  );
}

export default ToolbarPopover;
