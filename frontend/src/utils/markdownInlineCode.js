import { consumeFencedCodeBlock } from "./markdownFencedCode";

/**
 * True when `index` is a character preceded by an odd number of backslashes.
 * @param {string} line
 * @param {number} index
 * @returns {boolean}
 */
export function isEscapedAt(line, index) {
  let n = 0;
  let j = index - 1;
  while (j >= 0 && line[j] === "\\") {
    n += 1;
    j -= 1;
  }
  return n % 2 === 1;
}

/**
 * Index of the next backtick that is not backslash-escaped, or -1.
 * @param {string} line
 * @param {number} from
 * @returns {number}
 */
export function indexOfUnescapedBacktick(line, from) {
  let i = from;
  while (i < line.length) {
    if (line[i] === "`" && !isEscapedAt(line, i)) return i;
    i += 1;
  }
  return -1;
}

/**
 * Index just past a closing backtick run of length `n`, or -1 if none.
 * @param {string} line
 * @param {number} from
 * @param {number} n
 * @returns {number}
 */
export function findClosingBackticks(line, from, n) {
  let i = from;
  while (i < line.length) {
    if (line[i] !== "`") {
      i += 1;
      continue;
    }
    let m = 0;
    while (i + m < line.length && line[i + m] === "`") m += 1;
    if (m === n) return i + m;
    i += m;
  }
  return -1;
}

/**
 * Walk one line: apply `mapProse` outside inline code; leave code spans intact
 * unless `mapCodeSpan` is provided (`fullSpan` includes opening/closing ticks).
 * @param {string} line
 * @param {(prose: string) => string} mapProse
 * @param {(fullSpan: string, content: string, fenceLen: number) => string} [mapCodeSpan]
 * @returns {string}
 */
export function mapLineOutsideInlineCode(line, mapProse, mapCodeSpan) {
  const s = String(line ?? "");
  let out = "";
  let i = 0;
  while (i < s.length) {
    if (s[i] === "`" && !isEscapedAt(s, i)) {
      let n = 0;
      while (i + n < s.length && s[i + n] === "`") n += 1;
      const close = findClosingBackticks(s, i + n, n);
      if (close === -1) {
        out += mapProse(s.slice(i));
        break;
      }
      const fullSpan = s.slice(i, close);
      const content = s.slice(i + n, close - n);
      out += mapCodeSpan ? mapCodeSpan(fullSpan, content, n) : fullSpan;
      i = close;
      continue;
    }
    const next = indexOfUnescapedBacktick(s, i);
    const chunk = next === -1 ? s.slice(i) : s.slice(i, next);
    out += mapProse(chunk);
    if (next === -1) break;
    i = next;
  }
  return out;
}

/**
 * Shortest inline-code fence length TipTap would use for `content`.
 * @param {string} content
 * @returns {number}
 */
function shortestInlineFenceLen(content) {
  let maxRun = 0;
  let run = 0;
  for (let i = 0; i < content.length; i++) {
    if (content[i] === "`") {
      run += 1;
      if (run > maxRun) maxRun = run;
    } else {
      run = 0;
    }
  }
  return maxRun + 1;
}

/**
 * Canonicalize equivalent inline-code fences for dirty compares:
 * `` `x` `` ≡ `` ``x`` `` when content has no interior backticks that force a
 * longer fence. Trims content (TipTap shortest-fence serialize). Fenced code
 * blocks are unchanged.
 * @param {string | null | undefined} md
 * @returns {string}
 */
export function canonicalizeInlineCodeSpansForCompare(md) {
  if (md == null || typeof md !== "string" || md.length === 0) {
    return md == null ? "" : md;
  }
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const fence = consumeFencedCodeBlock(lines, i);
    if (fence) {
      out.push(...lines.slice(i, fence.nextIndex));
      i = fence.nextIndex;
      continue;
    }
    out.push(
      mapLineOutsideInlineCode(
        lines[i],
        (prose) => prose,
        (_full, content) => {
          const trimmed = String(content).trim();
          const n = shortestInlineFenceLen(trimmed);
          const ticks = "`".repeat(n);
          // CommonMark: pad with a space when content starts/ends with a backtick
          // and fence is longer than 1; for n===1 no pad needed after trim.
          if (n === 1) return `\`${trimmed}\``;
          const needsPad =
            trimmed.startsWith("`") ||
            trimmed.endsWith("`") ||
            trimmed.length === 0;
          return needsPad
            ? `${ticks} ${trimmed} ${ticks}`
            : `${ticks}${trimmed}${ticks}`;
        },
      ),
    );
    i += 1;
  }
  return out.join("\n");
}
