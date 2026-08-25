const CONTROL_OR_SPACE = /[\u0000-\u0020\u007f]/;
const SCHEME = /^([a-z][a-z\d+.-]*):/i;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Returns a link destination only when a browser may navigate to it safely.
 * App-relative paths, fragments, HTTP(S), and email links are supported.
 */
export function sanitizeMarkdownLink(destination: string): string | null {
  const value = destination.trim();
  if (!value || CONTROL_OR_SPACE.test(value) || value.includes("\\")) return null;

  if (value.startsWith("#")) return value;
  if (value.startsWith("//")) return null;
  if (value.startsWith("/")) return value;
  if (value.startsWith("./") || value.startsWith("../")) return value;

  const scheme = value.match(SCHEME)?.[1]?.toLowerCase();
  if (!scheme) {
    // A colon in a relative first path segment can be interpreted as a URL scheme.
    const firstSegment = value.split(/[/?#]/, 1)[0];
    return firstSegment.includes(":") ? null : value;
  }
  if (scheme !== "http" && scheme !== "https" && scheme !== "mailto") return null;

  try {
    const parsed = new URL(value);
    if (scheme === "mailto") {
      return parsed.protocol === "mailto:" && parsed.pathname.length > 0 ? value : null;
    }
    return parsed.protocol === `${scheme}:` && Boolean(parsed.hostname) ? value : null;
  } catch {
    return null;
  }
}

function findClosingDelimiter(source: string, delimiter: string, from: number): number {
  let cursor = from;
  while (cursor < source.length) {
    const match = source.indexOf(delimiter, cursor);
    if (match === -1) return -1;
    let slashCount = 0;
    for (let index = match - 1; index >= 0 && source[index] === "\\"; index -= 1) {
      slashCount += 1;
    }
    if (slashCount % 2 === 0) return match;
    cursor = match + delimiter.length;
  }
  return -1;
}

function findLinkDestinationEnd(source: string, from: number): number {
  let depth = 0;
  for (let index = from; index < source.length; index += 1) {
    if (source[index] === "\\") {
      index += 1;
      continue;
    }
    if (source[index] === "(") {
      depth += 1;
    } else if (source[index] === ")") {
      if (depth === 0) return index;
      depth -= 1;
    }
  }
  return -1;
}

function renderInline(source: string, linksAllowed = true): string {
  let html = "";
  let index = 0;

  while (index < source.length) {
    if (source[index] === "\\" && index + 1 < source.length) {
      html += escapeHtml(source[index + 1]);
      index += 2;
      continue;
    }

    if (source[index] === "`") {
      const end = findClosingDelimiter(source, "`", index + 1);
      if (end !== -1) {
        html += `<code>${escapeHtml(source.slice(index + 1, end))}</code>`;
        index = end + 1;
        continue;
      }
    }

    if (linksAllowed && source[index] === "[") {
      const labelEnd = findClosingDelimiter(source, "]", index + 1);
      if (labelEnd !== -1 && source[labelEnd + 1] === "(") {
        const destinationEnd = findLinkDestinationEnd(source, labelEnd + 2);
        if (destinationEnd !== -1) {
          const label = renderInline(source.slice(index + 1, labelEnd), false);
          const destination = sanitizeMarkdownLink(source.slice(labelEnd + 2, destinationEnd));
          if (destination) {
            const external = SCHEME.test(destination);
            const externalAttributes = external
              ? ' target="_blank" rel="noopener noreferrer"'
              : "";
            html += `<a href="${escapeHtml(destination)}"${externalAttributes}>${label}</a>`;
          } else {
            html += label;
          }
          index = destinationEnd + 1;
          continue;
        }
      }
    }

    const strongDelimiter = source.startsWith("**", index)
      ? "**"
      : source.startsWith("__", index)
        ? "__"
        : null;
    if (strongDelimiter) {
      const end = findClosingDelimiter(source, strongDelimiter, index + 2);
      if (end !== -1) {
        html += `<strong>${renderInline(source.slice(index + 2, end), linksAllowed)}</strong>`;
        index = end + 2;
        continue;
      }
    }

    const emphasisDelimiter = source[index] === "*" || source[index] === "_" ? source[index] : null;
    if (emphasisDelimiter) {
      const end = findClosingDelimiter(source, emphasisDelimiter, index + 1);
      if (end > index + 1) {
        html += `<em>${renderInline(source.slice(index + 1, end), linksAllowed)}</em>`;
        index = end + 1;
        continue;
      }
    }

    html += escapeHtml(source[index]);
    index += 1;
  }

  return html;
}

function startsBlock(line: string): boolean {
  return (
    /^\s*$/.test(line) ||
    /^ {0,3}```/.test(line) ||
    /^ {0,3}#{1,6}\s+/.test(line) ||
    /^ {0,3}(?:[-+*]|\d+[.)])\s+/.test(line) ||
    /^ {0,3}>\s?/.test(line) ||
    /^ {0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)
  );
}

/**
 * Renders the portal's supported Markdown subset.
 *
 * Raw HTML is always escaped. The renderer emits only fixed elements and links
 * whose destinations pass `sanitizeMarkdownLink`, so its output can be used as
 * trusted renderer output without accepting user-authored HTML.
 */
export function renderSafeMarkdown(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const output: string[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
      continue;
    }

    const fence = line.match(/^ {0,3}```\s*([\w-]+)?\s*$/);
    if (fence) {
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !/^ {0,3}```\s*$/.test(lines[index])) {
        code.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      const language = fence[1]
        ? ` class="language-${escapeHtml(fence[1].toLowerCase())}"`
        : "";
      output.push(`<pre><code${language}>${escapeHtml(code.join("\n"))}</code></pre>`);
      continue;
    }

    const heading = line.match(/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      const level = heading[1].length;
      output.push(`<h${level}>${renderInline(heading[2])}</h${level}>`);
      index += 1;
      continue;
    }

    if (/^ {0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      output.push("<hr>");
      index += 1;
      continue;
    }

    const unordered = line.match(/^ {0,3}[-+*]\s+(.+)$/);
    const ordered = line.match(/^ {0,3}\d+[.)]\s+(.+)$/);
    if (unordered || ordered) {
      const listType = unordered ? "ul" : "ol";
      const items: string[] = [];
      while (index < lines.length) {
        const item = unordered
          ? lines[index].match(/^ {0,3}[-+*]\s+(.+)$/)
          : lines[index].match(/^ {0,3}\d+[.)]\s+(.+)$/);
        if (!item) break;
        items.push(`<li>${renderInline(item[1])}</li>`);
        index += 1;
      }
      output.push(`<${listType}>${items.join("")}</${listType}>`);
      continue;
    }

    if (/^ {0,3}>\s?/.test(line)) {
      const quote: string[] = [];
      while (index < lines.length) {
        const quotedLine = lines[index].match(/^ {0,3}>\s?(.*)$/);
        if (!quotedLine) break;
        quote.push(quotedLine[1]);
        index += 1;
      }
      output.push(`<blockquote><p>${renderInline(quote.join(" "))}</p></blockquote>`);
      continue;
    }

    const paragraph: string[] = [line.trim()];
    index += 1;
    while (index < lines.length && !startsBlock(lines[index])) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    output.push(`<p>${renderInline(paragraph.join(" "))}</p>`);
  }

  return output.join("\n");
}
