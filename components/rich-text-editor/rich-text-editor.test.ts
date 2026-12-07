import { assert, assertEquals, assertFalse } from "@std/assert";
import { inlineToHtml, markdownToHtml } from "./rich-text-editor.js";
import { markedToHtml } from "./rich-text-editor-marked.js";

const parsers = { "built-in": markdownToHtml, marked: markedToHtml };

Deno.test("built-in: renders blocks", () => {
  assertEquals(
    markdownToHtml("# Title\n\nSome *text*\nacross lines\n\n---\n\n> quoted"),
    "<h1>Title</h1><p>Some <em>text</em> across lines</p><hr><blockquote><p>quoted</p></blockquote>",
  );
});

Deno.test("built-in: renders nested lists", () => {
  assertEquals(
    markdownToHtml("- a\n  - b\n- c\n\n1. one\n2. two"),
    "<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul><ol><li>one</li><li>two</li></ol>",
  );
});

Deno.test("built-in: keeps parentheses inside link addresses", () => {
  assertEquals(
    inlineToHtml("[w](https://en.wikipedia.org/wiki/A_(b))"),
    '<a href="https://en.wikipedia.org/wiki/A_(b)">w</a>',
  );
});

for (const [name, parse] of Object.entries(parsers)) {
  Deno.test(`${name}: nests lists under bullets and numbers`, () => {
    // The editor writes this, so both parsers must read it back as nesting.
    const html = parse("1. a\n   1. b\n2. c\n\n- x\n  - y");
    assertEquals(html.match(/<ol>/g)?.length, 2, html);
    assertEquals(html.match(/<ul>/g)?.length, 2, html);
  });

  Deno.test(`${name}: fenced code is not interpreted`, () => {
    const html = parse("```\n<b>*x*</b>\n```");
    assert(html.includes("&lt;b&gt;*x*&lt;/b&gt;"), html);
    assertFalse(html.includes("<b>") || html.includes("<em>"), html);
  });

  Deno.test(`${name}: raw HTML is escaped`, () => {
    const html = parse('<img src=x onerror="a()"> <script>alert(1)</script>');
    assertFalse(/<img|<script/i.test(html), html);
    assert(html.includes("&lt;img"), html);
  });

  Deno.test(`${name}: unsafe link addresses are dropped`, () => {
    for (
      const url of [
        "javascript:evil",
        "JaVaScRiPt:evil",
        "  javascript:evil",
        "data:text/html,x",
        "vbscript:evil",
        "&#106;avascript:evil",
        "javascript&colon;evil",
      ]
    ) {
      const html = parse(`[x](${url})`);
      for (const [, href] of html.matchAll(/href="([^"]*)"/g)) {
        // What the browser sees once it decodes the attribute.
        const decoded = href.replace(
          /&(amp|quot|lt|gt);/g,
          (_, n: string) =>
            (({ amp: "&", quot: '"', lt: "<", gt: ">" }) as Record<
              string,
              string
            >)[n],
        );
        assertFalse(/^\s*(javascript|data|vbscript):/i.test(decoded), html);
      }
    }
  });

  Deno.test(`${name}: safe links keep their address`, () => {
    for (
      const url of [
        "https://e.com/?a=1&b=2",
        "mailto:a@b.c",
        "/x",
        "#y",
        "page.html",
      ]
    ) {
      assert(parse(`[x](${url})`).includes('<a href="'), url);
    }
  });

  Deno.test(`${name}: attribute breakout in a link is escaped`, () => {
    const html = parse('[x](https://e.com/"onmouseover="a())');
    assert(/^<p><a href="[^"]*">x<\/a>/.test(html), html);
  });

  Deno.test(`${name}: unbalanced input does not throw or leak markup`, () => {
    for (
      const md of [
        "**bold",
        "*",
        "_",
        "`",
        "[",
        "]",
        "[x](",
        "[x](y",
        "```\nunclosed",
        "> ",
        "- ",
        "1. ",
        "# ",
        "\u0000",
        "\u00000\u0000",
        "***",
        "**a *b* c**",
        "\\",
        "&",
        "<",
        ">",
      ]
    ) {
      const html = parse(md);
      assertEquals(typeof html, "string");
      assertFalse(/<(script|img|iframe|object)/i.test(html), md);
    }
  });

  Deno.test(`${name}: long unclosed input stays fast`, () => {
    const start = performance.now();
    parse("**a ".repeat(5000));
    parse("[a](b ".repeat(2000));
    parse("*".repeat(20000));
    assert(performance.now() - start < 2000, "took too long");
  });

  Deno.test(`${name}: nested emphasis and empty input`, () => {
    const html = parse("***both***");
    assert(html.includes("<strong>") && html.includes("<em>"), html);
    assertEquals(parse(""), "");
  });
}

Deno.test("marked and built-in parsers agree on a code block's text", () => {
  const md = "```\ncode\n```";
  assertEquals(markedToHtml(md), "<pre><code>code</code></pre>");
  assertEquals(markdownToHtml(md), "<pre><code>code</code></pre>");
});
