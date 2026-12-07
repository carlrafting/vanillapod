import { Marked } from "https://cdn.jsdelivr.net/npm/marked@18.4.0/lib/marked.esm.js";

/**
 * Optional third-party Markdown parser for `<rich-text-editor>`, built on
 * [marked](https://marked.js.org) (MIT), loaded from jsDelivr at a pinned
 * version. Nothing imports this file unless you do: without it the editor uses
 * its own built-in parser and loads no third-party code.
 *
 * Use it by assigning it before the editors connect:
 *
 * ```js
 * import { RichTextEditor } from "./rich-text-editor.js";
 * import { markedToHtml } from "./rich-text-editor-marked.js";
 *
 * RichTextEditor.parser = markedToHtml;
 * ```
 *
 * marked does not sanitize its output, so this module does it: raw HTML in the
 * source is escaped, images become their alt text, and links that are not
 * http, https, mailto, tel or relative are dropped. It parses CommonMark, not
 * GitHub Flavored Markdown, because the editor cannot edit tables.
 */

function escapeHtml(text) {
  return text.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
}

const marked = new Marked({
  gfm: false,
  renderer: {
    html: ({ text }) => escapeHtml(text),
    image: ({ text }) => escapeHtml(text),
    link({ href, tokens }) {
      const label = this.parser.parseInline(tokens);
      return /^(https?:|mailto:|tel:|[/#.?]|[^:]*$)/i.test(href.trim())
        ? `<a href="${escapeHtml(href)}">${label}</a>`
        : label;
    },
  },
});

/**
 * Converts Markdown to safe HTML with marked.
 *
 * @param {string} markdown
 * @returns {string}
 */
export function markedToHtml(markdown) {
  return marked.parse(markdown, { async: false })
    .trim()
    .replace(/>\n</g, "><")
    // marked ends a code block's text with a newline, which would show as an
    // extra empty line in the editor.
    .replace(/\n<\/code><\/pre>/g, "</code></pre>");
}
