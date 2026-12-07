import { assertEquals } from "@std/assert";
import { inlineToHtml, markdownToHtml } from "./rich-text-editor.js";

Deno.test("markdownToHtml renders blocks", () => {
  assertEquals(
    markdownToHtml("# Title\n\nSome *text*\nacross lines\n\n---\n\n> quoted"),
    "<h1>Title</h1><p>Some <em>text</em> across lines</p><hr><blockquote><p>quoted</p></blockquote>",
  );
});

Deno.test("markdownToHtml renders nested lists", () => {
  assertEquals(
    markdownToHtml("- a\n  - b\n- c\n\n1. one\n2. two"),
    "<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul><ol><li>one</li><li>two</li></ol>",
  );
});

Deno.test("markdownToHtml renders fenced code without interpreting it", () => {
  assertEquals(
    markdownToHtml("```\n<b>*x*</b>\n```"),
    "<pre><code>&lt;b&gt;*x*&lt;/b&gt;</code></pre>",
  );
});

Deno.test("inlineToHtml renders marks, links and escapes", () => {
  assertEquals(
    inlineToHtml("**b** `a*b` [x](https://e.com/?a=1&b=2) \\*no\\*"),
    '<strong>b</strong> <code>a*b</code> <a href="https://e.com/?a=1&amp;b=2">x</a> *no*',
  );
});

Deno.test("raw HTML and script links are neutralised", () => {
  assertEquals(
    inlineToHtml('<img src=x onerror="a()"> [x](javascript:evil)'),
    "&lt;img src=x onerror=&quot;a()&quot;&gt; x",
  );
});
