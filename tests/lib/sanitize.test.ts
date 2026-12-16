import { describe, expect, it } from "vitest";
import { escapeHtml, sanitizeRenderedHtml } from "@/lib/sanitize";

describe("escapeHtml", () => {
  it("escapes HTML special characters", () => {
    expect(escapeHtml(`</title><script>alert("xss")</script>&'`)).toBe(
      "&lt;/title&gt;&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;&amp;&#39;"
    );
  });
});

describe("sanitizeRenderedHtml", () => {
  it("strips script, iframe, style, link, meta, and object tags", () => {
    const dirty = [
      "<p>Safe</p>",
      "<script>fetch('http://169.254.169.254/latest/meta-data/')</script>",
      '<iframe src="http://127.0.0.1:8080"></iframe>',
      "<style>body { background: url(http://169.254.169.254/); }</style>",
      '<link rel="stylesheet" href="http://127.0.0.1/evil.css">',
      '<meta http-equiv="refresh" content="0;url=http://127.0.0.1">',
      '<object data="file:///etc/passwd"></object>',
    ].join("");

    const clean = sanitizeRenderedHtml(dirty);
    expect(clean).toContain("<p>Safe</p>");
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("<iframe");
    expect(clean).not.toContain("<style");
    expect(clean).not.toContain("<link");
    expect(clean).not.toContain("<meta");
    expect(clean).not.toContain("<object");
    expect(clean).not.toContain("169.254.169.254");
    expect(clean).not.toContain("file:///etc/passwd");
  });

  it("strips event handlers, javascript: URIs, file: URIs, and unsafe data: URIs", () => {
    const dirty = [
      '<img src="https://example.com/ok.png" onerror="alert(1)">',
      '<img src="file:///etc/passwd">',
      '<img src="data:text/html,<script>alert(1)</script>">',
      '<img src="data:image/png;base64,iVBORw0KGgo=">',
      '<a href="javascript:alert(1)">click</a>',
      '<a href="//169.254.169.254/latest/meta-data">proto-rel</a>',
    ].join("");

    const clean = sanitizeRenderedHtml(dirty);
    expect(clean).toContain('src="https://example.com/ok.png"');
    expect(clean).toContain('src="data:image/png;base64,iVBORw0KGgo="');
    expect(clean).not.toContain("onerror");
    expect(clean).not.toContain("file:///");
    expect(clean).not.toContain("data:text/html");
    expect(clean).not.toContain("javascript:");
    expect(clean).not.toContain("169.254.169.254");
  });

  it("strips CSS url() and SVG <use> SSRF vectors", () => {
    const dirty = [
      '<div style="background-image: url(http://169.254.169.254/); color: red;">hi</div>',
      '<svg><use href="http://127.0.0.1/icon.svg#x"></use></svg>',
    ].join("");

    const clean = sanitizeRenderedHtml(dirty);
    expect(clean).not.toContain("169.254.169.254");
    expect(clean).not.toContain("background-image");
    expect(clean).not.toContain("<use");
    expect(clean).toContain("color:red");
  });

  it("preserves safe markdown, highlight.js, checkboxes, and KaTeX markup", () => {
    const safe = [
      '<h1 class="code-line has-line-data" data-line-start="0" data-line-end="1"><a id="Title_0"></a>Title</h1>',
      '<pre><code class="hljs language-js"><span class="hljs-keyword">const</span> x = 1;</code></pre>',
      '<input type="checkbox" checked>',
      '<span class="katex"><math xmlns="http://www.w3.org/1998/Math/MathML"><mrow><mi>E</mi></mrow></math></span>',
    ].join("");

    const clean = sanitizeRenderedHtml(safe);
    expect(clean).toContain('data-line-start="0"');
    expect(clean).toContain('class="hljs language-js"');
    expect(clean).toContain('type="checkbox"');
    expect(clean).toContain("<math");
  });
});
