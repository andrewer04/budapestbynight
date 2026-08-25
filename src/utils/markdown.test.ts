import { describe, expect, it } from "vitest";
import { renderSafeMarkdown, sanitizeMarkdownLink } from "./markdown";

describe("safe Markdown rendering", () => {
  it("renders common Markdown without allowing raw HTML", () => {
    const html = renderSafeMarkdown(
      "# Session 18\n\n**Important** clue with `code`.\n\n- First\n- Second\n\n<script>alert(1)</script>",
    );

    expect(html).toContain("<h1>Session 18</h1>");
    expect(html).toContain("<strong>Important</strong>");
    expect(html).toContain("<code>code</code>");
    expect(html).toContain("<ul><li>First</li><li>Second</li></ul>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>");
  });

  it("escapes HTML in inline code and fenced blocks", () => {
    const html = renderSafeMarkdown("`<img src=x>`\n\n```html\n</code><script>x</script>\n```");

    expect(html).not.toContain("<img");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;img src=x&gt;");
    expect(html).toContain("&lt;/code&gt;&lt;script&gt;x&lt;/script&gt;");
  });

  it("keeps relative links in-app and hardens external links", () => {
    const html = renderSafeMarkdown(
      "[Ágnes](/world/npcs/agnes) and [archive](https://example.com/archive?q=night)",
    );

    expect(html).toContain('<a href="/world/npcs/agnes">Ágnes</a>');
    expect(html).toContain(
      '<a href="https://example.com/archive?q=night" target="_blank" rel="noopener noreferrer">archive</a>',
    );
  });

  it.each([
    "javascript:alert(1)",
    "JAVASCRIPT:alert(1)",
    "data:text/html,boom",
    "vbscript:msgbox(1)",
    "//evil.example/path",
    "https://safe.example/ bad",
    "https:\\evil.example",
  ])("rejects unsafe destination %s", (destination) => {
    expect(sanitizeMarkdownLink(destination)).toBeNull();
  });

  it("renders unsafe links as plain text", () => {
    const html = renderSafeMarkdown("Read [this <thing>](javascript:alert(1)) now.");

    expect(html).toBe("<p>Read this &lt;thing&gt; now.</p>");
    expect(html).not.toContain("href");
  });

  it("escapes quotes and ampersands in link attributes", () => {
    const html = renderSafeMarkdown("[search](/search?q=a&kind=\"npc\")");

    expect(html).toContain('href="/search?q=a&amp;kind=&quot;npc&quot;"');
  });
});
