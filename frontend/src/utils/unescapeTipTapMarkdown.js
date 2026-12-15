import { consumeFencedCodeBlock } from "./markdownFencedCode";
import { mapLineOutsideInlineCode } from "./markdownInlineCode";
import { unescapeMarkdownWikiLinks, WIKI_LINK_RE } from "./ticketLinks";

/** Characters TipTap's `escapeMarkdownSyntax` backslash-escapes. */
const TIPTAP_ESCAPED_RE = /\\([\\`*_[\]~])/g;

/**
 * Restore TipTap-escaped inline syntax and HTML entities in a non-code chunk.
 * @param {string} text
 * @returns {string}
 */
function unescapeSyntaxAndEntities(text) {
  return text
    .replace(TIPTAP_ESCAPED_RE, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/**
 * TipTap's GFM table serializer may emit `\|` inside code marks; restore
 * wiki-link pipes so handbook examples like `` `[[id|label]]` `` persist.
 * @param {string} content
 * @returns {string}
 */
function unescapeWikiPipesInInlineCodeContent(content) {
  return String(content).replace(new RegExp(WIKI_LINK_RE.source, "g"), (m) =>
    m.replace(/\\\|/g, "|"),
  );
}

/**
 * Unescape TipTap syntax outside inline code spans (`…`, `` … ``, …).
 * Backslash-escaped backticks (`\``) are literal, not code delimiters.
 * Also restores `\|` → `|` inside wikilinks that live in inline code.
 * @param {string} line
 * @returns {string}
 */
function unescapeOutsideInlineCode(line) {
  return mapLineOutsideInlineCode(
    line,
    unescapeSyntaxAndEntities,
    (fullSpan, content, fenceLen) => {
      const fixed = unescapeWikiPipesInInlineCodeContent(content);
      if (fixed === content) return fullSpan;
      const ticks = "`".repeat(fenceLen);
      return `${ticks}${fixed}${ticks}`;
    },
  );
}

/**
 * Undo TipTap Markdown serializer escapes so Normal mode does not rewrite
 * source (`_` → `\_`, `&` → `&amp;`, `[[wiki]]` → `\[\[wiki\]\]`, …).
 * Fenced code and inline code spans are left unchanged.
 *
 * @param {string | null | undefined} md
 * @returns {string}
 */
export function unescapeTipTapMarkdown(md) {
  if (md == null || typeof md !== "string" || md.length === 0) {
    return md == null ? "" : md;
  }

  const withWiki = unescapeMarkdownWikiLinks(md);
  const lines = withWiki.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const fence = consumeFencedCodeBlock(lines, i);
    if (fence) {
      out.push(...lines.slice(i, fence.nextIndex));
      i = fence.nextIndex;
      continue;
    }
    out.push(unescapeOutsideInlineCode(lines[i]));
    i += 1;
  }
  return out.join("\n");
}
