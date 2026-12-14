import { forwardRef } from "react";
import LiveMarkdownEditor from "./LiveMarkdownEditor";
import VisualMarkdownEditor from "./VisualMarkdownEditor";
import { renderMarkdown } from "./TestCaseDetailModal";
import {
  MARKDOWN_EDITOR_MODES,
  normalizeMarkdownEditorMode,
} from "../utils/markdownSmartPaste";

/**
 * Body switcher: View = cheap renderMarkdown; Normal = TipTap; Markdown = LiveMarkdownEditor.
 */
const BodyMarkdownEditor = forwardRef(function BodyMarkdownEditor(
  {
    editorMode = MARKDOWN_EDITOR_MODES.view,
    value = "",
    onChange,
    repoSlug = null,
    disabled = false,
    placeholder = "Write…",
    className = "",
    growWithContent = false,
    initialHeight,
    onBlur,
    onInTableChange,
    measureRef,
    "aria-label": ariaLabel,
    onOpenTicket = null,
    onOpenWikiPage = null,
  },
  ref,
) {
  const mode = normalizeMarkdownEditorMode(editorMode);

  if (mode === MARKDOWN_EDITOR_MODES.view) {
    const body = (value || "").trim();
    return (
      <div
        ref={ref}
        className={className}
        aria-label={ariaLabel || "Body (view)"}
      >
        {body ? (
          <article className="prose-rex">
            {renderMarkdown(value, {
              repoSlug,
              enableWikiLinks: true,
              onWikiLinkClick: onOpenTicket,
              onWikiPageLinkClick: onOpenWikiPage,
            })}
          </article>
        ) : (
          <p className="py-4 text-center text-sm text-slate-400 dark:text-slate-500">
            {placeholder || "No body content."}
          </p>
        )}
      </div>
    );
  }

  if (mode === MARKDOWN_EDITOR_MODES.markdown) {
    return (
      <LiveMarkdownEditor
        ref={ref}
        value={value}
        onChange={onChange}
        repoSlug={repoSlug}
        disabled={disabled}
        placeholder={placeholder}
        className={className}
        growWithContent={growWithContent}
        initialHeight={initialHeight}
        onBlur={onBlur}
        editorMode={mode}
        measureRef={measureRef}
        aria-label={ariaLabel}
      />
    );
  }

  return (
    <VisualMarkdownEditor
      ref={ref}
      value={value}
      onChange={onChange}
      repoSlug={repoSlug}
      disabled={disabled}
      placeholder={placeholder}
      className={className}
      onBlur={onBlur}
      onInTableChange={onInTableChange}
      aria-label={ariaLabel}
    />
  );
});

export default BodyMarkdownEditor;
