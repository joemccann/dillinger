import { describe, expect, it } from "vitest";
import { getExportFilename, renderHtmlDocument } from "@/lib/export";

describe("getExportFilename", () => {
  it("appends the correct extension", () => {
    expect(getExportFilename("notes", "html")).toBe("notes.html");
    expect(getExportFilename("readme.md", "pdf")).toBe("readme.pdf");
  });

  it("sanitizes special characters in title", () => {
    expect(getExportFilename("My File?.md", "html")).toBe("My_File_.html");
  });

  it("handles empty or undefined title with a default", () => {
    expect(getExportFilename("", "md")).toBe("document.md");
    expect(getExportFilename(undefined, "md")).toBe("document.md");
  });
});

describe("renderHtmlDocument", () => {
  it("returns a valid HTML document structure", () => {
    const result = renderHtmlDocument({ html: "<p>hi</p>" });
    expect(result).toContain("<!DOCTYPE html>");
    expect(result).toContain("<html lang=\"en\">");
    expect(result).toContain("</html>");
  });

  it("includes the title in the <title> tag", () => {
    const result = renderHtmlDocument({ title: "My Doc", html: "" });
    expect(result).toContain("<title>My Doc</title>");
  });

  it("includes provided HTML in the body", () => {
    const result = renderHtmlDocument({ html: "<h1>Hello</h1>" });
    expect(result).toContain("<h1>Hello</h1>");
    expect(result).toContain('<body id="preview">');
  });

  it("includes CSS when styled is true", () => {
    const result = renderHtmlDocument({ html: "", styled: true });
    expect(result).toContain("<style>");
    expect(result).toContain("font-family: Georgia");
  });

  it("has no <style> tag when styled is false or omitted", () => {
    const plain = renderHtmlDocument({ html: "" });
    expect(plain).not.toContain("<style>");

    const explicitFalse = renderHtmlDocument({ html: "", styled: false });
    expect(explicitFalse).not.toContain("<style>");
  });

  it("includes KaTeX CSS link in styled variant", () => {
    const result = renderHtmlDocument({ html: "", styled: true });
    expect(result).toContain("katex.min.css");
  });

  it("escapes HTML in the title", () => {
    const result = renderHtmlDocument({
      title: '</title><script>alert("xss")</script>',
      html: "<p>safe</p>",
    });
    expect(result).not.toContain("<script>");
    expect(result).toContain(
      "<title>&lt;/title&gt;&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;</title>"
    );
  });

  it("sanitizes dangerous HTML in the body", () => {
    const result = renderHtmlDocument({
      html: '<p>ok</p><script>alert(1)</script><iframe src="http://169.254.169.254"></iframe>',
    });
    expect(result).toContain("<p>ok</p>");
    expect(result).not.toContain("<script>");
    expect(result).not.toContain("<iframe");
  });

  it("includes Content-Security-Policy meta tag when csp is provided", () => {
    const result = renderHtmlDocument({
      html: "<p>pdf</p>",
      csp: "default-src 'none'; img-src https: data:;",
    });
    expect(result).toContain(
      '<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; img-src https: data:;">'
    );
  });
});
