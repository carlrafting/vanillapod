/**
 * Wraps highlighted code blocks in a captioned "code pane" at build time:
 *
 * ```html
 * <figure class="code-pane">
 *   <figcaption>
 *     JavaScript
 *     <span class="copy-control">
 *       <button class="copy-button" data-copy-target="code-1" hidden>Copy</button>
 *       <span class="copy-status" role="status" aria-live="polite"></span>
 *     </span>
 *   </figcaption>
 *   <pre><code id="code-1" class="language-js">…</code></pre>
 * </figure>
 * ```
 *
 * The caption is the `<pre>`'s `data-caption`, or a name for the code's
 * language. The copy button stays hidden until a script calls
 * `initCopyButtons()` and shows it, so it never appears without its behavior.
 */

/** Names shown for the languages used in the docs. */
const languageNames: Record<string, string> = {
  bash: "Terminal",
  css: "CSS",
  html: "HTML",
  javascript: "JavaScript",
  js: "JavaScript",
  json: "JSON",
  sh: "Terminal",
  shell: "Terminal",
  ts: "TypeScript",
  typescript: "TypeScript",
  yaml: "YAML",
  yml: "YAML",
};

/** The caption for a code block whose `<code>` has `className`. */
export function captionFor(className: string, caption?: string | null) {
  if (caption) return caption;
  const language = className.match(/(?:^|\s)language-([\w-]+)/)?.[1];
  if (!language) return "Code";
  return languageNames[language] ?? language.toUpperCase();
}

/** Where code panes are made. Component sources keep their own disclosure. */
export const paneSelector = [
  ".docs-content pre",
  ".component-page section:not(.component-demo) > pre",
].join(", ");

/** Wraps every matching `<pre><code>` in `document` in a code pane. */
export function addCodePanes(document: Document) {
  let count = 0;
  for (const pre of document.querySelectorAll(paneSelector)) {
    const code = pre.firstElementChild;
    if (code?.tagName !== "CODE") continue;
    if (pre.parentElement?.classList.contains("code-pane")) continue;

    const id = code.getAttribute("id") || `code-${++count}`;
    code.setAttribute("id", id);

    const figure = document.createElement("figure");
    figure.setAttribute("class", "code-pane");
    const caption = document.createElement("figcaption");
    const label = captionFor(
      code.getAttribute("class") ?? "",
      pre.getAttribute("data-caption"),
    );
    caption.append(label);
    pre.removeAttribute("data-caption");

    const button = document.createElement("button");
    button.setAttribute("type", "button");
    button.setAttribute("class", "copy-button");
    button.setAttribute("data-copy-target", id);
    button.setAttribute("aria-label", `Copy ${label.toLowerCase()} snippet`);
    button.setAttribute("hidden", "");
    button.textContent = "Copy";

    const status = document.createElement("span");
    status.setAttribute("class", "copy-status");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");

    // The status sits on top of the button, so "Copied!" replaces "Copy"
    // for a moment. initCopyButtons() writes to the button's next sibling.
    const control = document.createElement("span");
    control.setAttribute("class", "copy-control");
    control.append(button, status);
    caption.append(control);
    pre.replaceWith(figure);
    figure.append(caption, pre);
  }
}
