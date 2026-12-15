/** GFM opening fence: ```lang or ~~~lang */
const FENCE_OPEN_RE = /^(`{3,}|~{3,})(\w[\w-]*)?$/;

/**
 * @param {string} line
 * @returns {boolean}
 */
export function isFenceOpenLine(line) {
  return FENCE_OPEN_RE.test(String(line ?? "").trim());
}

/**
 * @param {string} line
 * @returns {{ fenceChar: string, fenceLen: number, lang: string } | null}
 */
function parseFenceOpenLine(line) {
  const match = String(line ?? "").trim().match(FENCE_OPEN_RE);
  if (!match) return null;
  const marker = match[1];
  return {
    fenceChar: marker[0],
    fenceLen: marker.length,
    lang: (match[2] ?? "").toLowerCase(),
  };
}

/**
 * @param {string} line
 * @param {string} fenceChar
 * @param {number} minLen
 * @returns {boolean}
 */
function isFenceCloseLine(line, fenceChar, minLen) {
  const trimmed = String(line ?? "").trim();
  if (!trimmed || trimmed[0] !== fenceChar) return false;
  let run = 0;
  while (run < trimmed.length && trimmed[run] === fenceChar) run++;
  if (run < minLen) return false;
  return trimmed.slice(run).trim() === "";
}

/**
 * @param {string[]} lines
 * @param {number} startIndex
 * @returns {{ nextIndex: number, fenceChar: string, fenceLen: number, lang: string, code: string } | null}
 */
export function consumeFencedCodeBlock(lines, startIndex) {
  const open = parseFenceOpenLine(lines[startIndex]);
  if (!open) return null;

  const { fenceChar, fenceLen, lang } = open;
  const codeLines = [];
  let i = startIndex + 1;

  while (i < lines.length) {
    if (isFenceCloseLine(lines[i], fenceChar, fenceLen)) {
      return {
        nextIndex: i + 1,
        fenceChar,
        fenceLen,
        lang,
        code: codeLines.join("\n"),
      };
    }
    codeLines.push(lines[i]);
    i++;
  }

  return {
    nextIndex: i,
    fenceChar,
    fenceLen,
    lang,
    code: codeLines.join("\n"),
  };
}

/**
 * @param {string} line
 * @returns {string}
 */
function leadingWhitespace(line) {
  const match = String(line ?? "").match(/^[ \t]*/);
  return match ? match[0] : "";
}

/**
 * @param {string} line
 * @param {string} prefix
 * @returns {string}
 */
function stripExactPrefix(line, prefix) {
  if (!prefix) return line;
  return line.startsWith(prefix) ? line.slice(prefix.length) : line;
}

/**
 * Dedent fenced code for equality checks: strip the opening fence's indent from
 * content, then strip indent shared by all non-empty content lines. Emits fences
 * at column 0 and drops blank lines immediately before a fence. Absorbs TipTap's
 * extra content indent under list-nested fences. Does not rewrite on-disk storage.
 * @param {string | null | undefined} md
 * @returns {string}
 */
export function canonicalizeFencedCodeBlocksForCompare(md) {
  if (md == null || typeof md !== "string" || md.length === 0) {
    return md == null ? "" : md;
  }
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const fence = consumeFencedCodeBlock(lines, i);
    if (!fence) {
      out.push(lines[i]);
      i += 1;
      continue;
    }

    while (out.length > 0 && String(out[out.length - 1]).trim() === "") {
      out.pop();
    }

    const openIndent = leadingWhitespace(lines[i]);
    const rawContent = fence.code === "" ? [] : fence.code.split("\n");
    const stripped = rawContent.map((line) => stripExactPrefix(line, openIndent));

    let commonExtra = Infinity;
    for (const line of stripped) {
      if (line.trim() === "") continue;
      commonExtra = Math.min(commonExtra, leadingWhitespace(line).length);
    }
    if (!Number.isFinite(commonExtra)) commonExtra = 0;

    const dedented = stripped.map((line) =>
      line.trim() === "" ? "" : line.slice(commonExtra),
    );

    const marker = fence.fenceChar.repeat(fence.fenceLen);
    out.push(`${marker}${fence.lang}`);
    out.push(...dedented);

    const closeIndex = fence.nextIndex - 1;
    const hasClose =
      closeIndex > i &&
      isFenceCloseLine(lines[closeIndex], fence.fenceChar, fence.fenceLen);
    if (hasClose) {
      out.push(marker);
    }

    i = fence.nextIndex;
  }
  return out.join("\n");
}
