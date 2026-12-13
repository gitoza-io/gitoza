import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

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
 * @param {'left'|'right'} [props.align='right'] - Horizontal alignment relative to anchor.
 */
function ToolbarPopover({ open, onClose, children, anchorRef, align = "right" }) {
  const panelRef = useRef(null);
  const [style, setStyle] = useState(null);

  const updatePosition = useCallback(() => {
    if (!anchorRef?.current) return;
    const rect = anchorRef.current.getBoundingClientRect();
    setStyle({
      position: "fixed",
      top: rect.bottom + 4,
      ...(align === "right"
        ? { right: window.innerWidth - rect.right }
        : { left: rect.left }),
    });
  }, [anchorRef, align]);

  useEffect(() => {
    if (!open) {
      setStyle(null);
      return;
    }
    updatePosition();
  }, [open, updatePosition]);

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
